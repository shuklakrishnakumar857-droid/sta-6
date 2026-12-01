export interface WebSearchResultItem {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  source: 'Wikipedia' | 'Hacker News' | 'DuckDuckGo';
}

export interface WebSearchResponse {
  query: string;
  instantAnswer: { heading: string; text: string; url: string } | null;
  results: WebSearchResultItem[];
  fetchedAt: string;
}

export interface ReaderBlock {
  type: 'heading' | 'paragraph' | 'listItem' | 'quote';
  text: string;
}

export interface ReaderLink {
  label: string;
  url: string;
  domain: string;
}

export interface BrowsePageResponse {
  title: string;
  url: string;
  domain: string;
  description: string;
  imageUrl: string | null;
  blocks: ReaderBlock[];
  links: ReaderLink[];
}

export interface LiveCityWeather {
  city: string;
  region: string;
  tempF: number;
  feelsLikeF: number;
  humidity: number;
  windMph: number;
  label: string;
  condition: 'sunny' | 'overcast' | 'rainy';
}

export interface LiveArchiveVideo {
  id: string;
  title: string;
  channel: string;
  views: string;
  duration: string;
  thumbUrl: string;
  streamUrl: string | null;
  pageUrl: string;
}

const COMMON_WEB_TLD_RE =
  /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(?:com|org|net|edu|gov|io|dev|ai|co|uk|de|jp|fr|in|ca|au|info|app|xyz|me|tv|news|wiki|gg|sh|us|eu|nz|kr|br|mx|es|it|nl|se|ch|ru|cn)(\/.*)?$/i;

export function looksLikeWebUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s || /\s/.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return true;
  return COMMON_WEB_TLD_RE.test(s);
}

export async function searchLiveWeb(query: string): Promise<WebSearchResponse> {
  const res = await fetch(`/api/internet/search?q=${encodeURIComponent(query)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Web search failed.');
  return data as WebSearchResponse;
}

export async function browseLiveWebPage(url: string): Promise<BrowsePageResponse> {
  const res = await fetch(`/api/internet/browse?url=${encodeURIComponent(url)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to open page.');
  return data as BrowsePageResponse;
}

export async function fetchLiveCityWeather(city: string): Promise<LiveCityWeather> {
  const res = await fetch(`/api/internet/weather?city=${encodeURIComponent(city)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load city weather.');
  return data as LiveCityWeather;
}

export async function fetchLiveCoordsWeather(
  lat: number,
  lon: number
): Promise<LiveCityWeather> {
  const res = await fetch(
    `/api/internet/weather?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load GPS weather.');
  return data as LiveCityWeather;
}

export async function searchLiveVideos(query: string): Promise<LiveArchiveVideo[]> {
  const res = await fetch(`/api/internet/videos?q=${encodeURIComponent(query)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to search live videos.');
  return (data.videos ?? []) as LiveArchiveVideo[];
}

export interface RealYouTubeItem {
  videoId: string;
  title: string;
  channel: string;
  views: string;
  duration: string;
  thumbUrl: string;
  embedUrl: string;
}

export interface RealGmailItem {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
}

export interface RealGoogleContactItem {
  id: string;
  name: string;
  phone: string;
  email: string;
}

const VALID_YT_ID = /^[a-zA-Z0-9_-]{11}$/;

export function isValidYouTubeId(id: string): boolean {
  return VALID_YT_ID.test(id);
}

export async function searchRealYouTube(
  query: string
): Promise<{ videos: RealYouTubeItem[]; fallback: boolean }> {
  const res = await fetch(`/api/internet/youtube?q=${encodeURIComponent(query)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to search YouTube.');
  const videos = ((data.videos ?? []) as RealYouTubeItem[]).filter((v) =>
    VALID_YT_ID.test(v.videoId)
  );
  return { videos, fallback: Boolean(data.fallback) };
}

export async function fetchMyYouTubeData(accessToken: string): Promise<{
  likedVideos: RealYouTubeItem[];
  subscriptions: Array<{ id: string; title: string; thumbUrl: string }>;
}> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const [likedRes, subRes] = await Promise.all([
    fetch(
      'https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&myRating=like&maxResults=8',
      { headers }
    ),
    fetch(
      'https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=8',
      { headers }
    ),
  ]);

  const likedVideos: RealYouTubeItem[] = [];
  if (likedRes.ok) {
    const lj = (await likedRes.json()) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
      }>;
    };
    for (const item of lj.items ?? []) {
      const vid = item.id ?? '';
      if (!VALID_YT_ID.test(vid)) continue;
      likedVideos.push({
        videoId: vid,
        title: item.snippet?.title || 'Liked Video',
        channel: item.snippet?.channelTitle || 'YouTube',
        views: 'Liked',
        duration: 'HD',
        thumbUrl:
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0`,
      });
    }
  }

  const subscriptions: Array<{ id: string; title: string; thumbUrl: string }> = [];
  if (subRes.ok) {
    const sj = (await subRes.json()) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          thumbnails?: { default?: { url?: string } };
        };
      }>;
    };
    for (const sub of sj.items ?? []) {
      if (sub.snippet?.title) {
        subscriptions.push({
          id: sub.id || sub.snippet.title,
          title: sub.snippet.title,
          thumbUrl: sub.snippet.thumbnails?.default?.url || '',
        });
      }
    }
  }

  if (!likedRes.ok && !subRes.ok) {
    throw new Error('YouTube permission needed or API quota unavailable.');
  }

  return { likedVideos, subscriptions };
}

export async function fetchMyGmailInbox(accessToken: string): Promise<RealGmailItem[]> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const listRes = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=6&q=in:inbox',
    { headers }
  );
  if (!listRes.ok) {
    throw new Error('Gmail read permission needed. Grant Google App Permissions in Phone Link.');
  }
  const listJson = (await listRes.json()) as { messages?: Array<{ id?: string }> };
  const ids = (listJson.messages ?? []).map((m) => m.id).filter(Boolean) as string[];

  const details = await Promise.all(
    ids.slice(0, 6).map(async (id) => {
      const r = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
        { headers }
      );
      if (!r.ok) return null;
      const msg = (await r.json()) as {
        id: string;
        snippet?: string;
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      };
      const hdrs = msg.payload?.headers ?? [];
      const findH = (name: string) =>
        hdrs.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
      return {
        id: msg.id,
        from: findH('From') || 'Unknown Sender',
        subject: findH('Subject') || '(No Subject)',
        snippet: msg.snippet || '',
        date: findH('Date').slice(0, 16),
      };
    })
  );

  return details.filter((d): d is RealGmailItem => Boolean(d));
}

export async function fetchMyGoogleContacts(accessToken: string): Promise<RealGoogleContactItem[]> {
  const res = await fetch(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers,emailAddresses&pageSize=20',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) {
    throw new Error('Google Contacts permission needed.');
  }
  const json = (await res.json()) as {
    connections?: Array<{
      resourceName?: string;
      names?: Array<{ displayName?: string }>;
      phoneNumbers?: Array<{ value?: string }>;
      emailAddresses?: Array<{ value?: string }>;
    }>;
  };
  return (json.connections ?? [])
    .map((p, i) => ({
      id: p.resourceName || `gc_${i}`,
      name: p.names?.[0]?.displayName || p.emailAddresses?.[0]?.value || 'Google Contact',
      phone: p.phoneNumbers?.[0]?.value || '',
      email: p.emailAddresses?.[0]?.value || '',
    }))
    .filter((c) => c.name);
}
