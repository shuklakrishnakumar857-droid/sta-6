import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from './AuthContext';
import {
  buildSafePhoneLinkPayload,
  defaultPermissionsState,
  defaultPersonalPhoneConfig,
  detectDevicePlatformLabel,
  loadLocalPhoneConfig,
  parseHiddenAppsJson,
  parseInstagramExportJson,
  parsePersonalContactsJson,
  parseVCardContacts,
  parseWhatsAppChatExport,
  PHONE_LINK_CONSTRAINTS,
  readRealBatteryTelemetry,
  readRealNetworkLabel,
  resizeImageFileToDataUrl,
  saveLocalPhoneConfig,
  serializeHiddenApps,
  serializePersonalContacts,
  triggerDeviceHaptic,
  type InstagramSyncProfile,
  type PersonalContact,
  type PersonalPhoneConfig,
  type PhoneLinkSyncDoc,
  type PhonePermissionsState,
  type PhoneRemoteCommand,
  type RealDeviceTelemetry,
  type RealInstagramPost,
  type RealPhoneVideo,
  type RealWhatsAppThread,
} from '../game/phonePersonalization';

export interface SyncedPhoneLinkState extends PhoneLinkSyncDoc {
  lastPairedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RealGpsCoords {
  lat: number;
  lon: number;
  updatedAt: string;
}

interface PhoneLinkContextValue {
  config: PersonalPhoneConfig;
  telemetry: RealDeviceTelemetry;
  syncedLink: SyncedPhoneLinkState | null;
  isLinked: boolean;
  syncBusy: boolean;
  syncError: string | null;
  liveNote: string;
  liveSms: { title: string; body: string; nonce: number } | null;
  pendingCommand: { cmd: PhoneRemoteCommand; nonce: number } | null;
  permissions: PhonePermissionsState;
  googleAccessToken: string | null;
  realPhoneVideos: RealPhoneVideo[];
  realWhatsAppThreads: RealWhatsAppThread[];
  realInstagramPosts: RealInstagramPost[];
  instagramProfile: InstagramSyncProfile;
  realGpsLocation: RealGpsCoords | null;
  acknowledgeCommand: () => void;
  updatePhoneConfig: (patch: Partial<PersonalPhoneConfig>) => Promise<void>;
  syncThisDeviceNow: (overridePlatform?: string) => Promise<boolean>;
  pushLiveNote: (noteText: string) => Promise<boolean>;
  pushLiveMessage: (title: string, body: string) => Promise<boolean>;
  sendRemoteCommand: (cmd: PhoneRemoteCommand) => Promise<boolean>;
  addPersonalContact: (contact: Omit<PersonalContact, 'id'>) => Promise<void>;
  removePersonalContact: (id: string) => Promise<void>;
  importContactsFromDevice: () => Promise<{ ok: boolean; message: string }>;
  importVCardFile: (file: File) => Promise<{ ok: boolean; message: string }>;
  uploadWallpaperPhoto: (file: File) => Promise<{ ok: boolean; message: string }>;
  clearCustomWallpaper: () => Promise<void>;
  addRealGalleryPhoto: (dataUrl: string) => Promise<void>;
  removeRealGalleryPhoto: (idx: number) => Promise<void>;
  grantGoogleAppPermissions: () => Promise<{ ok: boolean; message: string }>;
  revokeGoogleAppPermissions: () => void;
  importMediaFiles: (files: FileList | File[]) => Promise<{ ok: boolean; message: string }>;
  removeRealPhoneVideo: (id: string) => void;
  importWhatsAppChatFile: (file: File) => Promise<{ ok: boolean; message: string }>;
  importInstagramExportFile: (file: File) => Promise<{ ok: boolean; message: string }>;
  setInstagramProfile: (handle: string, bio: string) => void;
  syncRealGpsLocation: () => Promise<{ ok: boolean; message: string; coords?: RealGpsCoords }>;
  pasteClipboardToNote: () => Promise<{ ok: boolean; message: string }>;
  setPermissionFlag: (key: keyof PhonePermissionsState, status: PhonePermissionsState[keyof PhonePermissionsState]) => void;
}

const PhoneLinkContext = createContext<PhoneLinkContextValue | null>(null);

export const PhoneLinkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    profile,
    isAuthReady,
    googleAccessToken,
    requestGoogleAppPermissions,
    clearGoogleAccessToken,
  } = useAuth();
  const ownerKey = user?.uid ?? 'local_guest';
  const ownerName = profile?.callsign || profile?.displayName || user?.displayName || '';

  const [config, setConfig] = useState<PersonalPhoneConfig>(() =>
    loadLocalPhoneConfig(ownerKey, ownerName)
  );
  const [telemetry, setTelemetry] = useState<RealDeviceTelemetry>(() => ({
    batteryPct: 92,
    isCharging: false,
    batterySupported: false,
    networkLabel: readRealNetworkLabel(),
    platformLabel: detectDevicePlatformLabel(),
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  }));
  const [syncedLink, setSyncedLink] = useState<SyncedPhoneLinkState | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [liveNote, setLiveNote] = useState('');
  const [liveSms, setLiveSms] = useState<{ title: string; body: string; nonce: number } | null>(null);
  const [pendingCommand, setPendingCommand] = useState<{
    cmd: PhoneRemoteCommand;
    nonce: number;
  } | null>(null);

  const [permissions, setPermissions] = useState<PhonePermissionsState>(() => ({
    ...defaultPermissionsState(),
    googleApps: googleAccessToken ? 'granted' : 'prompt',
  }));
  const [realPhoneVideos, setRealPhoneVideos] = useState<RealPhoneVideo[]>([]);
  const [realWhatsAppThreads, setRealWhatsAppThreads] = useState<RealWhatsAppThread[]>([]);
  const [realInstagramPosts, setRealInstagramPosts] = useState<RealInstagramPost[]>([]);
  const [instagramProfile, setInstagramProfileState] = useState<InstagramSyncProfile>({
    handle: '',
    bio: '',
  });
  const [realGpsLocation, setRealGpsLocation] = useState<RealGpsCoords | null>(null);

  useEffect(() => {
    setPermissions((prev) => ({
      ...prev,
      googleApps: googleAccessToken ? 'granted' : prev.googleApps === 'denied' ? 'denied' : 'prompt',
    }));
  }, [googleAccessToken]);

  const lastHandledNonceRef = useRef<number>(0);
  const lastSmsHashRef = useRef<string>('');
  const configRef = useRef(config);
  const telemetryRef = useRef(telemetry);
  const syncedLinkRef = useRef(syncedLink);

  useEffect(() => {
    configRef.current = config;
  }, [config]);
  useEffect(() => {
    telemetryRef.current = telemetry;
  }, [telemetry]);
  useEffect(() => {
    syncedLinkRef.current = syncedLink;
  }, [syncedLink]);

  // Reload local personalized phone state when user signs in / switches
  useEffect(() => {
    setConfig(loadLocalPhoneConfig(ownerKey, ownerName));
  }, [ownerKey, ownerName]);

  // Monitor real browser Battery, Network & Online telemetry
  useEffect(() => {
    let active = true;
    const refreshTelemetry = async () => {
      const bat = await readRealBatteryTelemetry();
      if (!active) return;
      setTelemetry((prev) => ({
        ...prev,
        batteryPct: bat.batteryPct,
        isCharging: bat.isCharging,
        batterySupported: bat.supported,
        networkLabel: readRealNetworkLabel(),
        online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      }));
    };
    void refreshTelemetry();

    const onNetChange = () => {
      setTelemetry((prev) => ({
        ...prev,
        networkLabel: readRealNetworkLabel(),
        online: navigator.onLine,
      }));
    };
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);
    const interval = window.setInterval(() => {
      void refreshTelemetry();
    }, 30000);

    return () => {
      active = false;
      window.removeEventListener('online', onNetChange);
      window.removeEventListener('offline', onNetChange);
      window.clearInterval(interval);
    };
  }, []);

  // Subscribe to owner's live Firestore PhoneLink doc (/users/{uid}/phoneLink/device)
  useEffect(() => {
    if (!isAuthReady || !user || !user.emailVerified) {
      setSyncedLink(null);
      return;
    }

    const linkPath = `users/${user.uid}/phoneLink/device`;
    const docRef = doc(db, 'users', user.uid, 'phoneLink', 'device');
    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        if (!snap.exists()) {
          setSyncedLink(null);
          return;
        }
        const data = snap.data() as SyncedPhoneLinkState;
        setSyncedLink(data);

        // Merge cloud phone settings into local phone UI immediately
        const cloudContacts = parsePersonalContactsJson(data.personalContactsJson);
        const cloudHidden = parseHiddenAppsJson(data.pinnedAppsJson);
        setConfig((prev) => {
          const next: PersonalPhoneConfig = {
            ...prev,
            deviceName: data.deviceName || prev.deviceName,
            deviceOs: data.deviceOs || prev.deviceOs,
            wallpaperId:
              data.wallpaperId === 'custom' && !prev.customWallpaperDataUrl
                ? prev.wallpaperId
                : data.wallpaperId || prev.wallpaperId,
            accentColor: data.accentColor || prev.accentColor,
            useRealClock: Boolean(data.useRealClock),
            lockScreenEnabled: Boolean(data.lockScreenEnabled),
            personalContacts: cloudContacts.length > 0 ? cloudContacts : prev.personalContacts,
            hiddenApps: cloudHidden,
          };
          saveLocalPhoneConfig(ownerKey, next);
          return next;
        });

        setLiveNote(data.liveNote || '');
        const smsSig = `${data.liveSmsTitle}|${data.liveSmsBody}`;
        if (data.liveSmsTitle && smsSig !== lastSmsHashRef.current) {
          lastSmsHashRef.current = smsSig;
          setLiveSms({
            title: data.liveSmsTitle,
            body: data.liveSmsBody || '',
            nonce: Date.now(),
          });
        }
        if (
          data.remoteCommand &&
          typeof data.remoteCommandNonce === 'number' &&
          data.remoteCommandNonce > lastHandledNonceRef.current
        ) {
          lastHandledNonceRef.current = data.remoteCommandNonce;
          setPendingCommand({ cmd: data.remoteCommand, nonce: data.remoteCommandNonce });
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, linkPath);
        } catch (wrapped) {
          setSyncError(wrapped instanceof Error ? wrapped.message : 'Phone Link sync error.');
        }
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user, ownerKey]);

  const persistCloudLink = useCallback(
    async (nextCfg: PersonalPhoneConfig, extras?: Partial<PhoneLinkSyncDoc>): Promise<boolean> => {
      if (!user || !user.emailVerified) return false;
      const userDocRef = doc(db, 'users', user.uid);
      const linkPath = `users/${user.uid}/phoneLink/device`;
      const linkRef = doc(db, 'users', user.uid, 'phoneLink', 'device');
      const curCloud = syncedLinkRef.current;
      const tel = telemetryRef.current;

      // Ensure Master Gate parent doc exists before writing subcollection
      try {
        const parentSnap = await getDoc(userDocRef);
        if (!parentSnap.exists()) return false;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      }

      const payload = buildSafePhoneLinkPayload(user.uid, {
        deviceName: nextCfg.deviceName,
        deviceOs: nextCfg.deviceOs,
        wallpaperId: nextCfg.wallpaperId,
        accentColor: nextCfg.accentColor,
        batteryPct: extras?.batteryPct ?? curCloud?.batteryPct ?? tel.batteryPct,
        isCharging: extras?.isCharging ?? curCloud?.isCharging ?? tel.isCharging,
        networkLabel: extras?.networkLabel ?? curCloud?.networkLabel ?? tel.networkLabel,
        useRealClock: nextCfg.useRealClock,
        lockScreenEnabled: nextCfg.lockScreenEnabled,
        pairedPlatform: extras?.pairedPlatform ?? curCloud?.pairedPlatform ?? tel.platformLabel,
        liveNote: extras?.liveNote ?? curCloud?.liveNote ?? liveNote,
        liveSmsTitle: extras?.liveSmsTitle ?? curCloud?.liveSmsTitle ?? '',
        liveSmsBody: extras?.liveSmsBody ?? curCloud?.liveSmsBody ?? '',
        remoteCommand: extras?.remoteCommand ?? curCloud?.remoteCommand ?? '',
        remoteCommandNonce: extras?.remoteCommandNonce ?? curCloud?.remoteCommandNonce ?? 0,
        personalContactsJson: serializePersonalContacts(nextCfg.personalContacts),
        pinnedAppsJson: serializeHiddenApps(nextCfg.hiddenApps),
      });

      setSyncBusy(true);
      setSyncError(null);
      try {
        const existingSnap = await getDoc(linkRef);
        if (!existingSnap.exists()) {
          await setDoc(linkRef, {
            ...payload,
            lastPairedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(linkRef, {
            ...payload,
            lastPairedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, linkPath);
        } catch (wrapped) {
          setSyncError(wrapped instanceof Error ? wrapped.message : 'Unable to sync phone.');
        }
        return false;
      } finally {
        setSyncBusy(false);
      }
    },
    [user, liveNote]
  );

  const updatePhoneConfig = useCallback(
    async (patch: Partial<PersonalPhoneConfig>) => {
      triggerDeviceHaptic(10);
      const next: PersonalPhoneConfig = {
        ...configRef.current,
        ...patch,
      };
      setConfig(next);
      saveLocalPhoneConfig(ownerKey, next);
      await persistCloudLink(next);
    },
    [ownerKey, persistCloudLink]
  );

  const syncThisDeviceNow = useCallback(
    async (overridePlatform?: string): Promise<boolean> => {
      triggerDeviceHaptic(18);
      const bat = await readRealBatteryTelemetry();
      const net = readRealNetworkLabel();
      const platform = overridePlatform || detectDevicePlatformLabel();
      const nextTel: RealDeviceTelemetry = {
        batteryPct: bat.batteryPct,
        isCharging: bat.isCharging,
        batterySupported: bat.supported,
        networkLabel: net,
        platformLabel: platform,
        online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      };
      setTelemetry(nextTel);
      return persistCloudLink(configRef.current, {
        batteryPct: bat.batteryPct,
        isCharging: bat.isCharging,
        networkLabel: net,
        pairedPlatform: platform,
      });
    },
    [persistCloudLink]
  );

  const pushLiveNote = useCallback(
    async (noteText: string): Promise<boolean> => {
      const clean = noteText.trim().slice(0, PHONE_LINK_CONSTRAINTS.LIVE_NOTE_MAX);
      setLiveNote(clean);
      return persistCloudLink(configRef.current, { liveNote: clean });
    },
    [persistCloudLink]
  );

  const pushLiveMessage = useCallback(
    async (title: string, body: string): Promise<boolean> => {
      const cleanTitle = title.trim().slice(0, PHONE_LINK_CONSTRAINTS.LIVE_SMS_TITLE_MAX);
      const cleanBody = body.trim().slice(0, PHONE_LINK_CONSTRAINTS.LIVE_SMS_BODY_MAX);
      if (!cleanTitle) return false;
      setLiveSms({ title: cleanTitle, body: cleanBody, nonce: Date.now() });
      return persistCloudLink(configRef.current, {
        liveSmsTitle: cleanTitle,
        liveSmsBody: cleanBody,
      });
    },
    [persistCloudLink]
  );

  const sendRemoteCommand = useCallback(
    async (cmd: PhoneRemoteCommand): Promise<boolean> => {
      triggerDeviceHaptic(16);
      const nextNonce = Math.max(
        (syncedLinkRef.current?.remoteCommandNonce ?? 0) + 1,
        Math.floor(Date.now() / 1000)
      );
      return persistCloudLink(configRef.current, {
        remoteCommand: cmd,
        remoteCommandNonce: nextNonce,
      });
    },
    [persistCloudLink]
  );

  const acknowledgeCommand = useCallback(() => {
    setPendingCommand(null);
  }, []);

  const addPersonalContact = useCallback(
    async (contact: Omit<PersonalContact, 'id'>) => {
      const cleanName = contact.name.trim().slice(0, 32);
      const cleanPhone = contact.phone.trim().slice(0, 22);
      if (!cleanName || !cleanPhone) return;
      const newEntry: PersonalContact = {
        id: `pc_${Date.now()}`,
        name: cleanName,
        phone: cleanPhone,
        label: (contact.label || 'Mobile').trim().slice(0, 16),
      };
      const nextList = [newEntry, ...configRef.current.personalContacts].slice(
        0,
        PHONE_LINK_CONSTRAINTS.MAX_CONTACTS
      );
      await updatePhoneConfig({ personalContacts: nextList });
    },
    [updatePhoneConfig]
  );

  const removePersonalContact = useCallback(
    async (id: string) => {
      const nextList = configRef.current.personalContacts.filter((c) => c.id !== id);
      await updatePhoneConfig({ personalContacts: nextList });
    },
    [updatePhoneConfig]
  );

  const importContactsFromDevice = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const nav = navigator as Navigator & {
      contacts?: {
        select?: (
          props: string[],
          opts?: { multiple?: boolean }
        ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    };
    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
      return {
        ok: false,
        message: 'Direct phonebook picker is only supported on Android Chrome. Use Google Contacts sync, .vcf import, or Quick Add!',
      };
    }
    try {
      const picked = await nav.contacts.select(['name', 'tel'], { multiple: true });
      if (!picked || picked.length === 0) {
        return { ok: false, message: 'No contacts selected.' };
      }
      const imported: PersonalContact[] = picked
        .map((c, idx) => ({
          id: `dev_${Date.now()}_${idx}`,
          name: (c.name?.[0] || 'Contact').trim().slice(0, 32),
          phone: (c.tel?.[0] || '').trim().slice(0, 22),
          label: 'Phonebook',
        }))
        .filter((c) => c.phone.length > 0);
      if (imported.length === 0) {
        return { ok: false, message: 'Selected contacts had no phone numbers.' };
      }
      const merged = [...imported, ...configRef.current.personalContacts].slice(
        0,
        PHONE_LINK_CONSTRAINTS.MAX_CONTACTS
      );
      setPermissions((prev) => ({ ...prev, contacts: 'granted' }));
      await updatePhoneConfig({ personalContacts: merged });
      return { ok: true, message: `Imported ${imported.length} real phone contacts!` };
    } catch {
      return { ok: false, message: 'Contact selection was canceled.' };
    }
  }, [updatePhoneConfig]);

  const importVCardFile = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const text = await file.text();
        const parsed = parseVCardContacts(text);
        if (parsed.length === 0) {
          return { ok: false, message: 'No valid contacts found in .vcf file.' };
        }
        const merged = [...parsed, ...configRef.current.personalContacts].slice(
          0,
          PHONE_LINK_CONSTRAINTS.MAX_CONTACTS
        );
        await updatePhoneConfig({ personalContacts: merged });
        return { ok: true, message: `Imported ${parsed.length} contact(s) from ${file.name}.` };
      } catch {
        return { ok: false, message: 'Unable to read vCard file.' };
      }
    },
    [updatePhoneConfig]
  );

  const uploadWallpaperPhoto = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const dataUrl = await resizeImageFileToDataUrl(file, 720, 0.78);
        await updatePhoneConfig({
          wallpaperId: 'custom',
          customWallpaperDataUrl: dataUrl,
        });
        return { ok: true, message: 'Your photo is now set as your personal wallpaper!' };
      } catch {
        return { ok: false, message: 'Failed to process wallpaper image.' };
      }
    },
    [updatePhoneConfig]
  );

  const clearCustomWallpaper = useCallback(async () => {
    await updatePhoneConfig({
      wallpaperId: 'midnight',
      customWallpaperDataUrl: '',
    });
  }, [updatePhoneConfig]);

  const addRealGalleryPhoto = useCallback(
    async (dataUrl: string) => {
      const nextGallery = [dataUrl, ...(configRef.current.realGalleryPhotos ?? [])].slice(
        0,
        PHONE_LINK_CONSTRAINTS.MAX_CUSTOM_GALLERY
      );
      await updatePhoneConfig({ realGalleryPhotos: nextGallery });
    },
    [updatePhoneConfig]
  );

  const removeRealGalleryPhoto = useCallback(
    async (idx: number) => {
      const nextGallery = (configRef.current.realGalleryPhotos ?? []).filter((_, i) => i !== idx);
      await updatePhoneConfig({ realGalleryPhotos: nextGallery });
    },
    [updatePhoneConfig]
  );

  const setPermissionFlag = useCallback(
    (key: keyof PhonePermissionsState, status: PhonePermissionsState[keyof PhonePermissionsState]) => {
      setPermissions((prev) => ({ ...prev, [key]: status }));
    },
    []
  );

  const grantGoogleAppPermissions = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const token = await requestGoogleAppPermissions();
    if (token) {
      setPermissions((prev) => ({ ...prev, googleApps: 'granted' }));
      return { ok: true, message: 'YouTube, Gmail & Contacts permissions granted!' };
    }
    setPermissions((prev) => ({ ...prev, googleApps: 'denied' }));
    return { ok: false, message: 'Google App permission was not granted.' };
  }, [requestGoogleAppPermissions]);

  const revokeGoogleAppPermissions = useCallback(() => {
    clearGoogleAccessToken();
    setPermissions((prev) => ({ ...prev, googleApps: 'prompt' }));
  }, [clearGoogleAccessToken]);

  const importMediaFiles = useCallback(
    async (files: FileList | File[]): Promise<{ ok: boolean; message: string }> => {
      const list = Array.from(files);
      if (list.length === 0) return { ok: false, message: 'No media selected.' };
      let addedPhotos = 0;
      let addedVideos = 0;
      const newPhotos: string[] = [];
      const newVideos: RealPhoneVideo[] = [];

      for (const file of list.slice(0, 10)) {
        if (file.type.startsWith('image/')) {
          try {
            const dataUrl = await resizeImageFileToDataUrl(file, 720, 0.8);
            newPhotos.push(dataUrl);
            addedPhotos++;
          } catch {
            // Skip unreadable image
          }
        } else if (file.type.startsWith('video/')) {
          const objUrl = URL.createObjectURL(file);
          newVideos.push({
            id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title: file.name.replace(/\.[^.]+$/, '').slice(0, 64) || 'Phone Video',
            url: objUrl,
            mimeType: file.type,
            addedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          });
          addedVideos++;
        }
      }

      if (addedPhotos === 0 && addedVideos === 0) {
        return { ok: false, message: 'Select image or video files from your phone.' };
      }
      setPermissions((prev) => ({ ...prev, media: 'granted' }));
      if (newPhotos.length > 0) {
        const mergedPhotos = [...newPhotos, ...(configRef.current.realGalleryPhotos ?? [])].slice(
          0,
          PHONE_LINK_CONSTRAINTS.MAX_CUSTOM_GALLERY
        );
        await updatePhoneConfig({ realGalleryPhotos: mergedPhotos });
      }
      if (newVideos.length > 0) {
        setRealPhoneVideos((prev) => [...newVideos, ...prev].slice(0, 10));
      }
      return {
        ok: true,
        message: `Synced ${addedPhotos} photo(s) & ${addedVideos} video(s) into Phone Apps!`,
      };
    },
    [updatePhoneConfig]
  );

  const removeRealPhoneVideo = useCallback((id: string) => {
    setRealPhoneVideos((prev) => {
      const target = prev.find((v) => v.id === id);
      if (target && target.url.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((v) => v.id !== id);
    });
  }, []);

  const importWhatsAppChatFile = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const txt = await file.text();
        const thread = parseWhatsAppChatExport(txt, file.name, [ownerName, 'You']);
        if (!thread) {
          return { ok: false, message: 'No valid WhatsApp chat lines found in .txt file.' };
        }
        setRealWhatsAppThreads((prev) => [thread, ...prev].slice(0, 6));
        return {
          ok: true,
          message: `Synced "${thread.title}" (${thread.messages.length} msgs) to WhatsApp!`,
        };
      } catch {
        return { ok: false, message: 'Unable to read WhatsApp .txt export.' };
      }
    },
    [ownerName]
  );

  const importInstagramExportFile = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const raw = await file.text();
        const posts = parseInstagramExportJson(
          raw,
          instagramProfile.handle || ownerName || 'my.instagram'
        );
        if (posts.length === 0) {
          return { ok: false, message: 'No posts found in Instagram JSON export.' };
        }
        setRealInstagramPosts((prev) => [...posts, ...prev].slice(0, 20));
        return { ok: true, message: `Imported ${posts.length} Instagram posts!` };
      } catch {
        return { ok: false, message: 'Invalid Instagram JSON export.' };
      }
    },
    [instagramProfile.handle, ownerName]
  );

  const setInstagramProfile = useCallback((handle: string, bio: string) => {
    setInstagramProfileState({
      handle: handle.replace(/^@+/, '').trim().slice(0, 32),
      bio: bio.trim().slice(0, 120),
    });
  }, []);

  const syncRealGpsLocation = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
    coords?: RealGpsCoords;
  }> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { ok: false, message: 'GPS geolocation is unavailable in this browser.' };
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: RealGpsCoords = {
            lat: Number(pos.coords.latitude.toFixed(4)),
            lon: Number(pos.coords.longitude.toFixed(4)),
            updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setRealGpsLocation(coords);
          setPermissions((prev) => ({ ...prev, location: 'granted' }));
          resolve({
            ok: true,
            message: `GPS synced (${coords.lat}, ${coords.lon})`,
            coords,
          });
        },
        () => {
          setPermissions((prev) => ({ ...prev, location: 'denied' }));
          resolve({ ok: false, message: 'Location permission denied.' });
        },
        { timeout: 6500 }
      );
    });
  }, []);

  const pasteClipboardToNote = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      return { ok: false, message: 'Clipboard read is unavailable in this browser.' };
    }
    try {
      const clipText = (await navigator.clipboard.readText()).trim();
      if (!clipText) {
        return { ok: false, message: 'Clipboard is empty.' };
      }
      setPermissions((prev) => ({ ...prev, clipboard: 'granted' }));
      await pushLiveNote(clipText);
      return { ok: true, message: 'Pasted real clipboard into Notes!' };
    } catch {
      setPermissions((prev) => ({ ...prev, clipboard: 'denied' }));
      return { ok: false, message: 'Clipboard permission denied.' };
    }
  }, [pushLiveNote]);

  // Merge synced mobile phone telemetry over local desktop telemetry when linked
  const effectiveTelemetry: RealDeviceTelemetry = syncedLink
    ? {
        ...telemetry,
        batteryPct: syncedLink.batteryPct,
        isCharging: syncedLink.isCharging,
        networkLabel: syncedLink.networkLabel,
        platformLabel: syncedLink.pairedPlatform,
      }
    : telemetry;

  return (
    <PhoneLinkContext.Provider
      value={{
        config: config || defaultPersonalPhoneConfig(ownerName),
        telemetry: effectiveTelemetry,
        syncedLink,
        isLinked: Boolean(syncedLink),
        syncBusy,
        syncError,
        liveNote,
        liveSms,
        pendingCommand,
        permissions,
        googleAccessToken,
        realPhoneVideos,
        realWhatsAppThreads,
        realInstagramPosts,
        instagramProfile,
        realGpsLocation,
        acknowledgeCommand,
        updatePhoneConfig,
        syncThisDeviceNow,
        pushLiveNote,
        pushLiveMessage,
        sendRemoteCommand,
        addPersonalContact,
        removePersonalContact,
        importContactsFromDevice,
        importVCardFile,
        uploadWallpaperPhoto,
        clearCustomWallpaper,
        addRealGalleryPhoto,
        removeRealGalleryPhoto,
        grantGoogleAppPermissions,
        revokeGoogleAppPermissions,
        importMediaFiles,
        removeRealPhoneVideo,
        importWhatsAppChatFile,
        importInstagramExportFile,
        setInstagramProfile,
        syncRealGpsLocation,
        pasteClipboardToNote,
        setPermissionFlag,
      }}
    >
      {children}
    </PhoneLinkContext.Provider>
  );
};

export function usePhoneLink(): PhoneLinkContextValue {
  const ctx = useContext(PhoneLinkContext);
  if (!ctx) {
    throw new Error('usePhoneLink must be used inside a PhoneLinkProvider');
  }
  return ctx;
}
