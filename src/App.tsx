import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BarChart3,
  Film,
  Globe,
  PlayCircle,
  Plus,
  QrCode,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { ActivityReportsView } from './components/ActivityReportsView';
import kidtokAppIcon from './assets/images/kidtok_app_icon_1796740860058.jpg';
import { AdminImportView } from './components/AdminImportView';
import { ChildPairingModal } from './components/ChildPairingModal';
import { ChildTikTokShell } from './components/ChildTikTokShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentalControlView } from './components/ParentalControlView';
import { ParentWebPortalView } from './components/ParentWebPortalView';
import { VideoEditorView } from './components/VideoEditorView';
import { VideoFeedView } from './components/VideoFeedView';
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_COMMENTS,
  INITIAL_DEVICES,
  INITIAL_PROFILES,
  INITIAL_VIDEOS,
} from './data/presets';
import {
  auth,
  reauthenticateParentGoogle,
  signInWithGoogleFamily,
  signOutFamily,
} from './firebase';
import {
  createActivityLogDoc,
  createCommentDoc,
  createVideoDoc,
  deleteVideoDoc,
  ensureFamilySeeded,
  fetchLatestVideosFromServer,
  saveFamilyMeta,
  saveProfileDoc,
  subscribeFamilySpace,
  updateVideoMetricsOrModeration,
  upsertDeviceState,
} from './services/firestoreSync';
import {
  ActivityLogItem,
  AppView,
  CommentItem,
  ConnectedDevice,
  ContentNature,
  FamilyProfile,
  InterfaceMode,
  ModerationStatus,
  PairingSession,
  SupportedLanguage,
  VideoItem,
} from './types';
import { isSupportedLanguage } from './utils/localization';
import { buildPairingSession, getPairingClaimError } from './utils/pairing';
import {
  hashParentalPin,
  isLegacyPinHash,
  PinStatus,
  resolveEffectivePinStatus,
  verifyParentalPin,
} from './utils/pinSecurity';
import { rankVideosForProfile } from './utils/recommendations';

const LOCAL_STORAGE_KEY = 'lumiclip_family_state_v1';

interface LocalFamilyState {
  profiles: FamilyProfile[];
  activeProfileId: string;
  videos: VideoItem[];
  comments: CommentItem[];
  activityLogs: ActivityLogItem[];
  devices: ConnectedDevice[];
  likedVideoIds: string[];
  savedVideoIds: string[];
  followedCreators: string[];
  strictWhitelistMode: boolean;
  parentalPin: string;
  pinStatus: PinStatus;
  activePairing: PairingSession | null;
  interfaceMode: InterfaceMode;
  displayLanguage: SupportedLanguage;
}

function loadInitialLocalState(): LocalFamilyState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalFamilyState>;
      if (Array.isArray(parsed.profiles) && Array.isArray(parsed.videos)) {
        const normalizedVideos: VideoItem[] = parsed.videos.map((v) => ({
          ...v,
          contentNature:
            v.contentNature || (v.isEducational ? 'educatif' : 'divertissant'),
        }));
        const storedPin = typeof parsed.parentalPin === 'string' ? parsed.parentalPin : '';
        const pinStatus = resolveEffectivePinStatus(
          storedPin,
          parsed.pinStatus as PinStatus | undefined,
        );
        const normalizedProfiles: FamilyProfile[] = parsed.profiles.map((p) => {
          const fallback = INITIAL_PROFILES.find((ip) => ip.id === p.id);
          return {
            ...fallback,
            ...p,
            themeLimitsMinutes: p.themeLimitsMinutes || fallback?.themeLimitsMinutes,
            schoolLevel: p.schoolLevel || fallback?.schoolLevel,
            childAge: typeof p.childAge === 'number' ? p.childAge : fallback?.childAge,
          };
        });
        return {
          profiles: normalizedProfiles,
          activeProfileId: parsed.activeProfileId || INITIAL_PROFILES[0].id,
          videos: normalizedVideos,
          comments: Array.isArray(parsed.comments) ? parsed.comments : INITIAL_COMMENTS,
          activityLogs: Array.isArray(parsed.activityLogs)
            ? parsed.activityLogs
            : INITIAL_ACTIVITY_LOGS,
          devices: Array.isArray(parsed.devices) ? parsed.devices : INITIAL_DEVICES,
          likedVideoIds: Array.isArray(parsed.likedVideoIds) ? parsed.likedVideoIds : [],
          savedVideoIds: Array.isArray(parsed.savedVideoIds)
            ? parsed.savedVideoIds
            : ['vid-space-1'],
          followedCreators: Array.isArray(parsed.followedCreators)
            ? parsed.followedCreators
            : ['Atelier Cosmos'],
          strictWhitelistMode: Boolean(parsed.strictWhitelistMode),
          parentalPin: storedPin,
          pinStatus,
          activePairing: parsed.activePairing || null,
          interfaceMode: parsed.interfaceMode || 'child',
          displayLanguage: isSupportedLanguage(parsed.displayLanguage)
            ? parsed.displayLanguage
            : 'fr',
        };
      }
    }
  } catch {
    // Ignore invalid localStorage payload
  }

  return {
    profiles: INITIAL_PROFILES,
    activeProfileId: INITIAL_PROFILES[0].id,
    videos: INITIAL_VIDEOS,
    comments: INITIAL_COMMENTS,
    activityLogs: INITIAL_ACTIVITY_LOGS,
    devices: INITIAL_DEVICES,
    likedVideoIds: [],
    savedVideoIds: ['vid-space-1'],
    followedCreators: ['Atelier Cosmos'],
    strictWhitelistMode: false,
    parentalPin: '',
    pinStatus: 'unset',
    activePairing: null,
    interfaceMode: 'child',
    displayLanguage: 'fr',
  };
}

function AppContent() {
  const initial = useMemo(() => loadInitialLocalState(), []);

  const [interfaceMode, setInterfaceMode] = useState<InterfaceMode>(initial.interfaceMode);
  const [activeView, setActiveView] = useState<AppView>('parental');
  const [displayLanguage, setDisplayLanguage] = useState<SupportedLanguage>(
    initial.displayLanguage,
  );
  const [profiles, setProfiles] = useState<FamilyProfile[]>(initial.profiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(initial.activeProfileId);
  const [videos, setVideos] = useState<VideoItem[]>(initial.videos);
  const [comments, setComments] = useState<CommentItem[]>(initial.comments);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>(initial.activityLogs);
  const [dailyWatchLogs, setDailyWatchLogs] = useState<ActivityLogItem[]>(
    initial.activityLogs.filter((log) => log.action === 'watch'),
  );
  const [devices, setDevices] = useState<ConnectedDevice[]>(initial.devices);
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>(initial.likedVideoIds);
  const [savedVideoIds, setSavedVideoIds] = useState<string[]>(initial.savedVideoIds);
  const [followedCreators, setFollowedCreators] = useState<string[]>(
    initial.followedCreators,
  );
  const [strictWhitelistMode, setStrictWhitelistMode] = useState<boolean>(
    initial.strictWhitelistMode,
  );
  const [parentalPinHash, setParentalPinHash] = useState<string>(initial.parentalPin);
  const [pinStatus, setPinStatus] = useState<PinStatus>(initial.pinStatus);
  const [activePairing, setActivePairing] = useState<PairingSession | null>(
    initial.activePairing,
  );
  const [interestFilter, setInterestFilter] = useState<'all' | Exclude<ContentNature, 'mixte'>>('all');

  const [isParentUnlocked, setIsParentUnlocked] = useState<boolean>(false);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [pairingModalOpen, setPairingModalOpen] = useState<boolean>(false);
  const [pairingBannerMsg, setPairingBannerMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);


  // Persist local copy
  useEffect(() => {
    try {
      const payload: LocalFamilyState = {
        profiles,
        activeProfileId,
        videos: videos.map((v) => ({ ...v, localVideoUrl: undefined })),
        comments,
        activityLogs,
        devices,
        likedVideoIds,
        savedVideoIds,
        followedCreators,
        strictWhitelistMode,
        parentalPin: parentalPinHash,
        pinStatus,
        activePairing,
        interfaceMode,
        displayLanguage,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    profiles,
    activeProfileId,
    videos,
    comments,
    activityLogs,
    devices,
    likedVideoIds,
    savedVideoIds,
    followedCreators,
    strictWhitelistMode,
    parentalPinHash,
    pinStatus,
    activePairing,
    interfaceMode,
    displayLanguage,
  ]);

  // Firebase Auth & Real-Time Firestore Multi-Device Sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setIsParentUnlocked(false);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const familyId = firebaseUser.uid;
    let unsubscribe = () => {};
    let cancelled = false;

    async function initCloudSync() {
      await ensureFamilySeeded(
        familyId,
        firebaseUser?.displayName || 'Famille KidTok',
        INITIAL_PROFILES,
        INITIAL_VIDEOS,
        INITIAL_COMMENTS,
        INITIAL_ACTIVITY_LOGS,
        INITIAL_DEVICES,
      );
      if (cancelled) return;
      unsubscribe = subscribeFamilySpace(familyId, {
        onFamilyMeta: (meta) => {
          setStrictWhitelistMode(meta.strictWhitelistMode);
          if (meta.activeProfileId) setActiveProfileId(meta.activeProfileId);
          setParentalPinHash(meta.parentalPinHash);
          setPinStatus(meta.pinStatus);
          if (meta.pinStatus === 'deleted') {
            setIsParentUnlocked(true);
          }
        },
        onProfiles: (cloudProfiles) => setProfiles(cloudProfiles),
        onVideos: (cloudVideos) => setVideos(cloudVideos),
        onComments: (cloudComments) => setComments(cloudComments),
        onLogs: (cloudLogs) => setActivityLogs(cloudLogs),
        onTodayWatchLogs: (cloudLogs) => setDailyWatchLogs(cloudLogs),
        onDevices: (cloudDevices) => setDevices(cloudDevices),
      });
    }

    void initCloudSync();
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, firebaseUser]);

  const activeProfile = useMemo(() => {
    return profiles.find((p) => p.id === activeProfileId) || profiles[0];
  }, [profiles, activeProfileId]);

  const rankedVideos = useMemo(() => {
    if (!activeProfile) return [];
    return rankVideosForProfile(
      videos,
      activeProfile,
      strictWhitelistMode,
      activityLogs,
      interestFilter,
    );
  }, [videos, activeProfile, strictWhitelistMode, activityLogs, interestFilter]);

  const handleRefreshChildFeed = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser) return false;
    try {
      const latestVideos = await fetchLatestVideosFromServer(firebaseUser.uid);
      setVideos(latestVideos);
      return true;
    } catch (error) {
      // Keep the locally persisted catalogue and let the child continue offline.
      console.warn('Feed refresh used the device cache because the server is unavailable.', error);
      return false;
    }
  }, [firebaseUser]);

  const appendLog = useCallback(
    (log: ActivityLogItem) => {
      setActivityLogs((prev) => [log, ...prev]);
      if (log.action === 'watch') {
        setDailyWatchLogs((prev) => [log, ...prev.filter((entry) => entry.id !== log.id)]);
      }
      if (firebaseUser) {
        void createActivityLogDoc(firebaseUser.uid, log);
      }
    },
    [firebaseUser],
  );

  const handleSelectProfile = (profileId: string) => {
    const target = profiles.find((p) => p.id === profileId);
    setActiveProfileId(profileId);
    if (target?.role === 'child') {
      setIsParentUnlocked(false);
      setInterfaceMode('child');
      if (activeView === 'parental' || activeView === 'reports' || activeView === 'admin') {
        setActiveView('feed');
      }
    } else if (target?.role === 'parent') {
      setInterfaceMode('parent');
      setActiveView('parental');
      if (firebaseUser && pinStatus === 'deleted') {
        setIsParentUnlocked(true);
      }
    }
    setProfileModalOpen(false);
    if (firebaseUser) {
      void saveFamilyMeta(firebaseUser.uid, { activeProfileId: profileId });
    }
  };

  const handleSwitchInterfaceMode = (targetMode: InterfaceMode) => {
    if (targetMode === 'child') {
      const childProfile =
        activeProfile?.role === 'child'
          ? activeProfile
          : profiles.find((p) => p.role === 'child') || profiles[0];
      setInterfaceMode('child');
      setIsParentUnlocked(false);
      if (childProfile) setActiveProfileId(childProfile.id);
      if (activeView !== 'feed' && activeView !== 'editor') {
        setActiveView('feed');
      }
      return;
    }

    setInterfaceMode('parent');
    setActiveView('parental');
    if (firebaseUser && pinStatus === 'deleted') {
      setIsParentUnlocked(true);
    }
  };

  const handleGoogleParentSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogleFamily();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Échec de connexion Google Parent.';
      setAuthError(msg);
      throw err;
    }
  };

  const handleGoogleParentSignOut = async () => {
    await signOutFamily();
    setIsParentUnlocked(false);
  };

  const handleSetFirstPin = async (rawPin: string) => {
    const hashed = await hashParentalPin(rawPin);
    setParentalPinHash(hashed);
    setPinStatus('active');
    setIsParentUnlocked(true);
    setActiveView('parental');
    if (firebaseUser) {
      await saveFamilyMeta(firebaseUser.uid, {
        parentalPinHash: hashed,
        pinStatus: 'active',
      });
    }
  };

  const handleUnlockWithPin = async (pin: string): Promise<boolean> => {
    const valid = await verifyParentalPin(pin, parentalPinHash);
    if (!valid) return false;

    // Migrate historical SHA-256/plaintext PINs immediately after successful verification.
    if (isLegacyPinHash(parentalPinHash)) {
      const upgradedHash = await hashParentalPin(pin);
      setParentalPinHash(upgradedHash);
      if (firebaseUser) {
        try {
          await saveFamilyMeta(firebaseUser.uid, {
            parentalPinHash: upgradedHash,
            pinStatus: 'active',
          });
        } catch (error) {
          console.error('PIN hash migration could not be synchronized yet.', error);
        }
      }
    }

    setIsParentUnlocked(true);
    setInterfaceMode('parent');
    return true;
  };

  const handleChangePinViaRecovery = async (newPin: string) => {
    const hashed = await hashParentalPin(newPin);
    setParentalPinHash(hashed);
    setPinStatus('active');
    setIsParentUnlocked(true);
    setActiveView('parental');
    if (firebaseUser) {
      await saveFamilyMeta(firebaseUser.uid, {
        parentalPinHash: hashed,
        pinStatus: 'active',
      });
    }
  };

  const handleDeletePinViaRecovery = async () => {
    setParentalPinHash('');
    setPinStatus('deleted');
    setIsParentUnlocked(true);
    setActiveView('parental');
    if (firebaseUser) {
      await saveFamilyMeta(firebaseUser.uid, {
        parentalPinHash: '',
        pinStatus: 'deleted',
      });
    }
  };

  const handleRequestEmailOtp = async (): Promise<{ ok: boolean; message: string }> => {
    if (!firebaseUser) {
      return { ok: false, message: 'Connectez d’abord votre compte Google.' };
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/parent/pin-recovery/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json()) as { error?: string; email?: string };
      if (!res.ok) {
        return {
          ok: false,
          message: data.error || 'Envoi d’e-mail impossible.',
        };
      }
      return {
        ok: true,
        message: `Code de récupération envoyé à ${data.email || firebaseUser.email}.`,
      };
    } catch {
      return {
        ok: false,
        message: 'Erreur réseau lors de la demande de récupération par e-mail.',
      };
    }
  };

  const handleVerifyEmailOtp = async (
    code: string,
  ): Promise<{ ok: boolean; message: string }> => {
    if (!firebaseUser) {
      return { ok: false, message: 'Session Google requise.' };
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/parent/pin-recovery/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { error?: string; verified?: boolean };
      if (!res.ok || !data.verified) {
        return { ok: false, message: data.error || 'Code invalide.' };
      }
      return { ok: true, message: 'Code vérifié avec succès.' };
    } catch {
      return { ok: false, message: 'Erreur lors de la vérification du code.' };
    }
  };

  const handleReauthGoogleEmail = async (): Promise<{ ok: boolean; message: string }> => {
    if (!firebaseUser) {
      return { ok: false, message: 'Connectez votre compte Google.' };
    }
    try {
      await reauthenticateParentGoogle();
      return {
        ok: true,
        message: `Adresse e-mail Google (${firebaseUser.email}) confirmée.`,
      };
    } catch {
      return {
        ok: false,
        message: 'Confirmation Google annulée ou bloquée.',
      };
    }
  };

  const handleUpdateProfile = (updated: FamilyProfile) => {
    setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (firebaseUser) {
      void saveProfileDoc(firebaseUser.uid, updated);
    }
  };

  const handleToggleStrictWhitelist = (enabled: boolean) => {
    setStrictWhitelistMode(enabled);
    if (firebaseUser) {
      void saveFamilyMeta(firebaseUser.uid, { strictWhitelistMode: enabled });
    }
  };

  const handleToggleVideoForChild = (profileId: string, videoId: string) => {
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;
    const exists = target.approvedVideoIds.includes(videoId);
    const updated: FamilyProfile = {
      ...target,
      approvedVideoIds: exists
        ? target.approvedVideoIds.filter((id) => id !== videoId)
        : [...target.approvedVideoIds, videoId],
    };
    handleUpdateProfile(updated);
  };

  const handleGeneratePairingQr = (profile: FamilyProfile) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://kidtok.app';
    const session = buildPairingSession(origin, profile.id, profile.name);
    setActivePairing(session);
  };

  const handleClaimPairing = (
    code: string,
    _profileId?: string,
    deviceName = 'Appareil Enfant',
  ): string | null => {
    const claimError = getPairingClaimError(activePairing, code);
    if (claimError) return claimError;

    // Never trust a profileId supplied by a QR URL or typed input.
    const targetProfile = profiles.find(
      (p) => p.id === activePairing?.profileId && p.role === 'child',
    );
    if (!targetProfile) {
      return 'Le profil associé à cette session parent est introuvable.';
    }

    setActiveProfileId(targetProfile.id);
    setInterfaceMode('child');
    setIsParentUnlocked(false);
    setActiveView('feed');
    setPairingBannerMsg(
      `Profil ${targetProfile.name} sélectionné sur cette session. Aucun nouvel appareil distant n’a été autorisé.`,
    );
    setActivePairing({ ...activePairing!, claimedDeviceName: deviceName });

    return null;
  };

  const handleToggleLike = (video: VideoItem) => {
    const alreadyLiked = likedVideoIds.includes(video.id);
    const nextLikes = Math.max(0, video.likesCount + (alreadyLiked ? -1 : 1));
    setLikedVideoIds((prev) =>
      alreadyLiked ? prev.filter((id) => id !== video.id) : [...prev, video.id],
    );
    setVideos((prev) =>
      prev.map((v) => (v.id === video.id ? { ...v, likesCount: nextLikes } : v)),
    );
    if (firebaseUser) {
      void updateVideoMetricsOrModeration(firebaseUser.uid, video.id, {
        likesCount: nextLikes,
      });
    }
    if (!alreadyLiked && activeProfile) {
      appendLog({
        id: `log-like-${Date.now()}`,
        profileId: activeProfile.id,
        profileName: activeProfile.name,
        videoId: video.id,
        videoTitle: video.title,
        category: video.category,
        deviceName: 'Ordinateur Bureau (Actuel)',
        watchedSeconds: 0,
        completed: false,
        action: 'like',
        createdAtMs: Date.now(),
      });
    }
  };

  const handleToggleSave = (videoId: string) => {
    setSavedVideoIds((prev) =>
      prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [...prev, videoId],
    );
  };

  const handleToggleFollow = (creatorName: string) => {
    setFollowedCreators((prev) =>
      prev.includes(creatorName)
        ? prev.filter((name) => name !== creatorName)
        : [...prev, creatorName],
    );
  };

  const handleAddComment = (
    video: VideoItem,
    text: string,
    blockedReason?: string,
  ) => {
    if (!activeProfile) return;
    if (blockedReason) {
      appendLog({
        id: `log-mod-${Date.now()}`,
        profileId: activeProfile.id,
        profileName: activeProfile.name,
        videoId: video.id,
        videoTitle: video.title,
        category: video.category,
        deviceName: 'Ordinateur Bureau (Actuel)',
        watchedSeconds: 0,
        completed: false,
        action: 'moderation',
        details: blockedReason.slice(0, 120),
        createdAtMs: Date.now(),
      });
      return;
    }

    const newComment: CommentItem = {
      id: `cmt-${Date.now()}`,
      videoId: video.id,
      authorProfileId: activeProfile.id,
      authorName: activeProfile.name,
      text,
      moderationStatus: 'approved',
      createdAtMs: Date.now(),
    };
    setComments((prev) => [newComment, ...prev]);
    if (firebaseUser) {
      void createCommentDoc(firebaseUser.uid, newComment);
    }
    appendLog({
      id: `log-cmt-${Date.now()}`,
      profileId: activeProfile.id,
      profileName: activeProfile.name,
      videoId: video.id,
      videoTitle: video.title,
      category: video.category,
      deviceName: 'Ordinateur Bureau (Actuel)',
      watchedSeconds: 0,
      completed: false,
      action: 'comment',
      createdAtMs: Date.now(),
    });
  };

  const handleReportVideo = (video: VideoItem) => {
    if (!activeProfile) return;
    setVideos((prev) =>
      prev.map((v) =>
        v.id === video.id ? { ...v, moderationStatus: 'pending' } : v,
      ),
    );
    if (firebaseUser) {
      void updateVideoMetricsOrModeration(firebaseUser.uid, video.id, {
        moderationStatus: 'pending',
      });
    }
    appendLog({
      id: `log-rep-${Date.now()}`,
      profileId: activeProfile.id,
      profileName: activeProfile.name,
      videoId: video.id,
      videoTitle: video.title,
      category: video.category,
      deviceName: 'Ordinateur Bureau (Actuel)',
      watchedSeconds: 0,
      completed: false,
      action: 'report',
      details: 'Signalé par utilisateur pour vérification parentale',
      createdAtMs: Date.now(),
    });
  };

  const handleLogWatch = useCallback(
    (video: VideoItem, seconds: number, completed: boolean) => {
      if (!activeProfile) return;
      appendLog({
        id: `log-watch-${Date.now()}`,
        profileId: activeProfile.id,
        profileName: activeProfile.name,
        videoId: video.id,
        videoTitle: video.title,
        category: video.category,
        deviceName: 'Ordinateur Bureau (Actuel)',
        watchedSeconds: seconds,
        completed,
        action: 'watch',
        createdAtMs: Date.now(),
      });
    },
    [activeProfile, appendLog],
  );

  const handleLogStudyActivity = useCallback(
    (entry: {
      resourceId: string;
      title: string;
      category: VideoItem['category'];
      durationSec: number;
      completed: boolean;
      details?: string;
    }) => {
      if (!activeProfile) return;
      appendLog({
        id: `log-study-${Date.now()}`,
        profileId: activeProfile.id,
        profileName: activeProfile.name,
        videoId: entry.resourceId,
        videoTitle: entry.title.slice(0, 140),
        category: entry.category,
        deviceName: 'Ordinateur Bureau (Actuel)',
        watchedSeconds: Math.max(0, Math.round(entry.durationSec)),
        completed: entry.completed,
        action: 'watch',
        details: entry.details?.slice(0, 240),
        createdAtMs: Date.now(),
      });
    },
    [activeProfile, appendLog],
  );

  const handleSyncDevicePosition = useCallback(
    (video: VideoItem, positionSec: number) => {
      const updatedDevice: ConnectedDevice = {
        id: 'dev-desktop-bureau',
        deviceName: 'Ordinateur Bureau (Actuel)',
        deviceType: 'desktop',
        lastVideoId: video.id,
        lastVideoTitle: video.title,
        lastPositionSec: positionSec,
        lastActiveAtMs: Date.now(),
      };
      setDevices((prev) =>
        prev.map((d) => (d.id === updatedDevice.id ? updatedDevice : d)),
      );
      if (firebaseUser) {
        void upsertDeviceState(firebaseUser.uid, updatedDevice);
      }
    },
    [firebaseUser],
  );

  const handlePublishStudioVideo = (newVideo: VideoItem) => {
    setVideos((prev) => [newVideo, ...prev]);
    const updatedProfiles: FamilyProfile[] = [];
    if (newVideo.moderationStatus === 'approved') {
      setProfiles((prev) =>
        prev.map((p) => {
          if (p.role !== 'child') return p;
          const nextProfile = {
            ...p,
            approvedVideoIds: [newVideo.id, ...p.approvedVideoIds].slice(0, 100),
          };
          updatedProfiles.push(nextProfile);
          return nextProfile;
        }),
      );
    }
    if (firebaseUser) {
      void createVideoDoc(firebaseUser.uid, { ...newVideo, localVideoUrl: undefined });
      for (const prof of updatedProfiles) {
        void saveProfileDoc(firebaseUser.uid, prof);
      }
    }
  };

  const handleImportAdminVideo = (imported: VideoItem) => {
    setVideos((prev) => [imported, ...prev]);
    const updatedProfiles: FamilyProfile[] = [];
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.role !== 'child' && p.role !== 'parent') return p;
        const nextProfile = {
          ...p,
          approvedVideoIds: [imported.id, ...p.approvedVideoIds].slice(0, 100),
        };
        updatedProfiles.push(nextProfile);
        return nextProfile;
      }),
    );
    if (firebaseUser) {
      void createVideoDoc(firebaseUser.uid, imported);
      for (const prof of updatedProfiles) {
        void saveProfileDoc(firebaseUser.uid, prof);
      }
    }
  };

  const handleModerateVideo = (videoId: string, status: ModerationStatus) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, moderationStatus: status } : v)),
    );
    if (firebaseUser) {
      void updateVideoMetricsOrModeration(firebaseUser.uid, videoId, {
        moderationStatus: status,
      });
    }
  };

  const handleUpdateContentNature = (videoId: string, contentNature: ContentNature) => {
    const isEducational = contentNature !== 'divertissant';
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? { ...v, contentNature, isEducational }
          : v,
      ),
    );
    if (firebaseUser) {
      void updateVideoMetricsOrModeration(firebaseUser.uid, videoId, {
        contentNature,
        isEducational,
      });
    }
  };

  const handleDeleteVideo = (videoId: string) => {
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    if (firebaseUser) {
      void deleteVideoDoc(firebaseUser.uid, videoId);
    }
  };

  const allNavItems: {
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    parentOnly?: boolean;
  }[] = [
    { id: 'feed', label: 'Pour toi', icon: PlayCircle },
    { id: 'editor', label: 'Créer', icon: Film },
    { id: 'parental', label: 'Contrôle parental', icon: Shield, parentOnly: true },
    { id: 'reports', label: 'Rapports', icon: BarChart3, parentOnly: true },
    { id: 'admin', label: 'Admin', icon: Globe, parentOnly: true },
  ];

  const parentRequiresAuthPortal =
    interfaceMode === 'parent' &&
    (!firebaseUser || pinStatus === 'unset' || (pinStatus === 'active' && !isParentUnlocked));

  return (
    <div
      className={
        interfaceMode === 'child'
          ? 'min-h-screen bg-black text-white'
          : 'min-h-screen bg-slate-50 text-slate-900 pb-20 md:pb-8'
      }
    >
      {interfaceMode === 'child' && activeProfile ? (
        <ChildTikTokShell
          rankedVideos={rankedVideos}
          allVideos={videos}
          activeProfile={activeProfile}
          strictWhitelistMode={strictWhitelistMode}
          comments={comments}
          devices={devices}
          activityLogs={activityLogs}
          dailyWatchLogs={dailyWatchLogs}
          likedVideoIds={likedVideoIds}
          savedVideoIds={savedVideoIds}
          followedCreators={followedCreators}
          interestFilter={interestFilter}
          displayLanguage={displayLanguage}
          pairingBannerMsg={pairingBannerMsg}
          onChangeInterestFilter={setInterestFilter}
          onChangeDisplayLanguage={setDisplayLanguage}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSave}
          onToggleFollow={handleToggleFollow}
          onAddComment={handleAddComment}
          onReportVideo={handleReportVideo}
          onLogWatch={handleLogWatch}
          onLogStudyActivity={handleLogStudyActivity}
          onSyncDevicePosition={handleSyncDevicePosition}
          onRefreshVideos={handleRefreshChildFeed}
          onPublishVideo={handlePublishStudioVideo}
          onOpenParentMode={() => handleSwitchInterfaceMode('parent')}
          onOpenPairingModal={() => setPairingModalOpen(true)}
          onOpenProfileModal={() => setProfileModalOpen(true)}
        />
      ) : parentRequiresAuthPortal ? (
        <ParentWebPortalView
          firebaseEmail={firebaseUser?.email || null}
          firebaseDisplayName={firebaseUser?.displayName || null}
          pinStatus={pinStatus}
          authError={authError}
          onSignInGoogle={handleGoogleParentSignIn}
          onSignOutGoogle={handleGoogleParentSignOut}
          onSetFirstPin={handleSetFirstPin}
          onVerifyExistingPin={handleUnlockWithPin}
          onChangePinViaRecovery={handleChangePinViaRecovery}
          onDeletePinViaRecovery={handleDeletePinViaRecovery}
          onRequestEmailOtp={handleRequestEmailOtp}
          onVerifyEmailOtp={handleVerifyEmailOtp}
          onReauthGoogleEmail={handleReauthGoogleEmail}
          onBackToChildApp={() => handleSwitchInterfaceMode('child')}
        />
      ) : (
        <>
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('parental')}
            className="flex items-center gap-2.5 text-xl font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={kidtokAppIcon}
              alt=""
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span>KidTok</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Navigation principale">
            {allNavItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              aria-label="Ajouter une vidéo pour les enfants"
              className="px-3 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Ajouter une vidéo</span>
              <span className="sm:hidden">Ajouter</span>
            </button>
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{firebaseUser?.displayName || activeProfile?.name || 'Parent'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Mode Toolbar: App Enfant / App Parent Choice + QR Pairing Trigger */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-500">Interface active</span>
            <div className="inline-flex p-1 bg-slate-100 rounded-lg" role="group" aria-label="Choix de l'interface Enfant ou Parent">
              <button
                type="button"
                onClick={() => handleSwitchInterfaceMode('child')}
                className="px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap text-slate-600 hover:text-slate-900"
              >
                App Enfant
              </button>
              <button
                type="button"
                onClick={() => handleSwitchInterfaceMode('parent')}
                className="px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap bg-white text-slate-900 shadow-sm"
              >
                App Parent
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {pairingBannerMsg && (
              <span className="text-xs text-emerald-700 font-medium">
                {pairingBannerMsg}
              </span>
            )}
            <button
              type="button"
              onClick={() => setPairingModalOpen(true)}
              className="px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              <span>Lier via QR Code</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main>
        {activeView === 'feed' && activeProfile && (
          <VideoFeedView
            rankedVideos={rankedVideos}
            activeProfile={activeProfile}
            strictWhitelistMode={strictWhitelistMode}
            comments={comments}
            devices={devices}
            likedVideoIds={likedVideoIds}
            interestFilter={interestFilter}
            displayLanguage={displayLanguage}
            onChangeInterestFilter={setInterestFilter}
            onChangeDisplayLanguage={setDisplayLanguage}
            onToggleLike={handleToggleLike}
            onAddComment={handleAddComment}
            onReportVideo={handleReportVideo}
            onLogWatch={handleLogWatch}
            onSyncDevicePosition={handleSyncDevicePosition}
          />
        )}

        {activeView === 'editor' && activeProfile && (
          <VideoEditorView
            activeProfile={activeProfile}
            onPublishVideo={(video) => handlePublishStudioVideo(video)}
          />
        )}

        {activeView === 'parental' && activeProfile && (
          <ParentalControlView
            profiles={profiles}
            activeProfile={activeProfile}
            videos={videos}
            devices={devices}
            activityLogs={activityLogs}
            strictWhitelistMode={strictWhitelistMode}
            pinStatus={pinStatus}
            isParentUnlocked={isParentUnlocked}
            firebaseEmail={firebaseUser?.email || null}
            displayLanguage={displayLanguage}
            activePairing={activePairing}
            onGeneratePairingQr={handleGeneratePairingQr}
            onUnlockWithPin={handleUnlockWithPin}
            onChangePinViaRecovery={handleChangePinViaRecovery}
            onDeletePinViaRecovery={handleDeletePinViaRecovery}
            onRequestEmailOtp={handleRequestEmailOtp}
            onVerifyEmailOtp={handleVerifyEmailOtp}
            onReauthGoogleEmail={handleReauthGoogleEmail}
            onSelectProfile={handleSelectProfile}
            onUpdateProfile={handleUpdateProfile}
            onToggleStrictWhitelist={handleToggleStrictWhitelist}
            onToggleVideoForChild={handleToggleVideoForChild}
            onModerateVideo={handleModerateVideo}
            onSignInGoogle={() => void handleGoogleParentSignIn()}
            onSignOutGoogle={() => void handleGoogleParentSignOut()}
            onSyncCurrentDevice={() => {
              const firstVid = rankedVideos[0]?.video || videos[0];
              if (firstVid) handleSyncDevicePosition(firstVid, 0);
            }}
          />
        )}

        {activeView === 'reports' && (
          <ActivityReportsView logs={activityLogs} profiles={profiles} />
        )}

        {activeView === 'admin' && (
          <AdminImportView
            videos={videos}
            displayLanguage={displayLanguage}
            onChangeDisplayLanguage={setDisplayLanguage}
            onImportVideo={handleImportAdminVideo}
            onModerateVideo={handleModerateVideo}
            onUpdateContentNature={handleUpdateContentNature}
            onDeleteVideo={handleDeleteVideo}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (<= 15% cap) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid h-14 grid-cols-5"
        aria-label="Navigation mobile"
      >
        {allNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-blue-600' : 'text-slate-600'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </button>
          );
        })}
      </nav>
        </>
      )}

      {/* Child QR Code Pairing Modal */}
      {pairingModalOpen && (
        <ChildPairingModal
          profiles={profiles}
          activePairing={activePairing}
          onClose={() => setPairingModalOpen(false)}
          onClaimPairing={handleClaimPairing}
        />
      )}

      {/* Profile Switcher & Cloud Sync Modal */}
      {profileModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 id="profile-modal-title" className="text-lg font-display font-semibold text-slate-900">
                Profils familiaux & Sync
              </h2>
              <button
                type="button"
                aria-label="Fermer la fenêtre des profils"
                onClick={() => setProfileModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <span aria-hidden="true" className="text-sm font-bold">✕</span>
              </button>
            </div>

            <div className="space-y-2">
              {profiles
                .filter((prof) => interfaceMode !== 'child' || prof.role === 'child')
                .map((prof) => {
                const isSelected = prof.id === activeProfile?.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => handleSelectProfile(prof.id)}
                    className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{prof.name}</p>
                      <p className="text-xs text-slate-600">
                        {prof.role === 'parent'
                          ? 'Parent · Accès complet & modération'
                          : `Enfant · ${prof.childAge ? `${prof.childAge} ans` : prof.ageBracket} · ${prof.schoolLevel || 'Cours ciblés'} · Verrouillage ${prof.dailyLimitMinutes} min/j`}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="text-xs font-semibold text-blue-600">Actif</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                {firebaseUser ? (
                  <span>Synchronisé : {firebaseUser.email}</span>
                ) : (
                  <span>Synchronisation multi-appareils Google</span>
                )}
              </div>
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => void handleGoogleParentSignOut()}
                  className="px-3 py-1.5 border border-slate-200 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  Déconnexion
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleGoogleParentSignIn()}
                  className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 whitespace-nowrap"
                >
                  Connecter Google
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
