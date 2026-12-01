export type PhoneOsStyle = 'galaxy' | 'ios' | 'pixel' | 'custom';
export type PhoneWallpaperId = 'midnight' | 'ocean' | 'sunset' | 'emerald' | 'amoled' | 'custom';
export type PhoneRemoteCommand = '' | 'snap_photo' | 'ring_phone' | 'open_maps' | 'toggle_mute';

export interface PersonalContact {
  id: string;
  name: string;
  phone: string;
  label: string;
}

export interface PersonalPhoneConfig {
  deviceName: string;
  deviceOs: PhoneOsStyle;
  wallpaperId: PhoneWallpaperId;
  accentColor: string;
  useRealClock: boolean;
  lockScreenEnabled: boolean;
  personalContacts: PersonalContact[];
  hiddenApps: string[];
  customWallpaperDataUrl?: string;
  realGalleryPhotos?: string[];
}

export interface RealDeviceTelemetry {
  batteryPct: number;
  isCharging: boolean;
  batterySupported: boolean;
  networkLabel: string;
  platformLabel: string;
  online: boolean;
}

export interface PhoneLinkSyncDoc {
  uid: string;
  deviceName: string;
  deviceOs: PhoneOsStyle;
  wallpaperId: PhoneWallpaperId;
  accentColor: string;
  batteryPct: number;
  isCharging: boolean;
  networkLabel: string;
  useRealClock: boolean;
  lockScreenEnabled: boolean;
  pairedPlatform: string;
  liveNote: string;
  liveSmsTitle: string;
  liveSmsBody: string;
  remoteCommand: PhoneRemoteCommand;
  remoteCommandNonce: number;
  personalContactsJson: string;
  pinnedAppsJson: string;
}

export type PermissionStatus = 'prompt' | 'granted' | 'denied';

export interface PhonePermissionsState {
  googleApps: PermissionStatus;
  contacts: PermissionStatus;
  media: PermissionStatus;
  location: PermissionStatus;
  clipboard: PermissionStatus;
  camera: PermissionStatus;
}

export interface RealPhoneVideo {
  id: string;
  title: string;
  url: string;
  mimeType: string;
  addedAt: string;
}

export interface RealWhatsAppMessage {
  id: string;
  sender: string;
  fromMe: boolean;
  text: string;
  time: string;
}

export interface RealWhatsAppThread {
  id: string;
  title: string;
  phone?: string;
  messages: RealWhatsAppMessage[];
}

export interface RealInstagramPost {
  id: string;
  handle: string;
  caption: string;
  imageUrl?: string;
  timestamp: string;
}

export interface InstagramSyncProfile {
  handle: string;
  bio: string;
}

export const PHONE_LINK_CONSTRAINTS = {
  DEVICE_NAME_MAX: 48,
  NETWORK_LABEL_MAX: 24,
  PLATFORM_MAX: 48,
  LIVE_NOTE_MAX: 280,
  LIVE_SMS_TITLE_MAX: 80,
  LIVE_SMS_BODY_MAX: 240,
  CONTACTS_JSON_MAX: 2048,
  PINNED_APPS_JSON_MAX: 512,
  MAX_CONTACTS: 8,
  MAX_HIDDEN_APPS: 16,
  MAX_CUSTOM_GALLERY: 8,
} as const;

export const WALLPAPER_PRESETS: Record<
  Exclude<PhoneWallpaperId, 'custom'>,
  { label: string; gradientCss: string; accent: string }
> = {
  midnight: {
    label: 'Midnight Slate',
    gradientCss: 'linear-gradient(165deg, #0b1530 0%, #111528 52%, #090b10 100%)',
    accent: '#38bdf8',
  },
  ocean: {
    label: 'Pacific Deep',
    gradientCss: 'linear-gradient(165deg, #082f49 0%, #0f172a 55%, #042f2e 100%)',
    accent: '#22d3ee',
  },
  sunset: {
    label: 'Leonida Dusk',
    gradientCss: 'linear-gradient(165deg, #4c1d95 0%, #9d174d 48%, #18181b 100%)',
    accent: '#fb7185',
  },
  emerald: {
    label: 'Emerald Night',
    gradientCss: 'linear-gradient(165deg, #064e3b 0%, #0f172a 55%, #052e16 100%)',
    accent: '#34d399',
  },
  amoled: {
    label: 'Pure AMOLED',
    gradientCss: 'linear-gradient(180deg, #050507 0%, #0a0a0f 60%, #000000 100%)',
    accent: '#f59e0b',
  },
};

export const OS_STYLE_META: Record<
  PhoneOsStyle,
  { label: string; osSubtitle: string; badge: string }
> = {
  ios: {
    label: 'iPhone (iOS)',
    osSubtitle: 'iOS 19 · Dynamic Island',
    badge: 'iOS',
  },
  galaxy: {
    label: 'Samsung Galaxy',
    osSubtitle: 'Android 16 · One UI 8.5',
    badge: 'One UI',
  },
  pixel: {
    label: 'Google Pixel',
    osSubtitle: 'Android 16 · Material You',
    badge: 'Pixel',
  },
  custom: {
    label: 'My Personal Phone',
    osSubtitle: 'Personal Synced OS',
    badge: 'Custom',
  },
};

export function detectDevicePlatformLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Device';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'Apple iPhone (iOS)';
  if (/iPad/i.test(ua)) return 'Apple iPad (iPadOS)';
  if (/SM-|Samsung/i.test(ua)) return 'Samsung Galaxy (Android)';
  if (/Pixel/i.test(ua)) return 'Google Pixel (Android)';
  if (/Android/i.test(ua)) return 'Android Smartphone';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac Desktop';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux Workstation';
  return 'Web Browser';
}

export function detectDefaultOsStyle(): PhoneOsStyle {
  if (typeof navigator === 'undefined') return 'galaxy';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad/i.test(ua)) return 'ios';
  if (/Pixel/i.test(ua)) return 'pixel';
  return 'galaxy';
}

export function readRealNetworkLabel(): string {
  if (typeof navigator === 'undefined') return '5G';
  if (!navigator.onLine) return 'Offline';
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; type?: string };
  };
  const connType = nav.connection?.type?.toLowerCase();
  if (connType === 'wifi') return 'Wi-Fi';
  const eff = nav.connection?.effectiveType?.toUpperCase();
  if (eff === '4G') return '5G';
  if (eff === '3G') return '4G';
  if (eff === '2G' || eff === 'SLOW-2G') return '3G';
  return '5G';
}

export async function readRealBatteryTelemetry(): Promise<{
  batteryPct: number;
  isCharging: boolean;
  supported: boolean;
}> {
  if (typeof navigator === 'undefined') {
    return { batteryPct: 92, isCharging: false, supported: false };
  }
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<{
      level: number;
      charging: boolean;
      addEventListener?: (ev: string, fn: () => void) => void;
    }>;
  };
  if (typeof nav.getBattery !== 'function') {
    return { batteryPct: 92, isCharging: false, supported: false };
  }
  try {
    const bat = await nav.getBattery();
    return {
      batteryPct: Math.max(1, Math.min(100, Math.round((bat.level ?? 0.92) * 100))),
      isCharging: Boolean(bat.charging),
      supported: true,
    };
  } catch {
    return { batteryPct: 92, isCharging: false, supported: false };
  }
}

export function triggerDeviceHaptic(ms = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore on desktop / unsupported browsers
  }
}

export function defaultPersonalPhoneConfig(ownerName?: string): PersonalPhoneConfig {
  const cleanName = (ownerName || '').trim();
  const os = detectDefaultOsStyle();
  const baseLabel = cleanName
    ? `${cleanName.split(' ')[0]}'s Phone`
    : os === 'ios'
      ? 'My iPhone'
      : os === 'pixel'
        ? 'My Pixel'
        : 'My Smartphone';
  return {
    deviceName: baseLabel.slice(0, PHONE_LINK_CONSTRAINTS.DEVICE_NAME_MAX),
    deviceOs: os,
    wallpaperId: 'midnight',
    accentColor: '#38bdf8',
    useRealClock: false,
    lockScreenEnabled: false,
    personalContacts: [],
    hiddenApps: [],
    customWallpaperDataUrl: '',
    realGalleryPhotos: [],
  };
}

export function loadLocalPhoneConfig(ownerKey: string, ownerName?: string): PersonalPhoneConfig {
  const fallback = defaultPersonalPhoneConfig(ownerName);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`ls6_personal_phone_${ownerKey}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersonalPhoneConfig>;
    return {
      ...fallback,
      ...parsed,
      deviceName: (parsed.deviceName || fallback.deviceName).slice(
        0,
        PHONE_LINK_CONSTRAINTS.DEVICE_NAME_MAX
      ),
      personalContacts: Array.isArray(parsed.personalContacts)
        ? parsed.personalContacts.slice(0, PHONE_LINK_CONSTRAINTS.MAX_CONTACTS)
        : [],
      hiddenApps: Array.isArray(parsed.hiddenApps)
        ? parsed.hiddenApps.slice(0, PHONE_LINK_CONSTRAINTS.MAX_HIDDEN_APPS)
        : [],
      realGalleryPhotos: Array.isArray(parsed.realGalleryPhotos)
        ? parsed.realGalleryPhotos.slice(0, PHONE_LINK_CONSTRAINTS.MAX_CUSTOM_GALLERY)
        : [],
    };
  } catch {
    return fallback;
  }
}

export function saveLocalPhoneConfig(ownerKey: string, cfg: PersonalPhoneConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`ls6_personal_phone_${ownerKey}`, JSON.stringify(cfg));
  } catch {
    // Handle storage quota safely by dropping large optional gallery photos
    try {
      const slim: PersonalPhoneConfig = {
        ...cfg,
        realGalleryPhotos: (cfg.realGalleryPhotos ?? []).slice(0, 2),
      };
      window.localStorage.setItem(`ls6_personal_phone_${ownerKey}`, JSON.stringify(slim));
    } catch {
      // Ignore if private browsing disables storage
    }
  }
}

export function sanitizeHexColor(raw: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#38bdf8';
}

export function serializePersonalContacts(contacts: PersonalContact[]): string {
  const safe = contacts
    .slice(0, PHONE_LINK_CONSTRAINTS.MAX_CONTACTS)
    .map((c) => ({
      id: String(c.id || '').slice(0, 24),
      name: String(c.name || '').trim().slice(0, 32),
      phone: String(c.phone || '').trim().slice(0, 22),
      label: String(c.label || 'Mobile').trim().slice(0, 16),
    }))
    .filter((c) => c.name.length > 0 && c.phone.length > 0);
  let json = JSON.stringify(safe);
  while (json.length > PHONE_LINK_CONSTRAINTS.CONTACTS_JSON_MAX && safe.length > 0) {
    safe.pop();
    json = JSON.stringify(safe);
  }
  return json.slice(0, PHONE_LINK_CONSTRAINTS.CONTACTS_JSON_MAX);
}

export function parsePersonalContactsJson(json: string): PersonalContact[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr
      .slice(0, PHONE_LINK_CONSTRAINTS.MAX_CONTACTS)
      .map((item, idx) => {
        const obj = (item ?? {}) as Record<string, unknown>;
        return {
          id: String(obj.id || `pc_${idx}`),
          name: String(obj.name || '').trim().slice(0, 32),
          phone: String(obj.phone || '').trim().slice(0, 22),
          label: String(obj.label || 'Mobile').trim().slice(0, 16),
        };
      })
      .filter((c) => c.name.length > 0 && c.phone.length > 0);
  } catch {
    return [];
  }
}

export function serializeHiddenApps(hiddenApps: string[]): string {
  const safe = hiddenApps
    .slice(0, PHONE_LINK_CONSTRAINTS.MAX_HIDDEN_APPS)
    .map((a) => String(a).trim().slice(0, 20))
    .filter(Boolean);
  return JSON.stringify(safe).slice(0, PHONE_LINK_CONSTRAINTS.PINNED_APPS_JSON_MAX);
}

export function parseHiddenAppsJson(json: string): string[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, PHONE_LINK_CONSTRAINTS.MAX_HIDDEN_APPS).map((x) => String(x));
  } catch {
    return [];
  }
}

export function parseVCardContacts(vcfText: string): PersonalContact[] {
  const cards = vcfText.split(/END:VCARD/i);
  const out: PersonalContact[] = [];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const fnMatch = card.match(/^FN[^:]*:(.+)$/im);
    const telMatch = card.match(/^TEL[^:]*:(.+)$/im);
    if (fnMatch && telMatch) {
      const name = fnMatch[1].trim().slice(0, 32);
      const phone = telMatch[1].trim().slice(0, 22);
      if (name && phone) {
        out.push({
          id: `vcf_${Date.now()}_${i}`,
          name,
          phone,
          label: 'Mobile',
        });
      }
    }
    if (out.length >= PHONE_LINK_CONSTRAINTS.MAX_CONTACTS) break;
  }
  return out;
}

export async function resizeImageFileToDataUrl(
  file: File,
  maxDim = 720,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function buildSafePhoneLinkPayload(
  uid: string,
  partial: Partial<PhoneLinkSyncDoc>
): Omit<PhoneLinkSyncDoc, 'uid'> & { uid: string } {
  const validOs: PhoneOsStyle[] = ['galaxy', 'ios', 'pixel', 'custom'];
  const validWp: PhoneWallpaperId[] = ['midnight', 'ocean', 'sunset', 'emerald', 'amoled', 'custom'];
  const validCmd: PhoneRemoteCommand[] = ['', 'snap_photo', 'ring_phone', 'open_maps', 'toggle_mute'];

  const os = validOs.includes(partial.deviceOs as PhoneOsStyle)
    ? (partial.deviceOs as PhoneOsStyle)
    : 'galaxy';
  const wp = validWp.includes(partial.wallpaperId as PhoneWallpaperId)
    ? (partial.wallpaperId as PhoneWallpaperId)
    : 'midnight';
  const cmd = validCmd.includes(partial.remoteCommand as PhoneRemoteCommand)
    ? (partial.remoteCommand as PhoneRemoteCommand)
    : '';

  return {
    uid,
    deviceName:
      (partial.deviceName || 'My Smartphone').trim().slice(0, PHONE_LINK_CONSTRAINTS.DEVICE_NAME_MAX) ||
      'My Smartphone',
    deviceOs: os,
    wallpaperId: wp,
    accentColor: sanitizeHexColor(partial.accentColor || '#38bdf8'),
    batteryPct: Math.max(0, Math.min(100, Math.round(partial.batteryPct ?? 92))),
    isCharging: Boolean(partial.isCharging),
    networkLabel:
      (partial.networkLabel || '5G').trim().slice(0, PHONE_LINK_CONSTRAINTS.NETWORK_LABEL_MAX) || '5G',
    useRealClock: Boolean(partial.useRealClock),
    lockScreenEnabled: Boolean(partial.lockScreenEnabled),
    pairedPlatform:
      (partial.pairedPlatform || detectDevicePlatformLabel())
        .trim()
        .slice(0, PHONE_LINK_CONSTRAINTS.PLATFORM_MAX) || 'Web Device',
    liveNote: (partial.liveNote || '').slice(0, PHONE_LINK_CONSTRAINTS.LIVE_NOTE_MAX),
    liveSmsTitle: (partial.liveSmsTitle || '').slice(0, PHONE_LINK_CONSTRAINTS.LIVE_SMS_TITLE_MAX),
    liveSmsBody: (partial.liveSmsBody || '').slice(0, PHONE_LINK_CONSTRAINTS.LIVE_SMS_BODY_MAX),
    remoteCommand: cmd,
    remoteCommandNonce: Math.max(0, Math.min(100000000, Math.floor(partial.remoteCommandNonce ?? 0))),
    personalContactsJson: (partial.personalContactsJson || '[]').slice(
      0,
      PHONE_LINK_CONSTRAINTS.CONTACTS_JSON_MAX
    ),
    pinnedAppsJson: (partial.pinnedAppsJson || '[]').slice(
      0,
      PHONE_LINK_CONSTRAINTS.PINNED_APPS_JSON_MAX
    ),
  };
}

export function defaultPermissionsState(): PhonePermissionsState {
  return {
    googleApps: 'prompt',
    contacts: 'prompt',
    media: 'prompt',
    location: 'prompt',
    clipboard: 'prompt',
    camera: 'prompt',
  };
}

export function sanitizeDialDigits(raw: string): string {
  return String(raw || '').replace(/[^0-9+*#]/g, '').slice(0, 22);
}

export function buildWhatsAppExternalUrl(rawPhone: string): string | null {
  const digits = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}

export function parseWhatsAppChatExport(
  rawText: string,
  fileName: string,
  ownerNames: string[] = []
): RealWhatsAppThread | null {
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return null;

  const ownerLower = new Set(
    ownerNames.map((n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const messages: RealWhatsAppMessage[] = [];
  const participants = new Set<string>();

  // Android format: 12/05/2025, 14:22 - Name: Message
  // iOS format: [12/05/2025, 14:22:05] Name: Message
  const lineRe =
    /^(?:\[)?(\d{1,4}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APap][Mm])?)(?:\]\s*|\s*-\s*)([^:]{1,42}):\s*(.+)$/;

  for (let i = 0; i < lines.length && messages.length < 40; i++) {
    const line = lines[i].trim();
    const m = line.match(lineRe);
    if (m) {
      const time = m[2].trim().slice(0, 11);
      const sender = m[3].trim().slice(0, 36);
      const text = m[4].trim().slice(0, 320);
      if (sender && text) {
        participants.add(sender);
        const fromMe =
          ownerLower.has(sender.toLowerCase()) || sender.toLowerCase() === 'you';
        messages.push({
          id: `wa_imp_${Date.now()}_${i}`,
          sender,
          fromMe,
          text,
          time,
        });
      }
    } else if (messages.length > 0 && !/^\d{1,4}[\/.-]\d{1,2}/.test(line)) {
      const prev = messages[messages.length - 1];
      prev.text = `${prev.text}\n${line}`.slice(0, 360);
    }
  }

  if (messages.length === 0) return null;
  const cleanedName = fileName
    .replace(/\.txt$/i, '')
    .replace(/WhatsApp Chat with /i, '')
    .trim();
  const title =
    cleanedName ||
    Array.from(participants).find((p) => !ownerLower.has(p.toLowerCase())) ||
    'Imported WhatsApp Chat';

  return {
    id: `wa_thread_${Date.now()}`,
    title: title.slice(0, 40),
    messages: messages.slice(-25),
  };
}

export function parseInstagramExportJson(
  rawJson: string,
  fallbackHandle: string
): RealInstagramPost[] {
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    const rawItems: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object'
        ? ((parsed as Record<string, unknown>).ig_media as unknown[]) ||
          ((parsed as Record<string, unknown>).posts as unknown[]) ||
          ((parsed as Record<string, unknown>).media as unknown[]) ||
          []
        : [];

    const cleanHandle = fallbackHandle.replace(/^@+/, '').trim() || 'my.instagram';
    const posts: RealInstagramPost[] = [];
    for (let i = 0; i < rawItems.length && posts.length < 16; i++) {
      const entry = rawItems[i] as Record<string, unknown> | undefined;
      if (!entry || typeof entry !== 'object') continue;
      // Instagram download-your-data sometimes wraps each post in { media: [...] }
      const nestedMedia = Array.isArray(entry.media)
        ? (entry.media[0] as Record<string, unknown> | undefined)
        : undefined;
      const caption = String(
        entry.title || entry.caption || nestedMedia?.title || nestedMedia?.caption || ''
      )
        .trim()
        .slice(0, 220);
      const uri = String(entry.uri || nestedMedia?.uri || '').trim();
      const imageUrl = /^data:image\/|^https?:\/\//i.test(uri) ? uri : undefined;
      const tsNum = Number(entry.creation_timestamp || nestedMedia?.creation_timestamp || 0);
      const timestamp = tsNum
        ? new Date(tsNum * 1000).toLocaleDateString()
        : String(entry.timestamp || 'Synced').slice(0, 24);

      if (caption || imageUrl) {
        posts.push({
          id: `ig_imp_${Date.now()}_${i}`,
          handle: cleanHandle,
          caption: caption || 'Imported Instagram post',
          imageUrl,
          timestamp,
        });
      }
    }
    return posts;
  } catch {
    return [];
  }
}

