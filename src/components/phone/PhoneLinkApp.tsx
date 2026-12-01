import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  BatteryCharging,
  Check,
  ClipboardPaste,
  Copy,
  Film,
  ImagePlus,
  Link2,
  Lock,
  MapPin,
  MessageSquare,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Users,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePhoneLink } from '../../contexts/PhoneLinkContext';
import {
  OS_STYLE_META,
  WALLPAPER_PRESETS,
  type PhoneOsStyle,
  type PhoneWallpaperId,
} from '../../game/phonePersonalization';

interface PhoneLinkAppProps {
  onPlayTone: (kind: 'tap' | 'ring' | 'confirm' | 'alert') => void;
  onOpenAuth?: () => void;
}

export const PhoneLinkApp: React.FC<PhoneLinkAppProps> = ({ onPlayTone, onOpenAuth }) => {
  const { user, profile } = useAuth();
  const {
    config,
    telemetry,
    isLinked,
    syncBusy,
    syncError,
    permissions,
    realPhoneVideos,
    realWhatsAppThreads,
    realInstagramPosts,
    instagramProfile,
    realGpsLocation,
    updatePhoneConfig,
    syncThisDeviceNow,
    uploadWallpaperPhoto,
    clearCustomWallpaper,
    grantGoogleAppPermissions,
    revokeGoogleAppPermissions,
    importContactsFromDevice,
    importMediaFiles,
    importWhatsAppChatFile,
    importInstagramExportFile,
    setInstagramProfile,
    syncRealGpsLocation,
    pasteClipboardToNote,
  } = usePhoneLink();

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [nameDraft, setNameDraft] = useState(config.deviceName);
  const [igHandleDraft, setIgHandleDraft] = useState(instagramProfile.handle);
  const [igBioDraft, setIgBioDraft] = useState(instagramProfile.bio);
  const [notice, setNotice] = useState<string | null>(null);

  const companionUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?companion=phone` : '/?companion=phone';

  useEffect(() => {
    setNameDraft(config.deviceName);
  }, [config.deviceName]);

  useEffect(() => {
    setIgHandleDraft(instagramProfile.handle);
    setIgBioDraft(instagramProfile.bio);
  }, [instagramProfile.handle, instagramProfile.bio]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(companionUrl, {
      width: 176,
      margin: 1,
      color: { dark: '#09090b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [companionUrl]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  return (
    <div data-testid="phone-link-app" className="p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Link2 className="w-4 h-4 text-sky-400" />
          <h3 className="text-xs font-bold text-zinc-100">Phone Link · Connect Real Phone</h3>
        </div>
        <span
          className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold border ${
            isLinked
              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
              : 'bg-zinc-900 border-zinc-700 text-zinc-400'
          }`}
        >
          {isLinked ? 'LINKED' : 'LOCAL'}
        </span>
      </div>

      {notice && (
        <div className="p-2 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-[10px] text-emerald-200 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {syncError && (
        <div className="p-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-[10px] text-rose-200">
          {syncError}
        </div>
      )}

      {/* Real Device Status */}
      <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold text-zinc-200 truncate">{telemetry.platformLabel}</span>
          <span className="flex items-center gap-1.5 text-emerald-300 font-mono-hud shrink-0">
            <Wifi className="w-3 h-3" /> {telemetry.networkLabel}
            <BatteryCharging className="w-3 h-3" /> {telemetry.batteryPct}%
          </span>
        </div>
        {!user ? (
          <div className="space-y-1.5 pt-1 border-t border-zinc-800">
            <p className="text-[10px] text-zinc-400 leading-snug">
              Sign in with Google to connect your real smartphone live across devices.
            </p>
            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                onOpenAuth?.();
              }}
              className="w-full py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[11px] font-bold cursor-pointer"
            >
              Sign In to Pair Real Phone
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800">
            <span className="text-[10px] text-zinc-400 truncate">
              Paired as {profile?.callsign || user.email}
            </span>
            <button
              type="button"
              disabled={syncBusy}
              onClick={async () => {
                onPlayTone('confirm');
                const ok = await syncThisDeviceNow();
                flashNotice(ok ? 'Device telemetry synced!' : 'Could not sync.');
              }}
              className="px-2 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${syncBusy ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          </div>
        )}
      </div>

      {/* Explicit Real Phone App Permissions & Data Sync */}
      <div
        data-testid="phone-permissions-panel"
        className="p-2.5 rounded-xl bg-zinc-900 border border-emerald-500/35 space-y-2"
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" /> Real Phone Permissions & App Sync
          </div>
          <span className="text-[8px] font-mono-hud text-zinc-400">PERMISSION REQUIRED</span>
        </div>

        {/* Google Workspace OAuth (YouTube + Gmail + Contacts) */}
        <div className="p-2 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-white truncate">
              Google Apps (YouTube · Gmail · Contacts)
            </div>
            <div className="text-[8px] text-zinc-400 truncate">
              Status: {permissions.googleApps === 'granted' ? 'Allowed' : 'Requires your consent'}
            </div>
          </div>
          {permissions.googleApps === 'granted' ? (
            <button
              type="button"
              onClick={() => {
                onPlayTone('tap');
                revokeGoogleAppPermissions();
                flashNotice('Google App access revoked.');
              }}
              className="px-2 py-1 rounded bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 text-[9px] font-bold cursor-pointer shrink-0"
            >
              Connected
            </button>
          ) : (
            <button
              type="button"
              data-testid="grant-google-permissions-btn"
              onClick={async () => {
                const res = await grantGoogleAppPermissions();
                onPlayTone(res.ok ? 'confirm' : 'alert');
                flashNotice(res.message);
              }}
              className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[9px] font-bold cursor-pointer shrink-0"
            >
              Allow Access
            </button>
          )}
        </div>

        {/* Device Contacts, GPS, Clipboard, Media */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={async () => {
              const res = await importContactsFromDevice();
              onPlayTone(res.ok ? 'confirm' : 'alert');
              flashNotice(res.message);
            }}
            className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[9px] font-semibold text-zinc-100 flex items-center gap-1 cursor-pointer"
          >
            <Users className="w-3 h-3 text-sky-400 shrink-0" />
            <span className="truncate">Contacts ({config.personalContacts.length})</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await syncRealGpsLocation();
              onPlayTone(res.ok ? 'confirm' : 'alert');
              flashNotice(res.message);
            }}
            className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[9px] font-semibold text-zinc-100 flex items-center gap-1 cursor-pointer"
          >
            <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
            <span className="truncate">
              {realGpsLocation ? `${realGpsLocation.lat}, ${realGpsLocation.lon}` : 'Allow GPS'}
            </span>
          </button>
          <label className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[9px] font-semibold text-zinc-100 flex items-center gap-1 cursor-pointer">
            <Film className="w-3 h-3 text-rose-400 shrink-0" />
            <span className="truncate">
              Photos/Videos ({(config.realGalleryPhotos?.length ?? 0) + realPhoneVideos.length})
            </span>
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={async (e) => {
                if (!e.target.files?.length) return;
                const res = await importMediaFiles(e.target.files);
                onPlayTone(res.ok ? 'confirm' : 'alert');
                flashNotice(res.message);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={async () => {
              const res = await pasteClipboardToNote();
              onPlayTone(res.ok ? 'confirm' : 'alert');
              flashNotice(res.message);
            }}
            className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[9px] font-semibold text-zinc-100 flex items-center gap-1 cursor-pointer"
          >
            <ClipboardPaste className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">Paste Clipboard</span>
          </button>
        </div>

        {/* WhatsApp & Instagram Sync */}
        <div className="grid grid-cols-2 gap-1.5">
          <label className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[9px] font-semibold text-emerald-300 flex items-center gap-1 cursor-pointer">
            <MessageSquare className="w-3 h-3 shrink-0" />
            <span className="truncate">WhatsApp .txt ({realWhatsAppThreads.length})</span>
            <input
              type="file"
              accept=".txt,text/plain"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const res = await importWhatsAppChatFile(file);
                onPlayTone(res.ok ? 'confirm' : 'alert');
                flashNotice(res.message);
                e.target.value = '';
              }}
            />
          </label>
          <label className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[9px] font-semibold text-pink-300 flex items-center gap-1 cursor-pointer">
            <Upload className="w-3 h-3 shrink-0" />
            <span className="truncate">Instagram .json ({realInstagramPosts.length})</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const res = await importInstagramExportFile(file);
                onPlayTone(res.ok ? 'confirm' : 'alert');
                flashNotice(res.message);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="flex gap-1">
          <input
            type="text"
            maxLength={32}
            value={igHandleDraft}
            onChange={(e) => setIgHandleDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') e.stopPropagation();
            }}
            placeholder="@my_instagram_handle"
            aria-label="Instagram Handle"
            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-[10px] text-zinc-100 focus:outline-none focus:border-pink-400"
          />
          <button
            type="button"
            onClick={() => {
              onPlayTone('confirm');
              setInstagramProfile(igHandleDraft, igBioDraft);
              flashNotice('Instagram profile synced!');
            }}
            className="px-2 py-1 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-[9px] font-bold cursor-pointer shrink-0"
          >
            Set IG
          </button>
        </div>
      </div>

      {/* Scannable QR Code to Pair Real Physical Smartphone */}
      <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-sky-300">
          <QrCode className="w-3.5 h-3.5" /> Scan With Your Real Phone Camera
        </div>
        <div className="flex items-center gap-2.5">
          {qrDataUrl && (
            <div className="p-1.5 rounded-xl bg-white shrink-0">
              <img
                src={qrDataUrl}
                alt="QR code to connect your real smartphone"
                className="w-24 h-24 block"
              />
            </div>
          )}
          <div className="flex-1 min-w-0 space-y-1.5">
            <p className="text-[10px] text-zinc-300 leading-snug">
              Open this QR link on your iPhone or Android and sign in with the same Google account to
              sync battery, contacts, notes & remote controls live.
            </p>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={async () => {
                  onPlayTone('tap');
                  try {
                    await navigator.clipboard?.writeText(companionUrl);
                    flashNotice('Pairing link copied!');
                  } catch {
                    flashNotice('Copy link from address bar.');
                  }
                }}
                className="flex-1 py-1 px-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold text-zinc-100 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={async () => {
                    onPlayTone('tap');
                    try {
                      await navigator.share({
                        title: 'Connect Smartphone to Los Solis VI',
                        url: companionUrl,
                      });
                    } catch {
                      // User canceled share sheet
                    }
                  }}
                  className="py-1 px-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-[10px] font-semibold text-white flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3 h-3" /> Share
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Personalize Phone Identity ("Make It Like My Smartphone Only") */}
      <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-300">
          <Smartphone className="w-3.5 h-3.5" /> Make It Like My Smartphone Only
        </div>

        <div className="flex gap-1">
          <input
            type="text"
            maxLength={48}
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') e.stopPropagation();
            }}
            placeholder="Your phone name..."
            aria-label="Personal Phone Name"
            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-[11px] text-zinc-100 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            onClick={async () => {
              onPlayTone('confirm');
              await updatePhoneConfig({ deviceName: nameDraft.trim() || 'My Smartphone' });
              flashNotice('Saved your phone name!');
            }}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer shrink-0"
          >
            Save
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {(['ios', 'galaxy', 'pixel', 'custom'] as PhoneOsStyle[]).map((os) => (
            <button
              key={os}
              type="button"
              onClick={() => {
                onPlayTone('tap');
                void updatePhoneConfig({ deviceOs: os });
              }}
              className={`px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
                config.deviceOs === os
                  ? 'bg-sky-500/20 border-sky-400 text-white'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div className="text-[10px] font-bold">{OS_STYLE_META[os].label}</div>
              <div className="text-[8px] opacity-80 truncate">{OS_STYLE_META[os].osSubtitle}</div>
            </button>
          ))}
        </div>

        {/* Custom Wallpaper Upload & Presets */}
        <div className="space-y-1.5 pt-1 border-t border-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <label className="flex-1 py-1.5 px-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-[10px] font-semibold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5 text-sky-400" />
              Upload My Wallpaper Photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const res = await uploadWallpaperPhoto(file);
                  onPlayTone(res.ok ? 'confirm' : 'alert');
                  flashNotice(res.message);
                  e.target.value = '';
                }}
              />
            </label>
            {config.customWallpaperDataUrl && (
              <button
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  void clearCustomWallpaper();
                }}
                className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-rose-400 cursor-pointer"
                title="Remove Custom Wallpaper"
                aria-label="Remove Custom Wallpaper"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(WALLPAPER_PRESETS) as Exclude<PhoneWallpaperId, 'custom'>[]).map((wp) => (
              <button
                key={wp}
                type="button"
                onClick={() => {
                  onPlayTone('tap');
                  void updatePhoneConfig({
                    wallpaperId: wp,
                    accentColor: WALLPAPER_PRESETS[wp].accent,
                  });
                }}
                className={`px-2 py-1 rounded-lg border text-[9px] font-semibold cursor-pointer ${
                  config.wallpaperId === wp
                    ? 'border-white text-white'
                    : 'border-zinc-700 text-zinc-300'
                }`}
                style={{ background: WALLPAPER_PRESETS[wp].gradientCss }}
              >
                {WALLPAPER_PRESETS[wp].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onPlayTone('tap');
              void updatePhoneConfig({ useRealClock: !config.useRealClock });
            }}
            className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
              config.useRealClock
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400'
            }`}
          >
            Real Clock: {config.useRealClock ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => {
              onPlayTone('tap');
              void updatePhoneConfig({ lockScreenEnabled: !config.lockScreenEnabled });
            }}
            className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
              config.lockScreenEnabled
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400'
            }`}
          >
            <Lock className="w-3 h-3" /> Lock Screen: {config.lockScreenEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </div>
  );
};
