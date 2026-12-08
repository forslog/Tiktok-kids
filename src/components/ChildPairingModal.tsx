import React, { useState } from 'react';
import { QrCode, ShieldCheck, X } from 'lucide-react';
import { FamilyProfile, PairingSession } from '../types';
import { parsePairingInput } from '../utils/pairing';

interface ChildPairingModalProps {
  profiles: FamilyProfile[];
  activePairing: PairingSession | null;
  onClose: () => void;
  onClaimPairing: (code: string, profileId?: string, deviceName?: string) => string | null;
}

export const ChildPairingModal: React.FC<ChildPairingModalProps> = ({
  profiles,
  activePairing,
  onClose,
  onClaimPairing,
}) => {
  const [inputCodeOrUrl, setInputCodeOrUrl] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('Téléphone Enfant');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePairingInput(inputCodeOrUrl);
    if (!parsed) {
      setError('Saisissez un code valide (ex : LUMI-4829) ou collez le lien du QR Code parent.');
      return;
    }

    const err = onClaimPairing(parsed.code, parsed.profileId, deviceLabel.trim() || 'Appareil Enfant');
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    const matchedProfile = profiles.find(
      (p) => p.id === (parsed.profileId || activePairing?.profileId),
    );
    setSuccessMsg(
      `Profil ${matchedProfile?.name || 'Enfant'} sélectionné sur cette session. Aucun nouvel appareil distant n’a été autorisé.`,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="child-qr-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-blue-600" aria-hidden="true" />
            <h2 id="child-qr-modal-title" className="text-lg font-display font-semibold text-slate-900">
              Valider un code de profil local
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fermer la liaison QR Code"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Limitation de sécurité : cette version valide uniquement une session parent déjà présente sur ce même appareil/navigateur. Un QR scanné sur un autre appareil ne crée pas encore une autorisation distante ni un accès Firestore.
        </p>

        {activePairing && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold text-slate-900">
                QR Parent disponible : {activePairing.code}
              </p>
              <p className="text-slate-600">Pour {activePairing.profileName}</p>
            </div>
            <button
              type="button"
              onClick={() => setInputCodeOrUrl(activePairing.qrUrl)}
              className="px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              Utiliser ce QR
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="child-pair-device" className="block text-xs font-semibold text-slate-700 mb-1">
              Nom de cet appareil
            </label>
            <input
              id="child-pair-device"
              type="text"
              maxLength={40}
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="child-pair-code" className="block text-xs font-semibold text-slate-700 mb-1">
              Code ou lien du QR Code parent
            </label>
            <input
              id="child-pair-code"
              type="text"
              value={inputCodeOrUrl}
              onChange={(e) => setInputCodeOrUrl(e.target.value)}
              placeholder="LUMI-1234 ou https://..."
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          {successMsg && (
            <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-xs font-medium rounded-lg text-slate-700 hover:bg-slate-50"
            >
              Fermer
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700"
            >
              Valider le code
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
