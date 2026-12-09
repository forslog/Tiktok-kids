import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ActivityLogItem,
  CommentItem,
  ConnectedDevice,
  FamilyProfile,
  LocalizedVideoText,
  SchoolLevel,
  SupportedLanguage,
  VideoCategory,
  VideoItem,
} from '../types';
import { SCREEN_TIME_CATEGORIES } from '../utils/screenTimeLimits';
import { isValidSchoolLevel } from '../utils/schoolCurriculum';

function sanitizeSchoolLevels(raw: unknown): SchoolLevel[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const filtered = raw.filter((v): v is SchoolLevel => isValidSchoolLevel(v)).slice(0, 12);
  return filtered.length > 0 ? filtered : undefined;
}

function sanitizeThemeLimits(
  raw: unknown,
): Partial<Record<VideoCategory, number>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const out: Partial<Record<VideoCategory, number>> = {};
  for (const cat of SCREEN_TIME_CATEGORIES) {
    const v = src[cat];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 480) {
      out[cat] = Math.round(v);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeTranslations(
  raw: unknown,
): Partial<Record<SupportedLanguage, LocalizedVideoText>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const out: Partial<Record<SupportedLanguage, LocalizedVideoText>> = {};
  for (const lang of ['fr', 'en', 'es', 'ar'] as const) {
    const entry = src[lang];
    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const t = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
      const d = typeof obj.description === 'string' ? obj.description.trim().slice(0, 280) : '';
      if (t || d) {
        out[lang] = { title: t, description: d };
      }
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export async function ensureFamilySeeded(
  familyId: string,
  familyName: string,
  initialProfiles: FamilyProfile[],
  initialVideos: VideoItem[],
  initialComments: CommentItem[],
  initialLogs: ActivityLogItem[],
  initialDevices: ConnectedDevice[],
): Promise<void> {
  const familyRef = doc(db, 'families', familyId);
  let snap;
  try {
    snap = await getDoc(familyRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `families/${familyId}`);
  }

  if (snap.exists()) return;

  const batch = writeBatch(db);
  batch.set(familyRef, {
    ownerId: familyId,
    familyName: clampStr(familyName, 80) || 'Famille KidTok',
    parentalPinHash: '',
    pinStatus: 'unset',
    strictWhitelistMode: false,
    activeProfileId: initialProfiles[0]?.id || 'child-leo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const profile of initialProfiles.slice(0, 6)) {
    const ref = doc(db, 'families', familyId, 'profiles', profile.id);
    const themeLimits = sanitizeThemeLimits(profile.themeLimitsMinutes);
    batch.set(ref, {
      ownerId: familyId,
      name: clampStr(profile.name, 50),
      role: profile.role,
      ageBracket: profile.ageBracket,
      ...(typeof profile.childAge === 'number'
        ? { childAge: Math.max(3, Math.min(18, Math.round(profile.childAge))) }
        : {}),
      ...(isValidSchoolLevel(profile.schoolLevel)
        ? { schoolLevel: profile.schoolLevel }
        : {}),
      allowedCategories: profile.allowedCategories.slice(0, 10),
      dailyLimitMinutes: profile.dailyLimitMinutes,
      ...(themeLimits ? { themeLimitsMinutes: themeLimits } : {}),
      ...(typeof profile.manualAppLocked === 'boolean'
        ? { manualAppLocked: profile.manualAppLocked }
        : {}),
      ...(typeof profile.limitResetAtMs === 'number'
        ? { limitResetAtMs: profile.limitResetAtMs }
        : {}),
      bedtimeHour: clampStr(profile.bedtimeHour, 10),
      avatarColor: clampStr(profile.avatarColor, 20),
      approvedVideoIds: profile.approvedVideoIds.slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const video of initialVideos.slice(0, 10)) {
    const ref = doc(db, 'families', familyId, 'videos', video.id);
    const translations = sanitizeTranslations(video.translations);
    const schoolLevels = sanitizeSchoolLevels(video.schoolLevels);
    batch.set(ref, {
      ownerId: familyId,
      title: clampStr(video.title, 140),
      ...(video.description ? { description: clampStr(video.description, 280) } : {}),
      ...(translations ? { translations } : {}),
      creatorName: clampStr(video.creatorName, 60),
      platform: video.platform,
      sourceUrl: clampStr(video.sourceUrl, 500),
      embedUrl: clampStr(video.embedUrl, 500),
      thumbnailUrl: clampStr(video.thumbnailUrl, 500),
      category: clampStr(video.category, 40),
      ageBracket: video.ageBracket,
      ...(schoolLevels ? { schoolLevels } : {}),
      durationSec: video.durationSec,
      filterId: clampStr(video.filterId, 30),
      musicTrackId: clampStr(video.musicTrackId, 40),
      overlayText: clampStr(video.overlayText, 100),
      moderationStatus: video.moderationStatus,
      likesCount: video.likesCount,
      viewsCount: video.viewsCount,
      isEducational: video.isEducational,
      contentNature: video.contentNature || (video.isEducational ? 'educatif' : 'divertissant'),
      sceneTheme: video.sceneTheme || 'studio',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const comment of initialComments.slice(0, 8)) {
    const ref = doc(db, 'families', familyId, 'comments', comment.id);
    batch.set(ref, {
      ownerId: familyId,
      videoId: comment.videoId,
      authorProfileId: comment.authorProfileId,
      authorName: clampStr(comment.authorName, 50),
      text: clampStr(comment.text, 240),
      moderationStatus: comment.moderationStatus,
      createdAt: serverTimestamp(),
    });
  }

  for (const log of initialLogs.slice(0, 10)) {
    const ref = doc(db, 'families', familyId, 'activityLogs', log.id);
    batch.set(ref, {
      ownerId: familyId,
      profileId: log.profileId,
      profileName: clampStr(log.profileName, 50),
      videoId: log.videoId,
      videoTitle: clampStr(log.videoTitle, 140),
      category: clampStr(log.category, 40),
      deviceName: clampStr(log.deviceName, 60),
      watchedSeconds: log.watchedSeconds,
      completed: log.completed,
      action: log.action,
      details: clampStr(log.details || '', 240),
      createdAt: serverTimestamp(),
    });
  }

  for (const device of initialDevices.slice(0, 5)) {
    const ref = doc(db, 'families', familyId, 'devices', device.id);
    batch.set(ref, {
      ownerId: familyId,
      deviceName: clampStr(device.deviceName, 60),
      deviceType: device.deviceType,
      lastVideoId: device.lastVideoId,
      lastVideoTitle: clampStr(device.lastVideoTitle, 140),
      lastPositionSec: device.lastPositionSec,
      lastActiveAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `families/${familyId}`);
  }
}

export interface FamilySnapshotCallbacks {
  onFamilyMeta: (meta: {
    strictWhitelistMode: boolean;
    activeProfileId: string;
    parentalPinHash: string;
    pinStatus: 'unset' | 'active' | 'deleted';
  }) => void;
  onProfiles: (profiles: FamilyProfile[]) => void;
  onVideos: (videos: VideoItem[]) => void;
  onComments: (comments: CommentItem[]) => void;
  onLogs: (logs: ActivityLogItem[]) => void;
  onTodayWatchLogs: (logs: ActivityLogItem[]) => void;
  onDevices: (devices: ConnectedDevice[]) => void;
}

export function subscribeFamilySpace(
  familyId: string,
  callbacks: FamilySnapshotCallbacks,
): () => void {
  const unsubFamily = onSnapshot(
    doc(db, 'families', familyId),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        const pinHash = String(d.parentalPinHash || '');
        const rawStatus = d.pinStatus;
        const pinStatus: 'unset' | 'active' | 'deleted' =
          rawStatus === 'unset' || rawStatus === 'active' || rawStatus === 'deleted'
            ? rawStatus
            : pinHash.length > 0
            ? 'active'
            : 'unset';
        callbacks.onFamilyMeta({
          strictWhitelistMode: Boolean(d.strictWhitelistMode),
          activeProfileId: String(d.activeProfileId || ''),
          parentalPinHash: pinHash,
          pinStatus,
        });
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, `families/${familyId}`),
  );

  const profilesPath = `families/${familyId}/profiles`;
  const unsubProfiles = onSnapshot(
    query(
      collection(db, profilesPath),
      where('ownerId', '==', familyId),
      limit(20),
    ),
    (snap) => {
      const list: FamilyProfile[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || 'Profil'),
          role: d.role === 'parent' ? 'parent' : 'child',
          ageBracket: d.ageBracket || '10-13',
          childAge: typeof d.childAge === 'number' ? d.childAge : undefined,
          schoolLevel: isValidSchoolLevel(d.schoolLevel) ? d.schoolLevel : undefined,
          allowedCategories: Array.isArray(d.allowedCategories) ? d.allowedCategories : [],
          dailyLimitMinutes: Number(d.dailyLimitMinutes || 30),
          themeLimitsMinutes: sanitizeThemeLimits(d.themeLimitsMinutes),
          manualAppLocked: Boolean(d.manualAppLocked),
          limitResetAtMs:
            typeof d.limitResetAtMs === 'number' ? d.limitResetAtMs : undefined,
          bedtimeHour: String(d.bedtimeHour || '20:30'),
          avatarColor: String(d.avatarColor || '#2563EB'),
          approvedVideoIds: Array.isArray(d.approvedVideoIds) ? d.approvedVideoIds : [],
        };
      });
      // Empty snapshots are authoritative: propagate deletions to every client.
      callbacks.onProfiles(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, profilesPath),
  );

  const videosPath = `families/${familyId}/videos`;
  const unsubVideos = onSnapshot(
    query(
      collection(db, videosPath),
      where('ownerId', '==', familyId),
      orderBy('createdAt', 'desc'),
      limit(60),
    ),
    (snap) => {
      const list: VideoItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          title: String(d.title || ''),
          description: d.description ? String(d.description) : undefined,
          translations: sanitizeTranslations(d.translations),
          creatorName: String(d.creatorName || ''),
          platform: d.platform || 'lumiclip',
          sourceUrl: String(d.sourceUrl || ''),
          embedUrl: String(d.embedUrl || ''),
          thumbnailUrl: String(d.thumbnailUrl || ''),
          category: d.category || 'Sciences',
          ageBracket: d.ageBracket || '6-9',
          schoolLevels: sanitizeSchoolLevels(d.schoolLevels),
          durationSec: Number(d.durationSec || 30),
          filterId: d.filterId || 'normal',
          musicTrackId: d.musicTrackId || 'none',
          overlayText: String(d.overlayText || ''),
          moderationStatus: d.moderationStatus || 'approved',
          likesCount: Number(d.likesCount || 0),
          viewsCount: Number(d.viewsCount || 0),
          isEducational: Boolean(d.isEducational),
          contentNature:
            d.contentNature === 'educatif' ||
            d.contentNature === 'divertissant' ||
            d.contentNature === 'mixte'
              ? d.contentNature
              : d.isEducational
              ? 'educatif'
              : 'divertissant',
          sceneTheme: d.sceneTheme || 'studio',
          createdAtMs: toMillis(d.createdAt),
        };
      });
      // Empty snapshots are authoritative: propagate deletions to every client.
      callbacks.onVideos(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, videosPath),
  );

  const commentsPath = `families/${familyId}/comments`;
  const unsubComments = onSnapshot(
    query(
      collection(db, commentsPath),
      where('ownerId', '==', familyId),
      orderBy('createdAt', 'desc'),
      limit(80),
    ),
    (snap) => {
      const list: CommentItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          videoId: String(d.videoId || ''),
          authorProfileId: String(d.authorProfileId || ''),
          authorName: String(d.authorName || ''),
          text: String(d.text || ''),
          moderationStatus: d.moderationStatus === 'blocked' ? 'blocked' : 'approved',
          createdAtMs: toMillis(d.createdAt),
        };
      });
      callbacks.onComments(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, commentsPath),
  );

  const logsPath = `families/${familyId}/activityLogs`;
  let unsubDailyWatchLogs = () => {};
  let dailyWatchLogsRefreshTimer: ReturnType<typeof setTimeout> | undefined;

  const subscribeDailyWatchLogs = () => {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    unsubDailyWatchLogs = onSnapshot(
      query(
        collection(db, logsPath),
        where('ownerId', '==', familyId),
        where('createdAt', '>=', Timestamp.fromDate(dayStart)),
        orderBy('createdAt', 'desc'),
      ),
      (snap) => {
        const list: ActivityLogItem[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            profileId: String(d.profileId || ''),
            profileName: String(d.profileName || ''),
            videoId: String(d.videoId || ''),
            videoTitle: String(d.videoTitle || ''),
            category: d.category || 'Sciences',
            deviceName: String(d.deviceName || ''),
            watchedSeconds: Number(d.watchedSeconds || 0),
            completed: Boolean(d.completed),
            action: d.action || 'watch',
            details: d.details ? String(d.details) : undefined,
            createdAtMs: toMillis(d.createdAt),
          };
        });
        callbacks.onTodayWatchLogs(list.filter((log) => log.action === 'watch'));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, logsPath),
    );
  };

  const scheduleDailyWatchLogRefresh = () => {
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    dailyWatchLogsRefreshTimer = setTimeout(() => {
      unsubDailyWatchLogs();
      subscribeDailyWatchLogs();
      scheduleDailyWatchLogRefresh();
    }, Math.max(1, nextMidnight.getTime() - now.getTime() + 100));
  };

  subscribeDailyWatchLogs();
  scheduleDailyWatchLogRefresh();

  const unsubLogs = onSnapshot(
    query(
      collection(db, logsPath),
      where('ownerId', '==', familyId),
      orderBy('createdAt', 'desc'),
      limit(100),
    ),
    (snap) => {
      const list: ActivityLogItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          profileId: String(d.profileId || ''),
          profileName: String(d.profileName || ''),
          videoId: String(d.videoId || ''),
          videoTitle: String(d.videoTitle || ''),
          category: d.category || 'Sciences',
          deviceName: String(d.deviceName || ''),
          watchedSeconds: Number(d.watchedSeconds || 0),
          completed: Boolean(d.completed),
          action: d.action || 'watch',
          details: d.details ? String(d.details) : undefined,
          createdAtMs: toMillis(d.createdAt),
        };
      });
      callbacks.onLogs(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, logsPath),
  );

  const devicesPath = `families/${familyId}/devices`;
  const unsubDevices = onSnapshot(
    query(
      collection(db, devicesPath),
      where('ownerId', '==', familyId),
      limit(10),
    ),
    (snap) => {
      const list: ConnectedDevice[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          deviceName: String(d.deviceName || ''),
          deviceType: d.deviceType || 'desktop',
          lastVideoId: String(d.lastVideoId || ''),
          lastVideoTitle: String(d.lastVideoTitle || ''),
          lastPositionSec: Number(d.lastPositionSec || 0),
          lastActiveAtMs: toMillis(d.lastActiveAt),
        };
      });
      callbacks.onDevices(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, devicesPath),
  );

  return () => {
    unsubFamily();
    unsubProfiles();
    unsubVideos();
    unsubComments();
    unsubLogs();
    unsubDailyWatchLogs();
    if (dailyWatchLogsRefreshTimer !== undefined) {
      clearTimeout(dailyWatchLogsRefreshTimer);
    }
    unsubDevices();
  };
}

export async function saveFamilyMeta(
  familyId: string,
  patch: {
    strictWhitelistMode?: boolean;
    activeProfileId?: string;
    parentalPinHash?: string;
    pinStatus?: 'unset' | 'active' | 'deleted';
  },
) {
  const path = `families/${familyId}`;
  try {
    await updateDoc(doc(db, path), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveProfileDoc(familyId: string, profile: FamilyProfile) {
  const path = `families/${familyId}/profiles/${profile.id}`;
  const themeLimits = sanitizeThemeLimits(profile.themeLimitsMinutes);
  try {
    await updateDoc(doc(db, path), {
      name: clampStr(profile.name, 50),
      ageBracket: profile.ageBracket,
      ...(typeof profile.childAge === 'number'
        ? { childAge: Math.max(3, Math.min(18, Math.round(profile.childAge))) }
        : {}),
      ...(isValidSchoolLevel(profile.schoolLevel)
        ? { schoolLevel: profile.schoolLevel }
        : {}),
      allowedCategories: profile.allowedCategories.slice(0, 10),
      dailyLimitMinutes: profile.dailyLimitMinutes,
      themeLimitsMinutes: themeLimits || {},
      manualAppLocked: Boolean(profile.manualAppLocked),
      limitResetAtMs: typeof profile.limitResetAtMs === 'number' ? profile.limitResetAtMs : 0,
      bedtimeHour: clampStr(profile.bedtimeHour, 10),
      avatarColor: clampStr(profile.avatarColor, 20),
      approvedVideoIds: profile.approvedVideoIds.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createVideoDoc(familyId: string, video: VideoItem) {
  const path = `families/${familyId}/videos/${video.id}`;
  const translations = sanitizeTranslations(video.translations);
  const schoolLevels = sanitizeSchoolLevels(video.schoolLevels);
  try {
    await setDoc(doc(db, path), {
      ownerId: familyId,
      title: clampStr(video.title, 140),
      ...(video.description ? { description: clampStr(video.description, 280) } : {}),
      ...(translations ? { translations } : {}),
      creatorName: clampStr(video.creatorName, 60),
      platform: video.platform,
      sourceUrl: clampStr(video.sourceUrl, 500),
      embedUrl: clampStr(video.embedUrl, 500),
      thumbnailUrl: clampStr(video.thumbnailUrl, 500),
      category: clampStr(video.category, 40),
      ageBracket: video.ageBracket,
      ...(schoolLevels ? { schoolLevels } : {}),
      durationSec: video.durationSec,
      filterId: clampStr(video.filterId, 30),
      musicTrackId: clampStr(video.musicTrackId, 40),
      overlayText: clampStr(video.overlayText, 100),
      moderationStatus: video.moderationStatus,
      likesCount: video.likesCount,
      viewsCount: video.viewsCount,
      isEducational: video.isEducational,
      contentNature: video.contentNature || (video.isEducational ? 'educatif' : 'divertissant'),
      sceneTheme: video.sceneTheme || 'studio',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVideoMetricsOrModeration(
  familyId: string,
  videoId: string,
  patch: Partial<
    Pick<
      VideoItem,
      'likesCount' | 'viewsCount' | 'moderationStatus' | 'contentNature' | 'isEducational'
    >
  >,
) {
  const path = `families/${familyId}/videos/${videoId}`;
  try {
    await updateDoc(doc(db, path), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVideoDoc(familyId: string, videoId: string) {
  const path = `families/${familyId}/videos/${videoId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCommentDoc(familyId: string, comment: CommentItem) {
  const path = `families/${familyId}/comments/${comment.id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: familyId,
      videoId: comment.videoId,
      authorProfileId: comment.authorProfileId,
      authorName: clampStr(comment.authorName, 50),
      text: clampStr(comment.text, 240),
      moderationStatus: comment.moderationStatus,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createActivityLogDoc(familyId: string, log: ActivityLogItem) {
  const path = `families/${familyId}/activityLogs/${log.id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: familyId,
      profileId: log.profileId,
      profileName: clampStr(log.profileName, 50),
      videoId: log.videoId,
      videoTitle: clampStr(log.videoTitle, 140),
      category: clampStr(log.category, 40),
      deviceName: clampStr(log.deviceName, 60),
      watchedSeconds: log.watchedSeconds,
      completed: log.completed,
      action: log.action,
      details: clampStr(log.details || '', 240),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertDeviceState(familyId: string, device: ConnectedDevice) {
  const path = `families/${familyId}/devices/${device.id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: familyId,
      deviceName: clampStr(device.deviceName, 60),
      deviceType: device.deviceType,
      lastVideoId: device.lastVideoId,
      lastVideoTitle: clampStr(device.lastVideoTitle, 140),
      lastPositionSec: device.lastPositionSec,
      lastActiveAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}


/**
 * Explicit feed refresh: bypass Firestore's local snapshot cache and ask the
 * server for the newest approved family catalogue. The live listener remains
 * the source of truth for subsequent real-time changes.
 */
export async function fetchLatestVideosFromServer(familyId: string): Promise<VideoItem[]> {
  const videosPath = `families/${familyId}/videos`;
  try {
    const snap = await getDocsFromServer(
      query(
        collection(db, videosPath),
        where('ownerId', '==', familyId),
        orderBy('createdAt', 'desc'),
        limit(60),
      ),
    );

    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        title: String(d.title || ''),
        description: d.description ? String(d.description) : undefined,
        translations: sanitizeTranslations(d.translations),
        creatorName: String(d.creatorName || ''),
        platform: d.platform || 'lumiclip',
        sourceUrl: String(d.sourceUrl || ''),
        embedUrl: String(d.embedUrl || ''),
        thumbnailUrl: String(d.thumbnailUrl || ''),
        category: d.category || 'Sciences',
        ageBracket: d.ageBracket || '6-9',
        schoolLevels: sanitizeSchoolLevels(d.schoolLevels),
        durationSec: Number(d.durationSec || 30),
        filterId: d.filterId || 'normal',
        musicTrackId: d.musicTrackId || 'none',
        overlayText: String(d.overlayText || ''),
        moderationStatus: d.moderationStatus || 'approved',
        likesCount: Number(d.likesCount || 0),
        viewsCount: Number(d.viewsCount || 0),
        isEducational: Boolean(d.isEducational),
        contentNature:
          d.contentNature === 'educatif' ||
          d.contentNature === 'divertissant' ||
          d.contentNature === 'mixte'
            ? d.contentNature
            : d.isEducational
              ? 'educatif'
              : 'divertissant',
        sceneTheme: d.sceneTheme || 'studio',
        createdAtMs: toMillis(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, videosPath);
  }
}
