import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Check,
  ClipboardPaste,
  Compass,
  Film,
  LogOut,
  MapPin,
  MessageSquare,
  NotebookPen,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePhoneLink } from '../contexts/PhoneLinkContext';
import {
  OS_STYLE_META,
  WALLPAPER_PRESETS,
  type PhoneOsStyle,
  type PhoneWallpaperId,
} from '../game/phonePersonalization';
import { PWAInstallButton } from './PWAInstallButton';

export const PhoneCompanionView: React.FC = () => {
  const { user, profile, authBusy, authError, signInWithGoogle, signOutUser } = useAuth();
  const {
    config,
    telemetry,
    isLinked,
    syncBusy,
    syncError,
    liveNote,
    permissions,
    realPhoneVideos,
    realWhatsAppThreads,
    realInstagramPosts,
    realGpsLocation,
    updatePhoneConfig,
    syncThisDeviceNow,
    pushLiveNote,
    pushLiveMessage,
    sendRemoteCommand,
    addPersonalContact,
    removePersonalContact,
    importContactsFromDevice,
    importVCardFile,
    grantGoogleAppPermissions,
    importMediaFiles,
    importWhatsAppChatFile,
    importInstagramExportFile,
    syncRealGpsLocation,
    pasteClipboardToNote,
  } = usePhoneLink();

  const [phoneNameInput, setPhoneNameInput] = useState(config.deviceName);
  const [noteInput, setNoteInput] = useState(liveNote);
  const [msgTitle, setMsgTitle] = useState('From My Real Phone');
  const [msgBody, setMsgBody] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    setPhoneNameInput(config.deviceName);
  }, [config.deviceName]);

  useEffect(() => {
    setNoteInput(liveNote);
  }, [liveNote]);

  // Automatically sync this real smartphone's telemetry once signed in
  useEffect(() => {
    if (user && user.emailVerified) {
      void syncThisDeviceNow();
    }
  }, [user, syncThisDeviceNow]);

  const showNotice = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((cur) => (cur === msg ? null : cur));
    }, 3500);
  };

  return (
    <div
      data-testid="phone-companion-view"
      className="h-full min-h-dvh overflow-y-auto bg-zinc-950 text-zinc-100 px-4 py-6 flex flex-col items-center"
    >
      <div className="w-full max-w-md space-y-4 pb-10">
        <header className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-sky-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-white truncate">Los Solis Phone Link</h1>
              <p className="text-[11px] text-zinc-400 truncate">
                {telemetry.platformLabel} · {telemetry.batteryPct}% · {telemetry.networkLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact className="rounded-xl" />
            {user && (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer shrink-0"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {!user ? (
          <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4 text-center">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white">Connect Your Real Smartphone</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Sign in with the same Google account you use in Los Solis VI so your real phone syncs
                privately to your in-game smartphone.
              </p>
            </div>
            {authError && (
              <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                {authError}
              </div>
            )}
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signInWithGoogle()}
              className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-zinc-950 text-sm font-bold cursor-pointer"
            >
              {authBusy ? 'Connecting...' : 'Sign In with Google'}
            </button>
          </div>
        ) : (
          <>
            {statusBanner && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-xs text-emerald-200 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{statusBanner}</span>
              </div>
            )}
            {syncError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/50 text-xs text-rose-200">
                {syncError}
              </div>
            )}

            {/* Live Connection Status */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    {isLinked ? 'Live Linked to Your Game Phone' : 'Ready to Sync'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    Account: {profile?.callsign || user.email}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={async () => {
                    const ok = await syncThisDeviceNow();
                    showNotice(ok ? 'Real phone telemetry synced live!' : 'Sync failed.');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                  <BatteryCharging className="w-4 h-4 text-emerald-400 mx-auto" />
                  <div className="text-xs font-bold mt-1 tabular-nums">{telemetry.batteryPct}%</div>
                  <div className="text-[10px] text-zinc-400">
                    {telemetry.isCharging ? 'Charging' : 'Battery'}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                  <Wifi className="w-4 h-4 text-sky-400 mx-auto" />
                  <div className="text-xs font-bold mt-1">{telemetry.networkLabel}</div>
                  <div className="text-[10px] text-zinc-400">Network</div>
                </div>
                <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                  <Smartphone className="w-4 h-4 text-amber-400 mx-auto" />
                  <div className="text-xs font-bold mt-1 truncate">
                    {OS_STYLE_META[config.deviceOs].badge}
                  </div>
                  <div className="text-[10px] text-zinc-400">OS Theme</div>
                </div>
              </div>
            </section>

            {/* Remote Actions */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <h2 className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
                Control In-Game Phone Live
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await sendRemoteCommand('snap_photo');
                    showNotice('Triggered camera snap in Los Solis!');
                  }}
                  className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-rose-400" /> Snap Photo
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await sendRemoteCommand('ring_phone');
                    showNotice('Ringing your in-game phone!');
                  }}
                  className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Phone className="w-4 h-4 text-emerald-400" /> Ring Phone
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await sendRemoteCommand('open_maps');
                    showNotice('Opened Maps on game phone!');
                  }}
                  className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-sky-400" /> Open Maps
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await sendRemoteCommand('toggle_mute');
                    showNotice('Toggled game audio!');
                  }}
                  className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-amber-400" /> Toggle Mute
                </button>
              </div>
            </section>

            {/* Real Phone App Permissions & Imports */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-emerald-500/35 space-y-3">
              <h2 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Share Real Phone Data (With Permission)
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await grantGoogleAppPermissions();
                    showNotice(res.message);
                  }}
                  className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    permissions.googleApps === 'granted'
                      ? 'bg-emerald-600/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-100'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {permissions.googleApps === 'granted' ? 'Google Apps Linked' : 'Allow YouTube & Gmail'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await syncRealGpsLocation();
                    showNotice(res.message);
                  }}
                  className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="truncate">
                    {realGpsLocation ? `${realGpsLocation.lat}, ${realGpsLocation.lon}` : 'Share Live GPS'}
                  </span>
                </button>
                <label className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <Film className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate">
                    Photos & Videos ({(config.realGalleryPhotos?.length ?? 0) + realPhoneVideos.length})
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    className="hidden"
                    onChange={async (e) => {
                      if (!e.target.files?.length) return;
                      const res = await importMediaFiles(e.target.files);
                      showNotice(res.message);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await pasteClipboardToNote();
                    showNotice(res.message);
                  }}
                  className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardPaste className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">Paste Clipboard</span>
                </button>
                <label className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 cursor-pointer">
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span className="truncate">WhatsApp .txt ({realWhatsAppThreads.length})</span>
                  <input
                    type="file"
                    accept=".txt,text/plain"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const res = await importWhatsAppChatFile(file);
                      showNotice(res.message);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-pink-300 flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">Instagram .json ({realInstagramPosts.length})</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const res = await importInstagramExportFile(file);
                      showNotice(res.message);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </section>

            {/* Personalize Phone Identity */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
              <h2 className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
                Make It Look Like My Smartphone
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={48}
                  value={phoneNameInput}
                  onChange={(e) => setPhoneNameInput(e.target.value)}
                  placeholder="My Phone Name (e.g. Krishna's iPhone)"
                  className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await updatePhoneConfig({ deviceName: phoneNameInput.trim() || 'My Phone' });
                    showNotice('Saved your phone name!');
                  }}
                  className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-bold cursor-pointer"
                >
                  Save
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['ios', 'galaxy', 'pixel', 'custom'] as PhoneOsStyle[]).map((os) => (
                  <button
                    key={os}
                    type="button"
                    onClick={() => void updatePhoneConfig({ deviceOs: os })}
                    className={`p-2 rounded-xl border text-left cursor-pointer ${
                      config.deviceOs === os
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="text-xs font-bold">{OS_STYLE_META[os].label}</div>
                    <div className="text-[10px] opacity-80">{OS_STYLE_META[os].osSubtitle}</div>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(WALLPAPER_PRESETS) as Exclude<PhoneWallpaperId, 'custom'>[]).map((wp) => (
                  <button
                    key={wp}
                    type="button"
                    onClick={() =>
                      void updatePhoneConfig({
                        wallpaperId: wp,
                        accentColor: WALLPAPER_PRESETS[wp].accent,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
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

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void updatePhoneConfig({ useRealClock: !config.useRealClock })}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                    config.useRealClock
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                  }`}
                >
                  Real Clock: {config.useRealClock ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void updatePhoneConfig({ lockScreenEnabled: !config.lockScreenEnabled })
                  }
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                    config.lockScreenEnabled
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                  }`}
                >
                  Lock Screen: {config.lockScreenEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </section>

            {/* Push Live Message & Note */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
              <h2 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-sky-400" /> Send Text or Note to Game
              </h2>
              <div className="space-y-2">
                <input
                  type="text"
                  maxLength={80}
                  value={msgTitle}
                  onChange={(e) => setMsgTitle(e.target.value)}
                  placeholder="Notification title..."
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-sky-400"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={240}
                    value={msgBody}
                    onChange={(e) => setMsgBody(e.target.value)}
                    placeholder="Type message to appear on game phone..."
                    className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!msgBody.trim()) return;
                      await pushLiveMessage(msgTitle || 'Real Phone', msgBody);
                      setMsgBody('');
                      showNotice('Message sent to your game smartphone!');
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Send
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-800 space-y-2">
                <div className="text-[11px] font-semibold text-orange-300 flex items-center gap-1">
                  <NotebookPen className="w-3.5 h-3.5" /> Quick Synced Note
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={280}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Type a note for your in-game phone..."
                    className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await pushLiveNote(noteInput);
                      showNotice('Note synced to game phone!');
                    }}
                    className="px-3 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-bold cursor-pointer"
                  >
                    Sync
                  </button>
                </div>
              </div>
            </section>

            {/* Real Phonebook Contacts Sync */}
            <section className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-emerald-400" /> My Phone Contacts (
                  {config.personalContacts.length})
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await importContactsFromDevice();
                    showNotice(res.message);
                  }}
                  className="py-2 px-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold cursor-pointer"
                >
                  Pick From Phonebook
                </button>
                <label className="py-2 px-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Import .vcf
                  <input
                    type="file"
                    accept=".vcf,text/vcard"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const res = await importVCardFile(file);
                      showNotice(res.message);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={32}
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Name"
                  className="w-1/2 px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-white"
                />
                <input
                  type="tel"
                  maxLength={22}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone #"
                  className="w-1/2 px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!contactName.trim() || !contactPhone.trim()) return;
                    await addPersonalContact({
                      name: contactName,
                      phone: contactPhone,
                      label: 'Personal',
                    });
                    setContactName('');
                    setContactPhone('');
                    showNotice('Contact added & synced!');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold cursor-pointer shrink-0"
                  aria-label="Add contact"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {config.personalContacts.length > 0 && (
                <div className="space-y-1.5">
                  {config.personalContacts.map((c) => (
                    <div
                      key={c.id}
                      className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{c.name}</div>
                        <div className="text-[11px] text-zinc-400 font-mono-hud truncate">
                          {c.phone}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void removePersonalContact(c.id)}
                        className="p-1.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                        aria-label={`Remove ${c.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
