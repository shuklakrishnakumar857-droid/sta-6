import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Film,
  Flame,
  Grid,
  Heart,
  Home,
  MapPin,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Navigation,
  Pause,
  Phone,
  PhoneCall,
  PhoneOff,
  Play,
  PlusSquare,
  Radio,
  Search,
  Send,
  Share2,
  Smile,
  ThumbsDown,
  ThumbsUp,
  User,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { MAP_LOCATIONS, RAILWAY_STATIONS, VEHICLE_SPECS } from '../../game/constants';
import { usePhoneLink } from '../../contexts/PhoneLinkContext';
import { buildWhatsAppExternalUrl, sanitizeDialDigits } from '../../game/phonePersonalization';
import type { HudSnapshot, MapLocationDef, VehicleKind } from '../../game/types';
import { InstagramIcon, WhatsAppIcon, YouTubeIcon } from './GoogleIcons';
import {
  fetchMyYouTubeData,
  isValidYouTubeId,
  searchLiveVideos,
  searchRealYouTube,
  type LiveArchiveVideo,
  type RealYouTubeItem,
} from './realInternet';

function stopGameHotkeys(e: React.KeyboardEvent) {
  if (e.key !== 'Escape') {
    e.stopPropagation();
  }
}

export interface SocialAppSharedProps {
  hud: HudSnapshot;
  photos: string[];
  onPlayTone: (kind: 'tap' | 'ring' | 'confirm' | 'alert') => void;
  onSetWaypoint: (loc: MapLocationDef) => void;
  onSelectRadio: (idx: number) => void;
  onSwitchProtagonist: () => void;
  onCallMechanic: (kind?: VehicleKind) => { ok: boolean; message: string };
  onBribePolice: () => { ok: boolean; message: string };
  onCallCab: (loc?: MapLocationDef) => { ok: boolean; message: string };
  onCapturePhoto: () => void;
}

export type VideoSceneTheme =
  | 'train'
  | 'supercar'
  | 'flight'
  | 'music'
  | 'chiliad'
  | 'pier'
  | 'heli'
  | 'mall';

interface RealVideoCanvasProps {
  theme: VideoSceneTheme;
  isPlaying: boolean;
  speed?: number;
  className?: string;
  label?: string;
  onTogglePlay?: () => void;
}

const RealVideoCanvas: React.FC<RealVideoCanvasProps> = ({
  theme,
  isPlaying,
  speed = 1,
  className = 'w-full h-full block',
  label,
  onTogglePlay,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastMs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastMs) * 0.001);
      lastMs = now;
      if (isPlaying) {
        timeRef.current += dt * speed;
      }
      const t = timeRef.current;
      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      if (theme === 'train') {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(0.55, '#1d4ed8');
        sky.addColorStop(1, '#f97316');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Moving skyline silhouettes
        ctx.fillStyle = '#090d16';
        for (let i = 0; i < 12; i++) {
          const bx = ((i * 58 - t * 65) % (w + 120) + (w + 120)) % (w + 120) - 60;
          const bh = 32 + ((i * 23) % 58);
          ctx.fillRect(bx, h * 0.68 - bh, 34, bh);
        }

        // Elevated rail deck
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, h * 0.68, w, h * 0.32);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(0, h * 0.69, w, 3);

        // Passing catenary poles
        ctx.fillStyle = '#64748b';
        for (let i = 0; i < 6; i++) {
          const px = ((i * 95 - t * 240) % (w + 95) + (w + 95)) % (w + 95) - 30;
          ctx.fillRect(px, h * 0.22, 4, h * 0.48);
        }

        // Streamliner train streaking right
        const trainX = ((t * 150) % (w + 260)) - 220;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(trainX, h * 0.5, 190, 26);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(trainX, h * 0.6, 190, 6);
        ctx.fillStyle = '#bae6fd';
        for (let win = 0; win < 7; win++) {
          ctx.fillRect(trainX + 18 + win * 23, h * 0.53, 14, 7);
        }
        // Headlight cone
        ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
        ctx.beginPath();
        ctx.moveTo(trainX + 190, h * 0.58);
        ctx.lineTo(trainX + 275, h * 0.48);
        ctx.lineTo(trainX + 275, h * 0.68);
        ctx.closePath();
        ctx.fill();
      } else if (theme === 'supercar') {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#09090b');
        bg.addColorStop(0.5, '#311042');
        bg.addColorStop(1, '#111827');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Perspective neon highway
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.moveTo(w * 0.42, h * 0.45);
        ctx.lineTo(w * 0.58, h * 0.45);
        ctx.lineTo(w * 1.1, h);
        ctx.lineTo(-w * 0.1, h);
        ctx.closePath();
        ctx.fill();

        // Racing center dashes
        ctx.fillStyle = '#facc15';
        for (let i = 0; i < 8; i++) {
          const prog = ((i / 8 + t * 1.45) % 1);
          const y = h * 0.45 + prog * prog * (h * 0.55);
          const dashH = 4 + prog * 18;
          const dashW = 2 + prog * 7;
          ctx.fillRect(w * 0.5 - dashW * 0.5, y, dashW, dashH);
        }

        // Dual supercar silhouette with bob
        const bob = Math.sin(t * 14) * 1.5;
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(w * 0.34, h * 0.72 + bob, w * 0.32, 22);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(w * 0.39, h * 0.64 + bob, w * 0.22, 12);
        // LED taillight bar
        ctx.fillStyle = '#ff2a55';
        ctx.fillRect(w * 0.35, h * 0.75 + bob, w * 0.1, 4);
        ctx.fillRect(w * 0.55, h * 0.75 + bob, w * 0.1, 4);

        // Live telemetry readout
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = 'bold 12px monospace';
        const mph = Math.round(162 + Math.sin(t * 2.5) * 18);
        ctx.fillText(`${mph} MPH · COIL EV vs PEGASSI`, 12, 22);
      } else if (theme === 'flight') {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#0284c7');
        sky.addColorStop(0.7, '#7dd3fc');
        sky.addColorStop(1, '#fde68a');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Drifting cloud deck
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (let i = 0; i < 6; i++) {
          const cx = ((i * 85 - t * 48) % (w + 140) + (w + 140)) % (w + 140) - 70;
          const cy = h * 0.62 + (i % 3) * 14;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 48, 15, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Banking airliner
        ctx.save();
        ctx.translate(w * 0.52, h * 0.44 + Math.sin(t * 2.1) * 7);
        ctx.rotate(Math.sin(t * 1.4) * 0.08 - 0.06);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-52, -8, 108, 16);
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(-48, -1, 100, 4);
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(-32, -32);
        ctx.lineTo(-10, -32);
        ctx.lineTo(14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-48, -8);
        ctx.lineTo(-62, -26);
        ctx.lineTo(-42, -8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (theme === 'music') {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#4c0519');
        bg.addColorStop(0.55, '#be185d');
        bg.addColorStop(1, '#f59e0b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Setting sun + palm reflection
        ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.42, 34, 0, Math.PI * 2);
        ctx.fill();

        // Reactive audio equalizer bars
        const bars = 24;
        const bw = (w - 24) / bars;
        for (let i = 0; i < bars; i++) {
          const amp = 0.25 + 0.75 * Math.abs(Math.sin(t * 5.2 + i * 0.62) * Math.cos(t * 2.1 - i * 0.3));
          const bh = amp * h * 0.42;
          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#f472b6';
          ctx.fillRect(12 + i * bw, h - bh - 10, bw - 3, bh);
        }
      } else if (theme === 'pier' || theme === 'mall') {
        const isMall = theme === 'mall';
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, isMall ? '#1e1b4b' : '#0f172a');
        sky.addColorStop(0.6, isMall ? '#0284c7' : '#7c3aed');
        sky.addColorStop(1, isMall ? '#fef3c7' : '#fb7185');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        if (isMall) {
          // Rockford Atrium sunlit trusses & ascending glass lift
          ctx.strokeStyle = 'rgba(255,255,255,0.4)';
          ctx.lineWidth = 2;
          for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.moveTo(i * (w / 5), 0);
            ctx.lineTo(w * 0.5, h * 0.5);
            ctx.stroke();
          }
          const liftY = h * 0.25 + ((Math.sin(t * 1.1) + 1) * 0.5) * (h * 0.45);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(w * 0.44, liftY, 38, 28);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(0, h * 0.72, w, h * 0.28);
        } else {
          // Del Perro Pier spinning Ferris Wheel + ocean shimmer
          ctx.fillStyle = '#0c4a6e';
          ctx.fillRect(0, h * 0.7, w, h * 0.3);
          const fx = w * 0.5;
          const fy = h * 0.44;
          const rad = Math.min(w, h) * 0.28;
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(fx, fy, rad, 0, Math.PI * 2);
          ctx.stroke();
          for (let g = 0; g < 8; g++) {
            const ang = t * 0.9 + (g * Math.PI) / 4;
            const gx = fx + Math.cos(ang) * rad;
            const gy = fy + Math.sin(ang) * rad;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(gx, gy);
            ctx.stroke();
            ctx.fillStyle = g % 2 === 0 ? '#f43f5e' : '#38bdf8';
            ctx.fillRect(gx - 5, gy - 4, 10, 8);
          }
        }
      } else {
        // Chiliad / Electric Helicopter mountain sky
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#064e3b');
        sky.addColorStop(0.55, '#0369a1');
        sky.addColorStop(1, '#34d399');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Ridge peaks
        ctx.fillStyle = '#065f46';
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(w * 0.25, h * 0.46);
        ctx.lineTo(w * 0.55, h * 0.64);
        ctx.lineTo(w * 0.82, h * 0.38);
        ctx.lineTo(w, h * 0.7);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        // Hovering electric helicopter silhouette
        const hx = w * 0.5 + Math.sin(t * 1.3) * 26;
        const hy = h * 0.32 + Math.cos(t * 2.2) * 8;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(hx, hy, 28, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(hx - 46, hy - 3, 24, 5);
        // Spinning rotor blur disc
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.lineWidth = 3;
        const bladeW = 14 + Math.abs(Math.sin(t * 28)) * 42;
        ctx.beginPath();
        ctx.moveTo(hx - bladeW, hy - 14);
        ctx.lineTo(hx + bladeW, hy - 14);
        ctx.stroke();
      }

      if (label) {
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        ctx.fillRect(8, h - 24, w - 16, 18);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(label.slice(0, 44), 13, h - 11);
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [theme, isPlaying, speed, label]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={190}
      onClick={onTogglePlay}
      className={className}
    />
  );
};

// ============================================================================
// REAL WHATSAPP MESSENGER
// ============================================================================

interface WaMessage {
  id: string;
  fromMe: boolean;
  text: string;
  time: string;
  voiceSec?: number;
  photoUrl?: string;
  locationCard?: MapLocationDef;
  reactions?: string[];
}

interface WaChat {
  id: string;
  name: string;
  role: string;
  avatarBg: string;
  initials: string;
  online: boolean;
  unread: number;
  actionLabel?: string;
  externalPhone?: string;
  isRealPhone?: boolean;
  messages: WaMessage[];
}

export const WhatsAppApp: React.FC<SocialAppSharedProps> = ({
  hud,
  photos,
  onPlayTone,
  onSetWaypoint,
  onSwitchProtagonist,
  onCallMechanic,
  onBribePolice,
  onCallCab,
}) => {
  const {
    config: phoneConfig,
    realWhatsAppThreads,
    importWhatsAppChatFile,
  } = usePhoneLink();
  const realPhotos = phoneConfig.realGalleryPhotos ?? [];
  const allPhotos = realPhotos.length > 0 ? [...realPhotos, ...photos] : photos;

  const partnerName = hud.activeProtagonist === 'jason' ? 'Lucia Caminos' : 'Jason Duval';
  const partnerInitials = hud.activeProtagonist === 'jason' ? 'LC' : 'JD';
  const defaultVehicle = hud.ownedVehicles[0] ?? 'tailgater';

  const [tab, setTab] = useState<'chats' | 'status' | 'calls'>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [typingChatId, setTypingChatId] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);
  const [activeStatusIdx, setActiveStatusIdx] = useState<number | null>(null);
  const [statusReply, setStatusReply] = useState('');
  const [callSession, setCallSession] = useState<{
    name: string;
    initials: string;
    avatarBg: string;
    video: boolean;
    seconds: number;
    muted: boolean;
  } | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [chats, setChats] = useState<WaChat[]>(() => [
    {
      id: 'partner',
      name: partnerName,
      role: 'Co-Protagonist · online',
      avatarBg: '#e11d48',
      initials: partnerInitials,
      online: true,
      unread: 1,
      actionLabel: 'Swap Character [C]',
      messages: [
        {
          id: 'm1',
          fromMe: false,
          text: `Posted up near ${hud.currentLocationName}. Drop a pin or swap lead whenever you are ready.`,
          time: hud.timeFormatted,
        },
        {
          id: 'm1_voice',
          fromMe: false,
          text: 'Voice message · Watch out around Legion Square choppers.',
          voiceSec: 9,
          time: hud.timeFormatted,
        },
        {
          id: 'm2',
          fromMe: true,
          text: 'Copy that, keeping the Galaxy S26 Ultra on encrypted chat.',
          time: hud.timeFormatted,
          reactions: ['🔥'],
        },
      ],
    },
    {
      id: 'johnny',
      name: 'Johnny on the Spot',
      role: 'Custom Auto & EV Valet',
      avatarBg: '#059669',
      initials: 'JS',
      online: true,
      unread: 0,
      actionLabel: `Deliver ${VEHICLE_SPECS[defaultVehicle].name}`,
      messages: [
        {
          id: 'j1',
          fromMe: false,
          text: 'All EV batteries topped up at Coil Supercharger and petrol tanks full. Tap Deliver anytime.',
          time: '09:12',
        },
      ],
    },
    {
      id: 'lester',
      name: 'Lester Crest',
      role: 'Fixer · LSPD Radar Sweep',
      avatarBg: '#d97706',
      initials: 'LC',
      online: true,
      unread: 1,
      actionLabel: 'Clear Wanted Level ($500)',
      messages: [
        {
          id: 'l1',
          fromMe: false,
          text: 'Police scanners are hot today. Message me if LSPD locks onto your plates.',
          time: '08:40',
        },
      ],
    },
    {
      id: 'cab',
      name: 'Downtown Cab Dispatch',
      role: 'LSIA & Downtown Express',
      avatarBg: '#0284c7',
      initials: 'DC',
      online: true,
      unread: 0,
      actionLabel: 'Book Cab to Downtown ($75)',
      messages: [
        {
          id: 'c1',
          fromMe: false,
          text: '24/7 pickups at Rockford Plaza Mall, Oriental Cinema & LSIA.',
          time: '07:55',
          locationCard: MAP_LOCATIONS[1],
        },
      ],
    },
  ]);

  const callHistory = useMemo(
    () => [
      { id: 'partner', name: partnerName, initials: partnerInitials, bg: '#e11d48', sub: 'Today, 09:14 · Incoming (2m 18s)', video: true },
      { id: 'johnny', name: 'Johnny on the Spot', initials: 'JS', bg: '#059669', sub: 'Today, 08:48 · Outgoing (44s)', video: false },
      { id: 'lester', name: 'Lester Crest', initials: 'LC', bg: '#d97706', sub: 'Yesterday · Encrypted Voice', video: false },
    ],
    [partnerName, partnerInitials]
  );

  const statuses = useMemo(
    () => [
      {
        chatId: 'partner',
        name: partnerName,
        loc: 'Vinewood Hills Overlook',
        time: '8m ago',
        img: photos[0] ?? MAP_LOCATIONS[0].imageUrl,
        note: 'Overlooking Downtown skyline & Rockford Mall.',
      },
      {
        chatId: 'cab',
        name: 'Downtown Cab Dispatch',
        loc: 'Los Solis Union Station',
        time: '24m ago',
        img: MAP_LOCATIONS[1].imageUrl,
        note: 'Pacific Express bullet train rolling past Platform 1.',
      },
      {
        chatId: 'lester',
        name: 'LSIA Flight Ops',
        loc: 'Runway 24L',
        time: '42m ago',
        img: MAP_LOCATIONS[3].imageUrl,
        note: 'Shamal private jets prepped on Hangar Row.',
      },
    ],
    [partnerName, photos]
  );

  useEffect(() => {
    if (!callSession) return;
    const id = window.setInterval(() => {
      setCallSession((prev) => (prev ? { ...prev, seconds: prev.seconds + 1 } : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [Boolean(callSession)]);

  useEffect(() => {
    if (!playingVoiceId) return;
    const id = window.setTimeout(() => setPlayingVoiceId(null), 3200);
    return () => window.clearTimeout(id);
  }, [playingVoiceId]);

  const importedThreadChats = useMemo<WaChat[]>(() => {
    const fromTxt: WaChat[] = realWhatsAppThreads.map((th) => ({
      id: th.id,
      name: th.title,
      role: 'Real Phone WhatsApp Chat',
      avatarBg: '#16a34a',
      initials: th.title
        .split(/\s+/)
        .map((w) => w[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'WA',
      online: true,
      unread: 0,
      externalPhone: th.phone,
      isRealPhone: true,
      messages: th.messages.map((m) => ({
        id: m.id,
        fromMe: m.fromMe,
        text: m.fromMe ? m.text : `${m.sender}: ${m.text}`,
        time: m.time,
      })),
    }));

    const fromContacts: WaChat[] = phoneConfig.personalContacts.map((c) => ({
      id: `real_contact_${c.id}`,
      name: c.name,
      role: `My Phone · ${c.phone}`,
      avatarBg: '#0d9488',
      initials: c.name
        .split(/\s+/)
        .map((w) => w[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'CT',
      online: true,
      unread: 0,
      externalPhone: c.phone,
      isRealPhone: true,
      messages: [
        {
          id: `rc_intro_${c.id}`,
          fromMe: false,
          text: `Synced from your real phone (${c.phone}). Send a message here or open real WhatsApp.`,
          time: hud.timeFormatted,
        },
      ],
    }));

    return [...fromTxt, ...fromContacts];
  }, [realWhatsAppThreads, phoneConfig.personalContacts, hud.timeFormatted]);

  const combinedChats = useMemo(
    () => [...importedThreadChats, ...chats],
    [importedThreadChats, chats]
  );

  const activeChat = combinedChats.find((c) => c.id === activeChatId) ?? null;

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return combinedChats;
    return combinedChats.filter((c) => {
      const name = (c.id === 'partner' ? partnerName : c.name).toLowerCase();
      return name.includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q));
    });
  }, [combinedChats, partnerName, searchQuery]);

  const appendReply = (targetChatId: string, newMsg: WaMessage) => {
    const replyMap: Record<string, string> = {
      partner: `Got it — watching ${hud.currentLocationName} (${hud.timeFormatted}). Ready to swap anytime.`,
      johnny: 'Say no more, pulling the keys from the garage rack right now!',
      lester: 'Routing your signal through three proxies. Watch your minimap.',
      cab: 'Driver assigned — yellow cab is waiting outside your curb.',
    };

    setChats((prev) =>
      prev.map((c) =>
        c.id === targetChatId ? { ...c, unread: 0, messages: [...c.messages, newMsg] } : c
      )
    );
    setTypingChatId(targetChatId);

    window.setTimeout(() => {
      const autoReply: WaMessage = {
        id: `r_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        fromMe: false,
        text: replyMap[targetChatId] ?? 'Copy that.',
        time: hud.timeFormatted,
      };
      setChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId ? { ...c, messages: [...c.messages, autoReply] } : c
        )
      );
      setTypingChatId((cur) => (cur === targetChatId ? null : cur));
      onPlayTone('tap');
    }, 650);
  };

  const sendMessage = (textToSend?: string, extra?: Partial<WaMessage>) => {
    const clean = (textToSend ?? draft).trim();
    if ((!clean && !extra?.photoUrl && !extra?.locationCard && !extra?.voiceSec) || !activeChat) {
      return;
    }
    onPlayTone('confirm');
    const newMsg: WaMessage = {
      id: `u_${Date.now()}`,
      fromMe: true,
      text: clean || (extra?.voiceSec ? 'Voice Note' : extra?.photoUrl ? 'Camera Snap' : 'Shared GPS Pin'),
      time: hud.timeFormatted,
      ...extra,
    };
    appendReply(activeChat.id, newMsg);
    if (!textToSend) setDraft('');
  };

  const toggleReaction = (chatId: string, msgId: string, emoji: string) => {
    onPlayTone('tap');
    setChats((prev) =>
      prev.map((c) =>
        c.id !== chatId
          ? c
          : {
              ...c,
              messages: c.messages.map((m) => {
                if (m.id !== msgId) return m;
                const existing = m.reactions ?? [];
                const next = existing.includes(emoji)
                  ? existing.filter((e) => e !== emoji)
                  : [...existing, emoji];
                return { ...m, reactions: next };
              }),
            }
      )
    );
    setReactPickerMsgId(null);
  };

  const triggerChatAction = (chatId: string) => {
    setActionMsg(null);
    if (chatId === 'partner') {
      onPlayTone('confirm');
      onSwitchProtagonist();
      setActionMsg('Switched active protagonist.');
    } else if (chatId === 'johnny') {
      const res = onCallMechanic(defaultVehicle);
      onPlayTone(res.ok ? 'confirm' : 'alert');
      setActionMsg(res.message);
    } else if (chatId === 'lester') {
      const res = onBribePolice();
      onPlayTone(res.ok ? 'confirm' : 'alert');
      setActionMsg(res.message);
    } else if (chatId === 'cab') {
      const res = onCallCab(MAP_LOCATIONS[1]);
      onPlayTone(res.ok ? 'confirm' : 'alert');
      setActionMsg(res.message);
    }
  };

  const startCall = (name: string, initials: string, avatarBg: string, video: boolean) => {
    onPlayTone('ring');
    setCallSession({ name, initials, avatarBg, video, seconds: 0, muted: false });
  };

  const fmtCallSec = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="relative flex flex-col h-full bg-[#111b21]" data-app-screen="whatsapp">
      {/* Live Voice / Video Call Screen Overlay */}
      {callSession && (
        <div className="absolute inset-0 z-30 bg-[#0b141a] flex flex-col items-center justify-between p-5">
          <div className="text-center space-y-1 pt-4">
            <div className="text-[10px] text-emerald-400 font-semibold">
              {callSession.video ? 'End-to-End Encrypted Video Call' : 'End-to-End Encrypted Voice Call'}
            </div>
            <div className="text-base font-bold text-white">{callSession.name}</div>
            <div className="text-xs font-mono-hud text-zinc-300 tabular-nums">
              {callSession.seconds < 2 ? 'Ringing...' : fmtCallSec(callSession.seconds)}
            </div>
          </div>

          {callSession.video ? (
            <div className="w-full h-36 rounded-2xl overflow-hidden border border-zinc-700 relative bg-zinc-900">
              <img
                src={photos[0] ?? MAP_LOCATIONS[0].imageUrl}
                alt="Video Feed"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover block"
              />
              <div className="absolute bottom-2 right-2 w-12 h-16 rounded-xl border border-zinc-500 overflow-hidden bg-zinc-950 flex items-center justify-center text-xs font-bold text-white">
                YOU
              </div>
            </div>
          ) : (
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-lg border-2 border-emerald-400/40"
              style={{ backgroundColor: callSession.avatarBg }}
            >
              {callSession.initials}
            </div>
          )}

          <div className="w-full flex items-center justify-center gap-5 pb-3">
            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                setCallSession((prev) => (prev ? { ...prev, muted: !prev.muted } : null));
              }}
              aria-label="Toggle Mute Call"
              className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
                callSession.muted ? 'bg-zinc-200 text-zinc-950' : 'bg-zinc-800 text-zinc-100'
              }`}
            >
              {callSession.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                onPlayTone('alert');
                setCallSession(null);
              }}
              aria-label="End WhatsApp Call"
              className="w-12 h-12 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer shadow"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                setCallSession((prev) => (prev ? { ...prev, video: !prev.video } : null));
              }}
              aria-label="Toggle Video"
              className="w-11 h-11 rounded-full bg-zinc-800 text-zinc-100 flex items-center justify-center cursor-pointer"
            >
              <Video className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {activeChat ? (
        <div className="flex flex-col h-full bg-[#0b141a]" data-whatsapp-thread={activeChat.id}>
          <div className="px-2.5 py-2 bg-[#202c33] border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setActiveChatId(null);
                  setActionMsg(null);
                  setReactPickerMsgId(null);
                }}
                className="text-zinc-300 hover:text-white text-xs font-bold cursor-pointer px-1"
                aria-label="Back to WhatsApp Chats"
              >
                ←
              </button>
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                style={{ backgroundColor: activeChat.avatarBg }}
              >
                {activeChat.id === 'partner' ? partnerInitials : activeChat.initials}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-zinc-100 truncate">
                  {activeChat.id === 'partner' ? partnerName : activeChat.name}
                </div>
                <div className="text-[9px] text-emerald-400 truncate">
                  {typingChatId === activeChat.id ? 'typing...' : activeChat.role}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="WhatsApp Video Call"
                onClick={() =>
                  startCall(
                    activeChat.id === 'partner' ? partnerName : activeChat.name,
                    activeChat.id === 'partner' ? partnerInitials : activeChat.initials,
                    activeChat.avatarBg,
                    true
                  )
                }
                className="p-1.5 rounded-lg hover:bg-zinc-700 text-zinc-200 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="WhatsApp Voice Call"
                onClick={() =>
                  startCall(
                    activeChat.id === 'partner' ? partnerName : activeChat.name,
                    activeChat.id === 'partner' ? partnerInitials : activeChat.initials,
                    activeChat.avatarBg,
                    false
                  )
                }
                className="p-1.5 rounded-lg hover:bg-zinc-700 text-zinc-200 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {activeChat.externalPhone && buildWhatsAppExternalUrl(activeChat.externalPhone) && (
            <div className="px-2.5 py-1.5 bg-[#111b21] border-b border-zinc-800 flex gap-1.5 shrink-0">
              <a
                href={buildWhatsAppExternalUrl(activeChat.externalPhone) ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-1 px-2 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-zinc-950 text-[10px] font-bold text-center"
              >
                Open Real WhatsApp
              </a>
              <a
                href={`tel:${sanitizeDialDigits(activeChat.externalPhone)}`}
                className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[10px] font-bold"
              >
                Call
              </a>
            </div>
          )}

          {activeChat.actionLabel && (
            <div className="px-2.5 py-1.5 bg-[#111b21] border-b border-zinc-800 shrink-0">
              <button
                type="button"
                onClick={() => triggerChatAction(activeChat.id)}
                className="w-full py-1 px-2 rounded-lg bg-[#00a884] hover:bg-[#06cf9c] text-zinc-950 text-[10px] font-bold cursor-pointer"
              >
                {activeChat.actionLabel}
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
            {activeChat.messages.map((m) => {
              const isVoicePlaying = playingVoiceId === m.id;
              return (
                <div key={m.id} className={`flex flex-col ${m.fromMe ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`relative max-w-[84%] px-2.5 py-1.5 rounded-xl text-[10px] leading-snug ${
                      m.fromMe ? 'bg-[#005c4b] text-zinc-100' : 'bg-[#202c33] text-zinc-100'
                    }`}
                  >
                    {m.photoUrl && (
                      <img
                        src={m.photoUrl}
                        alt="Shared Snap"
                        referrerPolicy="no-referrer"
                        className="w-full h-24 object-cover rounded-lg mb-1 block"
                      />
                    )}
                    {m.locationCard && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlayTone('confirm');
                          onSetWaypoint(m.locationCard!);
                        }}
                        className="w-full mb-1 p-1.5 rounded-lg bg-zinc-950/70 border border-emerald-500/40 flex items-center gap-1.5 text-left cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold text-emerald-300 truncate">
                            {m.locationCard.name}
                          </div>
                          <div className="text-[8px] text-zinc-400">Tap to set GPS route</div>
                        </div>
                      </button>
                    )}
                    {m.voiceSec ? (
                      <button
                        type="button"
                        onClick={() => {
                          onPlayTone('tap');
                          setPlayingVoiceId(isVoicePlaying ? null : m.id);
                        }}
                        className="flex items-center gap-2 py-0.5 cursor-pointer"
                      >
                        <span className="w-6 h-6 rounded-full bg-[#00a884] text-zinc-950 flex items-center justify-center shrink-0">
                          {isVoicePlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
                        </span>
                        <span className="flex items-center gap-0.5">
                          {[3, 6, 9, 5, 8, 4, 7, 5, 9, 4, 6].map((barH, bi) => (
                            <span
                              key={bi}
                              className={`w-0.5 rounded-full transition-colors ${
                                isVoicePlaying ? 'bg-emerald-300' : 'bg-zinc-400'
                              }`}
                              style={{ height: `${barH + 4}px` }}
                            />
                          ))}
                        </span>
                        <span className="text-[9px] font-mono-hud tabular-nums text-zinc-200">
                          0:{String(m.voiceSec).padStart(2, '0')}
                        </span>
                      </button>
                    ) : (
                      <div>{m.text}</div>
                    )}

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setReactPickerMsgId(reactPickerMsgId === m.id ? null : m.id)
                        }
                        aria-label="React to message"
                        className="text-zinc-300/70 hover:text-white cursor-pointer"
                      >
                        <Smile className="w-2.5 h-2.5" />
                      </button>
                      <div className="flex items-center gap-1 text-[8px] text-zinc-300/80 font-mono-hud">
                        <span>{m.time}</span>
                        {m.fromMe && <CheckCheck className="w-2.5 h-2.5 text-sky-400" />}
                      </div>
                    </div>

                    {reactPickerMsgId === m.id && (
                      <div className="mt-1 flex gap-1 bg-zinc-950 border border-zinc-700 rounded-lg px-1.5 py-0.5">
                        {['👍', '❤️', '😂', '🔥'].map((emo) => (
                          <button
                            key={emo}
                            type="button"
                            onClick={() => toggleReaction(activeChat.id, m.id, emo)}
                            className="text-[11px] hover:scale-125 transition-transform cursor-pointer"
                          >
                            {emo}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {m.reactions && m.reactions.length > 0 && (
                    <div className="px-1.5 py-0.5 -mt-1 rounded-md bg-zinc-900 border border-zinc-700 text-[9px]">
                      {m.reactions.join(' ')}
                    </div>
                  )}
                </div>
              );
            })}
            {actionMsg && (
              <div className="p-1.5 rounded-lg bg-zinc-900 border border-emerald-500/40 text-[10px] text-emerald-300 text-center">
                {actionMsg}
              </div>
            )}
          </div>

          <div className="px-2 pt-1 flex items-center gap-1 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() =>
                sendMessage('Shared my live GPS pin.', {
                  locationCard: {
                    id: 'live_pin',
                    name: hud.currentLocationName,
                    district: 'Los Solis Live GPS',
                    subtitle: 'Current Coordinates',
                    category: 'urban',
                    x: hud.playerX,
                    z: hud.playerZ,
                    imageUrl: MAP_LOCATIONS[1].imageUrl,
                    accentColor: '#10b981',
                    radarCode: 'G',
                  },
                })
              }
              className="px-2 py-0.5 rounded-lg bg-[#202c33] hover:bg-zinc-700 text-[9px] text-emerald-300 flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <MapPin className="w-2.5 h-2.5" /> GPS Pin
            </button>
            <button
              type="button"
              onClick={() =>
                sendMessage('Sent a snapshot.', {
                  photoUrl: photos[0] ?? MAP_LOCATIONS[1].imageUrl,
                })
              }
              className="px-2 py-0.5 rounded-lg bg-[#202c33] hover:bg-zinc-700 text-[9px] text-sky-300 flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Camera className="w-2.5 h-2.5" /> Photo
            </button>
            <button
              type="button"
              onClick={() => sendMessage('Voice note', { voiceSec: 7 })}
              className="px-2 py-0.5 rounded-lg bg-[#202c33] hover:bg-zinc-700 text-[9px] text-amber-300 flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Mic className="w-2.5 h-2.5" /> Voice
            </button>
            {['On my way', 'Send wheels'].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendMessage(chip)}
                className="px-2 py-0.5 rounded-lg bg-[#202c33] hover:bg-zinc-700 text-[9px] text-zinc-200 shrink-0 cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2 flex items-center gap-1.5 shrink-0"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={stopGameHotkeys}
              placeholder="Message..."
              aria-label="WhatsApp message input"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-full bg-[#202c33] border border-zinc-700 text-[11px] text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              aria-label="Send WhatsApp Message"
              className="w-7 h-7 rounded-full bg-[#00a884] hover:bg-[#06cf9c] text-zinc-950 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <>
          <div className="px-3 py-2 bg-[#202c33] border-b border-zinc-800 space-y-1.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <WhatsAppIcon className="w-4 h-4" />
                <span className="text-xs font-bold text-[#25D366]">WhatsApp</span>
              </div>
              <div className="flex items-center gap-1.5">
                <label className="px-1.5 py-0.5 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-[8px] font-bold text-emerald-200 cursor-pointer">
                  + Import .txt
                  <input
                    type="file"
                    accept=".txt,text/plain"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const res = await importWhatsAppChatFile(file);
                      onPlayTone(res.ok ? 'confirm' : 'alert');
                      setActionMsg(res.message);
                      e.target.value = '';
                    }}
                  />
                </label>
                <span className="text-[9px] text-zinc-400 font-mono-hud">{hud.timeFormatted}</span>
              </div>
            </div>
            {tab === 'chats' && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#111b21] border border-zinc-700/70">
                <Search className="w-3 h-3 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={stopGameHotkeys}
                  placeholder="Search real & encrypted chats..."
                  aria-label="Search WhatsApp Chats"
                  className="w-full min-w-0 bg-transparent text-[10px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {tab === 'chats' &&
              filteredChats.map((c) => {
                const last = c.messages[c.messages.length - 1];
                const name = c.id === 'partner' ? partnerName : c.name;
                const initials = c.id === 'partner' ? partnerInitials : c.initials;
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-whatsapp-chat={c.id}
                    onClick={() => {
                      onPlayTone('tap');
                      setChats((prev) =>
                        prev.map((item) => (item.id === c.id ? { ...item, unread: 0 } : item))
                      );
                      setActiveChatId(c.id);
                    }}
                    className="w-full p-2 rounded-xl bg-[#202c33]/85 hover:bg-[#202c33] border border-zinc-800 flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                      style={{ backgroundColor: c.avatarBg }}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-zinc-100 truncate">
                          {name}
                          {c.isRealPhone && (
                            <span className="ml-1 text-[8px] font-mono-hud text-emerald-300">
                              [REAL]
                            </span>
                          )}
                        </span>
                        <span className="text-[9px] font-mono-hud text-emerald-400 shrink-0 tabular-nums">
                          {last?.time}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1 min-w-0">
                          {last?.fromMe && <CheckCheck className="w-3 h-3 text-sky-400 shrink-0" />}
                          {last?.voiceSec && <Mic className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
                          <span className="truncate">{last?.text}</span>
                        </div>
                        {c.unread > 0 && (
                          <span className="text-[9px] font-bold font-mono-hud text-emerald-400 shrink-0 tabular-nums">
                            ({c.unread})
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}

            {tab === 'status' && (
              <div className="space-y-2">
                {activeStatusIdx !== null && statuses[activeStatusIdx] && (
                  <div className="p-2 rounded-xl bg-zinc-950 border border-emerald-500/50 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold text-emerald-400">
                        {statuses[activeStatusIdx].name} · {statuses[activeStatusIdx].loc}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveStatusIdx(null)}
                        className="text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <img
                      src={statuses[activeStatusIdx].img}
                      alt={statuses[activeStatusIdx].loc}
                      referrerPolicy="no-referrer"
                      className="w-full h-28 object-cover rounded-lg block"
                    />
                    <p className="text-[10px] text-zinc-200">{statuses[activeStatusIdx].note}</p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const st = statuses[activeStatusIdx];
                        if (!statusReply.trim() || !st) return;
                        onPlayTone('confirm');
                        appendReply(st.chatId, {
                          id: `st_${Date.now()}`,
                          fromMe: true,
                          text: `Replied to Status: "${statusReply.trim()}"`,
                          time: hud.timeFormatted,
                        });
                        setStatusReply('');
                        setActiveStatusIdx(null);
                        setActiveChatId(st.chatId);
                        setTab('chats');
                      }}
                      className="flex gap-1"
                    >
                      <input
                        type="text"
                        value={statusReply}
                        onChange={(e) => setStatusReply(e.target.value)}
                        onKeyDown={stopGameHotkeys}
                        placeholder="Reply to status..."
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#202c33] text-[10px] text-zinc-100 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-2 py-1 rounded-lg bg-[#00a884] text-zinc-950 text-[9px] font-bold cursor-pointer"
                      >
                        Reply
                      </button>
                    </form>
                  </div>
                )}

                {statuses.map((st, idx) => (
                  <button
                    key={st.name}
                    type="button"
                    onClick={() => {
                      onPlayTone('tap');
                      setActiveStatusIdx(idx);
                    }}
                    className="w-full p-2 rounded-xl bg-[#202c33] hover:bg-zinc-800 border border-zinc-800 flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <span className="p-[2px] rounded-full border-2 border-[#00a884] shrink-0">
                      <img
                        src={st.img}
                        alt={st.loc}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover block"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-emerald-400 truncate">{st.name}</span>
                        <span className="text-[9px] text-zinc-400">{st.time}</span>
                      </div>
                      <p className="text-[10px] text-zinc-300 truncate">{st.note}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {tab === 'calls' && (
              <div className="space-y-1.5">
                {callHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-2 rounded-xl bg-[#202c33] border border-zinc-800 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: item.bg }}
                      >
                        {item.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-zinc-100 truncate">{item.name}</div>
                        <div className="text-[9px] text-zinc-400 truncate">{item.sub}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Call ${item.name}`}
                      onClick={() => startCall(item.name, item.initials, item.bg, item.video)}
                      className="p-2 rounded-lg bg-[#00a884]/15 hover:bg-[#00a884]/30 text-emerald-400 cursor-pointer shrink-0"
                    >
                      {item.video ? <Video className="w-3.5 h-3.5" /> : <PhoneCall className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Tab Bar */}
          <div className="grid grid-cols-3 bg-[#202c33] border-t border-zinc-800 shrink-0">
            {(
              [
                ['chats', 'Chats', MessageCircle],
                ['status', 'Status', Camera],
                ['calls', 'Calls', Phone],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setTab(id);
                }}
                className={`py-2 flex flex-col items-center gap-0.5 text-[9px] font-bold cursor-pointer ${
                  tab === id ? 'text-[#25D366]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

// ============================================================================
// REAL YOUTUBE (HOME + SHORTS + SUBS + LIVE WEB)
// ============================================================================

interface YtVideo {
  id: string;
  title: string;
  channel: string;
  views: string;
  duration: string;
  durationSec: number;
  category: 'cars' | 'transit' | 'music';
  theme: VideoSceneTheme;
  thumbUrl: string;
  baseLikes: number;
  location?: MapLocationDef;
  radioIdx?: number;
}

const YOUTUBE_VIDEOS: YtVideo[] = [
  {
    id: 'yt_train',
    title: 'Pacific Express Bullet Train · Union Station to LSIA Cab View',
    channel: 'Leonida Railfan 4K',
    views: '418K views',
    duration: '04:15',
    durationSec: 255,
    category: 'transit',
    theme: 'train',
    thumbUrl: MAP_LOCATIONS[1].imageUrl,
    baseLikes: 18400,
    location: {
      id: RAILWAY_STATIONS[0].id,
      name: RAILWAY_STATIONS[0].name,
      district: RAILWAY_STATIONS[0].lineName,
      subtitle: RAILWAY_STATIONS[0].subtitle,
      category: 'urban',
      x: RAILWAY_STATIONS[0].x,
      z: RAILWAY_STATIONS[0].z,
      imageUrl: MAP_LOCATIONS[1].imageUrl,
      accentColor: RAILWAY_STATIONS[0].accentColor,
      radarCode: 'R',
    },
  },
  {
    id: 'yt_ev',
    title: 'Coil Raiden GT EV vs Pegassi Tezeract · Downtown Drag Test',
    channel: 'Los Solis Motorsport',
    views: '892K views',
    duration: '06:40',
    durationSec: 400,
    category: 'cars',
    theme: 'supercar',
    thumbUrl: MAP_LOCATIONS[0].imageUrl,
    baseLikes: 42100,
    location: MAP_LOCATIONS[1],
  },
  {
    id: 'yt_lsia',
    title: 'LSIA Runway 24L Widebody Takeoff & ATC Tower Tour',
    channel: 'AeroSpotter LS',
    views: '265K views',
    duration: '03:28',
    durationSec: 208,
    category: 'transit',
    theme: 'flight',
    thumbUrl: MAP_LOCATIONS[3].imageUrl,
    baseLikes: 12900,
    location: MAP_LOCATIONS[3],
  },
  {
    id: 'yt_music',
    title: 'Radio Los Solis · Sunset Boulevard Chill Drive Mix',
    channel: 'West Coast Classics FM',
    views: '1.4M views',
    duration: '52:00',
    durationSec: 3120,
    category: 'music',
    theme: 'music',
    thumbUrl: MAP_LOCATIONS[2].imageUrl,
    baseLikes: 96300,
    radioIdx: 0,
  },
  {
    id: 'yt_chiliad',
    title: 'Mount Chiliad North Ridge Climb in Vapid Sandking XL',
    channel: 'Alamo Off-Road',
    views: '194K views',
    duration: '08:12',
    durationSec: 492,
    category: 'cars',
    theme: 'chiliad',
    thumbUrl: MAP_LOCATIONS[7].imageUrl,
    baseLikes: 9800,
    location: MAP_LOCATIONS[7],
  },
];

interface YtShort {
  id: string;
  title: string;
  channel: string;
  theme: VideoSceneTheme;
  likes: number;
  comments: number;
  location: MapLocationDef;
}

const YOUTUBE_SHORTS: YtShort[] = [
  {
    id: 'short_train',
    title: 'Bullet train flyby under Rockford Skybridge! 🚄 #LosSolis',
    channel: '@LeonidaRailfan',
    theme: 'train',
    likes: 48200,
    comments: 612,
    location: MAP_LOCATIONS[1],
  },
  {
    id: 'short_heli',
    title: 'Zero-emission Volito Electric Helicopter Maze Bank drop 🚁',
    channel: '@VolitoEV',
    theme: 'heli',
    likes: 31900,
    comments: 420,
    location: MAP_LOCATIONS[1],
  },
  {
    id: 'short_mall',
    title: 'Inside Rockford Plaza Mall Grand Glass Atrium ✨',
    channel: '@LosSolisDaily',
    theme: 'mall',
    likes: 19400,
    comments: 218,
    location: MAP_LOCATIONS[1],
  },
  {
    id: 'short_pier',
    title: 'Del Perro Pier Ferris Wheel glowing at golden hour 🎡',
    channel: '@VespucciVibes',
    theme: 'pier',
    likes: 76500,
    comments: 940,
    location: MAP_LOCATIONS[2],
  },
  {
    id: 'short_drag',
    title: '185 MPH Downtown sprint on fresh rain slick asphalt 🔥',
    channel: '@LosSolisMotorsport',
    theme: 'supercar',
    likes: 64100,
    comments: 803,
    location: MAP_LOCATIONS[0],
  },
];

export const YouTubeApp: React.FC<SocialAppSharedProps> = ({
  onPlayTone,
  onSetWaypoint,
  onSelectRadio,
}) => {
  const {
    googleAccessToken,
    realPhoneVideos,
    grantGoogleAppPermissions,
    importMediaFiles,
  } = usePhoneLink();

  const [navTab, setNavTab] = useState<'home' | 'shorts' | 'subs' | 'live'>('home');
  const [liveSubTab, setLiveSubTab] = useState<'search' | 'my_yt' | 'phone_videos'>('search');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'cars' | 'transit' | 'music'>('all');
  const [activeId, setActiveId] = useState<string>(YOUTUBE_VIDEOS[0].id);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const [expandedPlayer, setExpandedPlayer] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(42);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [dislikedIds, setDislikedIds] = useState<Record<string, boolean>>({});
  const [subbedChannels, setSubbedChannels] = useState<Record<string, boolean>>({
    'Leonida Railfan 4K': true,
  });
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [comments, setComments] = useState<Record<string, string[]>>({
    yt_train: ['Just watched the bullet train clear Union Station gates!'],
    yt_ev: ['350kW Coil Supercharger in Downtown charges fast.'],
  });

  // Shorts state
  const [shortIdx, setShortIdx] = useState(0);
  const [shortPlaying, setShortPlaying] = useState(true);
  const [shortLikes, setShortLikes] = useState<Record<string, boolean>>({});
  const [shortDislikes, setShortDislikes] = useState<Record<string, boolean>>({});
  const [shortCommentsOpen, setShortCommentsOpen] = useState(false);
  const [shortCommentDraft, setShortCommentDraft] = useState('');
  const [shortCommentList, setShortCommentList] = useState<Record<string, string[]>>({
    short_train: ['That speed through Downtown crosses every block in seconds!'],
  });

  // Real YouTube search + My YouTube OAuth + Archive fallback state
  const [realYtVideos, setRealYtVideos] = useState<RealYouTubeItem[]>([]);
  const [activeRealYtId, setActiveRealYtId] = useState<string | null>(null);
  const [myLikedYt, setMyLikedYt] = useState<RealYouTubeItem[]>([]);
  const [mySubsYt, setMySubsYt] = useState<Array<{ id: string; title: string; thumbUrl: string }>>([]);
  const [activePhoneVideoId, setActivePhoneVideoId] = useState<string | null>(null);
  const [liveVideos, setLiveVideos] = useState<LiveArchiveVideo[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const activeVideo = YOUTUBE_VIDEOS.find((v) => v.id === activeId) ?? YOUTUBE_VIDEOS[0];
  const activeRealYt =
    myLikedYt.find((v) => v.videoId === activeRealYtId) ??
    realYtVideos.find((v) => v.videoId === activeRealYtId) ??
    (liveSubTab === 'my_yt' ? myLikedYt[0] : realYtVideos[0]) ??
    null;
  const activePhoneVideo =
    realPhoneVideos.find((v) => v.id === activePhoneVideoId) ?? realPhoneVideos[0] ?? null;
  const activeShort = YOUTUBE_SHORTS[shortIdx] ?? YOUTUBE_SHORTS[0];

  const runLiveVideoSearch = async (searchTerm: string) => {
    const clean = searchTerm.trim() || 'gta 6 trailer';
    setLiveLoading(true);
    setLiveError(null);
    setLiveSubTab('search');
    try {
      const ytRes = await searchRealYouTube(clean);
      setRealYtVideos(ytRes.videos);
      setActiveRealYtId(ytRes.videos[0]?.videoId ?? null);
      if (ytRes.videos.length === 0) {
        const vids = await searchLiveVideos(clean);
        setLiveVideos(vids);
      }
      onPlayTone('confirm');
    } catch (err) {
      try {
        const vids = await searchLiveVideos(clean);
        setLiveVideos(vids);
      } catch {
        // ignore secondary failure
      }
      onPlayTone('alert');
      setLiveError(err instanceof Error ? err.message : 'Unable to fetch real YouTube videos.');
    } finally {
      setLiveLoading(false);
    }
  };

  const loadMyRealYouTube = async (tokenOverride?: string | null) => {
    const tok = tokenOverride ?? googleAccessToken;
    if (!tok) return;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const data = await fetchMyYouTubeData(tok);
      setMyLikedYt(data.likedVideos);
      setMySubsYt(data.subscriptions);
      if (data.likedVideos[0]) {
        setActiveRealYtId(data.likedVideos[0].videoId);
      }
      onPlayTone('confirm');
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Could not load your YouTube data.');
      onPlayTone('alert');
    } finally {
      setLiveLoading(false);
    }
  };

  useEffect(() => {
    if (!isPlaying || (navTab !== 'home' && navTab !== 'subs')) return;
    const ms = Math.round(1000 / playbackSpeed);
    const id = window.setInterval(() => {
      setElapsedSec((prev) => (prev + 1) % activeVideo.durationSec);
    }, ms);
    return () => window.clearInterval(id);
  }, [isPlaying, navTab, playbackSpeed, activeVideo.durationSec]);

  const filtered = useMemo(
    () =>
      YOUTUBE_VIDEOS.filter((v) => {
        if (navTab === 'subs' && !subbedChannels[v.channel]) return false;
        return (
          (category === 'all' || v.category === category) &&
          (!query.trim() ||
            v.title.toLowerCase().includes(query.toLowerCase()) ||
            v.channel.toLowerCase().includes(query.toLowerCase()))
        );
      }),
    [category, query, navTab, subbedChannels]
  );

  const fmtSec = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="flex flex-col h-full bg-[#0f0f0f]" data-app-screen="youtube">
      <div className="px-3 py-2 bg-[#0f0f0f] border-b border-zinc-800 space-y-1.5 shrink-0">
        <div className="flex items-center gap-2">
          <YouTubeIcon className="w-5 h-5 shrink-0" />
          <span className="text-xs font-extrabold tracking-tight text-white">YouTube</span>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setNavTab('live');
              void runLiveVideoSearch(query || 'gta 6');
            }}
            className="flex-1 flex items-center gap-1 px-2 py-1 rounded-full bg-zinc-900 border border-zinc-700 ml-1"
          >
            <Search className="w-3 h-3 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={stopGameHotkeys}
              placeholder="Search Real YouTube..."
              aria-label="Search YouTube"
              className="w-full min-w-0 bg-transparent text-[10px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
          </form>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            data-yt-mode="city"
            onClick={() => {
              onPlayTone('tap');
              setNavTab('home');
            }}
            className={`py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
              navTab !== 'live' ? 'bg-white text-zinc-950' : 'bg-zinc-900 text-zinc-300'
            }`}
          >
            City Feed
          </button>
          <button
            type="button"
            data-yt-mode="live"
            onClick={() => {
              onPlayTone('tap');
              setNavTab('live');
              if (realYtVideos.length === 0 && !liveLoading) {
                void runLiveVideoSearch(query || 'los angeles 4k');
              }
            }}
            className={`py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
              navTab === 'live' ? 'bg-red-600 text-white' : 'bg-zinc-900 text-zinc-300'
            }`}
          >
            Real YouTube
          </button>
        </div>
      </div>

      {/* SHORTS VERTICAL PLAYER */}
      {navTab === 'shorts' && (
        <div data-yt-shorts="true" className="relative flex-1 min-h-0 bg-black flex flex-col overflow-hidden">
          <RealVideoCanvas
            theme={activeShort.theme}
            isPlaying={shortPlaying}
            onTogglePlay={() => {
              onPlayTone('tap');
              setShortPlaying((p) => !p);
            }}
            className="w-full h-full object-cover block cursor-pointer"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35" />

          {/* Up / Down Short Switcher */}
          <div className="absolute top-2.5 right-2.5 flex flex-col gap-1 z-10">
            <button
              type="button"
              aria-label="Previous Short"
              onClick={() => {
                onPlayTone('tap');
                setShortIdx((i) => (i - 1 + YOUTUBE_SHORTS.length) % YOUTUBE_SHORTS.length);
                setShortPlaying(true);
              }}
              className="w-8 h-8 rounded-full bg-black/65 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next Short"
              onClick={() => {
                onPlayTone('tap');
                setShortIdx((i) => (i + 1) % YOUTUBE_SHORTS.length);
                setShortPlaying(true);
              }}
              className="w-8 h-8 rounded-full bg-black/65 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Right Action Rail */}
          <div className="absolute right-2.5 bottom-4 flex flex-col items-center gap-2.5 z-10">
            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                setShortLikes((prev) => ({ ...prev, [activeShort.id]: !prev[activeShort.id] }));
              }}
              className="flex flex-col items-center text-white cursor-pointer"
            >
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  shortLikes[activeShort.id] ? 'bg-red-600' : 'bg-black/65'
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
              </span>
              <span className="text-[9px] font-mono-hud mt-0.5">
                {(activeShort.likes + (shortLikes[activeShort.id] ? 1 : 0)).toLocaleString()}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                setShortDislikes((prev) => ({ ...prev, [activeShort.id]: !prev[activeShort.id] }));
              }}
              className="flex flex-col items-center text-white cursor-pointer"
            >
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  shortDislikes[activeShort.id] ? 'bg-zinc-600' : 'bg-black/65'
                }`}
              >
                <ThumbsDown className="w-4 h-4" />
              </span>
              <span className="text-[9px]">Dislike</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                setShortCommentsOpen((o) => !o);
              }}
              className="flex flex-col items-center text-white cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-black/65 flex items-center justify-center">
                <MessageCircle className="w-4 h-4" />
              </span>
              <span className="text-[9px] font-mono-hud mt-0.5">
                {activeShort.comments + (shortCommentList[activeShort.id]?.length ?? 0)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onPlayTone('confirm');
                onSetWaypoint(activeShort.location);
              }}
              className="flex flex-col items-center text-white cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-sky-600 flex items-center justify-center">
                <Navigation className="w-4 h-4" />
              </span>
              <span className="text-[9px]">GPS</span>
            </button>
          </div>

          {/* Bottom Short Caption */}
          <div className="absolute left-3 right-14 bottom-3 z-10 space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-white">{activeShort.channel}</span>
              <button
                type="button"
                onClick={() => {
                  onPlayTone('confirm');
                  setSubbedChannels((prev) => ({
                    ...prev,
                    [activeShort.channel]: !prev[activeShort.channel],
                  }));
                }}
                className={`px-2 py-0.5 rounded-full text-[9px] font-bold cursor-pointer ${
                  subbedChannels[activeShort.channel]
                    ? 'bg-zinc-700 text-zinc-200'
                    : 'bg-white text-zinc-950'
                }`}
              >
                {subbedChannels[activeShort.channel] ? 'Subscribed' : 'Subscribe'}
              </button>
            </div>
            <p className="text-[11px] text-zinc-100 leading-snug">{activeShort.title}</p>
          </div>

          {/* Comments Drawer inside Shorts */}
          {shortCommentsOpen && (
            <div className="absolute inset-x-0 bottom-0 z-20 max-h-[60%] bg-zinc-950 border-t border-zinc-700 p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-zinc-200">
                <span>Short Comments</span>
                <button
                  type="button"
                  onClick={() => setShortCommentsOpen(false)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1">
                {(shortCommentList[activeShort.id] ?? []).map((cm, i) => (
                  <div key={i} className="text-[10px] text-zinc-300 bg-zinc-900 px-2 py-1 rounded-lg">
                    {cm}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!shortCommentDraft.trim()) return;
                  onPlayTone('confirm');
                  setShortCommentList((prev) => ({
                    ...prev,
                    [activeShort.id]: [shortCommentDraft.trim(), ...(prev[activeShort.id] ?? [])],
                  }));
                  setShortCommentDraft('');
                }}
                className="flex gap-1"
              >
                <input
                  type="text"
                  value={shortCommentDraft}
                  onChange={(e) => setShortCommentDraft(e.target.value)}
                  onKeyDown={stopGameHotkeys}
                  placeholder="Add comment..."
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-[10px] text-white"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded-lg bg-red-600 text-white text-[9px] font-bold cursor-pointer"
                >
                  Post
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* REAL YOUTUBE (EMBED + MY YOUTUBE + PHONE VIDEOS) */}
      {navTab === 'live' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-2 py-1.5 bg-[#121212] border-b border-zinc-800 grid grid-cols-3 gap-1 shrink-0">
            {(
              [
                ['search', 'Search YT'],
                ['my_yt', 'My YouTube'],
                ['phone_videos', `Phone (${realPhoneVideos.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setLiveSubTab(id);
                  if (id === 'my_yt' && googleAccessToken && myLikedYt.length === 0) {
                    void loadMyRealYouTube(googleAccessToken);
                  }
                }}
                className={`py-1 rounded-lg text-[9px] font-bold cursor-pointer ${
                  liveSubTab === id ? 'bg-red-600 text-white' : 'bg-zinc-900 text-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="bg-black border-b border-zinc-800 shrink-0">
            {liveSubTab === 'phone_videos' ? (
              activePhoneVideo ? (
                <div>
                  <video
                    key={activePhoneVideo.id}
                    controls
                    playsInline
                    src={activePhoneVideo.url}
                    className="w-full h-36 bg-black object-contain block"
                  />
                  <div className="p-2 bg-[#121212] text-[10px] font-bold text-white truncate">
                    {activePhoneVideo.title} · Phone Video
                  </div>
                </div>
              ) : (
                <div className="h-24 flex items-center justify-center text-[10px] text-zinc-400 px-3 text-center">
                  Import a video from your real smartphone below to watch it here.
                </div>
              )
            ) : activeRealYt && isValidYouTubeId(activeRealYt.videoId) ? (
              <div>
                <iframe
                  key={activeRealYt.videoId}
                  src={`https://www.youtube-nocookie.com/embed/${activeRealYt.videoId}?autoplay=1&rel=0`}
                  title={activeRealYt.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-36 border-0 bg-black block"
                />
                <div className="p-2 bg-[#121212] space-y-0.5">
                  <div className="text-[11px] font-bold text-zinc-100 leading-snug line-clamp-2">
                    {activeRealYt.title}
                  </div>
                  <div className="text-[9px] text-zinc-400 flex justify-between gap-2">
                    <span className="truncate">{activeRealYt.channel}</span>
                    <span className="shrink-0">{activeRealYt.views}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-24 bg-zinc-950 flex items-center justify-center text-[10px] text-zinc-400 px-3 text-center">
                {liveLoading ? 'Loading real YouTube feed...' : 'Search any video or connect your YouTube account'}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {liveSubTab === 'search' && (
              <>
                <div className="flex flex-wrap gap-1">
                  {['los angeles 4k', 'music hits', 'supercars', 'gta 6'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setQuery(preset);
                        void runLiveVideoSearch(preset);
                      }}
                      className="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[9px] text-zinc-200 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                {liveError && (
                  <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[10px] text-rose-200">
                    {liveError}
                  </div>
                )}
                {realYtVideos.map((vid) => (
                  <button
                    key={vid.videoId}
                    type="button"
                    onClick={() => {
                      onPlayTone('tap');
                      setActiveRealYtId(vid.videoId);
                    }}
                    className={`w-full p-1.5 rounded-xl border flex gap-2 text-left cursor-pointer ${
                      vid.videoId === activeRealYt?.videoId
                        ? 'bg-zinc-800 border-red-500/60'
                        : 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="relative w-20 h-12 rounded-lg overflow-hidden shrink-0 bg-zinc-950">
                      <img
                        src={vid.thumbUrl}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover block"
                      />
                      <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/85 text-[8px] font-mono-hud text-white">
                        {vid.duration}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold text-zinc-100 line-clamp-2 leading-snug">
                        {vid.title}
                      </div>
                      <div className="text-[9px] text-zinc-400 mt-0.5 truncate">
                        {vid.channel} · {vid.views}
                      </div>
                    </div>
                  </button>
                ))}
                {realYtVideos.length === 0 &&
                  liveVideos.map((vid) => (
                    <div
                      key={vid.id}
                      className="p-1.5 rounded-xl bg-zinc-900 border border-zinc-800 flex gap-2 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold text-zinc-100 truncate">{vid.title}</div>
                        <div className="text-[9px] text-zinc-400 truncate">{vid.channel}</div>
                      </div>
                    </div>
                  ))}
              </>
            )}

            {liveSubTab === 'my_yt' && (
              <div className="space-y-2">
                {!googleAccessToken ? (
                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2 text-center">
                    <p className="text-[10px] text-zinc-300 leading-snug">
                      Grant YouTube read permission to load your real subscriptions and liked videos inside your game smartphone.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await grantGoogleAppPermissions();
                        onPlayTone(res.ok ? 'confirm' : 'alert');
                        if (res.ok) {
                          void loadMyRealYouTube();
                        }
                      }}
                      className="w-full py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Connect My YouTube (With Permission)
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-emerald-400">
                        My YouTube Account Linked
                      </span>
                      <button
                        type="button"
                        onClick={() => void loadMyRealYouTube()}
                        className="text-[9px] text-sky-400 font-bold cursor-pointer"
                      >
                        Refresh
                      </button>
                    </div>
                    {mySubsYt.length > 0 && (
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {mySubsYt.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setQuery(sub.title);
                              void runLiveVideoSearch(sub.title);
                            }}
                            className="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-[9px] font-semibold text-zinc-200 shrink-0 cursor-pointer"
                          >
                            {sub.title}
                          </button>
                        ))}
                      </div>
                    )}
                    {myLikedYt.map((vid) => (
                      <button
                        key={vid.videoId}
                        type="button"
                        onClick={() => {
                          onPlayTone('tap');
                          setActiveRealYtId(vid.videoId);
                        }}
                        className={`w-full p-1.5 rounded-xl border flex gap-2 text-left cursor-pointer ${
                          vid.videoId === activeRealYt?.videoId
                            ? 'bg-zinc-800 border-red-500/60'
                            : 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        <img
                          src={vid.thumbUrl}
                          alt={vid.title}
                          referrerPolicy="no-referrer"
                          className="w-20 h-12 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-bold text-zinc-100 line-clamp-2 leading-snug">
                            {vid.title}
                          </div>
                          <div className="text-[9px] text-zinc-400 truncate">{vid.channel}</div>
                        </div>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {liveSubTab === 'phone_videos' && (
              <div className="space-y-2">
                <label className="w-full py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[10px] font-bold text-sky-300 flex items-center justify-center gap-1.5 cursor-pointer">
                  <Video className="w-3.5 h-3.5" /> Add Real Phone Video
                  <input
                    type="file"
                    accept="video/*"
                    multiple
                    className="hidden"
                    onChange={async (e) => {
                      if (!e.target.files?.length) return;
                      const res = await importMediaFiles(e.target.files);
                      onPlayTone(res.ok ? 'confirm' : 'alert');
                      e.target.value = '';
                    }}
                  />
                </label>
                {realPhoneVideos.map((pv) => (
                  <button
                    key={pv.id}
                    type="button"
                    onClick={() => {
                      onPlayTone('tap');
                      setActivePhoneVideoId(pv.id);
                    }}
                    className={`w-full p-2 rounded-xl border text-left cursor-pointer ${
                      pv.id === activePhoneVideo?.id
                        ? 'bg-zinc-800 border-red-500/60'
                        : 'bg-zinc-900 border-zinc-800'
                    }`}
                  >
                    <div className="text-[10px] font-bold text-white truncate">{pv.title}</div>
                    <div className="text-[9px] text-zinc-400">Added {pv.addedAt}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HOME & SUBSCRIPTIONS REAL VIDEO PLAYER + FEED */}
      {(navTab === 'home' || navTab === 'subs') && (
        <>
          <div className="bg-black border-b border-zinc-800 shrink-0">
            <div className={`relative overflow-hidden ${expandedPlayer ? 'h-48' : 'h-32'}`}>
              <RealVideoCanvas
                theme={activeVideo.theme}
                isPlaying={isPlaying}
                speed={playbackSpeed}
                onTogglePlay={() => {
                  onPlayTone('tap');
                  setIsPlaying((p) => !p);
                }}
                className="w-full h-full object-cover block cursor-pointer"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />

              <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setPlaybackSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1));
                  }}
                  className="px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-mono-hud font-bold cursor-pointer"
                >
                  {playbackSpeed}x
                </button>
                <button
                  type="button"
                  aria-label="Toggle Player Height"
                  onClick={() => {
                    onPlayTone('tap');
                    setExpandedPlayer((e) => !e);
                  }}
                  className="p-1 rounded bg-black/75 text-white cursor-pointer"
                >
                  {expandedPlayer ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? 'Pause Video' : 'Play Video'}
                className="absolute inset-0 m-auto w-9 h-9 rounded-full bg-red-600/90 hover:bg-red-500 text-white flex items-center justify-center shadow cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>

              <div className="absolute bottom-1 left-2 right-2 space-y-0.5">
                <div className="flex justify-between text-[9px] font-mono-hud text-zinc-200 tabular-nums">
                  <span>{isPlaying ? 'HD STREAMING' : 'PAUSED'}</span>
                  <span>
                    {fmtSec(elapsedSec)} / {activeVideo.duration}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={activeVideo.durationSec}
                  value={elapsedSec}
                  onChange={(e) => setElapsedSec(Number(e.target.value))}
                  aria-label="Seek video timeline"
                  className="w-full h-1 accent-red-600 cursor-pointer block"
                />
              </div>
            </div>

            <div className="p-2 space-y-1.5 bg-[#121212]">
              <div className="text-[11px] font-bold text-zinc-100 leading-snug">{activeVideo.title}</div>
              <div className="flex items-center justify-between gap-1 text-[9px] text-zinc-400">
                <span className="truncate">
                  {activeVideo.channel} · {activeVideo.views}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('confirm');
                    setSubbedChannels((prev) => ({
                      ...prev,
                      [activeVideo.channel]: !prev[activeVideo.channel],
                    }));
                  }}
                  className={`px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 cursor-pointer ${
                    subbedChannels[activeVideo.channel]
                      ? 'bg-zinc-700 text-zinc-200'
                      : 'bg-white text-zinc-950'
                  }`}
                >
                  {subbedChannels[activeVideo.channel] ? 'Subscribed' : 'Subscribe'}
                </button>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setLikedIds((prev) => ({ ...prev, [activeVideo.id]: !prev[activeVideo.id] }));
                    setDislikedIds((prev) => ({ ...prev, [activeVideo.id]: false }));
                  }}
                  className={`px-2 py-1 rounded-full text-[9px] font-bold flex items-center gap-1 cursor-pointer ${
                    likedIds[activeVideo.id]
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  <ThumbsUp className="w-2.5 h-2.5" />
                  {(activeVideo.baseLikes + (likedIds[activeVideo.id] ? 1 : 0)).toLocaleString()}
                </button>
                <button
                  type="button"
                  aria-label="Dislike video"
                  onClick={() => {
                    onPlayTone('tap');
                    setDislikedIds((prev) => ({ ...prev, [activeVideo.id]: !prev[activeVideo.id] }));
                    setLikedIds((prev) => ({ ...prev, [activeVideo.id]: false }));
                  }}
                  className={`px-2 py-1 rounded-full text-[9px] font-bold flex items-center gap-1 cursor-pointer ${
                    dislikedIds[activeVideo.id]
                      ? 'bg-zinc-600 text-white'
                      : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  <ThumbsDown className="w-2.5 h-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPlayTone('confirm');
                    setShareNote('Link copied to Los Solis clipboard!');
                    window.setTimeout(() => setShareNote(null), 2000);
                  }}
                  className="px-2 py-1 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[9px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-2.5 h-2.5" /> Share
                </button>
                {activeVideo.location && (
                  <button
                    type="button"
                    onClick={() => {
                      onPlayTone('confirm');
                      onSetWaypoint(activeVideo.location!);
                    }}
                    className="px-2 py-1 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-[9px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Navigation className="w-2.5 h-2.5" /> GPS Spot
                  </button>
                )}
                {activeVideo.radioIdx !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      onPlayTone('confirm');
                      onSelectRadio(activeVideo.radioIdx!);
                    }}
                    className="px-2 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[9px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Radio className="w-2.5 h-2.5" /> Tune FM
                  </button>
                )}
              </div>
              {shareNote && <div className="text-[9px] text-emerald-400">{shareNote}</div>}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            <div className="flex gap-1">
              {(
                [
                  ['all', 'All'],
                  ['cars', 'Cars & EV'],
                  ['transit', 'Trains & Air'],
                  ['music', 'Music'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setCategory(id);
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[9px] font-bold cursor-pointer ${
                    category === id ? 'bg-white text-zinc-950' : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-center text-[10px] text-zinc-400">
                Subscribe to channels to fill your Subscriptions feed.
              </div>
            ) : (
              <div className="space-y-1.5">
                {filtered.map((vid) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => {
                      onPlayTone('tap');
                      setActiveId(vid.id);
                      setElapsedSec(0);
                      setIsPlaying(true);
                    }}
                    className={`w-full p-1.5 rounded-xl border flex gap-2 text-left cursor-pointer ${
                      vid.id === activeId
                        ? 'bg-zinc-800 border-red-500/60'
                        : 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="relative w-20 h-12 rounded-lg overflow-hidden shrink-0">
                      <img
                        src={vid.thumbUrl}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover block"
                      />
                      <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/85 text-[8px] font-mono-hud text-white">
                        {vid.duration}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold text-zinc-100 line-clamp-2 leading-snug">
                        {vid.title}
                      </div>
                      <div className="text-[9px] text-zinc-400 mt-0.5 truncate">
                        {vid.channel} · {vid.views}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-1 border-t border-zinc-800 space-y-1.5">
              <div className="text-[10px] font-bold text-zinc-300">Comments</div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentDraft.trim()) return;
                  onPlayTone('confirm');
                  setComments((prev) => ({
                    ...prev,
                    [activeId]: [commentDraft.trim(), ...(prev[activeId] ?? [])],
                  }));
                  setCommentDraft('');
                }}
                className="flex gap-1"
              >
                <input
                  type="text"
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  onKeyDown={stopGameHotkeys}
                  placeholder="Add a comment..."
                  aria-label="YouTube comment"
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-[10px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded-lg bg-red-600 text-white text-[9px] font-bold cursor-pointer"
                >
                  Post
                </button>
              </form>
              {(comments[activeId] ?? []).map((cm, idx) => (
                <div key={idx} className="text-[10px] text-zinc-300 bg-zinc-900 px-2 py-1 rounded-lg">
                  {cm}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Bottom Tab Bar */}
      <div className="grid grid-cols-4 bg-[#0f0f0f] border-t border-zinc-800 shrink-0">
        {(
          [
            ['home', 'Home', Home],
            ['shorts', 'Shorts', Flame],
            ['subs', 'Subs', Users],
            ['live', 'Live Web', Volume2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              onPlayTone('tap');
              setNavTab(id);
              if (id === 'live' && liveVideos.length === 0 && !liveLoading) {
                void runLiveVideoSearch(query || 'scenic drone');
              }
            }}
            className={`py-1.5 flex flex-col items-center gap-0.5 text-[9px] font-bold cursor-pointer ${
              navTab === id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 ${navTab === id && id === 'shorts' ? 'text-red-500' : ''}`} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// REAL INSTAGRAM (HOME + EXPLORE + REELS + DM + PROFILE)
// ============================================================================

interface IgPost {
  id: string;
  handle: string;
  locationName: string;
  category: 'cars' | 'skyline' | 'aviation';
  location?: MapLocationDef;
  imageUrl: string;
  caption: string;
  baseLikes: number;
  comments: Array<{ user: string; text: string }>;
}

interface IgReel {
  id: string;
  handle: string;
  caption: string;
  theme: VideoSceneTheme;
  likes: number;
  location: MapLocationDef;
}

const IG_REELS: IgReel[] = [
  {
    id: 'reel_pier',
    handle: 'vespucci.sunset',
    caption: 'Del Perro Pier Ferris Wheel glowing over Vespucci Beach 🎡✨',
    theme: 'pier',
    likes: 14820,
    location: MAP_LOCATIONS[2],
  },
  {
    id: 'reel_super',
    handle: 'coil.motorsport',
    caption: 'Zero-to-60 launch down Downtown Avenue ⚡🚗',
    theme: 'supercar',
    likes: 22410,
    location: MAP_LOCATIONS[1],
  },
  {
    id: 'reel_mall',
    handle: 'rockford.luxury',
    caption: 'Afternoon shopping run inside Rockford Plaza Mall atrium 🛍️',
    theme: 'mall',
    likes: 9310,
    location: MAP_LOCATIONS[1],
  },
  {
    id: 'reel_lsia',
    handle: 'lsia.spotter',
    caption: 'Sunset widebody climb over LSIA Runway 24L ✈️',
    theme: 'flight',
    likes: 18900,
    location: MAP_LOCATIONS[3],
  },
];

export const InstagramApp: React.FC<SocialAppSharedProps> = ({
  hud,
  photos,
  onPlayTone,
  onSetWaypoint,
  onCapturePhoto,
}) => {
  const {
    config: phoneConfig,
    instagramProfile,
    realInstagramPosts,
    realPhoneVideos,
    importMediaFiles,
  } = usePhoneLink();
  const realPhotos = phoneConfig.realGalleryPhotos ?? [];
  const allPhotos = realPhotos.length > 0 ? [...realPhotos, ...photos] : photos;

  const defaultHandle = hud.activeProtagonist === 'jason' ? 'jason.duval' : 'lucia.caminos';
  const myHandle = instagramProfile.handle || defaultHandle;
  const [navTab, setNavTab] = useState<'home' | 'explore' | 'reels' | 'dm' | 'profile'>('home');
  const [exploreFilter, setExploreFilter] = useState<'all' | 'cars' | 'skyline' | 'aviation'>('all');
  const [exploreQuery, setExploreQuery] = useState('');
  const [posts, setPosts] = useState<IgPost[]>(() => [
    {
      id: 'ig_vinewood',
      handle: 'lucia.caminos',
      locationName: 'Vinewood Hills Overlook',
      category: 'cars',
      location: MAP_LOCATIONS[0],
      imageUrl: MAP_LOCATIONS[0].imageUrl,
      caption: 'Golden hour over Downtown Los Solis. Tailgater S tuned & ready.',
      baseLikes: 3420,
      comments: [{ user: 'jason.duval', text: 'Clean shot from the ridge.' }],
    },
    {
      id: 'ig_pier',
      handle: 'vespucci.sunset',
      locationName: 'Del Perro Pier & Vespucci',
      category: 'skyline',
      location: MAP_LOCATIONS[2],
      imageUrl: MAP_LOCATIONS[2].imageUrl,
      caption: 'Ferris wheel glowing over the Pacific boardwalk tonight.',
      baseLikes: 2190,
      comments: [{ user: 'pacific.ev', text: 'Superchargers right by the boardwalk!' }],
    },
    {
      id: 'ig_lsia',
      handle: 'lsia.spotter',
      locationName: 'LSIA Terminal 4 · Runway 24L',
      category: 'aviation',
      location: MAP_LOCATIONS[3],
      imageUrl: MAP_LOCATIONS[3].imageUrl,
      caption: 'Widebody airliner rotating off 24L past the ATC radar tower.',
      baseLikes: 1785,
      comments: [],
    },
  ]);

  const syncedRealPosts = useMemo<IgPost[]>(() => {
    const fromJson: IgPost[] = realInstagramPosts.map((rp) => ({
      id: rp.id,
      handle: rp.handle || myHandle,
      locationName: `Real Phone · ${rp.timestamp}`,
      category: 'skyline',
      imageUrl: rp.imageUrl || realPhotos[0] || MAP_LOCATIONS[1].imageUrl,
      caption: rp.caption,
      baseLikes: 1,
      comments: [],
    }));
    const fromPhotos: IgPost[] = realPhotos.map((src, i) => ({
      id: `ig_real_photo_${i}`,
      handle: myHandle,
      locationName: 'My Real Phone Gallery',
      category: 'skyline',
      imageUrl: src,
      caption: `Synced photo from ${phoneConfig.deviceName}`,
      baseLikes: 1,
      comments: [],
    }));
    return [...fromJson, ...fromPhotos, ...posts];
  }, [realInstagramPosts, realPhotos, myHandle, phoneConfig.deviceName, posts]);

  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [following, setFollowing] = useState<Record<string, boolean>>({ 'lucia.caminos': true });
  const [storyIndex, setStoryIndex] = useState<number | null>(null);
  const [storyReply, setStoryReply] = useState('');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  // Reels state
  const [reelIdx, setReelIdx] = useState(0);
  const [reelPlaying, setReelPlaying] = useState(true);
  const [reelLiked, setReelLiked] = useState<Record<string, boolean>>({});

  // Direct Messages state
  const [dmThreads, setDmThreads] = useState<
    Array<{ handle: string; preview: string; messages: Array<{ fromMe: boolean; text: string; time: string }> }>
  >([
    {
      handle: 'lucia.caminos',
      preview: 'Meet at Vinewood Overlook before midnight.',
      messages: [
        { fromMe: false, text: 'Meet at Vinewood Overlook before midnight.', time: '09:10' },
        { fromMe: true, text: 'On my way, grabbing a fresh coffee from Bean Machine.', time: '09:14' },
      ],
    },
    {
      handle: 'vespucci.sunset',
      preview: 'Replied to your Ferris wheel reel!',
      messages: [{ fromMe: false, text: 'Crazy lighting on the Pacific pier shot!', time: '08:20' }],
    },
  ]);
  const [activeDmHandle, setActiveDmHandle] = useState<string | null>(null);
  const [dmDraft, setDmDraft] = useState('');

  // Profile subtab
  const [profileTab, setProfileTab] = useState<'posts' | 'saved'>('posts');

  const stories = [
    {
      handle: myHandle,
      img: photos[0] ?? MAP_LOCATIONS[1].imageUrl,
      note: `Live from ${hud.currentLocationName}`,
    },
    {
      handle: 'pacific.rail',
      img: MAP_LOCATIONS[1].imageUrl,
      note: 'Union Station Express arriving on Platform 1',
    },
    {
      handle: 'lsia.spotter',
      img: MAP_LOCATIONS[3].imageUrl,
      note: 'Runway 24L active departures',
    },
    {
      handle: 'chiliad.4x4',
      img: MAP_LOCATIONS[7].imageUrl,
      note: 'Summit fog clearing above Alamo Sea',
    },
  ];

  const sendDm = (targetHandle: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    onPlayTone('confirm');
    setDmThreads((prev) =>
      prev.map((th) =>
        th.handle !== targetHandle
          ? th
          : {
              ...th,
              preview: clean,
              messages: [
                ...th.messages,
                { fromMe: true, text: clean, time: hud.timeFormatted },
                { fromMe: false, text: 'Seen · catch you in Los Solis!', time: hud.timeFormatted },
              ],
            }
      )
    );
  };

  const handlePostCameraSnap = () => {
    onPlayTone('confirm');
    onCapturePhoto();
    const imgUrl = photos[0] ?? MAP_LOCATIONS[1].imageUrl;
    const newPost: IgPost = {
      id: `ig_snap_${Date.now()}`,
      handle: myHandle,
      locationName: hud.currentLocationName,
      category: 'skyline',
      imageUrl: imgUrl,
      caption: `Captured live on Galaxy S26 Ultra at ${hud.currentLocationName}.`,
      baseLikes: 1,
      comments: [],
    };
    setPosts((prev) => [newPost, ...prev]);
    setNavTab('home');
  };

  const filteredExplore = useMemo(
    () =>
      syncedRealPosts.filter(
        (p) =>
          (exploreFilter === 'all' || p.category === exploreFilter) &&
          (!exploreQuery.trim() ||
            p.handle.toLowerCase().includes(exploreQuery.toLowerCase()) ||
            p.locationName.toLowerCase().includes(exploreQuery.toLowerCase()))
      ),
    [exploreFilter, exploreQuery, syncedRealPosts]
  );

  const activeReel = IG_REELS[reelIdx] ?? IG_REELS[0];
  const activeDm = dmThreads.find((d) => d.handle === activeDmHandle) ?? null;

  return (
    <div className="flex flex-col h-full bg-[#09090b]" data-app-screen="instagram">
      {/* Top Bar */}
      <div className="px-3 py-2 bg-[#09090b] border-b border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5">
          <InstagramIcon className="w-4 h-4" />
          <span className="text-xs font-extrabold tracking-tight text-white">Instagram</span>
        </div>
        <div className="flex items-center gap-1">
          <label className="px-2 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-pink-300 text-[9px] font-bold cursor-pointer">
            + Phone
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={async (e) => {
                if (!e.target.files?.length) return;
                const res = await importMediaFiles(e.target.files);
                onPlayTone(res.ok ? 'confirm' : 'alert');
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={handlePostCameraSnap}
            className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 text-white text-[9px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <PlusSquare className="w-2.5 h-2.5" /> Snap
          </button>
          <button
            type="button"
            aria-label="Direct Messages"
            onClick={() => {
              onPlayTone('tap');
              setNavTab('dm');
            }}
            className={`p-1 rounded-lg cursor-pointer ${
              navTab === 'dm' ? 'text-pink-400 bg-zinc-800' : 'text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Story Viewer Modal */}
      {storyIndex !== null && stories[storyIndex] && (
        <div className="p-2.5 bg-zinc-950 border-b border-pink-500/40 space-y-1.5 shrink-0">
          <div className="flex gap-1">
            {stories.map((_, i) => (
              <div
                key={i}
                className={`h-0.5 flex-1 rounded-full ${
                  i <= storyIndex ? 'bg-pink-400' : 'bg-zinc-700'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-bold text-pink-400">@{stories[storyIndex].handle} Story</span>
            <button
              type="button"
              onClick={() => setStoryIndex(null)}
              aria-label="Close Story"
              className="text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <img
            src={stories[storyIndex].img}
            alt={stories[storyIndex].handle}
            referrerPolicy="no-referrer"
            className="w-full h-28 object-cover rounded-lg block cursor-pointer"
            onClick={() => setStoryIndex((idx) => (idx === null ? null : (idx + 1) % stories.length))}
          />
          <p className="text-[10px] text-zinc-200">{stories[storyIndex].note}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!storyReply.trim()) return;
              sendDm('lucia.caminos', `Story reply: ${storyReply}`);
              setStoryReply('');
              setStoryIndex(null);
              setNavTab('dm');
              setActiveDmHandle('lucia.caminos');
            }}
            className="flex gap-1"
          >
            <input
              type="text"
              value={storyReply}
              onChange={(e) => setStoryReply(e.target.value)}
              onKeyDown={stopGameHotkeys}
              placeholder="Send DM reply..."
              className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-[10px] text-white"
            />
            <button
              type="submit"
              className="px-2 py-1 rounded-lg bg-pink-600 text-white text-[9px] font-bold cursor-pointer"
            >
              Send
            </button>
          </form>
        </div>
      )}

      {/* REELS TAB */}
      {navTab === 'reels' && (
        <div data-ig-reels="true" className="relative flex-1 min-h-0 bg-black flex flex-col overflow-hidden">
          {realPhoneVideos[reelIdx % Math.max(1, realPhoneVideos.length)] && reelIdx < realPhoneVideos.length ? (
            <video
              key={realPhoneVideos[reelIdx].id}
              autoPlay
              loop
              playsInline
              controls
              src={realPhoneVideos[reelIdx].url}
              className="w-full h-full object-cover block"
            />
          ) : (
            <RealVideoCanvas
              theme={activeReel.theme}
              isPlaying={reelPlaying}
              onTogglePlay={() => {
                onPlayTone('tap');
                setReelPlaying((p) => !p);
              }}
              className="w-full h-full object-cover block cursor-pointer"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30" />

          <div className="absolute top-2.5 right-2.5 flex flex-col gap-1 z-10">
            <button
              type="button"
              aria-label="Previous Reel"
              onClick={() => {
                onPlayTone('tap');
                setReelIdx((i) => (i - 1 + IG_REELS.length) % IG_REELS.length);
              }}
              className="w-8 h-8 rounded-full bg-black/65 border border-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next Reel"
              onClick={() => {
                onPlayTone('tap');
                setReelIdx((i) => (i + 1) % IG_REELS.length);
              }}
              className="w-8 h-8 rounded-full bg-black/65 border border-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          <div className="absolute right-2.5 bottom-4 flex flex-col items-center gap-2.5 z-10">
            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                setReelLiked((prev) => ({ ...prev, [activeReel.id]: !prev[activeReel.id] }));
              }}
              className="flex flex-col items-center text-white cursor-pointer"
            >
              <Heart
                className={`w-6 h-6 ${
                  reelLiked[activeReel.id] ? 'fill-pink-500 text-pink-500' : 'text-white'
                }`}
              />
              <span className="text-[9px] font-mono-hud">
                {(activeReel.likes + (reelLiked[activeReel.id] ? 1 : 0)).toLocaleString()}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onPlayTone('confirm');
                onSetWaypoint(activeReel.location);
              }}
              className="flex flex-col items-center text-sky-300 cursor-pointer"
            >
              <MapPin className="w-5 h-5" />
              <span className="text-[9px]">Route</span>
            </button>
          </div>

          <div className="absolute left-3 right-14 bottom-3 z-10 space-y-1">
            <div className="text-[11px] font-bold text-white">@{activeReel.handle}</div>
            <p className="text-[10px] text-zinc-100 leading-snug">{activeReel.caption}</p>
          </div>
        </div>
      )}

      {/* EXPLORE TAB */}
      {navTab === 'explore' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800">
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={exploreQuery}
              onChange={(e) => setExploreQuery(e.target.value)}
              onKeyDown={stopGameHotkeys}
              placeholder="Search places & creators..."
              className="w-full min-w-0 bg-transparent text-[10px] text-white focus:outline-none"
            />
          </div>
          <div className="flex gap-1">
            {(
              [
                ['all', 'All'],
                ['cars', 'Cars'],
                ['skyline', 'Skyline'],
                ['aviation', 'Aviation'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setExploreFilter(k);
                }}
                className={`px-2 py-0.5 rounded-lg text-[9px] font-bold cursor-pointer ${
                  exploreFilter === k ? 'bg-pink-600 text-white' : 'bg-zinc-900 text-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {filteredExplore.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setNavTab('home');
                }}
                className="relative rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 text-left cursor-pointer"
              >
                <img
                  src={p.imageUrl}
                  alt={p.locationName}
                  referrerPolicy="no-referrer"
                  className="w-full h-24 object-cover block"
                />
                <div className="p-1.5">
                  <div className="text-[9px] font-bold text-white truncate">@{p.handle}</div>
                  <div className="text-[8px] text-zinc-400 truncate">{p.locationName}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* DIRECT MESSAGES TAB */}
      {navTab === 'dm' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {activeDm ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-2.5 py-2 border-b border-zinc-800 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveDmHandle(null)}
                  className="text-zinc-300 hover:text-white text-xs font-bold cursor-pointer"
                >
                  ←
                </button>
                <span className="text-[11px] font-bold text-white">@{activeDm.handle}</span>
              </div>
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {activeDm.messages.map((m, idx) => (
                  <div key={idx} className={`flex ${m.fromMe ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] px-2.5 py-1.5 rounded-2xl text-[10px] ${
                        m.fromMe
                          ? 'bg-gradient-to-r from-pink-600 to-purple-600 text-white'
                          : 'bg-zinc-900 text-zinc-100 border border-zinc-800'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendDm(activeDm.handle, dmDraft);
                  setDmDraft('');
                }}
                className="p-2 border-t border-zinc-800 flex gap-1.5 shrink-0"
              >
                <input
                  type="text"
                  value={dmDraft}
                  onChange={(e) => setDmDraft(e.target.value)}
                  onKeyDown={stopGameHotkeys}
                  placeholder="Message..."
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-[10px] text-white"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-full bg-pink-600 text-white text-[10px] font-bold cursor-pointer"
                >
                  Send
                </button>
              </form>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              <div className="text-[10px] font-bold text-zinc-400 px-1">Direct Messages</div>
              {dmThreads.map((th) => (
                <button
                  key={th.handle}
                  type="button"
                  onClick={() => {
                    onPlayTone('tap');
                    setActiveDmHandle(th.handle);
                  }}
                  className="w-full p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-white truncate">@{th.handle}</div>
                    <div className="text-[9px] text-zinc-400 truncate">{th.preview}</div>
                  </div>
                  <Send className="w-3 h-3 text-pink-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PROFILE TAB */}
      {navTab === 'profile' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">@{myHandle}</div>
              <div className="text-[10px] text-zinc-400">{hud.protagonistName} · Los Solis</div>
            </div>
            <div className="flex gap-3 text-center text-[10px] font-mono-hud tabular-nums">
              <div>
                <div className="font-bold text-white">{posts.filter((p) => p.handle === myHandle).length + photos.length}</div>
                <div className="text-[8px] text-zinc-400">Posts</div>
              </div>
              <div>
                <div className="font-bold text-white">12.4K</div>
                <div className="text-[8px] text-zinc-400">Followers</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 border-y border-zinc-800">
            <button
              type="button"
              onClick={() => setProfileTab('posts')}
              className={`py-1.5 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                profileTab === 'posts' ? 'text-white border-b-2 border-pink-500' : 'text-zinc-500'
              }`}
            >
              <Grid className="w-3 h-3" /> Snaps
            </button>
            <button
              type="button"
              onClick={() => setProfileTab('saved')}
              className={`py-1.5 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                profileTab === 'saved' ? 'text-white border-b-2 border-pink-500' : 'text-zinc-500'
              }`}
            >
              <Bookmark className="w-3 h-3" /> Saved
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {profileTab === 'posts'
              ? (allPhotos.length > 0 ? allPhotos : syncedRealPosts.map((p) => p.imageUrl)).map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt="Profile Snap"
                    referrerPolicy="no-referrer"
                    className="w-full h-24 object-cover rounded-lg border border-zinc-800 block"
                  />
                ))
              : syncedRealPosts
                  .filter((p) => saved[p.id])
                  .map((p) => (
                    <img
                      key={p.id}
                      src={p.imageUrl}
                      alt={p.locationName}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover rounded-lg border border-zinc-800 block"
                    />
                  ))}
          </div>
          {profileTab === 'saved' && posts.filter((p) => saved[p.id]).length === 0 && (
            <p className="text-[10px] text-zinc-400 text-center py-4">
              Bookmark feed posts to collect Los Solis spots here.
            </p>
          )}
        </div>
      )}

      {/* HOME FEED */}
      {navTab === 'home' && (
        <div className="flex-1 overflow-y-auto">
          <div className="px-2.5 py-2 border-b border-zinc-800 flex gap-2.5 overflow-x-auto">
            {stories.map((st, idx) => (
              <button
                key={st.handle}
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  setStoryIndex(idx);
                }}
                className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
              >
                <span className="p-[2px] rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600">
                  <img
                    src={st.img}
                    alt={st.handle}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border-2 border-zinc-950 block"
                  />
                </span>
                <span className="text-[8px] text-zinc-300 max-w-[54px] truncate">{st.handle}</span>
              </button>
            ))}
          </div>

          <div className="divide-y divide-zinc-800">
            {syncedRealPosts.map((post) => {
              const isLiked = Boolean(liked[post.id]);
              const isSaved = Boolean(saved[post.id]);
              const isFollow = Boolean(following[post.handle]);
              return (
                <div key={post.id} className="pb-2.5">
                  <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-zinc-100 truncate">@{post.handle}</div>
                      <button
                        type="button"
                        onClick={() => {
                          if (post.location) {
                            onPlayTone('confirm');
                            onSetWaypoint(post.location);
                          }
                        }}
                        className="text-[9px] text-sky-400 hover:underline flex items-center gap-0.5 truncate cursor-pointer"
                      >
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{post.locationName}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        setFollowing((prev) => ({ ...prev, [post.handle]: !prev[post.handle] }));
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[9px] font-bold shrink-0 cursor-pointer ${
                        isFollow ? 'bg-zinc-800 text-zinc-300' : 'bg-sky-500 text-white'
                      }`}
                    >
                      {isFollow ? 'Following' : 'Follow'}
                    </button>
                  </div>

                  <div
                    className="relative bg-zinc-950 cursor-pointer"
                    onDoubleClick={() => {
                      onPlayTone('tap');
                      setLiked((prev) => ({ ...prev, [post.id]: true }));
                    }}
                  >
                    <img
                      src={post.imageUrl}
                      alt={post.locationName}
                      referrerPolicy="no-referrer"
                      className="w-full h-36 object-cover block"
                    />
                  </div>

                  <div className="px-2.5 pt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onPlayTone('tap');
                          setLiked((prev) => ({ ...prev, [post.id]: !prev[post.id] }));
                        }}
                        aria-label={`Like @${post.handle} post`}
                        className="cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isLiked ? 'fill-rose-500 text-rose-500' : 'text-zinc-200'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onPlayTone('confirm');
                          sendDm(post.handle === myHandle ? 'lucia.caminos' : post.handle, `Check out this post at ${post.locationName}`);
                          setNavTab('dm');
                        }}
                        aria-label="Share post to DM"
                        className="cursor-pointer"
                      >
                        <Send className="w-4 h-4 text-zinc-200" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTone('tap');
                        setSaved((prev) => ({ ...prev, [post.id]: !prev[post.id] }));
                      }}
                      aria-label="Save Post"
                      className="cursor-pointer"
                    >
                      <Bookmark
                        className={`w-4 h-4 ${isSaved ? 'fill-amber-400 text-amber-400' : 'text-zinc-200'}`}
                      />
                    </button>
                  </div>

                  <div className="px-2.5 mt-1 space-y-1">
                    <div className="text-[10px] font-bold text-zinc-100 tabular-nums">
                      {(post.baseLikes + (isLiked ? 1 : 0)).toLocaleString()} likes
                    </div>
                    <p className="text-[10px] text-zinc-200 leading-snug">
                      <span className="font-bold text-white mr-1">@{post.handle}</span>
                      {post.caption}
                    </p>
                    {post.comments.map((cm, idx) => (
                      <div key={idx} className="text-[9px] text-zinc-300">
                        <span className="font-bold text-zinc-100 mr-1">@{cm.user}</span>
                        {cm.text}
                      </div>
                    ))}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const txt = (commentInputs[post.id] ?? '').trim();
                        if (!txt) return;
                        onPlayTone('confirm');
                        setPosts((prev) =>
                          prev.map((item) =>
                            item.id === post.id
                              ? { ...item, comments: [...item.comments, { user: myHandle, text: txt }] }
                              : item
                          )
                        );
                        setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
                      }}
                      className="flex gap-1 pt-1"
                    >
                      <input
                        type="text"
                        value={commentInputs[post.id] ?? ''}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        onKeyDown={stopGameHotkeys}
                        placeholder="Add comment..."
                        aria-label={`Comment on ${post.handle}`}
                        className="flex-1 min-w-0 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] text-zinc-100 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="text-[9px] font-bold text-sky-400 px-1.5 cursor-pointer"
                      >
                        Post
                      </button>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Tab Bar */}
      <div className="grid grid-cols-5 bg-[#09090b] border-t border-zinc-800 shrink-0">
        {(
          [
            ['home', 'Home', Home],
            ['explore', 'Explore', Search],
            ['reels', 'Reels', Film],
            ['dm', 'DM', MessageCircle],
            ['profile', 'Profile', User],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              onPlayTone('tap');
              setNavTab(id);
            }}
            className={`py-1.5 flex flex-col items-center gap-0.5 text-[8px] font-bold cursor-pointer ${
              navTab === id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 ${navTab === id && id === 'reels' ? 'text-pink-400' : ''}`} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
