import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  Bell,
  Briefcase,
  Calculator as CalcIcon,
  Camera,
  Check,
  ChevronLeft,
  Circle,
  Clock as ClockIcon,
  Cloud,
  CloudRain,
  Compass,
  Delete,
  Fingerprint,
  Flashlight,
  Globe,
  HardDrive,
  ImagePlus,
  Link2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Mic,
  Navigation,
  NotebookPen,
  PenTool,
  Phone,
  PhoneCall,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Signal,
  Smartphone,
  Square,
  Sun,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Video,
  Volume2,
  VolumeX,
  Wallet,
  Wifi,
  X,
} from 'lucide-react';
import {
  MAP_LOCATIONS,
  RADIO_STATIONS,
  RAILWAY_STATIONS,
  SHOPS,
  SHOWROOM_VEHICLE_KINDS,
  VEHICLE_SPECS,
} from '../game/constants';
import { distanceKm } from '../game/cityMath';
import type {
  HudDensityMode,
  HudSnapshot,
  MapLocationDef,
  ShopDef,
  VehicleKind,
  WeatherCondition,
} from '../game/types';
import { usePhoneLink } from '../contexts/PhoneLinkContext';
import {
  OS_STYLE_META,
  resizeImageFileToDataUrl,
  triggerDeviceHaptic,
  WALLPAPER_PRESETS,
} from '../game/phonePersonalization';
import {
  GmailIcon,
  GoogleChromeIcon,
  GoogleGIcon,
  GoogleMapsIcon,
  GooglePhotosIcon,
  GooglePlayIcon,
  InstagramIcon,
  WhatsAppIcon,
  YouTubeIcon,
  YTMusicIcon,
} from './phone/GoogleIcons';
import { PhoneLinkApp } from './phone/PhoneLinkApp';
import { InstagramApp, WhatsAppApp, YouTubeApp } from './phone/SocialMediaApps';
import {
  browseLiveWebPage,
  fetchLiveCityWeather,
  fetchLiveCoordsWeather,
  fetchMyGmailInbox,
  fetchMyGoogleContacts,
  looksLikeWebUrl,
  searchLiveWeb,
  type BrowsePageResponse,
  type LiveCityWeather,
  type RealGmailItem,
  type WebSearchResponse,
} from './phone/realInternet';

type PhoneApp =
  | 'home'
  | 'texts'
  | 'contacts'
  | 'settings'
  | 'phonelink'
  | 'jobs'
  | 'challenges'
  | 'camera'
  | 'eyefind'
  | 'radio'
  | 'garage'
  | 'maps'
  | 'playstore'
  | 'gmail'
  | 'weather'
  | 'notes'
  | 'calculator'
  | 'clock'
  | 'whatsapp'
  | 'youtube'
  | 'instagram';

type EyefindTab = 'search' | 'legendary' | 'mazebank' | 'social';
type ContactsTab = 'contacts' | 'keypad';
type MapsFilter = 'all' | 'districts' | 'shops';
type SnapFilterId = 'natural' | 'sunset' | 'warm' | 'noir' | 'vivid';

const SNAP_FILTERS: Record<SnapFilterId, { label: string; css: string }> = {
  natural: { label: 'Natural', css: 'none' },
  sunset: { label: 'Leonida', css: 'sepia(0.18) saturate(1.45) hue-rotate(-10deg) contrast(1.06)' },
  warm: { label: 'Vinewood', css: 'sepia(0.28) saturate(1.25) brightness(1.04)' },
  noir: { label: 'Vice Noir', css: 'grayscale(1) contrast(1.28)' },
  vivid: { label: 'Vivid', css: 'saturate(1.6) contrast(1.08)' },
};

const SOCIAL_POSTS = [
  {
    id: 'post_pier',
    handle: '@delperro_sunset',
    location: 'Del Perro Pier & Vespucci',
    caption: 'Pacific Ferris wheel spinning golden hour over Vespucci boardwalk.',
    imageUrl: MAP_LOCATIONS[2].imageUrl,
    baseLikes: 1420,
  },
  {
    id: 'post_vinewood',
    handle: '@lucia_leonida',
    location: 'Vinewood Hills Overlook',
    caption: 'Morning haze clearing over Downtown towers. Tailgater S tuned and parked.',
    imageUrl: MAP_LOCATIONS[0].imageUrl,
    baseLikes: 2890,
  },
  {
    id: 'post_chiliad',
    handle: '@chiliad_4x4',
    location: 'Mount Chiliad Wilderness',
    caption: 'Sandking XL made it up the north ridge before sunrise.',
    imageUrl: MAP_LOCATIONS[7].imageUrl,
    baseLikes: 980,
  },
  {
    id: 'post_sandy',
    handle: '@alamo_airstrip',
    location: 'Sandy Shores & Alamo Sea',
    caption: 'Low-pass bush plane run across the Alamo Sea.',
    imageUrl: MAP_LOCATIONS[5].imageUrl,
    baseLikes: 1145,
  },
];

const APP_LABELS: Record<PhoneApp, string> = {
  home: 'One UI Home',
  texts: 'Google Messages',
  contacts: 'Phone & Contacts',
  settings: 'Settings',
  phonelink: 'Phone Link',
  jobs: 'Contracts',
  challenges: 'Daily Challenges',
  camera: 'Camera & Photos',
  eyefind: 'Google Chrome',
  radio: 'YT Music · FM',
  garage: 'Samsung Wallet',
  maps: 'Google Maps',
  playstore: 'Google Play',
  gmail: 'Gmail',
  weather: 'Google Weather',
  notes: 'Samsung Notes (S Pen)',
  calculator: 'Calculator',
  clock: 'Clock & Timer',
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
  instagram: 'Instagram',
};

const WEATHER_INFO: Record<
  WeatherCondition,
  { label: string; tempF: number; windMph: number; humidity: number; summary: string }
> = {
  sunny: {
    label: 'Clear & Sunny',
    tempF: 78,
    windMph: 7,
    humidity: 42,
    summary: 'High UV index across Vespucci Beach and Downtown.',
  },
  overcast: {
    label: 'Cloudy Overcast',
    tempF: 69,
    windMph: 14,
    humidity: 68,
    summary: 'Marine layer rolling inland from Pacific Palisades.',
  },
  rainy: {
    label: 'Heavy Rain',
    tempF: 63,
    windMph: 22,
    humidity: 91,
    summary: 'Slick asphalt across Los Solis highways. Drive carefully.',
  },
};

interface SavedPhoto {
  src: string;
  filterCss: string;
  filterLabel: string;
}

interface SNote {
  id: string;
  title: string;
  body: string;
  updated: string;
}

interface SmartphoneWidgetProps {
  hud: HudSnapshot;
  photos: string[];
  onClose: () => void;
  onOpenWorldMap: () => void;
  onSwitchProtagonist: () => void;
  onCallMechanic: (kind?: VehicleKind) => { ok: boolean; message: string };
  onBuyVehicle: (kind: VehicleKind) => { ok: boolean; message: string };
  onBribePolice: () => { ok: boolean; message: string };
  onCall911: (service: 'police' | 'ems' | 'fire') => { ok: boolean; message: string };
  onCallMorsMutual: () => { ok: boolean; message: string };
  onCallCab: (loc?: MapLocationDef) => { ok: boolean; message: string };
  onSelectRadio: (idx: number) => void;
  onSetWaypoint: (loc: MapLocationDef) => void;
  onClearWaypoint?: () => void;
  onCapturePhoto: () => void;
  onToggleCameraMode: () => void;
  onToggleMute: () => void;
  onSetHudDensity: (mode: HudDensityMode) => void;
  onSetWeather: (weather: WeatherCondition) => void;
  onSetWeatherAuto: (auto: boolean) => void;
  onMarkSmsRead: () => void;
  onPlayTone: (kind: 'tap' | 'ring' | 'confirm' | 'alert') => void;
  onRefreshChallenges?: () => void;
  onOpenAuth?: () => void;
}

function stopGameHotkeys(e: React.KeyboardEvent) {
  if (e.key !== 'Escape') {
    e.stopPropagation();
  }
}

export const SmartphoneWidget: React.FC<SmartphoneWidgetProps> = ({
  hud,
  photos,
  onClose,
  onOpenWorldMap,
  onSwitchProtagonist,
  onCallMechanic,
  onBuyVehicle,
  onBribePolice,
  onCall911,
  onCallMorsMutual,
  onCallCab,
  onSelectRadio,
  onSetWaypoint,
  onClearWaypoint,
  onCapturePhoto,
  onToggleCameraMode,
  onToggleMute,
  onSetHudDensity,
  onSetWeather,
  onSetWeatherAuto,
  onMarkSmsRead,
  onPlayTone,
  onRefreshChallenges,
  onOpenAuth,
}) => {
  const {
    config: phoneConfig,
    telemetry: phoneTelemetry,
    isLinked: isPhoneLinked,
    liveNote,
    liveSms,
    googleAccessToken,
    updatePhoneConfig,
    addPersonalContact,
    removePersonalContact,
    importContactsFromDevice,
    importVCardFile,
    addRealGalleryPhoto,
    removeRealGalleryPhoto,
    grantGoogleAppPermissions,
    syncRealGpsLocation,
    pasteClipboardToNote,
  } = usePhoneLink();

  const [app, setApp] = useState<PhoneApp>('home');
  const [navHistory, setNavHistory] = useState<PhoneApp[]>([]);
  const [recentApps, setRecentApps] = useState<PhoneApp[]>(['maps', 'eyefind', 'contacts', 'camera']);
  const [recentsOpen, setRecentsOpen] = useState(false);
  const [shadeOpen, setShadeOpen] = useState(false);
  const [locked, setLocked] = useState<boolean>(() => phoneConfig.lockScreenEnabled);

  // Real-world local clock & date ticker
  const [realNow, setRealNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setRealNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Real camera stream for taking actual photos on smartphone/laptop webcam
  const [realCamActive, setRealCamActive] = useState(false);
  const [realCamError, setRealCamError] = useState<string | null>(null);
  const realVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const realStreamRef = React.useRef<MediaStream | null>(null);

  // Personal contact quick-add state
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [contactFeedback, setContactFeedback] = useState<string | null>(null);

  // Hardware & Quick Settings state
  const [wifiOn, setWifiOn] = useState(true);
  const [mobileDataOn, setMobileDataOn] = useState(true);
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [brightness, setBrightness] = useState(96);
  const [sPenActive, setSPenActive] = useState(false);
  const batteryLevel = phoneTelemetry.batteryPct;

  useEffect(() => {
    return () => {
      if (realStreamRef.current) {
        realStreamRef.current.getTracks().forEach((tr) => tr.stop());
        realStreamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (app !== 'camera' && realStreamRef.current) {
      realStreamRef.current.getTracks().forEach((tr) => tr.stop());
      realStreamRef.current = null;
      setRealCamActive(false);
    }
  }, [app]);

  // Google Search / Chrome state
  const [googleQuery, setGoogleQuery] = useState('');
  const [eyefindTab, setEyefindTab] = useState<EyefindTab>('legendary');
  const [liveQueryInput, setLiveQueryInput] = useState('https://en.wikipedia.org/wiki/Los_Angeles');
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [livePage, setLivePage] = useState<BrowsePageResponse | null>(null);
  const [liveSearchRes, setLiveSearchRes] = useState<WebSearchResponse | null>(null);
  const [chromeHistory, setChromeHistory] = useState<string[]>([]);
  const [chromeHistIdx, setChromeHistIdx] = useState(-1);

  // Google Weather Real World state
  const [weatherMode, setWeatherMode] = useState<'los_solis' | 'real_world'>('los_solis');
  const [realCityInput, setRealCityInput] = useState('Los Angeles');
  const [realWeather, setRealWeather] = useState<LiveCityWeather | null>(null);
  const [realWeatherLoading, setRealWeatherLoading] = useState(false);
  const [realWeatherError, setRealWeatherError] = useState<string | null>(null);

  // Google Maps state
  const [mapsFilter, setMapsFilter] = useState<MapsFilter>('all');

  // Play Store state
  const [playQuery, setPlayQuery] = useState('');

  // Camera & Photos state
  const [snapFilter, setSnapFilter] = useState<SnapFilterId>('natural');
  const [photoMeta, setPhotoMeta] = useState<SavedPhoto[]>([]);

  // Messages / Gmail state
  const [sentReplies, setSentReplies] = useState<Record<string, string>>({});
  const [archivedMailIds, setArchivedMailIds] = useState<Record<string, boolean>>({});
  const [realGmailInbox, setRealGmailInbox] = useState<RealGmailItem[]>([]);
  const [realGmailLoading, setRealGmailLoading] = useState(false);
  const [realGmailError, setRealGmailError] = useState<string | null>(null);
  const [notesClipboardMsg, setNotesClipboardMsg] = useState<string | null>(null);

  // Phone Dialer & Contacts state
  const [contactsTab, setContactsTab] = useState<ContactsTab>('contacts');
  const [dialDigits, setDialDigits] = useState('');
  const [selectedMechanicCar, setSelectedMechanicCar] = useState<VehicleKind>(
    hud.ownedVehicles[0] ?? 'tailgater'
  );
  const [selectedCabDestId, setSelectedCabDestId] = useState<string>(MAP_LOCATIONS[1].id);
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  // Samsung Notes (S Pen) state
  const [notes, setNotes] = useState<SNote[]>([
    {
      id: 'n_heist',
      title: 'Los Solis Targets',
      body: '1. Refuel at RON Petrol (Downtown East)\n2. Check Burger Shot & Gentry Manor\n3. Tailgater S getaway parked near Maze Bank',
      updated: hud.timeFormatted,
    },
    {
      id: 'n_codes',
      title: 'Quick Dial Numbers',
      body: '911 - LSPD / EMS / Fire\n*611 - Johnny Mechanic\n555-0100 - Lester (Clear Heat)\n555-0122 - Downtown Cab',
      updated: 'Saved',
    },
  ]);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');

  // Android Calculator state
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [calcPrev, setCalcPrev] = useState<number | null>(null);
  const [calcOp, setCalcOp] = useState<'+' | '-' | '×' | '÷' | null>(null);
  const [calcWaitingNext, setCalcWaitingNext] = useState(false);

  // Android Clock / Stopwatch state
  const [swRunning, setSwRunning] = useState(false);
  const [swMs, setSwMs] = useState(0);
  const [swLaps, setSwLaps] = useState<number[]>([]);

  useEffect(() => {
    if (!swRunning) return;
    const id = window.setInterval(() => {
      setSwMs((prev) => prev + 100);
    }, 100);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const unreadCount = hud.smsMessages.filter((m) => m.unread).length + (liveSms ? 1 : 0);
  const weatherMeta = WEATHER_INFO[hud.weather];
  const displayClock = phoneConfig.useRealClock
    ? realNow.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : hud.timeFormatted;
  const displayDate = realNow.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const wallpaperStyle: React.CSSProperties =
    phoneConfig.wallpaperId === 'custom' && phoneConfig.customWallpaperDataUrl
      ? {
          backgroundImage: `linear-gradient(180deg, rgba(9,11,16,0.34), rgba(9,11,16,0.72)), url(${phoneConfig.customWallpaperDataUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : {
          background:
            WALLPAPER_PRESETS[
              phoneConfig.wallpaperId === 'custom' ? 'midnight' : phoneConfig.wallpaperId
            ].gradientCss,
        };
  const isIosStyle = phoneConfig.deviceOs === 'ios';
  const isAppHidden = (id: PhoneApp) => phoneConfig.hiddenApps.includes(id);

  const openApp = (next: PhoneApp) => {
    triggerDeviceHaptic(8);
    onPlayTone('tap');
    setFeedback(null);
    setShadeOpen(false);
    setRecentsOpen(false);
    if (next === 'texts' || next === 'gmail') {
      onMarkSmsRead();
    }
    if (next !== app) {
      setNavHistory((prev) => [...prev.slice(-8), app]);
    }
    if (next !== 'home') {
      setRecentApps((prev) => [next, ...prev.filter((a) => a !== next)].slice(0, 6));
    }
    setApp(next);
  };

  const openLiveUrlOrSearch = async (raw: string, pushHistory = true) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (!wifiOn && !mobileDataOn) {
      onPlayTone('alert');
      setLiveError('Offline: enable Wi-Fi or 5G Mobile Data in Quick Settings.');
      return;
    }

    setEyefindTab('search');
    setLiveLoading(true);
    setLiveError(null);

    const isUrl = looksLikeWebUrl(trimmed);
    const target = isUrl
      ? /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`
      : `search:${trimmed}`;

    try {
      if (isUrl) {
        const page = await browseLiveWebPage(target);
        setLivePage(page);
        setLiveSearchRes(null);
        setLiveUrl(page.url);
        setLiveQueryInput(page.url);
      } else {
        const res = await searchLiveWeb(trimmed);
        setLiveSearchRes(res);
        setLivePage(null);
        setLiveUrl(target);
        setLiveQueryInput(trimmed);
      }
      if (pushHistory) {
        const nextHist = [...chromeHistory.slice(0, chromeHistIdx + 1), target];
        setChromeHistory(nextHist);
        setChromeHistIdx(nextHist.length - 1);
      }
      onPlayTone('confirm');
    } catch (err) {
      onPlayTone('alert');
      setLiveError(err instanceof Error ? err.message : 'Unable to reach the live web.');
    } finally {
      setLiveLoading(false);
    }
  };

  const chromeGoBack = () => {
    if (chromeHistIdx <= 0) return;
    const nextIdx = chromeHistIdx - 1;
    const entry = chromeHistory[nextIdx];
    setChromeHistIdx(nextIdx);
    const q = entry.startsWith('search:') ? entry.slice(7) : entry;
    void openLiveUrlOrSearch(q, false);
  };

  const chromeGoForward = () => {
    if (chromeHistIdx >= chromeHistory.length - 1) return;
    const nextIdx = chromeHistIdx + 1;
    const entry = chromeHistory[nextIdx];
    setChromeHistIdx(nextIdx);
    const q = entry.startsWith('search:') ? entry.slice(7) : entry;
    void openLiveUrlOrSearch(q, false);
  };

  const loadRealCityWeather = async (city: string) => {
    const clean = city.trim();
    if (!clean) return;
    if (!wifiOn && !mobileDataOn) {
      onPlayTone('alert');
      setRealWeatherError('Offline: enable Wi-Fi or 5G Mobile Data in Quick Settings.');
      return;
    }
    setRealWeatherLoading(true);
    setRealWeatherError(null);
    try {
      const data = await fetchLiveCityWeather(clean);
      setRealWeather(data);
      setRealCityInput(data.city);
      onPlayTone('confirm');
    } catch (err) {
      onPlayTone('alert');
      setRealWeatherError(err instanceof Error ? err.message : 'Failed to fetch live weather.');
    } finally {
      setRealWeatherLoading(false);
    }
  };

  const handleBack = () => {
    onPlayTone('tap');
    if (shadeOpen) {
      setShadeOpen(false);
      return;
    }
    if (recentsOpen) {
      setRecentsOpen(false);
      return;
    }
    if (googleQuery && app === 'home') {
      setGoogleQuery('');
      return;
    }
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavHistory((h) => h.slice(0, -1));
      setFeedback(null);
      setApp(prev);
      return;
    }
    if (app !== 'home') {
      setApp('home');
    } else {
      onClose();
    }
  };

  const runAction = (fn: () => { ok: boolean; message: string }) => {
    const res = fn();
    onPlayTone(res.ok ? 'confirm' : 'alert');
    setFeedback(res.message);
  };

  const handleCapture = () => {
    onPlayTone('confirm');
    const chosen = SNAP_FILTERS[snapFilter];
    onCapturePhoto();
    setPhotoMeta((prev) =>
      [{ src: '', filterCss: chosen.css, filterLabel: chosen.label }, ...prev].slice(0, 6)
    );
  };

  const routeShopWaypoint = (shop: ShopDef) => {
    onPlayTone('confirm');
    onSetWaypoint({
      id: shop.id,
      name: shop.name,
      district: shop.tagline,
      subtitle: shop.tagline,
      category: 'urban',
      x: shop.x,
      z: shop.z,
      imageUrl: MAP_LOCATIONS[1].imageUrl,
      accentColor: shop.accentColor,
      radarCode: shop.radarCode,
    });
  };

  const searchResults = useMemo(() => {
    const q = googleQuery.trim().toLowerCase();
    if (!q) return null;
    const locations = MAP_LOCATIONS.filter(
      (l) => l.name.toLowerCase().includes(q) || l.district.toLowerCase().includes(q)
    ).slice(0, 3);
    const shops = SHOPS.filter(
      (s) => s.name.toLowerCase().includes(q) || s.kind.toLowerCase().includes(q)
    ).slice(0, 3);
    const stations = RAILWAY_STATIONS.filter(
      (st) => st.name.toLowerCase().includes(q) || st.lineName.toLowerCase().includes(q)
    ).slice(0, 2);
    const vehicles = SHOWROOM_VEHICLE_KINDS.filter((k) =>
      VEHICLE_SPECS[k].name.toLowerCase().includes(q)
    ).slice(0, 3);
    const apps = (Object.keys(APP_LABELS) as PhoneApp[])
      .filter((k) => k !== 'home' && APP_LABELS[k].toLowerCase().includes(q))
      .slice(0, 3);
    return { locations, shops, stations, vehicles, apps };
  }, [googleQuery]);

  const handleDialSubmit = () => {
    const clean = dialDigits.replace(/[^0-9*#]/g, '');
    if (!clean) return;
    if (clean === '911') {
      runAction(() => onCall911('ems'));
    } else if (clean === '*611' || clean === '5550142') {
      runAction(() => onCallMechanic(selectedMechanicCar));
    } else if (clean === '5550100') {
      runAction(onBribePolice);
    } else if (clean === '5550199') {
      runAction(onCallMorsMutual);
    } else if (clean === '5550122') {
      const dest = MAP_LOCATIONS.find((l) => l.id === selectedCabDestId);
      runAction(() => onCallCab(dest));
    } else {
      onPlayTone('ring');
      setFeedback(`Dialing ${dialDigits}... Try 911, *611 (Mechanic), or 555-0100 (Lester).`);
    }
  };

  const handleCalcPress = (key: string) => {
    onPlayTone('tap');
    if (key === 'C') {
      setCalcDisplay('0');
      setCalcPrev(null);
      setCalcOp(null);
      setCalcWaitingNext(false);
      return;
    }
    if (key === '±') {
      setCalcDisplay((v) => (v.startsWith('-') ? v.slice(1) : v === '0' ? '0' : `-${v}`));
      return;
    }
    if (key === '%') {
      const n = parseFloat(calcDisplay);
      if (!Number.isNaN(n)) setCalcDisplay(String(Number((n / 100).toFixed(6))));
      return;
    }
    if (key === '+' || key === '-' || key === '×' || key === '÷') {
      const cur = parseFloat(calcDisplay);
      if (calcPrev !== null && calcOp && !calcWaitingNext) {
        const computed =
          calcOp === '+'
            ? calcPrev + cur
            : calcOp === '-'
              ? calcPrev - cur
              : calcOp === '×'
                ? calcPrev * cur
                : cur === 0
                  ? 0
                  : calcPrev / cur;
        const formatted = String(Number(computed.toFixed(6)));
        setCalcDisplay(formatted);
        setCalcPrev(computed);
      } else {
        setCalcPrev(cur);
      }
      setCalcOp(key);
      setCalcWaitingNext(true);
      return;
    }
    if (key === '=') {
      if (calcPrev === null || !calcOp) return;
      const cur = parseFloat(calcDisplay);
      const computed =
        calcOp === '+'
          ? calcPrev + cur
          : calcOp === '-'
            ? calcPrev - cur
            : calcOp === '×'
              ? calcPrev * cur
              : cur === 0
                ? 0
                : calcPrev / cur;
      setCalcDisplay(String(Number(computed.toFixed(6))));
      setCalcPrev(null);
      setCalcOp(null);
      setCalcWaitingNext(true);
      return;
    }
    if (key === '.') {
      if (calcWaitingNext) {
        setCalcDisplay('0.');
        setCalcWaitingNext(false);
      } else if (!calcDisplay.includes('.')) {
        setCalcDisplay(`${calcDisplay}.`);
      }
      return;
    }
    if (calcWaitingNext || calcDisplay === '0') {
      setCalcDisplay(key);
      setCalcWaitingNext(false);
    } else if (calcDisplay.length < 12) {
      setCalcDisplay(`${calcDisplay}${key}`);
    }
  };

  const cycleNextWeather = () => {
    const order: WeatherCondition[] = ['sunny', 'overcast', 'rainy'];
    const idx = order.indexOf(hud.weather);
    onPlayTone('confirm');
    onSetWeather(order[(idx + 1) % order.length]);
  };

  const renderWeatherGlyph = (w: WeatherCondition, size = 'w-4 h-4') => {
    if (w === 'sunny') return <Sun className={`${size} text-amber-300`} />;
    if (w === 'overcast') return <Cloud className={`${size} text-slate-300`} />;
    return <CloudRain className={`${size} text-sky-300`} />;
  };

  const formatStopwatch = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  };

  return (
    <aside
      className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-20 sm:right-5 z-30 sm:z-20 mx-auto w-[min(340px,calc(100vw-1.5rem))] sm:w-[322px] h-[min(560px,calc(100dvh-5rem))] sm:h-[556px] sm:max-h-[calc(100vh-6.75rem)] flex items-stretch pointer-events-auto select-none"
      aria-label={phoneConfig.deviceName}
      data-testid="smartphone-widget"
    >
      {/* Personalized Smartphone Chassis (iOS Dynamic Island / Galaxy S26 Ultra / Pixel / Custom) */}
      <div
        className={`relative flex-1 flex flex-col border-[3px] border-zinc-600 ring-1 ring-zinc-950 bg-zinc-950 shadow-2xl overflow-hidden ${
          isIosStyle ? 'rounded-[30px]' : 'rounded-[20px]'
        }`}
      >
        {/* Screen Brightness + Flashlight Simulation */}
        <div
          className="flex-1 min-h-0 flex flex-col relative overflow-hidden"
          style={{ filter: `brightness(${brightness}%)` }}
        >
          {flashlightOn && (
            <div
              className="pointer-events-none absolute inset-0 z-30 border-4 border-amber-100/70"
              aria-hidden="true"
            />
          )}

          {/* Top Status Bar + Dynamic Island (iOS) or Punch-Hole Selfie Camera (Android) */}
          <div className="relative px-3 pt-1.5 pb-1 bg-zinc-950/95 border-b border-zinc-800/80 flex items-center justify-between text-[10px] font-mono-hud text-zinc-100 shrink-0">
            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                setShadeOpen((prev) => !prev);
                setRecentsOpen(false);
              }}
              className="flex items-center gap-1.5 text-left cursor-pointer hover:text-sky-300"
              aria-label="Toggle Quick Settings Shade"
              title="Tap for Quick Settings & Notifications"
            >
              <span className="tabular-nums font-bold">{displayClock}</span>
              {unreadCount > 0 && (
                <MessageSquare className="w-2.5 h-2.5 text-emerald-400" aria-hidden="true" />
              )}
              {renderWeatherGlyph(hud.weather, 'w-2.5 h-2.5')}
            </button>

            {isIosStyle ? (
              <div
                className="w-16 h-3.5 rounded-full bg-black ring-1 ring-zinc-700/90 flex items-center justify-end px-1.5 gap-1"
                aria-hidden="true"
              >
                {isPhoneLinked && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-950" />
              </div>
            ) : (
              <div
                className="w-2.5 h-2.5 rounded-full bg-black ring-1 ring-zinc-700/90 flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="w-1 h-1 rounded-full bg-indigo-950" />
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {wifiOn && <Wifi className="w-2.5 h-2.5 text-zinc-200" aria-hidden="true" />}
              {mobileDataOn && (
                <span className="text-emerald-400 font-bold text-[9px]">
                  {phoneTelemetry.networkLabel}
                </span>
              )}
              <Signal className="w-2.5 h-2.5 text-zinc-200" aria-hidden="true" />
              <span className="flex items-center gap-0.5 text-[9px] text-zinc-200 tabular-nums">
                <BatteryCharging
                  className={`w-2.5 h-2.5 ${phoneTelemetry.isCharging ? 'text-amber-300' : 'text-emerald-400'}`}
                  aria-hidden="true"
                />
                {batteryLevel}%
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Put away smartphone [T]"
                title={`Lock & Put Away ${phoneConfig.deviceName} (T)`}
                className="w-4 h-4 flex items-center justify-center rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 cursor-pointer leading-none ml-0.5"
              >
                ×
              </button>
            </div>
          </div>

          {/* Realistic Smartphone Lock Screen Overlay */}
          {locked && (
            <div
              data-testid="phone-lock-screen"
              className="absolute inset-x-0 top-7 bottom-0 z-40 flex flex-col justify-between p-5 text-white"
              style={wallpaperStyle}
            >
              <div className="text-center space-y-1 pt-4">
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/45 border border-white/15 text-[10px] font-semibold text-zinc-200">
                  <Lock className="w-3 h-3 text-sky-300" />
                  <span>{phoneConfig.deviceName}</span>
                  {isPhoneLinked && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 ml-0.5" />
                  )}
                </div>
                <div className="text-4xl font-extrabold tracking-tight tabular-nums pt-2 drop-shadow">
                  {displayClock}
                </div>
                <div className="text-xs text-zinc-200/90 font-medium">{displayDate}</div>
              </div>

              <div className="space-y-1.5">
                {liveSms && (
                  <div className="p-2.5 rounded-2xl bg-black/55 backdrop-blur-md border border-white/15 text-left">
                    <div className="text-[10px] font-bold text-emerald-300">
                      Real Phone · {liveSms.title}
                    </div>
                    <div className="text-[11px] text-zinc-100 truncate">{liveSms.body}</div>
                  </div>
                )}
                {unreadCount > 0 && (
                  <div className="p-2.5 rounded-2xl bg-black/55 backdrop-blur-md border border-white/15 text-left">
                    <div className="text-[10px] font-bold text-sky-300">
                      {unreadCount} New Notification{unreadCount > 1 ? 's' : ''}
                    </div>
                    <div className="text-[10px] text-zinc-200 truncate">
                      {hud.smsMessages[0]?.title || 'Tap to unlock and view messages'}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setFlashlightOn((v) => !v);
                  }}
                  aria-label="Lock Screen Torch"
                  className={`w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer ${
                    flashlightOn
                      ? 'bg-amber-400 text-zinc-950 border-amber-200'
                      : 'bg-black/50 text-white border-white/20'
                  }`}
                >
                  <Flashlight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-testid="phone-unlock-btn"
                  onClick={() => {
                    triggerDeviceHaptic(14);
                    onPlayTone('confirm');
                    setLocked(false);
                  }}
                  className="flex-1 py-2.5 px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Fingerprint className="w-4 h-4 text-sky-300" />
                  {isIosStyle ? 'Face ID · Unlock' : 'Tap to Unlock'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocked(false);
                    openApp('camera');
                  }}
                  aria-label="Lock Screen Camera"
                  className="w-10 h-10 rounded-full bg-black/50 text-white border border-white/20 flex items-center justify-center cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Pull-Down Android Quick Settings & Notifications Shade */}
          {shadeOpen && (
            <div
              data-phone-shade="true"
              className="absolute inset-x-0 top-7 bottom-9 z-30 bg-zinc-950 border-b border-zinc-700 flex flex-col overflow-y-auto p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between text-[10px] text-zinc-300">
                <span className="font-bold text-zinc-100">
                  One UI 8.5 · {hud.timeFormatted} · Los Solis
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openApp('settings')}
                    className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                    aria-label="Open Android Settings"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShadeOpen(false)}
                    className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                    aria-label="Close Quick Settings"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 2x4 Samsung Quick Toggles */}
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setWifiOn((v) => !v);
                  }}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                    wifiOn
                      ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-semibold">Wi-Fi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setMobileDataOn((v) => !v);
                  }}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                    mobileDataOn
                      ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                  }`}
                >
                  <Signal className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-semibold">5G Data</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                    !hud.muted
                      ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                  }`}
                >
                  {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span className="text-[9px] font-semibold">{hud.muted ? 'Muted' : 'Sound'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setFlashlightOn((v) => !v);
                  }}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                    flashlightOn
                      ? 'bg-amber-500/30 border-amber-300 text-amber-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                  }`}
                >
                  <Flashlight className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-semibold">Torch</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    onToggleCameraMode();
                  }}
                  className="p-2 rounded-xl border bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-rose-400" />
                  <span className="text-[9px] font-semibold">
                    {hud.cameraMode === 'first_person' ? '1P View' : '3P View'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={cycleNextWeather}
                  className="p-2 rounded-xl border bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 flex flex-col items-center gap-1 cursor-pointer"
                >
                  {renderWeatherGlyph(hud.weather, 'w-3.5 h-3.5')}
                  <span className="text-[9px] font-semibold capitalize">{hud.weather}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    onSetHudDensity(hud.hudDensityMode === 'minimal_gta' ? 'tactical' : 'minimal_gta');
                  }}
                  className="p-2 rounded-xl border bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 flex flex-col items-center gap-1 cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5 text-amber-300" />
                  <span className="text-[9px] font-semibold">
                    {hud.hudDensityMode === 'minimal_gta' ? 'Min HUD' : 'Tac HUD'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSPenActive(true);
                    openApp('notes');
                  }}
                  className="p-2 rounded-xl border bg-indigo-600/30 border-indigo-400 text-indigo-200 hover:bg-indigo-600/40 flex flex-col items-center gap-1 cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-semibold">S Pen</span>
                </button>
              </div>

              {/* Brightness Slider */}
              <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center gap-2">
                <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <input
                  type="range"
                  min={50}
                  max={105}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  aria-label="Display Brightness"
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <span className="text-[10px] font-mono-hud text-zinc-300 w-7 text-right tabular-nums">
                  {brightness}%
                </span>
              </div>

              {/* Notifications List */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold text-zinc-400 flex items-center gap-1">
                  <Bell className="w-3 h-3" /> Notifications
                </div>
                {hud.stars > 0 && (
                  <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[10px] text-rose-200">
                    <span className="font-bold">LSPD Alert:</span> {hud.stars}★ Wanted Level active
                  </div>
                )}
                {hud.waypointName && (
                  <button
                    type="button"
                    onClick={() => openApp('maps')}
                    className="w-full text-left p-2 rounded-xl bg-sky-950/50 border border-sky-500/40 text-[10px] text-sky-200 cursor-pointer"
                  >
                    <span className="font-bold">Google Maps:</span> Routing to {hud.waypointName}
                  </button>
                )}
                {hud.smsMessages.slice(0, 2).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openApp('texts')}
                    className="w-full text-left p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 cursor-pointer"
                  >
                    <div className="flex justify-between text-[10px]">
                      <span className="font-bold text-emerald-300">{m.sender}</span>
                      <span className="text-zinc-400 font-mono-hud">{m.time}</span>
                    </div>
                    <div className="text-[10px] text-zinc-300 truncate">{m.title}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Android App Switcher (Recents) */}
          {recentsOpen && (
            <div
              data-phone-recents="true"
              className="absolute inset-x-0 top-7 bottom-9 z-30 bg-zinc-950 flex flex-col p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-100">Recent Apps</span>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setRecentApps([]);
                    setRecentsOpen(false);
                    setApp('home');
                  }}
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold text-zinc-200 cursor-pointer"
                >
                  Close all
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-2">
                {recentApps.length === 0 ? (
                  <div className="text-center text-[11px] text-zinc-400 py-10">
                    No recently used apps
                  </div>
                ) : (
                  recentApps.map((rApp) => (
                    <div
                      key={rApp}
                      className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => openApp(rApp)}
                        className="flex-1 text-left cursor-pointer"
                      >
                        <div className="text-xs font-bold text-zinc-100">{APP_LABELS[rApp]}</div>
                        <div className="text-[10px] text-zinc-400">Tap to resume</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecentApps((prev) => prev.filter((a) => a !== rApp))}
                        aria-label={`Dismiss ${APP_LABELS[rApp]}`}
                        className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Active Screen Body (Personalized Wallpaper + App Screens) */}
          <div
            className="flex-1 min-h-0 flex flex-col overflow-y-auto"
            style={app === 'home' ? wallpaperStyle : { background: '#090b10' }}
          >
            {app === 'home' && (
              <div className="p-3 flex flex-col h-full justify-between gap-2">
                {/* At-a-Glance Personal Phone & Status Widget */}
                <button
                  type="button"
                  onClick={() => openApp('phonelink')}
                  className="w-full p-2.5 rounded-2xl bg-zinc-900/85 backdrop-blur-md border border-zinc-700/70 text-left hover:border-sky-400/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-sky-300 truncate flex items-center gap-1.5">
                      <span>{phoneConfig.deviceName}</span>
                      {isPhoneLinked && (
                        <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[8px]">
                          SYNCED
                        </span>
                      )}
                    </span>
                    <span className="font-mono-hud text-emerald-400 font-bold tabular-nums shrink-0">
                      ${hud.cash.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-100 truncate">
                        {hud.currentLocationName}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {hud.stars > 0
                          ? `${hud.stars}★ Wanted`
                          : `${OS_STYLE_META[phoneConfig.deviceOs].badge} · ${weatherMeta.label}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 pl-2">
                      {renderWeatherGlyph(hud.weather, 'w-4 h-4')}
                      <span className="text-sm font-bold text-zinc-100 tabular-nums">
                        {weatherMeta.tempF}°
                      </span>
                    </div>
                  </div>
                </button>

                {/* Interactive Google Search Bar */}
                <div className="relative">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const q = googleQuery.trim();
                      setEyefindTab('search');
                      openApp('eyefind');
                      if (q) {
                        void openLiveUrlOrSearch(q);
                      }
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-zinc-900 border border-zinc-700 focus-within:border-sky-400"
                  >
                    <GoogleGIcon className="w-4 h-4 shrink-0" />
                    <input
                      type="text"
                      value={googleQuery}
                      onChange={(e) => setGoogleQuery(e.target.value)}
                      onKeyDown={stopGameHotkeys}
                      placeholder="Search Google, maps, cars..."
                      aria-label="Google Search"
                      data-google-search="true"
                      className="flex-1 min-w-0 bg-transparent text-[11px] text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                    />
                    {googleQuery ? (
                      <button
                        type="button"
                        onClick={() => setGoogleQuery('')}
                        aria-label="Clear Google Search"
                        className="p-0.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onPlayTone('tap');
                            setGoogleQuery('RON Petrol');
                          }}
                          title="Quick Voice Search Sample"
                          aria-label="Voice Search"
                          className="p-0.5 text-sky-400 hover:text-sky-300 cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openApp('camera')}
                          title="Google Lens / Camera"
                          aria-label="Google Lens Camera"
                          className="p-0.5 text-amber-300 hover:text-amber-200 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </form>

                  {/* Live Google Instant Dropdown */}
                  {searchResults && (
                    <div className="absolute left-0 right-0 top-9 z-20 rounded-2xl bg-zinc-900 border border-zinc-700 shadow-xl p-2 space-y-1.5 max-h-56 overflow-y-auto">
                      {searchResults.apps.map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => {
                            setGoogleQuery('');
                            openApp(a);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 flex items-center justify-between text-[11px] text-zinc-100 cursor-pointer"
                        >
                          <span>Open {APP_LABELS[a]}</span>
                          <span className="text-[9px] text-sky-400 font-bold">APP</span>
                        </button>
                      ))}
                      {searchResults.shops.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setGoogleQuery('');
                            routeShopWaypoint(s);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 flex items-center justify-between text-[11px] text-zinc-100 cursor-pointer"
                        >
                          <span className="truncate">{s.name}</span>
                          <span className="text-[9px] text-emerald-400 font-bold shrink-0">GPS</span>
                        </button>
                      ))}
                      {searchResults.locations.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            setGoogleQuery('');
                            onSetWaypoint(l);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 flex items-center justify-between text-[11px] text-zinc-100 cursor-pointer"
                        >
                          <span className="truncate">{l.name}</span>
                          <span className="text-[9px] text-amber-400 font-bold shrink-0">ROUTE</span>
                        </button>
                      ))}
                      {searchResults.vehicles.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            setEyefindTab('legendary');
                            openApp('eyefind');
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 flex items-center justify-between text-[11px] text-zinc-100 cursor-pointer"
                        >
                          <span className="truncate">{VEHICLE_SPECS[k].name}</span>
                          <span className="text-[9px] text-rose-400 font-bold shrink-0">
                            ${(VEHICLE_SPECS[k].price ?? 1200).toLocaleString()}
                          </span>
                        </button>
                      ))}
                      {searchResults.stations.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setGoogleQuery('');
                            onSetWaypoint({
                              id: st.id,
                              name: st.name,
                              district: st.lineName,
                              subtitle: st.subtitle,
                              category: 'urban',
                              x: st.x,
                              z: st.z,
                              imageUrl: MAP_LOCATIONS[1].imageUrl,
                              accentColor: st.accentColor,
                              radarCode: st.radarCode,
                            });
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 flex items-center justify-between text-[11px] text-zinc-100 cursor-pointer"
                        >
                          <span className="truncate">{st.name}</span>
                          <span className="text-[9px] text-cyan-400 font-bold shrink-0">RAIL</span>
                        </button>
                      ))}
                      {searchResults.apps.length === 0 &&
                        searchResults.shops.length === 0 &&
                        searchResults.stations.length === 0 &&
                        searchResults.locations.length === 0 &&
                        searchResults.vehicles.length === 0 && (
                          <div className="text-[10px] text-zinc-400 px-2 py-1">
                            Press Enter to search Google Chrome for “{googleQuery}”.
                          </div>
                        )}
                    </div>
                  )}
                </div>

                {/* One UI + Google + Social App Grid (4x4) */}
                <div className="grid grid-cols-4 gap-x-1.5 gap-y-1.5">
                  <button
                    type="button"
                    data-phone-app="whatsapp"
                    onClick={() => openApp('whatsapp')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-[#111b21] border border-emerald-500/40 flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <WhatsAppIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      WhatsApp
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="youtube"
                    onClick={() => openApp('youtube')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-white flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <YouTubeIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      YouTube
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="instagram"
                    onClick={() => openApp('instagram')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-zinc-900 border border-pink-500/40 flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <InstagramIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Instagram
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="eyefind"
                    onClick={() => openApp('eyefind')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-white flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <GoogleChromeIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Chrome
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="maps"
                    onClick={() => openApp('maps')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-white flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <GoogleMapsIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Maps
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="playstore"
                    onClick={() => openApp('playstore')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-white flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <GooglePlayIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Play Store
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="camera"
                    onClick={() => openApp('camera')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-white flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <GooglePhotosIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Photos
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="gmail"
                    onClick={() => openApp('gmail')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-white flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <GmailIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Gmail
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="radio"
                    onClick={() => openApp('radio')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-zinc-900 border border-zinc-700 flex items-center justify-center shadow group-hover:scale-105 transition-transform">
                      <YTMusicIcon className="w-6 h-6" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      YT Music
                    </span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="weather"
                    onClick={() => openApp('weather')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                      {renderWeatherGlyph(hud.weather, 'w-5 h-5')}
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Weather
                    </span>
                  </button>

                  {!isAppHidden('notes') && (
                    <button
                      type="button"
                      data-phone-app="notes"
                      onClick={() => openApp('notes')}
                      className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    >
                      <span className="w-9 h-9 rounded-[12px] bg-gradient-to-br from-orange-500 to-rose-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                        <NotebookPen className="w-4 h-4" />
                      </span>
                      <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                        Notes
                      </span>
                    </button>
                  )}

                  {!isAppHidden('calculator') && (
                    <button
                      type="button"
                      data-phone-app="calculator"
                      onClick={() => openApp('calculator')}
                      className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    >
                      <span className="w-9 h-9 rounded-[12px] bg-emerald-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                        <CalcIcon className="w-4 h-4" />
                      </span>
                      <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                        Calc
                      </span>
                    </button>
                  )}

                  {!isAppHidden('clock') && (
                    <button
                      type="button"
                      data-phone-app="clock"
                      onClick={() => openApp('clock')}
                      className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    >
                      <span className="w-9 h-9 rounded-[12px] bg-indigo-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                        <ClockIcon className="w-4 h-4" />
                      </span>
                      <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                        Clock
                      </span>
                    </button>
                  )}

                  {!isAppHidden('jobs') && (
                    <button
                      type="button"
                      data-phone-app="jobs"
                      onClick={() => openApp('jobs')}
                      className="flex flex-col items-center gap-0.5 cursor-pointer group"
                    >
                      <span className="w-9 h-9 rounded-[12px] bg-amber-500 flex items-center justify-center text-zinc-950 shadow group-hover:scale-105 transition-transform">
                        <Briefcase className="w-4 h-4" />
                      </span>
                      <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                        Jobs
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-phone-app="phonelink"
                    onClick={() => openApp('phonelink')}
                    className="relative flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                      <Link2 className="w-4 h-4" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Phone Link
                    </span>
                    {isPhoneLinked && (
                      <span className="absolute -top-0.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-zinc-950" />
                    )}
                  </button>

                  <button
                    type="button"
                    data-phone-app="settings"
                    onClick={() => openApp('settings')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-9 h-9 rounded-[12px] bg-zinc-700 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                      <Settings className="w-4 h-4" />
                    </span>
                    <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                      Settings
                    </span>
                  </button>

                  {!isAppHidden('challenges') && (
                    <button
                      type="button"
                      data-phone-app="challenges"
                      onClick={() => openApp('challenges')}
                      className="relative flex flex-col items-center gap-0.5 cursor-pointer group"
                    >
                      <span className="w-9 h-9 rounded-[12px] bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-zinc-950 shadow group-hover:scale-105 transition-transform">
                        <Trophy className="w-4 h-4" />
                      </span>
                      <span className="text-[9px] text-zinc-100 font-medium truncate w-full text-center">
                        Challenges
                      </span>
                      <span className="text-[8px] font-mono-hud text-amber-300 tabular-nums leading-none">
                        {hud.dailyChallenges.filter((c) => c.completed).length}/{hud.dailyChallenges.length}
                      </span>
                    </button>
                  )}
                </div>

                {/* Pinned Samsung One UI Bottom Dock (4 Staple Apps) */}
                <div className="pt-1.5 border-t border-zinc-800/80 grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    data-phone-app="contacts"
                    onClick={() => openApp('contacts')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-10 h-10 rounded-[14px] bg-emerald-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                      <Phone className="w-5 h-5" />
                    </span>
                    <span className="text-[9px] text-zinc-200 font-medium">Phone</span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="texts"
                    onClick={() => openApp('texts')}
                    className="relative flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-10 h-10 rounded-[14px] bg-sky-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                      <MessageSquare className="w-5 h-5" />
                    </span>
                    <span className="text-[9px] text-zinc-200 font-medium">Messages</span>
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 right-2 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    data-phone-app="map"
                    onClick={() => {
                      onPlayTone('tap');
                      onOpenWorldMap();
                    }}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-10 h-10 rounded-[14px] bg-teal-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                      <Compass className="w-5 h-5" />
                    </span>
                    <span className="text-[9px] text-zinc-200 font-medium">100km²</span>
                  </button>

                  <button
                    type="button"
                    data-phone-app="garage"
                    onClick={() => openApp('garage')}
                    className="flex flex-col items-center gap-0.5 cursor-pointer group"
                  >
                    <span className="w-10 h-10 rounded-[14px] bg-indigo-600 flex items-center justify-center text-white shadow group-hover:scale-105 transition-transform">
                      <Wallet className="w-5 h-5" />
                    </span>
                    <span className="text-[9px] text-zinc-200 font-medium">Wallet</span>
                  </button>
                </div>
              </div>
            )}

            {/* MESSAGES */}
            {app === 'texts' && (
              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-sky-300">
                    Messages ({hud.smsMessages.length + (liveSms ? 1 : 0)})
                  </h3>
                  <span className="text-[10px] text-zinc-400">RCS Encrypted</span>
                </div>
                {liveSms && (
                  <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-emerald-300">My Real Phone</span>
                      <span className="font-mono-hud text-emerald-400 text-[9px]">LIVE SYNC</span>
                    </div>
                    <div className="text-[11px] font-semibold text-white">{liveSms.title}</div>
                    {liveSms.body && (
                      <p className="text-[10px] text-zinc-200 leading-relaxed">{liveSms.body}</p>
                    )}
                  </div>
                )}
                {hud.smsMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-zinc-100">{msg.sender}</span>
                      <span className="font-mono-hud text-zinc-400 tabular-nums">{msg.time}</span>
                    </div>
                    <div className="text-[11px] font-semibold text-amber-400">{msg.title}</div>
                    <p className="text-[10px] text-zinc-300 leading-relaxed">{msg.body}</p>
                    {sentReplies[msg.id] ? (
                      <div className="ml-6 p-1.5 rounded-lg bg-sky-600/30 border border-sky-500/40 text-[10px] text-sky-100 text-right">
                        You: {sentReplies[msg.id]}
                      </div>
                    ) : (
                      <div className="flex gap-1.5 pt-1">
                        {['On my way', 'Copy that'].map((reply) => (
                          <button
                            key={reply}
                            type="button"
                            onClick={() => {
                              onPlayTone('confirm');
                              setSentReplies((prev) => ({ ...prev, [msg.id]: reply }));
                            }}
                            className="px-2 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-[9px] text-zinc-200 cursor-pointer"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* GMAIL INBOX */}
            {app === 'gmail' && (
              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GmailIcon className="w-4 h-4" />
                    <h3 className="text-xs font-bold text-zinc-100">Gmail · {hud.protagonistName}</h3>
                  </div>
                  {googleAccessToken && (
                    <button
                      type="button"
                      onClick={async () => {
                        setRealGmailLoading(true);
                        setRealGmailError(null);
                        try {
                          const msgs = await fetchMyGmailInbox(googleAccessToken);
                          setRealGmailInbox(msgs);
                          onPlayTone('confirm');
                        } catch (err) {
                          setRealGmailError(
                            err instanceof Error ? err.message : 'Unable to load Gmail.'
                          );
                          onPlayTone('alert');
                        } finally {
                          setRealGmailLoading(false);
                        }
                      }}
                      className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[9px] font-bold cursor-pointer"
                    >
                      {realGmailLoading ? '...' : 'Sync Gmail'}
                    </button>
                  )}
                </div>

                {!googleAccessToken ? (
                  <div className="p-2.5 rounded-xl bg-zinc-900 border border-sky-500/40 space-y-1.5">
                    <p className="text-[10px] text-zinc-300 leading-snug">
                      Grant Gmail read permission to view your real inbox inside your game phone.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await grantGoogleAppPermissions();
                        onPlayTone(res.ok ? 'confirm' : 'alert');
                      }}
                      className="w-full py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[10px] font-bold cursor-pointer"
                    >
                      Connect Real Gmail (With Permission)
                    </button>
                  </div>
                ) : (
                  <>
                    {realGmailError && (
                      <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[10px] text-rose-200">
                        {realGmailError}
                      </div>
                    )}
                    {realGmailInbox.length === 0 && !realGmailLoading && (
                      <button
                        type="button"
                        onClick={async () => {
                          setRealGmailLoading(true);
                          setRealGmailError(null);
                          try {
                            const msgs = await fetchMyGmailInbox(googleAccessToken);
                            setRealGmailInbox(msgs);
                            onPlayTone('confirm');
                          } catch (err) {
                            setRealGmailError(
                              err instanceof Error ? err.message : 'Unable to load Gmail.'
                            );
                          } finally {
                            setRealGmailLoading(false);
                          }
                        }}
                        className="w-full py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-sky-500/40 text-sky-300 text-[10px] font-bold cursor-pointer"
                      >
                        Load My Real Gmail Inbox
                      </button>
                    )}
                    {realGmailInbox.map((mail) => (
                      <div
                        key={mail.id}
                        className="p-2.5 rounded-xl bg-zinc-900 border border-emerald-500/35 space-y-1"
                      >
                        <div className="flex items-center justify-between text-[10px] gap-2">
                          <span className="font-bold text-emerald-300 truncate">{mail.from}</span>
                          <span className="text-zinc-400 font-mono-hud shrink-0">{mail.date}</span>
                        </div>
                        <div className="text-[11px] font-bold text-white truncate">{mail.subject}</div>
                        <p className="text-[10px] text-zinc-300 line-clamp-2">{mail.snippet}</p>
                      </div>
                    ))}
                  </>
                )}

                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-rose-400">Maze Bank e-Statement</span>
                    <span className="text-zinc-400 font-mono-hud">{hud.timeFormatted}</span>
                  </div>
                  <div className="text-[11px] font-bold text-zinc-100">
                    Available Balance: ${hud.cash.toLocaleString()}
                  </div>
                  <p className="text-[10px] text-zinc-300">
                    Total Earned ${hud.stats.cashEarned.toLocaleString()} across {hud.ownedVehicles.length}{' '}
                    registered vehicles.
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-amber-400">Contract Dispatch</span>
                    <span className="text-zinc-400">Active</span>
                  </div>
                  <div className="text-[11px] font-bold text-zinc-100">{hud.missionTitle}</div>
                  <p className="text-[10px] text-zinc-300">{hud.missionObjective}</p>
                </div>
                {hud.smsMessages
                  .filter((m) => !archivedMailIds[m.id])
                  .map((m) => (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-sky-300">{m.sender}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onPlayTone('tap');
                            setArchivedMailIds((prev) => ({ ...prev, [m.id]: true }));
                          }}
                          className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
                          aria-label="Archive email"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[11px] font-semibold text-zinc-100">{m.title}</div>
                      <p className="text-[10px] text-zinc-400">{m.body}</p>
                    </div>
                  ))}
              </div>
            )}

            {/* PHONE DIALER & GOOGLE CONTACTS */}
            {app === 'contacts' && (
              <div className="p-3 space-y-2">
                <div className="grid grid-cols-2 gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setContactsTab('contacts')}
                    className={`py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      contactsTab === 'contacts'
                        ? 'bg-emerald-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Contacts
                  </button>
                  <button
                    type="button"
                    onClick={() => setContactsTab('keypad')}
                    className={`py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      contactsTab === 'keypad'
                        ? 'bg-emerald-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    T9 Keypad
                  </button>
                </div>

                {contactsTab === 'keypad' ? (
                  <div className="space-y-2 pt-1">
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
                      <span className="text-lg font-mono-hud font-bold text-zinc-100 tracking-wider min-h-[28px]">
                        {dialDigits || 'Enter number'}
                      </span>
                      {dialDigits && (
                        <button
                          type="button"
                          onClick={() => setDialDigits((d) => d.slice(0, -1))}
                          aria-label="Backspace digit"
                          className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                        >
                          <Delete className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((digit) => (
                        <button
                          key={digit}
                          type="button"
                          onClick={() => {
                            onPlayTone('tap');
                            setDialDigits((d) => (d.length < 12 ? `${d}${digit}` : d));
                          }}
                          className="py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm font-bold text-zinc-100 cursor-pointer"
                        >
                          {digit}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={handleDialSubmit}
                        className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PhoneCall className="w-3.5 h-3.5" /> In-Game Call
                      </button>
                      <a
                        href={dialDigits ? `tel:${dialDigits.replace(/[^0-9+*#]/g, '')}` : undefined}
                        onClick={(e) => {
                          if (!dialDigits) e.preventDefault();
                        }}
                        className={`py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                          dialDigits
                            ? 'bg-sky-600/25 hover:bg-sky-600/40 border-sky-400/50 text-sky-200 cursor-pointer'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-500 pointer-events-none'
                        }`}
                      >
                        <Phone className="w-3.5 h-3.5" /> Real Dial
                      </a>
                    </div>
                    <div className="text-[9px] text-zinc-400 text-center">
                      Speed dials: 911 (EMS) · *611 (Mechanic) · 555-0100 (Lester)
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* My Real Personal Contacts */}
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-sky-500/40 space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1">
                          <UserPlus className="w-3.5 h-3.5" /> My Phone Contacts (
                          {phoneConfig.personalContacts.length})
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              let tok = googleAccessToken;
                              if (!tok) {
                                const res = await grantGoogleAppPermissions();
                                if (!res.ok) {
                                  onPlayTone('alert');
                                  setContactFeedback(res.message);
                                  return;
                                }
                              }
                              if (!tok) {
                                setContactFeedback('Permission granted — tap Google Sync once more.');
                                return;
                              }
                              try {
                                const list = await fetchMyGoogleContacts(tok);
                                let added = 0;
                                for (const gc of list.slice(0, 6)) {
                                  if (gc.phone) {
                                    await addPersonalContact({
                                      name: gc.name,
                                      phone: gc.phone,
                                      label: 'Google',
                                    });
                                    added++;
                                  }
                                }
                                onPlayTone('confirm');
                                setContactFeedback(
                                  added > 0
                                    ? `Synced ${added} Google Contacts!`
                                    : 'No phone numbers found in Google Contacts.'
                                );
                              } catch (err) {
                                onPlayTone('alert');
                                setContactFeedback(
                                  err instanceof Error ? err.message : 'Google Contacts sync failed.'
                                );
                              }
                            }}
                            className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] font-bold cursor-pointer"
                          >
                            Google
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await importContactsFromDevice();
                              onPlayTone(res.ok ? 'confirm' : 'alert');
                              setContactFeedback(res.message);
                            }}
                            className="px-1.5 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[9px] font-bold cursor-pointer"
                          >
                            Phonebook
                          </button>
                          <label className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[9px] font-bold flex items-center gap-0.5 cursor-pointer">
                            <Upload className="w-2.5 h-2.5" /> .vcf
                            <input
                              type="file"
                              accept=".vcf,text/vcard"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                const res = await importVCardFile(f);
                                onPlayTone(res.ok ? 'confirm' : 'alert');
                                setContactFeedback(res.message);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      <div className="flex gap-1">
                        <input
                          type="text"
                          maxLength={32}
                          value={newContactName}
                          onChange={(e) => setNewContactName(e.target.value)}
                          onKeyDown={stopGameHotkeys}
                          placeholder="Name"
                          aria-label="Personal contact name"
                          className="w-1/2 px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-[10px] text-zinc-100"
                        />
                        <input
                          type="tel"
                          maxLength={22}
                          value={newContactPhone}
                          onChange={(e) => setNewContactPhone(e.target.value)}
                          onKeyDown={stopGameHotkeys}
                          placeholder="Phone #"
                          aria-label="Personal contact number"
                          className="w-1/2 px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-[10px] text-zinc-100"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!newContactName.trim() || !newContactPhone.trim()) return;
                            onPlayTone('confirm');
                            await addPersonalContact({
                              name: newContactName,
                              phone: newContactPhone,
                              label: 'Personal',
                            });
                            setNewContactName('');
                            setNewContactPhone('');
                            setContactFeedback('Contact added!');
                          }}
                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shrink-0"
                          aria-label="Add personal contact"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {contactFeedback && (
                        <div className="text-[10px] text-emerald-300">{contactFeedback}</div>
                      )}

                      {phoneConfig.personalContacts.map((c) => (
                        <div
                          key={c.id}
                          className="p-2 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-white truncate">{c.name}</div>
                            <div className="text-[9px] text-zinc-400 font-mono-hud truncate">
                              {c.phone}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <a
                              href={`tel:${c.phone.replace(/[^0-9+*#]/g, '')}`}
                              className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] font-bold"
                            >
                              Call
                            </a>
                            <a
                              href={`sms:${c.phone.replace(/[^0-9+*#]/g, '')}`}
                              className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[9px] font-bold"
                            >
                              SMS
                            </a>
                            <button
                              type="button"
                              onClick={() => void removePersonalContact(c.id)}
                              className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                              aria-label={`Remove ${c.name}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      data-phone-partner="true"
                      onClick={() => {
                        onPlayTone('confirm');
                        onSwitchProtagonist();
                        setFeedback(
                          hud.activeProtagonist === 'jason'
                            ? 'Switched to Lucia Caminos.'
                            : 'Switched to Jason Duval.'
                        );
                      }}
                      className="w-full p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-rose-500/40 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-rose-300">
                          {hud.activeProtagonist === 'jason' ? 'Switch to Lucia' : 'Switch to Jason'}
                        </span>
                        <span className="text-[10px] font-mono-hud text-zinc-300">[C]</span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        Swap active GTA VI protagonist instantly
                      </p>
                    </button>

                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-100">Johnny (Mechanic)</span>
                        <span className="text-[10px] font-mono-hud text-emerald-400">FREE</span>
                      </div>
                      <select
                        value={selectedMechanicCar}
                        onChange={(e) => setSelectedMechanicCar(e.target.value as VehicleKind)}
                        className="w-full px-2 py-1 text-[11px] bg-zinc-950 border border-zinc-700 text-zinc-200 rounded-lg"
                        aria-label="Select vehicle for mechanic delivery"
                      >
                        {hud.ownedVehicles.map((k) => (
                          <option key={k} value={k}>
                            {VEHICLE_SPECS[k].name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        data-phone-mechanic="true"
                        onClick={() => runAction(() => onCallMechanic(selectedMechanicCar))}
                        className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Deliver Selected Vehicle
                      </button>
                    </div>

                    <button
                      type="button"
                      data-phone-bribe="true"
                      onClick={() => runAction(onBribePolice)}
                      className="w-full p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-100">Lester Crest</span>
                        <span className="text-[10px] font-mono-hud text-amber-400">$500</span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Remove active police wanted level</p>
                    </button>

                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                      <div className="text-xs font-bold text-zinc-100">911 Emergency Dispatch</div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => runAction(() => onCall911('police'))}
                          className="py-1 text-[10px] font-bold bg-blue-950 hover:bg-blue-900 text-sky-300 border border-sky-700/50 rounded-lg cursor-pointer"
                        >
                          Police
                        </button>
                        <button
                          type="button"
                          data-phone-medic="true"
                          onClick={() => runAction(() => onCall911('ems'))}
                          className="py-1 text-[10px] font-bold bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/50 rounded-lg cursor-pointer"
                        >
                          EMS $250
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction(() => onCall911('fire'))}
                          className="py-1 text-[10px] font-bold bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-700/50 rounded-lg cursor-pointer"
                        >
                          Fire
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => runAction(onCallMorsMutual)}
                      className="w-full p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-100">Mors Mutual Insurance</span>
                        <span className="text-[10px] font-mono-hud text-sky-400">$0 CLAIM</span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        Replace & repair damaged insured rides
                      </p>
                    </button>

                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-100">Downtown Cab Co.</span>
                        <span className="text-[10px] font-mono-hud text-amber-400">$75</span>
                      </div>
                      <select
                        value={selectedCabDestId}
                        onChange={(e) => setSelectedCabDestId(e.target.value)}
                        className="w-full px-2 py-1 text-[11px] bg-zinc-950 border border-zinc-700 text-zinc-200 rounded-lg"
                        aria-label="Select Cab Destination"
                      >
                        {MAP_LOCATIONS.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const dest = MAP_LOCATIONS.find((l) => l.id === selectedCabDestId);
                          runAction(() => onCallCab(dest));
                        }}
                        className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[11px] font-bold cursor-pointer"
                      >
                        Book Cab Ride ($75)
                      </button>
                    </div>
                  </div>
                )}

                {feedback && (
                  <div className="p-2 rounded-xl bg-zinc-900 border border-amber-500/40 text-[11px] text-amber-300">
                    {feedback}
                  </div>
                )}
              </div>
            )}

            {/* GOOGLE MAPS */}
            {app === 'maps' && (
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <GoogleMapsIcon className="w-4 h-4" />
                    <h3 className="text-xs font-bold text-zinc-100">Google Maps · Los Solis</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onPlayTone('tap');
                      onOpenWorldMap();
                    }}
                    className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold cursor-pointer"
                  >
                    100km² [G]
                  </button>
                </div>

                {/* Live Mini Radar Card */}
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-zinc-300 truncate">
                      Now: <strong className="text-zinc-100">{hud.currentLocationName}</strong>
                    </span>
                    {hud.waypointName && onClearWaypoint && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlayTone('tap');
                          onClearWaypoint();
                        }}
                        className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer shrink-0"
                      >
                        Clear GPS
                      </button>
                    )}
                  </div>
                  <div className="text-[10px] text-sky-300 font-mono-hud">
                    {hud.waypointName ? `Active Route → ${hud.waypointName}` : 'Tap any pin below to start GPS navigation'}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['all', 'All Pins'],
                      ['shops', 'Shops & Gas'],
                      ['districts', 'Districts'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMapsFilter(id)}
                      className={`py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        mapsFilter === id
                          ? 'bg-sky-500 text-zinc-950 border-sky-400'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  {mapsFilter !== 'districts' &&
                    SHOPS.map((shop) => {
                      const km = distanceKm(hud.playerX, hud.playerZ, shop.x, shop.z).toFixed(2);
                      return (
                        <div
                          key={shop.id}
                          className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-zinc-100 truncate flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" style={{ color: shop.accentColor }} />
                              {shop.name}
                            </div>
                            <div className="text-[9px] text-zinc-400 truncate">
                              {km} km · {shop.tagline}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => routeShopWaypoint(shop)}
                            className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold shrink-0 flex items-center gap-1 cursor-pointer"
                          >
                            <Navigation className="w-2.5 h-2.5" /> Go
                          </button>
                        </div>
                      );
                    })}

                  {mapsFilter !== 'districts' &&
                    RAILWAY_STATIONS.map((st) => {
                      const km = distanceKm(hud.playerX, hud.playerZ, st.x, st.z).toFixed(2);
                      const stLoc: MapLocationDef = {
                        id: st.id,
                        name: st.name,
                        district: st.lineName,
                        subtitle: st.subtitle,
                        category: 'urban',
                        x: st.x,
                        z: st.z,
                        imageUrl: MAP_LOCATIONS[1].imageUrl,
                        accentColor: st.accentColor,
                        radarCode: st.radarCode,
                      };
                      return (
                        <div
                          key={st.id}
                          className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-zinc-100 truncate flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" style={{ color: st.accentColor }} />
                              {st.name}
                            </div>
                            <div className="text-[9px] text-zinc-400 truncate">
                              {km} km · {st.lineName}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onPlayTone('confirm');
                                onSetWaypoint(stLoc);
                              }}
                              className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold cursor-pointer"
                            >
                              GPS
                            </button>
                            <button
                              type="button"
                              onClick={() => runAction(() => onCallCab(stLoc))}
                              className="px-2 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[10px] font-bold cursor-pointer"
                            >
                              Cab
                            </button>
                          </div>
                        </div>
                      );
                    })}

                  {mapsFilter !== 'shops' &&
                    MAP_LOCATIONS.map((loc) => {
                      const km = distanceKm(hud.playerX, hud.playerZ, loc.x, loc.z).toFixed(2);
                      return (
                        <div
                          key={loc.id}
                          className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-zinc-100 truncate">{loc.name}</div>
                            <div className="text-[9px] text-zinc-400 truncate">
                              {km} km · {loc.district}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onPlayTone('confirm');
                                onSetWaypoint(loc);
                              }}
                              className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold cursor-pointer"
                            >
                              GPS
                            </button>
                            <button
                              type="button"
                              onClick={() => runAction(() => onCallCab(loc))}
                              className="px-2 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[10px] font-bold cursor-pointer"
                            >
                              Cab
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
                {feedback && (
                  <div className="p-2 rounded-xl bg-zinc-900 border border-amber-500/40 text-[11px] text-amber-300">
                    {feedback}
                  </div>
                )}
              </div>
            )}

            {/* GOOGLE PLAY STORE */}
            {app === 'playstore' && (
              <div className="p-3 space-y-2.5">
                <div className="flex items-center gap-2">
                  <GooglePlayIcon className="w-4 h-4" />
                  <h3 className="text-xs font-bold text-zinc-100">Google Play Store</h3>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700">
                  <Search className="w-3.5 h-3.5 text-zinc-400" />
                  <input
                    type="text"
                    value={playQuery}
                    onChange={(e) => setPlayQuery(e.target.value)}
                    onKeyDown={stopGameHotkeys}
                    placeholder="Search apps & vehicle packs..."
                    aria-label="Search Play Store"
                    className="flex-1 bg-transparent text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                  />
                </div>
                <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                  Installed Google & Samsung Apps
                </div>
                <div className="space-y-1.5">
                  {(
                    [
                      ['whatsapp', 'WhatsApp · Encrypted Chat & Valet'],
                      ['youtube', 'YouTube · 4K Video & Rail Streams'],
                      ['instagram', 'Instagram · Stories, Feed & Snaps'],
                      ['maps', 'Google Maps · Navigation & Cab'],
                      ['eyefind', 'Google Chrome · Motorsport & Bank'],
                      ['gmail', 'Gmail · Secure Dispatch'],
                      ['weather', 'Google Weather · Live Radar'],
                      ['notes', 'Samsung Notes · S Pen Memo'],
                      ['calculator', 'Google Calculator'],
                      ['clock', 'Clock & Stopwatch'],
                    ] as const
                  )
                    .filter(([, desc]) => !playQuery || desc.toLowerCase().includes(playQuery.toLowerCase()))
                    .map(([targetApp, desc]) => (
                      <div
                        key={targetApp}
                        className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-zinc-100 truncate">
                            {APP_LABELS[targetApp]}
                          </div>
                          <div className="text-[9px] text-zinc-400 truncate">{desc}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openApp(targetApp)}
                          className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    ))}
                </div>
                <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider pt-1">
                  Los Solis Vehicle Showroom DLC
                </div>
                <div className="space-y-1.5">
                  {SHOWROOM_VEHICLE_KINDS.filter(
                    (k) =>
                      !playQuery ||
                      VEHICLE_SPECS[k].name.toLowerCase().includes(playQuery.toLowerCase())
                  )
                    .slice(0, 4)
                    .map((kind) => {
                      const spec = VEHICLE_SPECS[kind];
                      const price = spec.price ?? 1200;
                      return (
                        <div
                          key={kind}
                          className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-zinc-100 truncate">{spec.name}</div>
                            <div className="text-[9px] text-zinc-400">
                              {spec.category} · ${price.toLocaleString()}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => runAction(() => onBuyVehicle(kind))}
                            className="px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                          >
                            Buy
                          </button>
                        </div>
                      );
                    })}
                </div>
                {feedback && (
                  <div className="p-2 rounded-xl bg-zinc-900 border border-amber-500/40 text-[11px] text-amber-300">
                    {feedback}
                  </div>
                )}
              </div>
            )}

            {/* GOOGLE WEATHER */}
            {app === 'weather' && (
              <div className="p-3 space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-weather-mode="los_solis"
                    onClick={() => {
                      onPlayTone('tap');
                      setWeatherMode('los_solis');
                    }}
                    className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      weatherMode === 'los_solis'
                        ? 'bg-sky-400 text-zinc-950 border-sky-300'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    Los Solis
                  </button>
                  <button
                    type="button"
                    data-weather-mode="real_world"
                    onClick={() => {
                      onPlayTone('tap');
                      setWeatherMode('real_world');
                      if (!realWeather && !realWeatherLoading) {
                        void loadRealCityWeather(realCityInput);
                      }
                    }}
                    className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      weatherMode === 'real_world'
                        ? 'bg-sky-400 text-zinc-950 border-sky-300'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    Real World Live
                  </button>
                </div>

                {weatherMode === 'los_solis' ? (
                  <>
                    <div className="p-3 rounded-2xl bg-gradient-to-br from-sky-700/60 via-blue-900/50 to-zinc-900 border border-sky-400/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[10px] font-bold text-sky-200">GOOGLE WEATHER</div>
                          <div className="text-sm font-bold text-white">{hud.currentLocationName}</div>
                        </div>
                        {renderWeatherGlyph(hud.weather, 'w-8 h-8')}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-extrabold text-white tabular-nums">
                          {weatherMeta.tempF}°F
                        </span>
                        <span className="text-xs font-semibold text-sky-100">{weatherMeta.label}</span>
                      </div>
                      <p className="text-[10px] text-sky-100/90">{weatherMeta.summary}</p>
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10 text-[10px] font-mono-hud text-sky-100">
                        <span>Wind: {weatherMeta.windMph} mph</span>
                        <span>Humidity: {weatherMeta.humidity}%</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-zinc-200">
                          Live Weather Control [U]
                        </span>
                        <button
                          type="button"
                          data-weather-auto="true"
                          onClick={() => {
                            onPlayTone('tap');
                            onSetWeatherAuto(!hud.weatherAutoCycle);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono-hud font-bold border cursor-pointer ${
                            hud.weatherAutoCycle
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                              : 'bg-zinc-950 text-zinc-400 border-zinc-700'
                          }`}
                        >
                          Auto: {hud.weatherAutoCycle ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ['sunny', 'Sunny'],
                            ['overcast', 'Overcast'],
                            ['rainy', 'Rainy'],
                          ] as const
                        ).map(([cond, label]) => (
                          <button
                            key={cond}
                            type="button"
                            data-weather-btn={cond}
                            onClick={() => {
                              onPlayTone('confirm');
                              onSetWeather(cond);
                            }}
                            className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                              hud.weather === cond
                                ? 'bg-sky-400 text-zinc-950 border-sky-300'
                                : 'bg-zinc-950 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadRealCityWeather(realCityInput);
                      }}
                      className="flex gap-1.5"
                    >
                      <input
                        type="text"
                        value={realCityInput}
                        onChange={(e) => setRealCityInput(e.target.value)}
                        onKeyDown={stopGameHotkeys}
                        placeholder="City name (e.g. Tokyo)..."
                        aria-label="Real World City Weather"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        disabled={realWeatherLoading}
                        className="px-2.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-zinc-950 text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        {realWeatherLoading ? '...' : 'Go'}
                      </button>
                    </form>

                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          setRealWeatherLoading(true);
                          setRealWeatherError(null);
                          const gpsRes = await syncRealGpsLocation();
                          if (!gpsRes.ok || !gpsRes.coords) {
                            setRealWeatherLoading(false);
                            setRealWeatherError(gpsRes.message);
                            onPlayTone('alert');
                            return;
                          }
                          try {
                            const data = await fetchLiveCoordsWeather(
                              gpsRes.coords.lat,
                              gpsRes.coords.lon
                            );
                            setRealWeather(data);
                            onPlayTone('confirm');
                          } catch (err) {
                            setRealWeatherError(
                              err instanceof Error ? err.message : 'Unable to fetch GPS weather.'
                            );
                          } finally {
                            setRealWeatherLoading(false);
                          }
                        }}
                        className="px-2 py-0.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-400/50 text-[9px] font-bold text-emerald-200 flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-2.5 h-2.5" /> My GPS
                      </button>
                      {['Los Angeles', 'London', 'Tokyo', 'New York'].map((city) => (
                        <button
                          key={city}
                          type="button"
                          onClick={() => {
                            setRealCityInput(city);
                            void loadRealCityWeather(city);
                          }}
                          className="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[9px] font-semibold text-zinc-200 cursor-pointer"
                        >
                          {city}
                        </button>
                      ))}
                    </div>

                    {realWeatherError && (
                      <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[10px] text-rose-200">
                        {realWeatherError}
                      </div>
                    )}

                    {realWeather && (
                      <div
                        data-testid="real-weather-card"
                        className="p-3 rounded-2xl bg-gradient-to-br from-indigo-800/60 via-sky-900/50 to-zinc-900 border border-sky-400/40 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[9px] font-bold text-emerald-300 uppercase">
                              LIVE REAL-WORLD WEATHER
                            </div>
                            <div className="text-sm font-bold text-white truncate">
                              {realWeather.city}
                            </div>
                            <div className="text-[10px] text-sky-200/80 truncate">
                              {realWeather.region}
                            </div>
                          </div>
                          {renderWeatherGlyph(realWeather.condition, 'w-8 h-8 shrink-0')}
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-extrabold text-white tabular-nums">
                            {realWeather.tempF}°F
                          </span>
                          <span className="text-xs font-semibold text-sky-100">
                            {realWeather.label}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 pt-1 border-t border-white/10 text-[9px] font-mono-hud text-sky-100 tabular-nums">
                          <span>Feels {realWeather.feelsLikeF}°F</span>
                          <span>Wind {realWeather.windMph} mph</span>
                          <span>RH {realWeather.humidity}%</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onPlayTone('confirm');
                            onSetWeather(realWeather.condition);
                          }}
                          className="w-full py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-zinc-950 text-[10px] font-bold cursor-pointer"
                        >
                          Sync Los Solis Sky to {realWeather.city}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* SAMSUNG NOTES / PERSONAL SYNCED NOTES */}
            {app === 'notes' && (
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <PenTool className="w-4 h-4 text-orange-400" />
                    <h3 className="text-xs font-bold text-orange-300">Notes · Synced</h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await pasteClipboardToNote();
                        onPlayTone(res.ok ? 'confirm' : 'alert');
                        setNotesClipboardMsg(res.message);
                      }}
                      className="px-2 py-0.5 rounded bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 text-[9px] font-bold text-orange-200 cursor-pointer"
                    >
                      Paste Clipboard
                    </button>
                    {sPenActive && (
                      <span className="text-[9px] font-mono-hud text-emerald-300 font-bold">
                        S PEN READY
                      </span>
                    )}
                  </div>
                </div>
                {notesClipboardMsg && (
                  <div className="text-[10px] text-orange-200">{notesClipboardMsg}</div>
                )}

                {liveNote && (
                  <div className="p-2.5 rounded-xl bg-orange-950/40 border border-orange-400/50 space-y-1">
                    <div className="text-[9px] font-bold text-orange-300 uppercase">
                      Synced From My Real Phone
                    </div>
                    <p className="text-[11px] text-zinc-100 whitespace-pre-line">{liveNote}</p>
                  </div>
                )}

                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={stopGameHotkeys}
                    placeholder="Note title..."
                    aria-label="S Pen Note Title"
                    className="w-full px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-400"
                  />
                  <textarea
                    rows={3}
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    onKeyDown={stopGameHotkeys}
                    placeholder="Write S Pen quick memo..."
                    aria-label="S Pen Note Body"
                    className="w-full px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-400 resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!draftTitle.trim() && !draftBody.trim()) return;
                      onPlayTone('confirm');
                      setNotes((prev) => [
                        {
                          id: `note_${Date.now()}`,
                          title: draftTitle.trim() || 'S Pen Quick Memo',
                          body: draftBody.trim() || 'Captured from Galaxy S26 Ultra',
                          updated: hud.timeFormatted,
                        },
                        ...prev,
                      ]);
                      setDraftTitle('');
                      setDraftBody('');
                    }}
                    className="w-full py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Save Note
                  </button>
                </div>

                <div className="space-y-1.5">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-zinc-100 truncate">{n.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[9px] text-zinc-400 font-mono-hud">{n.updated}</span>
                          <button
                            type="button"
                            onClick={() => setNotes((prev) => prev.filter((item) => item.id !== n.id))}
                            aria-label={`Delete note ${n.title}`}
                            className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-zinc-300 whitespace-pre-line leading-snug">
                        {n.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ANDROID CALCULATOR */}
            {app === 'calculator' && (
              <div className="p-3 flex flex-col justify-between h-full gap-2">
                <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <CalcIcon className="w-4 h-4" /> Android Calculator
                </div>
                <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-right space-y-1">
                  <div className="text-[10px] font-mono-hud text-zinc-400 min-h-[14px]">
                    {calcPrev !== null && calcOp ? `${calcPrev} ${calcOp}` : ''}
                  </div>
                  <div
                    data-calc-display="true"
                    className="text-2xl font-mono-hud font-bold text-zinc-100 truncate tabular-nums"
                  >
                    {calcDisplay}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    'C',
                    '±',
                    '%',
                    '÷',
                    '7',
                    '8',
                    '9',
                    '×',
                    '4',
                    '5',
                    '6',
                    '-',
                    '1',
                    '2',
                    '3',
                    '+',
                    '0',
                    '.',
                    '=',
                  ].map((key) => {
                    const isOp = ['÷', '×', '-', '+', '='].includes(key);
                    const isTop = ['C', '±', '%'].includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleCalcPress(key)}
                        className={`py-2.5 rounded-xl font-bold text-sm cursor-pointer border ${
                          key === '0' ? 'col-span-2' : ''
                        } ${
                          key === '='
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 border-emerald-400'
                            : isOp
                              ? 'bg-sky-600/30 hover:bg-sky-600/50 text-sky-200 border-sky-500/40'
                              : isTop
                                ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700'
                                : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border-zinc-800'
                        }`}
                      >
                        {key}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ANDROID CLOCK & STOPWATCH */}
            {app === 'clock' && (
              <div className="p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300">
                  <ClockIcon className="w-4 h-4" /> Clock & Stopwatch
                </div>

                <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-center space-y-2">
                  <div className="text-[10px] text-zinc-400 uppercase font-bold">Stopwatch</div>
                  <div className="text-2xl font-mono-hud font-extrabold text-zinc-100 tabular-nums">
                    {formatStopwatch(swMs)}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        setSwRunning((r) => !r);
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        swRunning
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {swRunning ? 'Pause' : 'Start'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        setSwLaps((prev) => [swMs, ...prev].slice(0, 5));
                      }}
                      className="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold cursor-pointer"
                    >
                      Lap
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        setSwRunning(false);
                        setSwMs(0);
                        setSwLaps([]);
                      }}
                      className="py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>
                  {swLaps.length > 0 && (
                    <div className="pt-1 border-t border-zinc-800 space-y-0.5 text-[10px] font-mono-hud text-zinc-300 tabular-nums">
                      {swLaps.map((lap, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>Lap {swLaps.length - idx}</span>
                          <span>{formatStopwatch(lap)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-zinc-400">World Clock</div>
                  {[
                    { city: 'Los Solis (Pacific)', time: hud.timeFormatted, diff: 'Local' },
                    { city: 'Vice City (Eastern)', time: 'UTC-5', diff: '+3 hrs' },
                    { city: 'Liberty City (Eastern)', time: 'UTC-5', diff: '+3 hrs' },
                  ].map((c) => (
                    <div
                      key={c.city}
                      className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between text-[11px]"
                    >
                      <div>
                        <div className="font-bold text-zinc-100">{c.city}</div>
                        <div className="text-[9px] text-zinc-400">{c.diff}</div>
                      </div>
                      <span className="font-mono-hud font-bold text-indigo-300">{c.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PERSONAL SMARTPHONE & ONE UI SETTINGS */}
            {app === 'settings' && (
              <div className="p-3 space-y-2.5">
                <h3 className="text-xs font-bold text-zinc-100">
                  {OS_STYLE_META[phoneConfig.deviceOs].label} Settings
                </h3>

                <button
                  type="button"
                  onClick={() => openApp('phonelink')}
                  className="w-full p-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-400/50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold text-sky-200 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5" /> Connect My Real Smartphone
                    </div>
                    <div className="text-[10px] text-sky-100/80 truncate">
                      {isPhoneLinked
                        ? `Linked · ${phoneTelemetry.platformLabel}`
                        : 'QR pair, wallpaper photo & OS theme'}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                </button>

                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="text-[11px] font-semibold text-zinc-200">On-Screen HUD Mode</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        onSetHudDensity('minimal_gta');
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                        hud.hudDensityMode === 'minimal_gta'
                          ? 'bg-amber-400 text-zinc-950 border-amber-300'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      Minimal GTA
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        onSetHudDensity('tactical');
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                        hud.hudDensityMode === 'tactical'
                          ? 'bg-amber-400 text-zinc-950 border-amber-300'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      Tactical HUD
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    onToggleCameraMode();
                  }}
                  className="w-full p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="text-xs font-bold text-zinc-100">Camera Perspective</span>
                  <span className="text-[11px] font-mono-hud text-amber-400">
                    {hud.cameraMode === 'first_person' ? '1P First-Person' : '3P Chase'}
                  </span>
                </button>

                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-zinc-200">Los Solis Weather [U]</span>
                    <button
                      type="button"
                      data-weather-auto="true"
                      onClick={() => {
                        onPlayTone('tap');
                        onSetWeatherAuto(!hud.weatherAutoCycle);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-hud font-bold border cursor-pointer ${
                        hud.weatherAutoCycle
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-zinc-950 text-zinc-400 border-zinc-700'
                      }`}
                    >
                      Auto: {hud.weatherAutoCycle ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['sunny', 'Sunny'],
                        ['overcast', 'Overcast'],
                        ['rainy', 'Rainy'],
                      ] as const
                    ).map(([cond, label]) => (
                      <button
                        key={cond}
                        type="button"
                        data-weather-btn={cond}
                        onClick={() => {
                          onPlayTone('confirm');
                          onSetWeather(cond);
                        }}
                        className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                          hud.weather === cond
                            ? 'bg-sky-400 text-zinc-950 border-sky-300'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleMute}
                  className="w-full p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="text-xs font-bold text-zinc-100">World Sound & Media</span>
                  <span className="text-[11px] font-mono-hud text-emerald-400">
                    {hud.muted ? 'Muted' : 'Active'}
                  </span>
                </button>

                {/* Customize Home Apps */}
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                  <div className="text-[11px] font-semibold text-zinc-200">
                    Home Screen Apps (My Phone Layout)
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['notes', 'Notes'],
                        ['calculator', 'Calc'],
                        ['clock', 'Clock'],
                        ['jobs', 'Jobs'],
                        ['challenges', 'Challenges'],
                      ] as const
                    ).map(([id, label]) => {
                      const shown = !isAppHidden(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onPlayTone('tap');
                            const next = shown
                              ? [...phoneConfig.hiddenApps, id]
                              : phoneConfig.hiddenApps.filter((a) => a !== id);
                            void updatePhoneConfig({ hiddenApps: next });
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                            shown
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-500'
                          }`}
                        >
                          {shown ? '✓ ' : '+ '}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* About Phone Hardware Spec Card */}
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1 text-[10px]">
                  <div className="flex items-center gap-1.5 font-bold text-sky-300">
                    <HardDrive className="w-3.5 h-3.5" /> About Phone
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Device Name</span>
                    <span className="font-semibold text-zinc-100 truncate max-w-[150px]">
                      {phoneConfig.deviceName}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>OS Style</span>
                    <span className="font-mono-hud text-zinc-100">
                      {OS_STYLE_META[phoneConfig.deviceOs].osSubtitle}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Connection</span>
                    <span className="font-mono-hud text-emerald-400">
                      {phoneTelemetry.platformLabel} · {phoneTelemetry.networkLabel}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* PHONE LINK & REAL DEVICE PERSONALIZATION */}
            {app === 'phonelink' && (
              <PhoneLinkApp onPlayTone={onPlayTone} onOpenAuth={onOpenAuth} />
            )}

            {/* CONTRACTS / JOBS */}
            {app === 'jobs' && (
              <div className="p-3 space-y-2.5">
                <h3 className="text-xs font-bold text-amber-400">Active Contract</h3>
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                  <div className="text-xs font-bold text-amber-400">{hud.missionTitle}</div>
                  <p className="text-[11px] text-zinc-200 mt-1 leading-snug">{hud.missionObjective}</p>
                  <div className="mt-2 pt-2 border-t border-zinc-800 flex justify-between text-[10px] font-mono-hud text-zinc-400 tabular-nums">
                    <span>
                      Done: {hud.missionsCompleted}/{hud.totalMissions}
                    </span>
                    <span>
                      {distanceKm(
                        hud.playerX,
                        hud.playerZ,
                        hud.missionTargetX,
                        hud.missionTargetZ
                      ).toFixed(2)}{' '}
                      km
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('confirm');
                    onSetWaypoint(MAP_LOCATIONS[1]);
                  }}
                  className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold cursor-pointer"
                >
                  Route GPS to Downtown Hub
                </button>
              </div>
            )}

            {/* DAILY CHALLENGES */}
            {app === 'challenges' && (
              <div data-app-screen="challenges" className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-amber-400">Daily Challenges</h3>
                    <p className="text-[10px] text-zinc-400 tabular-nums">
                      {hud.dailyChallenges.filter((c) => c.completed).length} of {hud.dailyChallenges.length} completed · Wallet ${hud.cash.toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-challenges-refresh="true"
                    onClick={() => {
                      onPlayTone('confirm');
                      onRefreshChallenges?.();
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[10px] font-semibold text-zinc-100 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3 text-amber-400" /> New Tasks
                  </button>
                </div>

                <div className="space-y-2">
                  {hud.dailyChallenges.map((ch) => {
                    const pct = Math.min(100, Math.round((ch.progress / Math.max(1, ch.target)) * 100));
                    return (
                      <div
                        key={ch.id}
                        data-challenge-id={ch.id}
                        className={`p-2.5 rounded-xl border transition-colors ${
                          ch.completed
                            ? 'bg-emerald-950/35 border-emerald-500/45'
                            : 'bg-zinc-900 border-zinc-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-zinc-100 flex items-center gap-1.5">
                              {ch.completed && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                              <span className="truncate">{ch.title}</span>
                            </div>
                            <p className="text-[10px] text-zinc-400 mt-0.5 leading-snug">
                              {ch.description}
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-mono-hud font-bold tabular-nums shrink-0 ${
                              ch.completed ? 'text-emerald-300' : 'text-amber-400'
                            }`}
                          >
                            {ch.completed ? 'Paid ' : '+'}${ch.rewardCash.toLocaleString()}
                          </span>
                        </div>

                        <div className="mt-2 space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-mono-hud text-zinc-400 tabular-nums">
                            <span>{ch.completed ? 'Completed' : 'In Progress'}</span>
                            <span>
                              {ch.progress}/{ch.target}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-zinc-950 overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                ch.completed ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CAMERA & REAL DEVICE PHOTOS */}
            {app === 'camera' && (
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <GooglePhotosIcon className="w-4 h-4" />
                    <h3 className="text-xs font-bold text-zinc-100">Camera & My Photos</h3>
                  </div>
                  <span className="text-[9px] font-mono-hud text-amber-300">
                    {realCamActive ? 'LIVE WEBCAM' : '200MP RAW'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(SNAP_FILTERS) as SnapFilterId[]).map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        setSnapFilter(fid);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                        snapFilter === fid
                          ? 'bg-rose-600 text-white border-rose-400'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {SNAP_FILTERS[fid].label}
                    </button>
                  ))}
                </div>

                {realCamActive && (
                  <div className="rounded-xl overflow-hidden border border-sky-500/50 bg-black space-y-1">
                    <video
                      ref={realVideoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ filter: SNAP_FILTERS[snapFilter].css }}
                      className="w-full h-36 object-cover block"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const vid = realVideoRef.current;
                        if (!vid || !vid.videoWidth) return;
                        const canvas = document.createElement('canvas');
                        canvas.width = 640;
                        canvas.height = Math.round((vid.videoHeight / vid.videoWidth) * 640) || 480;
                        const ctx = canvas.getContext('2d');
                        if (!ctx) return;
                        ctx.filter = SNAP_FILTERS[snapFilter].css;
                        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
                        onPlayTone('confirm');
                        await addRealGalleryPhoto(canvas.toDataURL('image/jpeg', 0.8));
                      }}
                      className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Capture Real Photo
                    </button>
                  </div>
                )}
                {realCamError && (
                  <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[10px] text-rose-200">
                    {realCamError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-phone-snap="true"
                    onClick={handleCapture}
                    className="py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Snap Game View
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (realCamActive) {
                        realStreamRef.current?.getTracks().forEach((tr) => tr.stop());
                        realStreamRef.current = null;
                        setRealCamActive(false);
                        return;
                      }
                      if (!navigator.mediaDevices?.getUserMedia) {
                        setRealCamError('Device camera is unavailable in this browser.');
                        return;
                      }
                      setRealCamError(null);
                      try {
                        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
                        realStreamRef.current = stream;
                        setRealCamActive(true);
                        window.setTimeout(() => {
                          if (realVideoRef.current) {
                            realVideoRef.current.srcObject = stream;
                          }
                        }, 50);
                      } catch {
                        setRealCamError('Camera permission denied.');
                      }
                    }}
                    className="py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    {realCamActive ? 'Stop Cam' : 'Real Camera'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onPlayTone('tap');
                      onToggleCameraMode();
                    }}
                    className="py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold cursor-pointer"
                  >
                    Lens: {hud.cameraMode === 'first_person' ? '1P' : '3P'}
                  </button>
                  <label className="py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-sky-400" /> Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await resizeImageFileToDataUrl(file, 720, 0.8);
                          await addRealGalleryPhoto(dataUrl);
                          onPlayTone('confirm');
                        } catch {
                          onPlayTone('alert');
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {(phoneConfig.realGalleryPhotos?.length ?? 0) > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold text-sky-300">My Real Phone Gallery</div>
                    {(phoneConfig.realGalleryPhotos ?? []).map((src, i) => (
                      <div
                        key={`real_${i}`}
                        className="rounded-xl border border-sky-500/40 overflow-hidden bg-zinc-900"
                      >
                        <img src={src} alt={`Personal upload ${i + 1}`} className="w-full block" />
                        <div className="px-2 py-1 flex items-center justify-between text-[9px] text-zinc-400">
                          <span>Personal Photo</span>
                          <div className="flex items-center gap-2">
                            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void navigator.share({
                                    title: `${phoneConfig.deviceName} Photo`,
                                    text: `Shared from ${phoneConfig.deviceName}`,
                                  })
                                }
                                className="text-sky-300 hover:text-sky-200 cursor-pointer"
                                aria-label="Share photo"
                              >
                                <Share2 className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void removeRealGalleryPhoto(i)}
                              className="text-rose-400 hover:text-rose-300 cursor-pointer"
                              aria-label="Delete personal photo"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {photos.length === 0 && (phoneConfig.realGalleryPhotos?.length ?? 0) === 0 ? (
                  <p className="text-[11px] text-zinc-400 pt-1">
                    Snap Los Solis views, use your real camera, or upload photos from your phone.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {photos.map((src, i) => {
                      const meta = photoMeta[i];
                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-zinc-700 overflow-hidden bg-zinc-900"
                        >
                          <img
                            src={src}
                            alt={`Google Photos capture ${i + 1}`}
                            referrerPolicy="no-referrer"
                            style={{ filter: meta?.filterCss ?? 'none' }}
                            className="w-full object-cover block"
                          />
                          <div className="px-2 py-1 text-[9px] font-mono-hud text-zinc-400 flex justify-between">
                            <span>{meta?.filterLabel ?? 'Natural'}</span>
                            <span>{hud.currentLocationName}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* GOOGLE CHROME / EYEFIND (REAL INTERNET + LOS SOLIS) */}
            {app === 'eyefind' && (
              <div className="p-3 space-y-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void openLiveUrlOrSearch(liveQueryInput);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-full bg-zinc-900 border border-zinc-700 focus-within:border-sky-400"
                >
                  <button
                    type="button"
                    onClick={chromeGoBack}
                    disabled={chromeHistIdx <= 0}
                    aria-label="Chrome Back"
                    className="p-0.5 text-zinc-300 disabled:text-zinc-600 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={chromeGoForward}
                    disabled={chromeHistIdx >= chromeHistory.length - 1}
                    aria-label="Chrome Forward"
                    className="p-0.5 text-zinc-300 disabled:text-zinc-600 cursor-pointer shrink-0"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  <Globe className="w-3 h-3 text-sky-400 shrink-0" />
                  <input
                    type="text"
                    value={liveQueryInput}
                    onChange={(e) => {
                      setLiveQueryInput(e.target.value);
                      setGoogleQuery(e.target.value);
                      if (eyefindTab !== 'search') setEyefindTab('search');
                    }}
                    onKeyDown={stopGameHotkeys}
                    placeholder="Search live web or enter URL..."
                    aria-label="Chrome Address Bar"
                    data-chrome-omnibox="true"
                    className="flex-1 min-w-0 bg-transparent text-[10px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Chrome Go or Reload"
                    className="p-0.5 text-sky-300 hover:text-sky-200 cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`w-3 h-3 ${liveLoading ? 'animate-spin' : ''}`} />
                  </button>
                </form>

                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['legendary', 'Cars'],
                      ['mazebank', 'Bank'],
                      ['social', 'Feed'],
                      ['search', 'Web'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        setEyefindTab(id);
                        setFeedback(null);
                      }}
                      className={`py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        eyefindTab === id
                          ? 'bg-sky-500 text-zinc-950 border-sky-400'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {eyefindTab === 'search' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1">
                      {[
                        { label: 'Wikipedia', target: 'https://en.wikipedia.org/wiki/Los_Angeles' },
                        { label: 'Hacker News', target: 'https://news.ycombinator.com' },
                        { label: 'Three.js', target: 'Three.js' },
                        { label: 'Local Directory', target: '' },
                      ].map((bm) => (
                        <button
                          key={bm.label}
                          type="button"
                          onClick={() => {
                            if (!bm.target) {
                              setLivePage(null);
                              setLiveSearchRes(null);
                              setLiveError(null);
                              setLiveUrl(null);
                              return;
                            }
                            void openLiveUrlOrSearch(bm.target);
                          }}
                          className="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[9px] font-semibold text-sky-300 cursor-pointer"
                        >
                          {bm.label}
                        </button>
                      ))}
                    </div>

                    {liveError && (
                      <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[10px] text-rose-200">
                        {liveError}
                      </div>
                    )}

                    {liveLoading && (
                      <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-[10px] text-sky-300 text-center">
                        Connecting over 5G to live web...
                      </div>
                    )}

                    {/* Live Web Page Reader (Safe JSX rendering only) */}
                    {!liveLoading && livePage && (
                      <div
                        data-testid="chrome-live-reader"
                        className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2"
                      >
                        <div className="space-y-0.5 border-b border-zinc-800 pb-1.5">
                          <div className="text-[9px] font-mono-hud text-emerald-400 truncate">
                            {livePage.domain}
                          </div>
                          <h4 className="text-xs font-bold text-white leading-snug">
                            {livePage.title}
                          </h4>
                          {livePage.description && (
                            <p className="text-[10px] text-zinc-400 leading-snug">
                              {livePage.description}
                            </p>
                          )}
                        </div>
                        {livePage.imageUrl && (
                          <img
                            src={livePage.imageUrl}
                            alt={livePage.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-24 object-cover rounded-lg block bg-zinc-950"
                          />
                        )}
                        <div className="space-y-1.5 text-[10px] text-zinc-200 leading-relaxed">
                          {livePage.blocks.map((blk, idx) => {
                            if (blk.type === 'heading') {
                              return (
                                <h5
                                  key={idx}
                                  className="text-[11px] font-bold text-sky-300 pt-1"
                                >
                                  {blk.text}
                                </h5>
                              );
                            }
                            if (blk.type === 'quote') {
                              return (
                                <blockquote
                                  key={idx}
                                  className="pl-2 border-l-2 border-sky-400 text-zinc-300 italic"
                                >
                                  {blk.text}
                                </blockquote>
                              );
                            }
                            if (blk.type === 'listItem') {
                              return (
                                <div key={idx} className="flex gap-1.5 pl-1">
                                  <span className="text-sky-400">•</span>
                                  <span>{blk.text}</span>
                                </div>
                              );
                            }
                            return <p key={idx}>{blk.text}</p>;
                          })}
                        </div>
                        {livePage.links.length > 0 && (
                          <div className="pt-2 border-t border-zinc-800 space-y-1">
                            <div className="text-[9px] font-bold text-zinc-400 uppercase">
                              Links on Page
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {livePage.links.slice(0, 8).map((lk, idx) => (
                                <button
                                  key={`${lk.url}_${idx}`}
                                  type="button"
                                  onClick={() => void openLiveUrlOrSearch(lk.url)}
                                  className="px-2 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-[9px] text-sky-300 truncate max-w-full cursor-pointer"
                                >
                                  {lk.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Live Web Search Results */}
                    {!liveLoading && !livePage && liveSearchRes && (
                      <div data-testid="chrome-live-results" className="space-y-1.5">
                        <div className="text-[10px] font-bold text-emerald-300">
                          Live Web · “{liveSearchRes.query}”
                        </div>
                        {liveSearchRes.instantAnswer && (
                          <button
                            type="button"
                            onClick={() =>
                              void openLiveUrlOrSearch(liveSearchRes.instantAnswer!.url)
                            }
                            className="w-full text-left p-2.5 rounded-xl bg-sky-950/40 hover:bg-sky-950/70 border border-sky-500/40 space-y-1 cursor-pointer"
                          >
                            <div className="text-[11px] font-bold text-sky-200">
                              {liveSearchRes.instantAnswer.heading}
                            </div>
                            <p className="text-[10px] text-zinc-200 leading-snug line-clamp-3">
                              {liveSearchRes.instantAnswer.text}
                            </p>
                          </button>
                        )}
                        {liveSearchRes.results.map((item, idx) => (
                          <button
                            key={`${item.url}_${idx}`}
                            type="button"
                            onClick={() => void openLiveUrlOrSearch(item.url)}
                            className="w-full text-left p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 space-y-0.5 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[9px] font-mono-hud text-emerald-400 truncate">
                                {item.domain}
                              </span>
                              <span className="text-[8px] px-1.5 py-0.5 rounded bg-zinc-950 text-sky-300 font-bold shrink-0">
                                {item.source}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-sky-300 leading-snug">
                              {item.title}
                            </div>
                            {item.snippet && (
                              <div className="text-[9px] text-zinc-400 line-clamp-2">
                                {item.snippet}
                              </div>
                            )}
                          </button>
                        ))}
                        {liveSearchRes.results.length === 0 && !liveSearchRes.instantAnswer && (
                          <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-400">
                            No live web matches found. Try a broader query or URL.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Los Solis City Directory */}
                    {!livePage && !liveSearchRes && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold text-zinc-400">
                          {liveUrl ? 'Los Solis Directory' : 'Enter a URL/query above or browse Los Solis'}
                        </div>
                        {SHOPS.filter(
                          (s) =>
                            !googleQuery ||
                            s.name.toLowerCase().includes(googleQuery.toLowerCase()) ||
                            s.tagline.toLowerCase().includes(googleQuery.toLowerCase())
                        )
                          .slice(0, 4)
                          .map((shop) => (
                            <div
                              key={shop.id}
                              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-sky-300 truncate">
                                  {shop.name}
                                </div>
                                <div className="text-[9px] text-zinc-400 truncate">
                                  {shop.ownerName} · {shop.tagline}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => routeShopWaypoint(shop)}
                                className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[9px] font-bold shrink-0 cursor-pointer"
                              >
                                Route
                              </button>
                            </div>
                          ))}
                        {MAP_LOCATIONS.filter(
                          (l) =>
                            !googleQuery ||
                            l.name.toLowerCase().includes(googleQuery.toLowerCase()) ||
                            l.district.toLowerCase().includes(googleQuery.toLowerCase())
                        )
                          .slice(0, 4)
                          .map((loc) => (
                            <div
                              key={loc.id}
                              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-zinc-100 truncate">
                                  {loc.name}
                                </div>
                                <div className="text-[9px] text-zinc-400 truncate">
                                  {loc.district}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onSetWaypoint(loc)}
                                className="px-2 py-1 rounded bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[9px] font-bold shrink-0 cursor-pointer"
                              >
                                GPS
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {eyefindTab === 'legendary' && (
                  <div className="space-y-2">
                    {SHOWROOM_VEHICLE_KINDS.map((kind) => {
                      const spec = VEHICLE_SPECS[kind];
                      const owned = hud.ownedVehicles.includes(kind);
                      const price = spec.price ?? 1200;
                      return (
                        <div
                          key={kind}
                          className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-zinc-100 truncate">
                              {spec.name}
                            </span>
                            <span className="text-[10px] font-mono-hud font-bold text-amber-400 shrink-0 tabular-nums">
                              ${price.toLocaleString()}
                            </span>
                          </div>
                          <div className="text-[9px] text-zinc-400">
                            {spec.category} · Top {Math.round(spec.maxSpeed * 2.65)} MPH
                          </div>
                          {spec.showroomDesc && (
                            <p className="text-[10px] text-zinc-300 leading-snug">{spec.showroomDesc}</p>
                          )}
                          <button
                            type="button"
                            data-buy-vehicle={kind}
                            onClick={() => runAction(() => onBuyVehicle(kind))}
                            className="w-full py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {owned
                              ? `Order Another ($${price.toLocaleString()})`
                              : `Order & Deliver ($${price.toLocaleString()})`}
                          </button>
                        </div>
                      );
                    })}
                    {feedback && (
                      <div className="p-2 rounded-xl bg-zinc-900 border border-amber-500/40 text-[11px] text-amber-300">
                        {feedback}
                      </div>
                    )}
                  </div>
                )}

                {eyefindTab === 'mazebank' && (
                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="text-[11px] font-bold text-rose-400">MAZE BANK ACCOUNT</div>
                    <div className="text-2xl font-mono-hud font-extrabold text-emerald-400 tabular-nums">
                      ${hud.cash.toLocaleString()}
                    </div>
                    <div className="space-y-1 pt-2 border-t border-zinc-800 text-[10px] font-mono-hud text-zinc-300 tabular-nums">
                      <div className="flex justify-between">
                        <span>Total Earned</span>
                        <span>${hud.stats.cashEarned.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Garage Fleet</span>
                        <span>{hud.ownedVehicles.length} Vehicles</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Contracts Cleared</span>
                        <span>
                          {hud.stats.missionsCompleted}/{hud.totalMissions}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Peak Wanted</span>
                        <span>{hud.stats.peakStars}★</span>
                      </div>
                    </div>
                  </div>
                )}

                {eyefindTab === 'social' && (
                  <div className="space-y-2">
                    {SOCIAL_POSTS.map((post) => {
                      const liked = Boolean(likedPosts[post.id]);
                      return (
                        <div
                          key={post.id}
                          className="rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800"
                        >
                          <img
                            src={post.imageUrl}
                            alt={post.location}
                            referrerPolicy="no-referrer"
                            className="w-full h-20 object-cover block"
                          />
                          <div className="p-2 space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-bold text-rose-300">{post.handle}</span>
                              <span className="text-zinc-400 truncate max-w-[115px]">{post.location}</span>
                            </div>
                            <p className="text-[10px] text-zinc-200 leading-snug">{post.caption}</p>
                            <button
                              type="button"
                              onClick={() => {
                                onPlayTone('tap');
                                setLikedPosts((prev) => ({ ...prev, [post.id]: !prev[post.id] }));
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono-hud border cursor-pointer ${
                                liked
                                  ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                                  : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                              }`}
                            >
                              ♥ {(post.baseLikes + (liked ? 1 : 0)).toLocaleString()}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* YOUTUBE MUSIC / FM RADIO */}
            {app === 'radio' && (
              <div className="p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <YTMusicIcon className="w-4 h-4" />
                  <h3 className="text-xs font-bold text-zinc-100">YT Music · Los Solis FM</h3>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-[10px] text-rose-400 font-bold uppercase">Now Playing</div>
                    <div className="text-xs font-bold text-zinc-100 truncate">{hud.radioName}</div>
                  </div>
                  <Play className="w-4 h-4 text-rose-400 shrink-0" />
                </div>
                {RADIO_STATIONS.map((st, idx) => {
                  const active = hud.radioName === st.name;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        onSelectRadio(idx);
                      }}
                      className={`w-full p-2.5 rounded-xl border text-left cursor-pointer ${
                        active
                          ? 'bg-zinc-800 border-amber-400'
                          : 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      <div className="text-xs font-bold" style={{ color: st.accentColor }}>
                        {st.name}
                      </div>
                      <div className="text-[10px] text-zinc-400">{st.genre}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* SAMSUNG WALLET & OWNED GARAGE */}
            {app === 'garage' && (
              <div className="p-3 space-y-2">
                <div className="p-2.5 rounded-xl bg-gradient-to-r from-indigo-900/70 to-zinc-900 border border-indigo-400/40 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-indigo-200 font-bold">
                    <span>SAMSUNG WALLET</span>
                    <span>MAZE PAY</span>
                  </div>
                  <div className="text-xl font-mono-hud font-extrabold text-emerald-400 tabular-nums">
                    ${hud.cash.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-zinc-300">
                    {hud.ownedVehicles.length} Digital Vehicle Keys
                  </div>
                </div>

                {hud.ownedVehicles.map((kind) => {
                  const spec = VEHICLE_SPECS[kind];
                  return (
                    <div
                      key={kind}
                      className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-zinc-100 truncate">{spec.name}</div>
                        <div className="text-[9px] text-zinc-400">{spec.category}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => runAction(() => onCallMechanic(kind))}
                        className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[10px] font-bold shrink-0 cursor-pointer"
                      >
                        Deliver
                      </button>
                    </div>
                  );
                })}
                {feedback && (
                  <div className="p-2 rounded-xl bg-zinc-900 border border-amber-500/40 text-[11px] text-amber-300">
                    {feedback}
                  </div>
                )}
              </div>
            )}

            {/* WHATSAPP MESSENGER */}
            {app === 'whatsapp' && (
              <WhatsAppApp
                hud={hud}
                photos={photos}
                onPlayTone={onPlayTone}
                onSetWaypoint={onSetWaypoint}
                onSelectRadio={onSelectRadio}
                onSwitchProtagonist={onSwitchProtagonist}
                onCallMechanic={onCallMechanic}
                onBribePolice={onBribePolice}
                onCallCab={onCallCab}
                onCapturePhoto={onCapturePhoto}
              />
            )}

            {/* YOUTUBE */}
            {app === 'youtube' && (
              <YouTubeApp
                hud={hud}
                photos={photos}
                onPlayTone={onPlayTone}
                onSetWaypoint={onSetWaypoint}
                onSelectRadio={onSelectRadio}
                onSwitchProtagonist={onSwitchProtagonist}
                onCallMechanic={onCallMechanic}
                onBribePolice={onBribePolice}
                onCallCab={onCallCab}
                onCapturePhoto={onCapturePhoto}
              />
            )}

            {/* INSTAGRAM */}
            {app === 'instagram' && (
              <InstagramApp
                hud={hud}
                photos={photos}
                onPlayTone={onPlayTone}
                onSetWaypoint={onSetWaypoint}
                onSelectRadio={onSelectRadio}
                onSwitchProtagonist={onSwitchProtagonist}
                onCallMechanic={onCallMechanic}
                onBribePolice={onBribePolice}
                onCallCab={onCallCab}
                onCapturePhoto={onCapturePhoto}
              />
            )}
          </div>

          {/* OS Navigation Bar (iOS Home Indicator or Android 3-Button + S Pen) */}
          {isIosStyle ? (
            <div className="px-3 py-1.5 bg-zinc-950 border-t border-zinc-800/80 flex items-center justify-between text-zinc-300 shrink-0">
              <button
                type="button"
                onClick={handleBack}
                className="px-2 py-0.5 rounded-lg hover:bg-zinc-800 text-[10px] font-semibold cursor-pointer"
                aria-label="Android Back Button"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => openApp('home')}
                className="w-24 h-1.5 rounded-full bg-zinc-300/85 hover:bg-white cursor-pointer"
                aria-label="Android Home Button"
                title="Home"
              />
              <button
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setShadeOpen(false);
                  setRecentsOpen((r) => !r);
                }}
                className="px-2 py-0.5 rounded-lg hover:bg-zinc-800 text-[10px] font-semibold cursor-pointer"
                aria-label="Recent Android Apps"
              >
                Apps
              </button>
            </div>
          ) : (
            <div className="px-3 py-1.5 bg-zinc-950 border-t border-zinc-800 flex items-center justify-between text-zinc-300 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setShadeOpen(false);
                  setRecentsOpen((r) => !r);
                }}
                className="px-2.5 py-1 rounded-lg hover:bg-zinc-800 cursor-pointer flex items-center justify-center"
                aria-label="Recent Android Apps"
                title="Recent Apps"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openApp('home')}
                className="px-3 py-1 rounded-lg hover:bg-zinc-800 cursor-pointer flex items-center justify-center"
                aria-label="Android Home Button"
                title="Home"
              >
                <Circle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleBack}
                className="px-2.5 py-1 rounded-lg hover:bg-zinc-800 cursor-pointer flex items-center justify-center"
                aria-label="Android Back Button"
                title="Back"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSPenActive((prev) => !prev);
                  openApp('notes');
                }}
                data-spen-btn="true"
                className={`px-2 py-0.5 rounded-full text-[9px] font-bold border flex items-center gap-1 cursor-pointer ${
                  sPenActive || app === 'notes'
                    ? 'bg-orange-500/20 border-orange-400 text-orange-300'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                }`}
                title="Launch Quick Notes"
              >
                <PenTool className="w-2.5 h-2.5" /> S Pen
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Physical Galaxy S26 Ultra Side Hardware Buttons (Right Titanium Edge) */}
      <div className="flex flex-col justify-center gap-2 pl-[1px] py-20" aria-hidden="true">
        <div className="w-[3px] h-12 rounded-r bg-zinc-500" title="Volume Rocker" />
        <button
          type="button"
          onClick={onClose}
          tabIndex={-1}
          aria-label="Hardware Side Power Button"
          title="Side Key (Lock / Put Away)"
          className="w-[4px] h-8 rounded-r bg-amber-400/80 hover:bg-amber-300 cursor-pointer"
        />
      </div>
    </aside>
  );
};
