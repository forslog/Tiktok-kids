import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Laptop,
  Lock,
  MonitorSmartphone,
  QrCode,
  Shield,
  Smartphone,
  Tablet,
  UserCheck,
  X,
} from 'lucide-react';
import { ALL_CATEGORIES, CONTENT_NATURE_LABEL } from '../data/presets';
import {
  AgeBracket,
  ConnectedDevice,
  FamilyProfile,
  ModerationStatus,
  PairingSession,
  VideoCategory,
  VideoItem,
} from '../types';
import { getPlatformDisplayName } from '../utils/platformParser';

interface ParentalControlViewProps {
  profiles: FamilyProfile[];
  activeProfile: FamilyProfile;
  videos: VideoItem[];
  devices: ConnectedDevice[];
  strictWhitelistMode: boolean;
  parentalPin: string;
  isParentUnlocked: boolean;
  firebaseEmail: string | null;
  activePairing: PairingSession | null;
  onGeneratePairingQr: (profile: FamilyProfile) => void;
  onUnlockWithPin: (pin: string) => boolean;
  onUpdatePin: (newPin: string) => void;
  onSelectProfile: (profileId: string) => void;
  onUpdateProfile: (profile: FamilyProfile) => void;
  onToggleStrictWhitelist: (enabled: boolean) => void;
  onToggleVideoForChild: (profileId: string, videoId: string) => void;
  onModerateVideo: (videoId: string, status: ModerationStatus) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onSyncCurrentDevice: () => void;
}

export const ParentalControlView: React.FC<ParentalControlViewProps> = ({
  profiles,
  activeProfile,
  videos,
  devices,
  strictWhitelistMode,
  parentalPin,
  isParentUnlocked,
  firebaseEmail,
  activePairing,
  onGeneratePairingQr,
  onUnlockWithPin,
  onUpdatePin,
  onSelectProfile,
  onUpdateProfile,
  onToggleStrictWhitelist,
  onToggleVideoForChild,
  onModerateVideo,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncCurrentDevice,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [newPinInput, setNewPinInput] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  const childProfiles = profiles.filter((p) => p.role === 'child');
  const [selectedChildId, setSelectedChildId] = useState<string>(
    childProfiles[0]?.id || profiles[0]?.id || '',
  );

  const managedChild =
    profiles.find((p) => p.id === selectedChildId) || childProfiles[0] || profiles[0];

  const pendingVideos = videos.filter((v) => v.moderationStatus === 'pending');
  const approvedVideos = videos.filter((v) => v.moderationStatus === 'approved');

  useEffect(() => {
    if (!activePairing) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(activePairing.qrUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [activePairing]);

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onUnlockWithPin(pinInput.trim());
    if (!ok) {
      setPinError('Code PIN incorrect. Indice par défaut : 1234');
      return;
    }
    setPinError(null);
    setPinInput('');
  };

  const handleCategoryToggle = (cat: VideoCategory) => {
    if (!managedChild) return;
    const exists = managedChild.allowedCategories.includes(cat);
    const updated = exists
      ? managedChild.allowedCategories.filter((c) => c !== cat)
      : [...managedChild.allowedCategories, cat];
    onUpdateProfile({
      ...managedChild,
      allowedCategories: updated,
    });
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPinInput.trim())) {
      setPinSavedMsg('Le code PIN doit contenir 4 à 6 chiffres.');
      return;
    }
    onUpdatePin(newPinInput.trim());
    setNewPinInput('');
    setPinSavedMsg('Code PIN parental mis à jour.');
  };

  const handleCopyPairingLink = async () => {
    if (!activePairing || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(activePairing.qrUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!isParentUnlocked && activeProfile.role !== 'parent') {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-900">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-display font-semibold text-slate-900">
                Accès Contrôle Parental
              </h1>
              <p className="text-xs text-slate-600">
                Saisissez le code PIN familial (par défaut : <span className="font-mono font-semibold">{parentalPin}</span>)
              </p>
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-3">
            <label htmlFor="parental-pin-input" className="block text-xs font-semibold text-slate-700">
              Code PIN parental
            </label>
            <input
              id="parental-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              className="w-full px-3 py-2.5 text-center font-mono text-lg tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {pinError && (
              <p role="alert" className="text-xs text-rose-700">
                {pinError}
              </p>
            )}
            <button
              type="submit"
              className="w-full py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
            >
              Déverrouiller l’espace parent
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold text-slate-900">
            Contrôle parental, QR Liaison & Profils familiaux
          </h1>
          <p className="text-sm text-slate-600">
            Générez un QR code pour lier le téléphone ou la tablette de votre enfant, sélectionnez ses vidéos et réglez ses limites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profiles.map((prof) => (
            <button
              key={prof.id}
              type="button"
              onClick={() => onSelectProfile(prof.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                activeProfile.id === prof.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {prof.name}
            </button>
          ))}
        </div>
      </div>

      {/* QR Code Child Pairing + Multi-Device Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Liaison appareil enfant par QR Code
              </h2>
            </div>
            {managedChild && (
              <button
                type="button"
                onClick={() => onGeneratePairingQr(managedChild)}
                className="px-3.5 py-2 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                Générer un QR Code
              </button>
            )}
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Sélectionnez le profil enfant puis générez un QR code temporaire (15 min) à scanner depuis l’application enfant pour appliquer instantanément ses règles de sécurité.
          </p>

          {activePairing ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center pt-2 border-t border-slate-100">
              <div className="sm:col-span-5 flex justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code de liaison pour ${activePairing.profileName}`}
                    className="w-44 h-44 rounded-xl border border-slate-200 bg-white p-2"
                  />
                ) : (
                  <div className="w-44 h-44 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
                    Génération...
                  </div>
                )}
              </div>
              <div className="sm:col-span-7 space-y-3">
                <div>
                  <p className="text-xs text-slate-500">Profil lié</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {activePairing.profileName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Code d’appairage direct</p>
                  <p className="text-xl font-mono font-semibold tracking-wider text-slate-900 tabular-nums">
                    {activePairing.code}
                  </p>
                </div>
                <p className="text-xs text-slate-500">
                  Valable jusqu’à{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(activePairing.expiresAtMs).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {activePairing.claimedDeviceName
                    ? ` · Lié à ${activePairing.claimedDeviceName}`
                    : ' · En attente de scan'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyPairingLink()}
                  className="px-3 py-1.5 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedLink ? 'Lien copié !' : 'Copier le lien QR'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
              Aucun QR code actif. Cliquez sur « Générer un QR Code » pour appairer un nouvel appareil enfant.
            </div>
          )}
        </section>

        {/* Multi-Device Continuity & PIN Settings */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Appareils synchronisés
              </h2>
            </div>
            {firebaseEmail ? (
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Déconnecter
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Sync Google Cloud
              </button>
            )}
          </div>

          <p className="text-xs text-slate-600">
            {firebaseEmail
              ? `Compte famille synchronisé en temps réel : ${firebaseEmail}`
              : 'Connectez votre compte Google familial pour synchroniser tablettes, téléphones et ordinateurs.'}
          </p>

          <div className="divide-y divide-slate-100">
            {devices.map((dev) => {
              const Icon =
                dev.deviceType === 'mobile'
                  ? Smartphone
                  : dev.deviceType === 'tablet'
                  ? Tablet
                  : Laptop;
              return (
                <div key={dev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {dev.deviceName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {dev.lastVideoTitle} · <span className="font-mono tabular-nums">0:{String(dev.lastPositionSec).padStart(2, '0')}</span>
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums shrink-0">
                    {new Date(dev.lastActiveAtMs).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onSyncCurrentDevice}
              className="px-3 py-2 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Synchroniser cet appareil
            </button>
            <form onSubmit={handleSaveNewPin} className="flex flex-1 gap-2">
              <label htmlFor="update-pin-input" className="sr-only">
                Nouveau code PIN parental
              </label>
              <input
                id="update-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value)}
                placeholder={`Nouveau PIN (${parentalPin})`}
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                Enregistrer PIN
              </button>
            </form>
          </div>
          {pinSavedMsg && <p className="text-xs text-slate-600">{pinSavedMsg}</p>}
        </section>
      </div>

      {/* Child Profile Rules */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Personnalisation du profil enfant
            </h2>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
            {childProfiles.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => setSelectedChildId(child.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  managedChild?.id === child.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {child.name}
              </button>
            ))}
          </div>
        </div>

        {managedChild && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="child-age-select" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tranche d’âge maximale
                </label>
                <select
                  id="child-age-select"
                  value={managedChild.ageBracket}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...managedChild,
                      ageBracket: e.target.value as AgeBracket,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="6-9">6 à 9 ans</option>
                  <option value="10-13">10 à 13 ans</option>
                  <option value="14-17">14 à 17 ans</option>
                </select>
              </div>

              <div>
                <label htmlFor="child-limit-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Quota quotidien (min)
                </label>
                <input
                  id="child-limit-input"
                  type="number"
                  min={10}
                  max={240}
                  step={5}
                  value={managedChild.dailyLimitMinutes}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...managedChild,
                      dailyLimitMinutes: Math.max(10, Math.min(240, Number(e.target.value) || 30)),
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="child-bedtime-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Heure de pause soir
                </label>
                <input
                  id="child-bedtime-input"
                  type="time"
                  value={managedChild.bedtimeHour}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...managedChild,
                      bedtimeHour: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700">
                Catégories autorisées pour {managedChild.name}
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_CATEGORIES.map((cat) => {
                  const active = managedChild.allowedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryToggle(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Mode Liste Blanche Stricte
                </p>
                <p className="text-xs text-slate-600">
                  Si activé, l’enfant ne voit que les vidéos cochées ci-dessous par le parent.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={strictWhitelistMode}
                onClick={() => onToggleStrictWhitelist(!strictWhitelistMode)}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  strictWhitelistMode
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                {strictWhitelistMode ? 'Activé · Liste stricte' : 'Désactivé · Par âge'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Moderation Queue */}
      {pendingVideos.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              File d’approbation parentale ({pendingVideos.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {pendingVideos.map((vid) => (
              <div
                key={vid.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900">{vid.title}</p>
                  <p className="text-xs text-slate-600">
                    {vid.creatorName} · {vid.category} · {CONTENT_NATURE_LABEL[vid.contentNature]} · {vid.ageBracket} ans
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onModerateVideo(vid.id, 'approved')}
                    className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700 flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approuver</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onModerateVideo(vid.id, 'blocked')}
                    className="px-3 py-1.5 border border-rose-200 text-rose-700 text-xs font-medium rounded-lg hover:bg-rose-50 flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Bloquer</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Per-Child Video Whitelist Selection */}
      {managedChild && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sélection des vidéos pour {managedChild.name}
            </h2>
            <p className="text-xs text-slate-600">
              Cochez les vidéos autorisées dans la liste personnalisée de cet enfant ({managedChild.approvedVideoIds.length} sélectionnées).
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Autorisée</th>
                  <th className="py-2.5 pr-4 font-semibold">Titre</th>
                  <th className="py-2.5 pr-4 font-semibold">Plateforme</th>
                  <th className="py-2.5 pr-4 font-semibold">Intérêt</th>
                  <th className="py-2.5 pr-4 font-semibold">Catégorie</th>
                  <th className="py-2.5 pr-4 font-semibold">Âge</th>
                  <th className="py-2.5 font-semibold text-right">Durée</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {approvedVideos.map((vid) => {
                  const isChecked = managedChild.approvedVideoIds.includes(vid.id);
                  return (
                    <tr key={vid.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={`Autoriser ${vid.title} pour ${managedChild.name}`}
                          onChange={() => onToggleVideoForChild(managedChild.id, vid.id)}
                          className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                        {vid.title}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">
                        {getPlatformDisplayName(vid.platform)}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">
                        {CONTENT_NATURE_LABEL[vid.contentNature]}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">
                        {vid.category}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600 tabular-nums">
                        {vid.ageBracket} ans
                      </td>
                      <td className="py-2.5 text-xs font-mono tabular-nums text-slate-600 text-right">
                        {vid.durationSec}s
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
