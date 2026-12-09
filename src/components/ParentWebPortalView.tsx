import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Globe,
  KeyRound,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import kidtokAppIcon from '../assets/images/kidtok_app_icon_1796740860058.jpg';
import { isValidPinFormat, PinStatus } from '../utils/pinSecurity';

interface ParentWebPortalViewProps {
  firebaseEmail: string | null;
  firebaseDisplayName: string | null;
  pinStatus: PinStatus;
  authError: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onSetFirstPin: (pin: string) => Promise<void>;
  onVerifyExistingPin: (pin: string) => Promise<boolean>;
  onChangePinViaRecovery: (newPin: string) => Promise<void>;
  onDeletePinViaRecovery: () => Promise<void>;
  onRequestEmailOtp: () => Promise<{ ok: boolean; message: string }>;
  onVerifyEmailOtp: (code: string) => Promise<{ ok: boolean; message: string }>;
  onReauthGoogleEmail: () => Promise<{ ok: boolean; message: string }>;
  onBackToChildApp: () => void;
}

export const ParentWebPortalView: React.FC<ParentWebPortalViewProps> = ({
  firebaseEmail,
  firebaseDisplayName,
  pinStatus,
  authError,
  onSignInGoogle,
  onSignOutGoogle,
  onSetFirstPin,
  onVerifyExistingPin,
  onChangePinViaRecovery,
  onDeletePinViaRecovery,
  onRequestEmailOtp,
  onVerifyEmailOtp,
  onReauthGoogleEmail,
  onBackToChildApp,
}) => {
  const [firstPin, setFirstPin] = useState('');
  const [confirmFirstPin, setConfirmFirstPin] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Email recovery sub-flow when unlocking or forgetting PIN
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [recoveryStatusMsg, setRecoveryStatusMsg] = useState<string | null>(null);
  const [recoveryNewPin, setRecoveryNewPin] = useState('');

  const handleFirstPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isValidPinFormat(firstPin)) {
      setFormError('Le code PIN doit contenir entre 4 et 6 chiffres.');
      return;
    }
    if (firstPin.trim() !== confirmFirstPin.trim()) {
      setFormError('Les deux saisies du code PIN ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      await onSetFirstPin(firstPin.trim());
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const ok = await onVerifyExistingPin(unlockPin.trim());
      if (!ok) {
        setFormError('Code PIN incorrect. Utilisez la récupération par e-mail si besoin.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendRecoveryEmail = async () => {
    setFormError(null);
    setRecoveryStatusMsg(null);
    setBusy(true);
    try {
      const res = await onRequestEmailOtp();
      if (res.ok) {
        setOtpSent(true);
        setRecoveryStatusMsg(res.message);
      } else {
        setFormError(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const res = await onVerifyEmailOtp(otpCode.trim());
      if (res.ok) {
        setRecoveryVerified(true);
        setRecoveryStatusMsg(res.message);
      } else {
        setFormError(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReauthGoogle = async () => {
    setFormError(null);
    setRecoveryStatusMsg(null);
    setBusy(true);
    try {
      const res = await onReauthGoogleEmail();
      if (res.ok) {
        setRecoveryVerified(true);
        setRecoveryStatusMsg(res.message);
      } else {
        setFormError(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleApplyRecoveryNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isValidPinFormat(recoveryNewPin)) {
      setFormError('Le nouveau code PIN doit contenir 4 à 6 chiffres.');
      return;
    }
    setBusy(true);
    try {
      await onChangePinViaRecovery(recoveryNewPin.trim());
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePin = async () => {
    setFormError(null);
    setBusy(true);
    try {
      await onDeletePinViaRecovery();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src={kidtokAppIcon}
              alt=""
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span className="text-xl font-display font-bold tracking-tight text-slate-900">
              KidTok
            </span>
            <span className="text-xs font-medium text-slate-500 hidden sm:inline">
              Portail Web Parent
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToChildApp}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retour à l’App Enfant</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Editorial Overview of the Parent Web Page */}
        <section className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Espace Famille & Gouvernance Mineurs
            </p>
            <h1 className="text-3xl sm:text-4xl font-display font-bold text-slate-900 leading-tight text-balance">
              Pilotez les vidéos, les temps d’écran et la sécurité de vos enfants depuis le web.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Connectez votre compte Google familial pour synchroniser les appareils liés par QR Code, importer des vidéos multi-plateformes en un collage avec traduction automatique, et protéger votre espace par code PIN.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <QrCode className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <span>Liaison Enfant par QR Code</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Associez smartphones et tablettes en un scan pour appliquer immédiatement les filtres d’âge.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Globe className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <span>Collage & Multilingue IA</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Collez un lien YouTube, TikTok, Instagram, Facebook ou Snapchat : titres et descriptions FR/EN/ES/AR générés automatiquement.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <BarChart3 className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <span>Rapports d’activité détaillés</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Suivez les vidéos regardées, les catégories préférées et les alertes de modération.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Code PIN & Récupération Mail</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Définissez votre code PIN dès la première connexion, puis modifiez ou supprimez-le via votre adresse e-mail vérifiée.
              </p>
            </div>
          </div>
        </section>

        {/* Auth Gate Card */}
        <section className="lg:col-span-5">
          {!firebaseEmail ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5 shadow-sm">
              <div className="space-y-1.5">
                <img
                  src={kidtokAppIcon}
                  alt="KidTok"
                  className="w-12 h-12 rounded-xl object-cover shadow-sm"
                />
                <h2 className="text-xl font-display font-semibold text-slate-900 pt-1">
                  Connexion Parent Google
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  L’application parentale s’ouvre avec votre compte Google (<span className="font-mono">google_sign_in</span>) pour synchroniser vos réglages et protéger votre adresse de récupération.
                </p>
              </div>

              {(authError || formError) && (
                <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {authError || formError}
                </p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setFormError(null);
                  try {
                    await onSignInGoogle();
                  } catch (err) {
                    setFormError(
                      err instanceof Error && err.message
                        ? err.message
                        : 'Connexion Google annulée ou bloquée par le navigateur.',
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2.5"
              >
                <span className="w-5 h-5 rounded-full bg-white text-slate-900 font-bold text-xs flex items-center justify-center">
                  G
                </span>
                <span>{busy ? 'Connexion en cours...' : 'Continuer avec Google'}</span>
              </button>

              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                Lors de votre 1ère connexion, vous définirez un code PIN parental personnel (modifiable ou supprimable à tout moment par récupération e-mail).
              </p>
            </div>
          ) : pinStatus === 'unset' ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>1ère connexion Google</span>
                  </div>
                  <h2 className="text-xl font-display font-semibold text-slate-900">
                    Définir votre code PIN parental
                  </h2>
                  <p className="text-xs text-slate-600">
                    Compte connecté : <span className="font-medium text-slate-900">{firebaseDisplayName || firebaseEmail}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOutGoogle()}
                  className="text-xs text-slate-500 hover:text-slate-900 underline whitespace-nowrap"
                >
                  Changer de compte
                </button>
              </div>

              <form onSubmit={(e) => void handleFirstPinSubmit(e)} className="space-y-3">
                <div>
                  <label htmlFor="first-pin-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Nouveau code PIN (4 à 6 chiffres)
                  </label>
                  <input
                    id="first-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={firstPin}
                    onChange={(e) => setFirstPin(e.target.value)}
                    placeholder="••••"
                    className="w-full px-3 py-2.5 text-center font-mono text-lg tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="first-pin-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirmer le code PIN
                  </label>
                  <input
                    id="first-pin-confirm"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={confirmFirstPin}
                    onChange={(e) => setConfirmFirstPin(e.target.value)}
                    placeholder="••••"
                    className="w-full px-3 py-2.5 text-center font-mono text-lg tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors"
                >
                  {busy ? 'Enregistrement...' : 'Enregistrer mon PIN et accéder'}
                </button>
              </form>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center">
                    <Lock className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h2 className="text-xl font-display font-semibold text-slate-900 pt-1">
                    {recoveryOpen ? 'Récupération du PIN par e-mail' : 'Saisir votre code PIN'}
                  </h2>
                  <p className="text-xs text-slate-600">
                    Connecté : <span className="font-medium text-slate-900">{firebaseEmail}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOutGoogle()}
                  className="text-xs text-slate-500 hover:text-slate-900 underline whitespace-nowrap"
                >
                  Déconnexion
                </button>
              </div>

              {!recoveryOpen ? (
                <form onSubmit={(e) => void handleUnlockSubmit(e)} className="space-y-3">
                  <label htmlFor="portal-pin-unlock" className="sr-only">
                    Code PIN parental
                  </label>
                  <input
                    id="portal-pin-unlock"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={unlockPin}
                    onChange={(e) => setUnlockPin(e.target.value)}
                    placeholder="••••"
                    className="w-full px-3 py-2.5 text-center font-mono text-lg tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />

                  {formError && (
                    <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors"
                  >
                    {busy ? 'Vérification...' : 'Ouvrir l’espace Parent'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryOpen(true);
                      setFormError(null);
                      setRecoveryStatusMsg(null);
                    }}
                    className="w-full py-2 text-xs font-medium text-blue-600 hover:underline flex items-center justify-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Code PIN oublié ? Changer ou supprimer par e-mail</span>
                  </button>
                </form>
              ) : !recoveryVerified ? (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Vérifiez la propriété de votre adresse <span className="font-semibold text-slate-900">{firebaseEmail}</span> pour modifier ou supprimer votre code PIN.
                  </p>

                  {formError && (
                    <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                      {formError}
                    </p>
                  )}
                  {recoveryStatusMsg && (
                    <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      {recoveryStatusMsg}
                    </p>
                  )}

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSendRecoveryEmail()}
                      className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
                    >
                      <Mail className="w-4 h-4" aria-hidden="true" />
                      <span>Envoyer un code de récupération à {firebaseEmail}</span>
                    </button>

                    {otpSent && (
                      <form onSubmit={(e) => void handleVerifyOtpSubmit(e)} className="flex gap-2">
                        <label htmlFor="recovery-otp-input" className="sr-only">
                          Code reçu par e-mail
                        </label>
                        <input
                          id="recovery-otp-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="Code 6 chiffres"
                          className="flex-1 px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-3.5 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 whitespace-nowrap"
                        >
                          Valider
                        </button>
                      </form>
                    )}

                    <div className="relative py-1 flex items-center justify-center">
                      <span className="text-[11px] text-slate-400 bg-white px-2">ou confirmation instantanée</span>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReauthGoogle()}
                      className="w-full py-2.5 px-3 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
                    >
                      <KeyRound className="w-4 h-4 text-blue-600" aria-hidden="true" />
                      <span>Confirmer avec mon e-mail Google</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryOpen(false);
                      setFormError(null);
                    }}
                    className="w-full text-xs text-slate-500 hover:text-slate-900 underline"
                  >
                    Retour à la saisie du PIN
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    Identité vérifiée pour {firebaseEmail}. Vous pouvez définir un nouveau code PIN ou le supprimer.
                  </p>

                  {formError && (
                    <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                      {formError}
                    </p>
                  )}

                  <form onSubmit={(e) => void handleApplyRecoveryNewPin(e)} className="space-y-2.5">
                    <label htmlFor="recovery-new-pin" className="block text-xs font-semibold text-slate-700">
                      Nouveau code PIN (4 à 6 chiffres)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="recovery-new-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={recoveryNewPin}
                        onChange={(e) => setRecoveryNewPin(e.target.value)}
                        placeholder="••••"
                        className="flex-1 px-3 py-2 text-center font-mono text-base tracking-widest border border-slate-200 rounded-lg"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 whitespace-nowrap"
                      >
                        Changer le PIN
                      </button>
                    </div>
                  </form>

                  <div className="pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeletePin()}
                      className="w-full py-2.5 px-3 border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Supprimer le code PIN (accès direct via Google)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
