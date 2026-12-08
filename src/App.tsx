import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BarChart3,
  Film,
  Globe,
  PlayCircle,
  QrCode,
  Shield,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ActivityReportsView } from './components/ActivityReportsView';
import { AdminImportView } from './components/AdminImportView';
import { ChildPairingModal } from './components/ChildPairingModal';
import { ChildTikTokShell } from './components/ChildTikTokShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentalControlView } from './components/ParentalControlView';
import { VideoEditorView } from './components/VideoEditorView';
import { VideoFeedView } from './components/VideoFeedView';
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_COMMENTS,
  INITIAL_DEVICES,
  INITIAL_PROFILES,
  INITIAL_VIDEOS,
} from './data/presets';
import { auth, signInWithGoogleFamily, signOutFamily } from './firebase';
import {
  createActivityLogDoc,
  createCommentDoc,
  createVideoDoc,
  deleteVideoDoc,
  ensureFamilySeeded,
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
  VideoItem,
} from './types';
import { buildPairingSession, parsePairingInput } from './utils/pairing';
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
  activePairing: PairingSession | null;
  interfaceMode: InterfaceMode;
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
        return {
          profiles: parsed.profiles,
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
          parentalPin: parsed.parentalPin || '1234',
          activePairing: parsed.activePairing || null,
          interfaceMode: parsed.interfaceMode || 'child',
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
    parentalPin: '1234',
    activePairing: null,
    interfaceMode: 'child',
  };
}

function AppContent() {
  const initial = useMemo(() => loadInitialLocalState(), []);

  const [interfaceMode, setInterfaceMode] = useState<InterfaceMode>(initial.interfaceMode);
  const [activeView, setActiveView] = useState<AppView>('feed');
  const [profiles, setProfiles] = useState<FamilyProfile[]>(initial.profiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(initial.activeProfileId);
  const [videos, setVideos] = useState<VideoItem[]>(initial.videos);
  const [comments, setComments] = useState<CommentItem[]>(initial.comments);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>(initial.activityLogs);
  const [devices, setDevices] = useState<ConnectedDevice[]>(initial.devices);
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>(initial.likedVideoIds);
  const [savedVideoIds, setSavedVideoIds] = useState<string[]>(initial.savedVideoIds);
  const [followedCreators, setFollowedCreators] = useState<string[]>(
    initial.followedCreators,
  );
  const [strictWhitelistMode, setStrictWhitelistMode] = useState<boolean>(
    initial.strictWhitelistMode,
  );
  const [parentalPin, setParentalPin] = useState<string>(initial.parentalPin);
  const [activePairing, setActivePairing] = useState<PairingSession | null>(
    initial.activePairing,
  );
  const [interestFilter, setInterestFilter] = useState<'all' | Exclude<ContentNature, 'mixte'>>('all');

  const [isParentUnlocked, setIsParentUnlocked] = useState<boolean>(
    initial.interfaceMode === 'parent',
  );
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [pairingModalOpen, setPairingModalOpen] = useState<boolean>(false);
  const [pinPromptForParentMode, setPinPromptForParentMode] = useState<boolean>(false);
  const [modePinInput, setModePinInput] = useState<string>('');
  const [modePinError, setModePinError] = useState<string | null>(null);
  const [adminPinInput, setAdminPinInput] = useState<string>('');
  const [adminPinError, setAdminPinError] = useState<string | null>(null);
  const [pairingBannerMsg, setPairingBannerMsg] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  // Handle ?pair=LUMI-XXXX&profile=... QR link on load
  useEffect(() => {
    const parsed = parsePairingInput(window.location.href);
    if (!parsed) return;
    if (parsed.profileId) {
      const target = profiles.find((p) => p.id === parsed.profileId && p.role === 'child');
      if (target) {
        setActiveProfileId(target.id);
        setInterfaceMode('child');
        setIsParentUnlocked(false);
        setActiveView('feed');
        setPairingBannerMsg(`Appareil lié par QR Code au profil ${target.name}.`);
      }
    }
  }, []);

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
        parentalPin,
        activePairing,
        interfaceMode,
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
    parentalPin,
    activePairing,
    interfaceMode,
  ]);

  // Firebase Auth & Real-Time Firestore Multi-Device Sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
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
        firebaseUser?.displayName || 'Famille LumiClip',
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
          if (meta.parentalPinHash) setParentalPin(meta.parentalPinHash);
        },
        onProfiles: (cloudProfiles) => setProfiles(cloudProfiles),
        onVideos: (cloudVideos) => setVideos(cloudVideos),
        onComments: (cloudComments) => setComments(cloudComments),
        onLogs: (cloudLogs) => setActivityLogs(cloudLogs),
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

  const appendLog = useCallback(
    (log: ActivityLogItem) => {
      setActivityLogs((prev) => [log, ...prev]);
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
      setIsParentUnlocked(true);
      setInterfaceMode('parent');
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

    if (isParentUnlocked || activeProfile?.role === 'parent') {
      setInterfaceMode('parent');
      setIsParentUnlocked(true);
      setActiveView('parental');
    } else {
      setModePinError(null);
      setModePinInput('');
      setPinPromptForParentMode(true);
    }
  };

  const handleUnlockWithPin = (pin: string): boolean => {
    if (pin === parentalPin) {
      setIsParentUnlocked(true);
      setInterfaceMode('parent');
      return true;
    }
    return false;
  };

  const handleUpdatePin = (newPin: string) => {
    setParentalPin(newPin);
    if (firebaseUser) {
      void saveFamilyMeta(firebaseUser.uid, { parentalPinHash: newPin });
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
      typeof window !== 'undefined' ? window.location.origin : 'https://lumiclip.app';
    const session = buildPairingSession(origin, profile.id, profile.name);
    setActivePairing(session);
  };

  const handleClaimPairing = (
    code: string,
    profileId?: string,
    deviceName = 'Appareil Enfant',
  ): string | null => {
    if (activePairing && activePairing.code !== code) {
      return `Code invalide. Le code parent actif est ${activePairing.code}.`;
    }
    if (!activePairing && !profileId) {
      return 'Aucun QR Code actif trouvé. Demandez au parent de générer un QR Code dans son espace.';
    }

    const targetProfileId = profileId || activePairing?.profileId;
    const targetProfile =
      profiles.find((p) => p.id === targetProfileId && p.role === 'child') ||
      profiles.find((p) => p.role === 'child');

    if (!targetProfile) {
      return 'Profil enfant introuvable.';
    }

    setActiveProfileId(targetProfile.id);
    setInterfaceMode('child');
    setIsParentUnlocked(false);
    setActiveView('feed');
    setPairingBannerMsg(`Appareil "${deviceName}" lié par QR Code au profil ${targetProfile.name}.`);

    if (activePairing) {
      setActivePairing({ ...activePairing, claimedDeviceName: deviceName });
    }

    const firstVid = videos[0];
    if (firstVid) {
      const pairedDevice: ConnectedDevice = {
        id: `dev-qr-${targetProfile.id}`,
        deviceName,
        deviceType: 'mobile',
        lastVideoId: firstVid.id,
        lastVideoTitle: firstVid.title,
        lastPositionSec: 0,
        lastActiveAtMs: Date.now(),
      };
      setDevices((prev) => {
        const filtered = prev.filter((d) => d.id !== pairedDevice.id);
        return [pairedDevice, ...filtered];
      });
      if (firebaseUser) {
        void upsertDeviceState(firebaseUser.uid, pairedDevice);
      }
    }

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
    if (newVideo.moderationStatus === 'approved') {
      setProfiles((prev) =>
        prev.map((p) =>
          p.role === 'child'
            ? { ...p, approvedVideoIds: [newVideo.id, ...p.approvedVideoIds] }
            : p,
        ),
      );
    }
    if (firebaseUser) {
      void createVideoDoc(firebaseUser.uid, { ...newVideo, localVideoUrl: undefined });
    }
  };

  const handleImportAdminVideo = (imported: VideoItem) => {
    setVideos((prev) => [imported, ...prev]);
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === 'child-camille' || p.role === 'parent'
          ? { ...p, approvedVideoIds: [imported.id, ...p.approvedVideoIds] }
          : p,
      ),
    );
    if (firebaseUser) {
      void createVideoDoc(firebaseUser.uid, imported);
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
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? { ...v, contentNature, isEducational: contentNature !== 'divertissant' }
          : v,
      ),
    );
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

  const visibleNavItems =
    interfaceMode === 'child'
      ? allNavItems.filter((item) => !item.parentOnly)
      : allNavItems;

  const isParentAuthorized = isParentUnlocked || activeProfile?.role === 'parent';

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
          likedVideoIds={likedVideoIds}
          savedVideoIds={savedVideoIds}
          followedCreators={followedCreators}
          interestFilter={interestFilter}
          pairingBannerMsg={pairingBannerMsg}
          onChangeInterestFilter={setInterestFilter}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSave}
          onToggleFollow={handleToggleFollow}
          onAddComment={handleAddComment}
          onReportVideo={handleReportVideo}
          onLogWatch={handleLogWatch}
          onSyncDevicePosition={handleSyncDevicePosition}
          onPublishVideo={handlePublishStudioVideo}
          onOpenParentMode={() => handleSwitchInterfaceMode('parent')}
          onOpenPairingModal={() => setPairingModalOpen(true)}
          onOpenProfileModal={() => setProfileModalOpen(true)}
        />
      ) : (
        <>
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('feed')}
            className="text-xl font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            LumiClip
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Navigation principale">
            {visibleNavItems.map((item) => {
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

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{activeProfile?.name || 'Profil'}</span>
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
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  interfaceMode === 'child'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                App Enfant
              </button>
              <button
                type="button"
                onClick={() => handleSwitchInterfaceMode('parent')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  interfaceMode === 'parent'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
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
            onChangeInterestFilter={setInterestFilter}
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
            strictWhitelistMode={strictWhitelistMode}
            parentalPin={parentalPin}
            isParentUnlocked={isParentUnlocked}
            firebaseEmail={firebaseUser?.email || null}
            activePairing={activePairing}
            onGeneratePairingQr={handleGeneratePairingQr}
            onUnlockWithPin={handleUnlockWithPin}
            onUpdatePin={handleUpdatePin}
            onSelectProfile={handleSelectProfile}
            onUpdateProfile={handleUpdateProfile}
            onToggleStrictWhitelist={handleToggleStrictWhitelist}
            onToggleVideoForChild={handleToggleVideoForChild}
            onModerateVideo={handleModerateVideo}
            onSignInGoogle={() => void signInWithGoogleFamily()}
            onSignOutGoogle={() => void signOutFamily()}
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
          isParentAuthorized ? (
            <AdminImportView
              videos={videos}
              onImportVideo={handleImportAdminVideo}
              onModerateVideo={handleModerateVideo}
              onUpdateContentNature={handleUpdateContentNature}
              onDeleteVideo={handleDeleteVideo}
            />
          ) : (
            <div className="max-w-md mx-auto px-4 py-12">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h1 className="text-lg font-display font-semibold text-slate-900">
                  Espace Admin réservé aux parents
                </h1>
                <p className="text-xs text-slate-600">
                  Saisissez le code PIN parental (par défaut : <span className="font-mono font-semibold">{parentalPin}</span>) pour gérer l’importation multi-plateformes.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (handleUnlockWithPin(adminPinInput.trim())) {
                      setAdminPinError(null);
                      setAdminPinInput('');
                    } else {
                      setAdminPinError('Code PIN incorrect.');
                    }
                  }}
                  className="space-y-3"
                >
                  <label htmlFor="admin-pin-gate" className="sr-only">
                    Code PIN parental pour Admin
                  </label>
                  <input
                    id="admin-pin-gate"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={adminPinInput}
                    onChange={(e) => setAdminPinInput(e.target.value)}
                    placeholder="••••"
                    className="w-full px-3 py-2.5 text-center font-mono text-lg tracking-widest border border-slate-200 rounded-lg"
                  />
                  {adminPinError && (
                    <p role="alert" className="text-xs text-rose-700">
                      {adminPinError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Accéder à l’onglet Admin
                  </button>
                </form>
              </div>
            </div>
          )
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (<= 15% cap) */}
      <nav
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid h-14 ${
          visibleNavItems.length === 2 ? 'grid-cols-2' : 'grid-cols-5'
        }`}
        aria-label="Navigation mobile"
      >
        {visibleNavItems.map((item) => {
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

      {/* PIN Modal when switching from App Enfant -> App Parent */}
      {pinPromptForParentMode && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="switch-parent-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="switch-parent-modal-title" className="text-base font-display font-semibold text-slate-900">
                Passer à l’App Parent
              </h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setPinPromptForParentMode(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Saisissez le code PIN parental (par défaut : <span className="font-mono font-semibold">{parentalPin}</span>).
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (handleUnlockWithPin(modePinInput.trim())) {
                  setPinPromptForParentMode(false);
                  setModePinError(null);
                  setActiveView('parental');
                } else {
                  setModePinError('Code PIN incorrect.');
                }
              }}
              className="space-y-3"
            >
              <label htmlFor="mode-parent-pin" className="sr-only">
                Code PIN parental
              </label>
              <input
                id="mode-parent-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={modePinInput}
                onChange={(e) => setModePinInput(e.target.value)}
                placeholder="••••"
                className="w-full px-3 py-2 text-center font-mono text-lg tracking-widest border border-slate-200 rounded-lg"
              />
              {modePinError && (
                <p role="alert" className="text-xs text-rose-700">
                  {modePinError}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
              >
                Ouvrir l’App Parent
              </button>
            </form>
          </div>
        </div>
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
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {profiles.map((prof) => {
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
                          : `Enfant · Âge ${prof.ageBracket} ans · Limite ${prof.dailyLimitMinutes} min/j`}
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
                  onClick={() => void signOutFamily()}
                  className="px-3 py-1.5 border border-slate-200 text-xs font-medium rounded-lg hover:bg-slate-50"
                >
                  Déconnexion
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogleFamily()}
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
