import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';

const PORT = Number(process.env.PORT || 3000);
const USER_AGENT =
  'LosSolis-GalaxyS26Ultra/1.0 (+https://en.wikipedia.org; Mobile Browser Reader)';
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 1_500_000;

interface ReaderBlock {
  type: 'heading' | 'paragraph' | 'listItem' | 'quote';
  text: string;
}

interface ReaderLink {
  label: string;
  url: string;
  domain: string;
}

interface WebSearchItem {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  source: 'Wikipedia' | 'Hacker News' | 'DuckDuckGo';
}

function isBlockedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 Loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 Link-local / Metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 Benchmark
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

function isBlockedIPAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const ver = net.isIP(ip);
  if (ver === 4) return isBlockedIPv4(ip);
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (ip.startsWith('ff')) return true; // Multicast
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice(7);
      if (net.isIP(mapped) === 4) return isBlockedIPv4(mapped);
      const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(mapped);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIPv4(ipv4);
      }
      return true;
    }
    return false;
  }
  return true;
}

async function validatePublicUrl(rawInput: string): Promise<URL> {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 1024) {
    throw new Error('Please enter a valid web address.');
  }
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProto);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS websites are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URLs are not allowed.');
  }
  if (!ALLOWED_PORTS.has(parsed.port)) {
    throw new Error('Non-standard network port blocked.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local and private network hosts cannot be accessed.');
  }

  if (net.isIP(host) !== 0) {
    if (isBlockedIPAddress(host)) {
      throw new Error('Private or reserved IP addresses are blocked.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!resolved || resolved.length === 0) {
    throw new Error(`Could not resolve domain "${host}".`);
  }
  for (const entry of resolved) {
    if (isBlockedIPAddress(entry.address)) {
      throw new Error(`Resolved IP for "${host}" is private or restricted.`);
    }
  }
  return parsed;
}

async function fetchExternalWithValidation(
  initialUrl: string
): Promise<{ finalUrl: URL; response: globalThis.Response }> {
  let currentUrl = await validatePublicUrl(initialUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(9000),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error(`Redirect response (${res.status}) missing destination.`);
      }
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = await validatePublicUrl(nextRaw);
      continue;
    }

    return { finalUrl: currentUrl, response: res };
  }
  throw new Error('Too many redirects while loading page.');
}

async function readResponseBoundedText(res: globalThis.Response, maxBytes: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          const keep = value.byteLength - (total - maxBytes);
          if (keep > 0) chunks.push(value.subarray(0, keep));
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf-8');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function stripTagsClean(htmlFragment: string): string {
  return decodeHtmlEntities(htmlFragment.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSafeReaderDocument(html: string, pageUrl: URL) {
  const cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(cleaned);
  const title = titleMatch ? stripTagsClean(titleMatch[1]) : pageUrl.hostname;

  const descMatch =
    /<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']*)["'][^>]*>/i.exec(
      cleaned
    ) ||
    /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name=["']description["']|property=["']og:description["'])[^>]*>/i.exec(
      cleaned
    );
  const description = descMatch ? stripTagsClean(descMatch[1]) : '';

  const imgMatch =
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["'][^>]*>/i.exec(cleaned) ||
    /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:image["'][^>]*>/i.exec(cleaned);
  let imageUrl: string | null = null;
  if (imgMatch && imgMatch[1]) {
    try {
      const resolvedImg = new URL(decodeHtmlEntities(imgMatch[1].trim()), pageUrl);
      if (resolvedImg.protocol === 'https:' || resolvedImg.protocol === 'http:') {
        imageUrl = resolvedImg.toString();
      }
    } catch {
      imageUrl = null;
    }
  }

  // Prefer <main> or <article> content when available
  const mainMatch =
    /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(cleaned) ||
    /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(cleaned) ||
    /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(cleaned);
  const bodyHtml = mainMatch ? mainMatch[1] : cleaned;

  const blocks: ReaderBlock[] = [];
  const seenText = new Set<string>();
  const blockRegex = /<(h[1-4]|p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRegex.exec(bodyHtml)) !== null && blocks.length < 48) {
    const tag = m[1].toLowerCase();
    const text = stripTagsClean(m[2]);
    if (text.length < 4 || text.length > 900 || seenText.has(text)) continue;
    seenText.add(text);
    const type: ReaderBlock['type'] = tag.startsWith('h')
      ? 'heading'
      : tag === 'li'
        ? 'listItem'
        : tag === 'blockquote'
          ? 'quote'
          : 'paragraph';
    blocks.push({ type, text });
  }

  if (blocks.length === 0) {
    const fallback = stripTagsClean(bodyHtml).slice(0, 1200);
    if (fallback) {
      blocks.push({ type: 'paragraph', text: fallback });
    }
  }

  const links: ReaderLink[] = [];
  const seenLinks = new Set<string>();
  const linkRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((m = linkRegex.exec(bodyHtml)) !== null && links.length < 18) {
    const label = stripTagsClean(m[2]);
    if (label.length < 2 || label.length > 85) continue;
    try {
      const target = new URL(decodeHtmlEntities(m[1].trim()), pageUrl);
      if (target.protocol !== 'https:' && target.protocol !== 'http:') continue;
      const href = target.toString();
      if (seenLinks.has(href)) continue;
      seenLinks.add(href);
      links.push({ label, url: href, domain: target.hostname.replace(/^www\./, '') });
    } catch {
      // Ignore malformed hrefs
    }
  }

  return {
    title: title || pageUrl.hostname,
    url: pageUrl.toString(),
    domain: pageUrl.hostname.replace(/^www\./, ''),
    description,
    imageUrl,
    blocks,
    links,
  };
}

function wmoWeatherLabel(code: number): { label: string; condition: 'sunny' | 'overcast' | 'rainy' } {
  if (code === 0 || code === 1) return { label: 'Clear Sky', condition: 'sunny' };
  if (code === 2 || code === 3 || code === 45 || code === 48) {
    return { label: code >= 45 ? 'Foggy / Overcast' : 'Partly Cloudy', condition: 'overcast' };
  }
  if (code >= 51 && code <= 67) return { label: 'Rain / Drizzle', condition: 'rainy' };
  if (code >= 71 && code <= 77) return { label: 'Snow Showers', condition: 'overcast' };
  if (code >= 80 && code <= 99) return { label: 'Showers / Storm', condition: 'rainy' };
  return { label: 'Cloudy', condition: 'overcast' };
}

async function startServer() {
  const app = express();

  app.get('/api/internet/health', (_req: Request, res: Response) => {
    res.json({ ok: true, online: true, carrier: 'Los Solis 5G Ultra' });
  });

  app.get('/api/internet/search', async (req: Request, res: Response) => {
    const query = String(req.query.q ?? '').trim();
    if (!query) {
      res.status(400).json({ error: 'Search query cannot be empty.' });
      return;
    }

    const encoded = encodeURIComponent(query);
    const [wikiRes, hnRes, ddgRes] = await Promise.allSettled([
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&srlimit=5&format=json&utf8=1`,
        { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(5500) }
      ).then((r) => r.json()),
      fetch(`https://hn.algolia.com/api/v1/search?query=${encoded}&hitsPerPage=4`, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(5500),
      }).then((r) => r.json()),
      fetch(
        `https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`,
        { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(5500) }
      ).then((r) => r.json()),
    ]);

    const results: WebSearchItem[] = [];
    let instantAnswer: { heading: string; text: string; url: string } | null = null;

    if (ddgRes.status === 'fulfilled' && ddgRes.value) {
      const ddg = ddgRes.value as {
        Heading?: string;
        AbstractText?: string;
        AbstractURL?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };
      if (ddg.AbstractText && ddg.AbstractURL) {
        instantAnswer = {
          heading: ddg.Heading || query,
          text: ddg.AbstractText,
          url: ddg.AbstractURL,
        };
      }
      if (Array.isArray(ddg.RelatedTopics)) {
        for (const topic of ddg.RelatedTopics.slice(0, 3)) {
          if (topic?.Text && topic?.FirstURL) {
            try {
              const u = new URL(topic.FirstURL);
              results.push({
                title: topic.Text.split(' - ')[0]?.slice(0, 72) || topic.Text.slice(0, 72),
                url: u.toString(),
                domain: u.hostname.replace(/^www\./, ''),
                snippet: topic.Text.slice(0, 180),
                source: 'DuckDuckGo',
              });
            } catch {
              // skip invalid topic url
            }
          }
        }
      }
    }

    if (wikiRes.status === 'fulfilled' && wikiRes.value?.query?.search) {
      for (const item of wikiRes.value.query.search as Array<{
        title: string;
        snippet: string;
      }>) {
        const slug = encodeURIComponent(item.title.replace(/\s+/g, '_'));
        results.push({
          title: `${item.title} — Wikipedia`,
          url: `https://en.wikipedia.org/wiki/${slug}`,
          domain: 'en.wikipedia.org',
          snippet: stripTagsClean(item.snippet),
          source: 'Wikipedia',
        });
      }
    }

    if (hnRes.status === 'fulfilled' && Array.isArray(hnRes.value?.hits)) {
      for (const hit of hnRes.value.hits as Array<{
        title?: string;
        url?: string;
        story_title?: string;
        story_url?: string;
        objectID?: string;
        points?: number;
        num_comments?: number;
      }>) {
        const title = hit.title || hit.story_title;
        const rawUrl =
          hit.url || hit.story_url || `https://news.ycombinator.com/item?id=${hit.objectID ?? ''}`;
        if (!title) continue;
        try {
          const u = new URL(rawUrl);
          results.push({
            title,
            url: u.toString(),
            domain: u.hostname.replace(/^www\./, ''),
            snippet: `Tech community thread · ${hit.points ?? 0} pts · ${hit.num_comments ?? 0} comments`,
            source: 'Hacker News',
          });
        } catch {
          // ignore invalid URL
        }
      }
    }

    res.json({
      query,
      instantAnswer,
      results,
      fetchedAt: new Date().toISOString(),
    });
  });

  app.get('/api/internet/browse', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter.' });
      return;
    }
    try {
      const { finalUrl, response } = await fetchExternalWithValidation(rawUrl);
      if (!response.ok) {
        res.status(502).json({ error: `Website returned HTTP ${response.status}.` });
        return;
      }
      const contentType = (response.headers.get('content-type') || 'text/html').toLowerCase();
      const rawBody = await readResponseBoundedText(response, MAX_HTML_BYTES);

      if (contentType.includes('application/json')) {
        let formatted = rawBody.slice(0, 2200);
        try {
          formatted = JSON.stringify(JSON.parse(rawBody), null, 2).slice(0, 2200);
        } catch {
          // keep slice
        }
        res.json({
          title: finalUrl.hostname,
          url: finalUrl.toString(),
          domain: finalUrl.hostname.replace(/^www\./, ''),
          description: 'Live JSON endpoint response',
          imageUrl: null,
          blocks: [{ type: 'paragraph', text: formatted }],
          links: [],
        });
        return;
      }

      if (contentType.includes('text/plain')) {
        const paras = rawBody
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
          .slice(0, 24)
          .map((text) => ({ type: 'paragraph' as const, text: text.slice(0, 700) }));
        res.json({
          title: finalUrl.hostname,
          url: finalUrl.toString(),
          domain: finalUrl.hostname.replace(/^www\./, ''),
          description: 'Plain text document',
          imageUrl: null,
          blocks: paras,
          links: [],
        });
        return;
      }

      const readerDoc = extractSafeReaderDocument(rawBody, finalUrl);
      res.json(readerDoc);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach website.';
      const status = /blocked|restricted|local|port|invalid|supported|credentials/i.test(msg)
        ? 400
        : 502;
      res.status(status).json({ error: msg });
    }
  });

  app.get('/api/internet/weather', async (req: Request, res: Response) => {
    const latParam = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const lonParam = req.query.lon !== undefined ? Number(req.query.lon) : NaN;
    const hasCoords =
      Number.isFinite(latParam) &&
      Number.isFinite(lonParam) &&
      latParam >= -90 &&
      latParam <= 90 &&
      lonParam >= -180 &&
      lonParam <= 180;
    const city = String(req.query.city ?? 'Los Angeles').trim();
    if (!hasCoords && !city) {
      res.status(400).json({ error: 'City name or GPS coordinates are required.' });
      return;
    }
    try {
      let placeName = 'My GPS Location';
      let placeRegion = `${latParam.toFixed(2)}°, ${lonParam.toFixed(2)}°`;
      let latitude = latParam;
      let longitude = lonParam;

      if (!hasCoords) {
        const geoResp = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
          { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) }
        );
        if (!geoResp.ok) throw new Error('Weather geocoding service unavailable.');
        const geoData = (await geoResp.json()) as {
          results?: Array<{
            name: string;
            country?: string;
            admin1?: string;
            latitude: number;
            longitude: number;
            timezone?: string;
          }>;
        };
        const place = geoData.results?.[0];
        if (!place) {
          res.status(404).json({ error: `City "${city}" not found.` });
          return;
        }
        placeName = place.name;
        placeRegion = [place.admin1, place.country].filter(Boolean).join(', ');
        latitude = place.latitude;
        longitude = place.longitude;
      }

      const wxResp = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`,
        { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) }
      );
      if (!wxResp.ok) throw new Error('Weather forecast service unavailable.');
      const wxData = (await wxResp.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          apparent_temperature?: number;
          weather_code?: number;
          wind_speed_10m?: number;
        };
      };
      const cur = wxData.current ?? {};
      const meta = wmoWeatherLabel(cur.weather_code ?? 0);
      res.json({
        city: placeName,
        region: placeRegion,
        tempF: Math.round(cur.temperature_2m ?? 72),
        feelsLikeF: Math.round(cur.apparent_temperature ?? cur.temperature_2m ?? 72),
        humidity: Math.round(cur.relative_humidity_2m ?? 50),
        windMph: Math.round(cur.wind_speed_10m ?? 6),
        label: meta.label,
        condition: meta.condition,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to load live city weather.',
      });
    }
  });

  app.get('/api/internet/videos', async (req: Request, res: Response) => {
    const query = String(req.query.q ?? 'helicopter flight').trim() || 'helicopter flight';
    try {
      const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
        `(${query}) AND mediatype:(movies) AND format:(MPEG4)`
      )}&fl[]=identifier,title,creator,downloads&sort[]=downloads+desc&rows=6&page=1&output=json`;
      const sr = await fetch(searchUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(7000),
      });
      if (!sr.ok) throw new Error('Video archive unavailable.');
      const json = (await sr.json()) as {
        response?: {
          docs?: Array<{
            identifier?: string;
            title?: string;
            creator?: string | string[];
            downloads?: number;
          }>;
        };
      };
      const docs = (json.response?.docs ?? []).filter((d) => d.identifier && d.title).slice(0, 5);

      const videos = await Promise.all(
        docs.map(async (doc) => {
          const id = doc.identifier!;
          let streamUrl: string | null = null;
          let duration = 'Web Clip';
          try {
            const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}/files`, {
              headers: { 'User-Agent': USER_AGENT },
              signal: AbortSignal.timeout(4500),
            });
            if (metaRes.ok) {
              const metaJson = (await metaRes.json()) as {
                result?: Array<{ name?: string; format?: string; length?: string }>;
              };
              const mp4 = (metaJson.result ?? []).find(
                (f) => f.name && /\.mp4$/i.test(f.name) && !/\.ia\.mp4$/i.test(f.name)
              ) ?? (metaJson.result ?? []).find((f) => f.name && /\.mp4$/i.test(f.name));
              if (mp4?.name) {
                streamUrl = `https://archive.org/download/${encodeURIComponent(id)}/${mp4.name
                  .split('/')
                  .map(encodeURIComponent)
                  .join('/')}`;
                if (mp4.length && Number.isFinite(Number(mp4.length))) {
                  const sec = Math.max(1, Math.round(Number(mp4.length)));
                  duration = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
                }
              }
            }
          } catch {
            // fallback without stream URL
          }
          const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
          return {
            id,
            title: String(doc.title),
            channel: creator ? String(creator) : 'Internet Archive',
            views: `${Number(doc.downloads ?? 0).toLocaleString()} plays`,
            duration,
            thumbUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
            streamUrl,
            pageUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
          };
        })
      );

      res.json({ query, videos });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to search live videos.',
      });
    }
  });

  app.get('/api/internet/youtube', async (req: Request, res: Response) => {
    const query = String(req.query.q ?? 'Los Angeles 4k drive').trim() || 'Los Angeles 4k drive';
    const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
    const fallbackVideos = [
      {
        videoId: 'bT4fG0V6h6Q',
        title: 'Sunset Drive Through Los Angeles 4K',
        channel: 'Scenic Drives',
        views: '1.2M views',
        duration: '12:40',
        thumbUrl: 'https://i.ytimg.com/vi/bT4fG0V6h6Q/hqdefault.jpg',
        embedUrl: 'https://www.youtube-nocookie.com/embed/bT4fG0V6h6Q?autoplay=1&rel=0',
      },
      {
        videoId: 'xZ4_iO_nQ3c',
        title: 'Helicopter City Skyline Tour 4K HDR',
        channel: 'AeroView',
        views: '840K views',
        duration: '08:15',
        thumbUrl: 'https://i.ytimg.com/vi/xZ4_iO_nQ3c/hqdefault.jpg',
        embedUrl: 'https://www.youtube-nocookie.com/embed/xZ4_iO_nQ3c?autoplay=1&rel=0',
      },
      {
        videoId: 'jfKfPfyJRdk',
        title: 'lofi hip hop radio - beats to relax/study to',
        channel: 'Lofi Girl',
        views: 'LIVE',
        duration: 'LIVE',
        thumbUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
        embedUrl: 'https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?autoplay=1&rel=0',
      },
    ];

    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      const ytRes = await fetch(searchUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!ytRes.ok) {
        res.json({ query, videos: fallbackVideos, fallback: true });
        return;
      }
      const html = await readResponseBoundedText(ytRes, MAX_HTML_BYTES);
      const videos: Array<{
        videoId: string;
        title: string;
        channel: string;
        views: string;
        duration: string;
        thumbUrl: string;
        embedUrl: string;
      }> = [];
      const seenIds = new Set<string>();

      const marker = 'var ytInitialData = ';
      const markerIdx = html.indexOf(marker);
      if (markerIdx !== -1) {
        const jsonStart = markerIdx + marker.length;
        const scriptEnd = html.indexOf(';</script>', jsonStart);
        if (scriptEnd !== -1 && scriptEnd - jsonStart < MAX_HTML_BYTES) {
          try {
            const data = JSON.parse(html.slice(jsonStart, scriptEnd)) as unknown;
            const walk = (node: unknown) => {
              if (videos.length >= 12 || !node || typeof node !== 'object') return;
              if (Array.isArray(node)) {
                for (const item of node) walk(item);
                return;
              }
              const obj = node as Record<string, unknown>;
              if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
                const vr = obj.videoRenderer as Record<string, unknown>;
                const id = typeof vr.videoId === 'string' ? vr.videoId : '';
                if (YT_ID_RE.test(id) && !seenIds.has(id)) {
                  seenIds.add(id);
                  const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
                  const title =
                    titleObj?.runs?.map((r) => r.text ?? '').join('') ||
                    titleObj?.simpleText ||
                    'YouTube Video';
                  const ownerObj = vr.ownerText as { runs?: Array<{ text?: string }> } | undefined;
                  const channel = ownerObj?.runs?.[0]?.text || 'YouTube';
                  const viewObj = vr.shortViewCountText as { simpleText?: string; runs?: Array<{ text?: string }> } | undefined;
                  const views =
                    viewObj?.simpleText ||
                    viewObj?.runs?.map((r) => r.text ?? '').join('') ||
                    'YouTube';
                  const lenObj = vr.lengthText as { simpleText?: string } | undefined;
                  const duration = lenObj?.simpleText || 'HD';
                  videos.push({
                    videoId: id,
                    title: title.slice(0, 110),
                    channel: channel.slice(0, 48),
                    views: views.slice(0, 32),
                    duration: duration.slice(0, 16),
                    thumbUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
                    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
                  });
                }
              }
              for (const k of Object.keys(obj)) {
                walk(obj[k]);
              }
            };
            walk(data);
          } catch {
            // Fall through to fallback list if YouTube markup changed
          }
        }
      }

      if (videos.length === 0) {
        res.json({ query, videos: fallbackVideos, fallback: true });
        return;
      }
      res.json({ query, videos, fallback: false });
    } catch {
      res.json({ query, videos: fallbackVideos, fallback: true });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Los Solis server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Los Solis server:', err);
  process.exit(1);
});
