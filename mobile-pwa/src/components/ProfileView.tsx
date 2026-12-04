import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Camera,
  Image as ImageIcon,
  Trash2,
  Loader2,
  PhoneCall,
} from 'lucide-react';
import { MobileApi } from '../services/api';
import { MobileProfileResponse } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

interface StructuredEmergencyContact {
  fullName: string;
  relationship: string;
  mobilePhone: string;
  email: string;
}

const EMPTY_EMERGENCY_CONTACT: StructuredEmergencyContact = {
  fullName: '',
  relationship: '',
  mobilePhone: '',
  email: '',
};

const RELATIONSHIP_OPTIONS = [
  'Spouse / Partner',
  'Parent',
  'Sibling',
  'Child',
  'Relative',
  'Friend',
  'Other',
];

/**
 * Parses the persisted emergencyContact string (JSON or legacy plain text) into structured fields.
 */
function parseEmergencyContact(raw?: string | null): StructuredEmergencyContact {
  if (!raw || !raw.trim()) return { ...EMPTY_EMERGENCY_CONTACT };
  try {
    const parsed = JSON.parse(raw) as Partial<StructuredEmergencyContact>;
    if (parsed && typeof parsed === 'object') {
      return {
        fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
        relationship: typeof parsed.relationship === 'string' ? parsed.relationship : '',
        mobilePhone: typeof parsed.mobilePhone === 'string' ? parsed.mobilePhone : '',
        email: typeof parsed.email === 'string' ? parsed.email : '',
      };
    }
  } catch {
    // Legacy plain-text fallback
  }
  return {
    fullName: raw.trim(),
    relationship: '',
    mobilePhone: '',
    email: '',
  };
}

/**
 * Serializes structured emergency contact fields into a compact JSON string, or null if all empty.
 */
function serializeEmergencyContact(ec: StructuredEmergencyContact): string | null {
  const cleaned: StructuredEmergencyContact = {
    fullName: ec.fullName.trim(),
    relationship: ec.relationship.trim(),
    mobilePhone: ec.mobilePhone.trim(),
    email: ec.email.trim(),
  };

  if (!cleaned.fullName && !cleaned.relationship && !cleaned.mobilePhone && !cleaned.email) {
    return null;
  }

  return JSON.stringify(cleaned);
}

/**
 * Center-crops and compresses a selected image file into a lightweight 256x256 JPEG Data URL
 * suitable for fast PostgreSQL storage and instant mobile rendering.
 */
function compressAvatarImage(file: File, targetSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format. Please choose a valid photo.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Employee Personal Details view:
 * - Identity card with Profile Picture editor directly below the avatar circle
 * - Personal Details form (Email, Phone, Address)
 * - Structured Emergency Contact section (Full Name, Relationship, Mobile Phone, Email + Delete)
 */
export const ProfileView: React.FC = () => {
  const { t } = useLanguage();
  const { setEmployee } = useAuth();

  const [profile, setProfile] = useState<MobileProfileResponse | null>(null);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // Structured Emergency Contact state
  const [ecFullName, setEcFullName] = useState('');
  const [ecRelationship, setEcRelationship] = useState('');
  const [ecMobilePhone, setEcMobilePhone] = useState('');
  const [ecEmail, setEcEmail] = useState('');

  const [isPhotoMenuOpen, setIsPhotoMenuOpen] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmergency, setSavingEmergency] = useState(false);
  const [deletingEmergency, setDeletingEmergency] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const load = async () => {
      const data = await MobileApi.getProfile();
      setProfile(data);
      setEmail(data.employee.email || '');
      setPhone(data.employee.phone || '');
      setAddress(data.employee.address || '');
      setAvatarUrl(data.employee.avatarUrl || null);

      const parsedEc = parseEmergencyContact(data.employee.emergencyContact);
      setEcFullName(parsedEc.fullName);
      setEcRelationship(parsedEc.relationship);
      setEcMobilePhone(parsedEc.mobilePhone);
      setEcEmail(parsedEc.email);
    };
    void load();
  }, []);

  const hasEmergencyContact = Boolean(
    ecFullName.trim() || ecRelationship.trim() || ecMobilePhone.trim() || ecEmail.trim()
  );

  const handleImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsPhotoMenuOpen(false);
    setFeedback(null);
    setSavingAvatar(true);

    try {
      const compressedDataUrl = await compressAvatarImage(file, 256);
      const updated = await MobileApi.updateProfile({ avatarUrl: compressedDataUrl });
      setAvatarUrl(updated.avatarUrl || compressedDataUrl);
      setEmployee(updated);
      setProfile((prev) => (prev ? { ...prev, employee: updated } : prev));
      setFeedback({ type: 'success', text: 'Profile picture updated successfully.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update profile picture.',
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleDeletePicture = async () => {
    if (!avatarUrl) return;
    setIsPhotoMenuOpen(false);
    setFeedback(null);
    setSavingAvatar(true);

    try {
      const updated = await MobileApi.updateProfile({ avatarUrl: null });
      setAvatarUrl(null);
      setEmployee(updated);
      setProfile((prev) => (prev ? { ...prev, employee: updated } : prev));
      setFeedback({ type: 'success', text: 'Profile picture removed.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove profile picture.',
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingProfile(true);
    try {
      const updated = await MobileApi.updateProfile({
        email: email.trim() || null,
        phone: phone.trim() || null,
        address: address.trim() || null,
      });
      setEmployee(updated);
      setProfile((prev) => (prev ? { ...prev, employee: updated } : prev));
      setFeedback({ type: 'success', text: 'Personal details updated successfully.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveEmergencyContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!ecFullName.trim() || !ecMobilePhone.trim()) {
      setFeedback({
        type: 'error',
        text: 'Emergency Contact Full Name and Mobile Phone are required.',
      });
      return;
    }

    setSavingEmergency(true);
    try {
      const serialized = serializeEmergencyContact({
        fullName: ecFullName,
        relationship: ecRelationship,
        mobilePhone: ecMobilePhone,
        email: ecEmail,
      });

      const updated = await MobileApi.updateProfile({ emergencyContact: serialized });
      setEmployee(updated);
      setProfile((prev) => (prev ? { ...prev, employee: updated } : prev));
      setFeedback({ type: 'success', text: 'Emergency contact saved successfully.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save emergency contact.',
      });
    } finally {
      setSavingEmergency(false);
    }
  };

  const handleDeleteEmergencyContact = async () => {
    if (!hasEmergencyContact) return;
    if (!window.confirm('Are you sure you want to delete your emergency contact?')) return;

    setFeedback(null);
    setDeletingEmergency(true);
    try {
      const updated = await MobileApi.updateProfile({ emergencyContact: null });
      setEcFullName('');
      setEcRelationship('');
      setEcMobilePhone('');
      setEcEmail('');
      setEmployee(updated);
      setProfile((prev) => (prev ? { ...prev, employee: updated } : prev));
      setFeedback({ type: 'success', text: 'Emergency contact deleted.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete emergency contact.',
      });
    } finally {
      setDeletingEmergency(false);
    }
  };

  if (!profile) {
    return (
      <div className="p-4 space-y-3 animate-pulse max-w-lg mx-auto">
        <div className="h-24 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
        <div className="h-52 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
        <div className="h-56 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
      </div>
    );
  }

  const emp = profile.employee;
  const initials = `${emp.firstName[0] || ''}${emp.lastName[0] || ''}`.toUpperCase();

  return (
    <div className="p-4 space-y-4 max-w-lg mx-auto pb-8">
      {/* Hidden native inputs for Camera & Device Gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={(e) => void handleImageSelected(e)}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleImageSelected(e)}
        className="hidden"
      />

      {feedback && (
        <div
          className={`flex items-center gap-2 p-3 rounded-xl text-xs font-medium border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Identity Header Card with Avatar + Edit Picture trigger directly underneath */}
      <section className="bg-white dark:bg-[#1D2124] rounded-2xl p-4 border border-gray-200 dark:border-[#2E343B] shadow-sm flex items-center gap-4 transition-colors">
        <div className="flex flex-col items-center shrink-0">
          <button
            type="button"
            onClick={() => setIsPhotoMenuOpen(true)}
            disabled={savingAvatar}
            aria-label={t('profilePicture')}
            className="w-14 h-14 rounded-full bg-black text-white font-bold flex items-center justify-center text-lg border-2 border-[#B50141] dark:border-[#E90152] overflow-hidden active:scale-95 transition relative"
          >
            {savingAvatar ? (
              <Loader2 className="w-5 h-5 animate-spin text-white" />
            ) : avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${emp.firstName} ${emp.lastName}`}
                className="w-full h-full object-cover"
              />
            ) : (
              initials
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsPhotoMenuOpen(true)}
            disabled={savingAvatar}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B50141] dark:text-[#E90152] hover:opacity-80 active:scale-95 transition"
          >
            <Camera className="w-3 h-3" />
            <span>{t('editPicture')}</span>
          </button>
        </div>

        <div className="min-w-0">
          <h2 className="text-base font-bold text-gray-900 dark:text-white truncate">
            {emp.firstName} {emp.lastName}
          </h2>
          <p className="text-xs text-gray-500 dark:text-neutral-400">
            Badge #{emp.badgeNumber} · {emp.role}
          </p>
          <p className="text-[11px] font-semibold text-[#B50141] dark:text-[#E90152] truncate mt-0.5">
            {profile.companyName}
          </p>
          {(emp.homeBranchName || emp.workArea) && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              {emp.homeBranchName && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#2E799E]/10 dark:bg-[#2E799E]/20 text-[#2E799E] dark:text-[#4BA3CC] border border-[#2E799E]/30">
                  {emp.homeBranchCode ? `${emp.homeBranchCode} · ` : ''}
                  {emp.homeBranchName}
                </span>
              )}
              {emp.workArea && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 dark:bg-[#24292E] text-gray-700 dark:text-neutral-300 border border-gray-200 dark:border-[#2E343B]">
                  {emp.workArea}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Personal Details Form (Email, Phone, Address) */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="bg-white dark:bg-[#1D2124] rounded-2xl p-4 border border-gray-200 dark:border-[#2E343B] shadow-sm space-y-3 transition-colors"
      >
        <h3 className="text-xs font-bold text-gray-900 dark:text-white">{t('personalDetails')}</h3>

        <div>
          <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="worker@example.com"
            className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">Phone</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="(312) 555-0199"
            className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">
            {t('address')}
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="1234 Western Ave, Blue Island, IL 60406"
            className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl"
          />
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="w-full py-2.5 rounded-xl bg-black dark:bg-[#E90152] text-white text-xs font-semibold hover:bg-neutral-900 dark:hover:bg-[#d10149] disabled:opacity-60 transition"
        >
          {savingProfile ? 'Saving...' : t('saveChanges')}
        </button>
      </form>

      {/* Structured Emergency Contact Form (Full Name, Relationship, Mobile Phone, Email + Delete) */}
      <form
        onSubmit={(e) => void handleSaveEmergencyContact(e)}
        className="bg-white dark:bg-[#1D2124] rounded-2xl p-4 border border-gray-200 dark:border-[#2E343B] shadow-sm space-y-3 transition-colors"
      >
        <div className="flex items-center gap-2">
          <PhoneCall className="w-4 h-4 text-[#B50141] dark:text-[#E90152]" />
          <h3 className="text-xs font-bold text-gray-900 dark:text-white">{t('emergencyContact')}</h3>
        </div>

        <div>
          <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">
            {t('fullName')} *
          </label>
          <input
            type="text"
            value={ecFullName}
            onChange={(e) => setEcFullName(e.target.value)}
            placeholder="e.g. Maria Arellano"
            className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">
            {t('relationship')}
          </label>
          <select
            value={ecRelationship}
            onChange={(e) => setEcRelationship(e.target.value)}
            className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl bg-white dark:bg-[#16191C]"
          >
            <option value="">{t('selectRelationship')}</option>
            {RELATIONSHIP_OPTIONS.map((rel) => (
              <option key={rel} value={rel}>
                {rel}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">
            {t('mobilePhone')} *
          </label>
          <input
            type="tel"
            value={ecMobilePhone}
            onChange={(e) => setEcMobilePhone(e.target.value)}
            placeholder="(312) 555-0199"
            className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">Email</label>
          <input
            type="email"
            value={ecEmail}
            onChange={(e) => setEcEmail(e.target.value)}
            placeholder="contact@example.com"
            className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl"
          />
        </div>

        <div className="pt-1 space-y-2">
          <button
            type="submit"
            disabled={savingEmergency || deletingEmergency}
            className="w-full py-2.5 rounded-xl bg-black dark:bg-[#E90152] text-white text-xs font-semibold hover:bg-neutral-900 dark:hover:bg-[#d10149] disabled:opacity-60 transition"
          >
            {savingEmergency ? 'Saving...' : t('saveEmergencyContact')}
          </button>

          <button
            type="button"
            disabled={!hasEmergencyContact || savingEmergency || deletingEmergency}
            onClick={() => void handleDeleteEmergencyContact()}
            className={`w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
              hasEmergencyContact
                ? 'border-[#B50141]/40 dark:border-[#E90152]/40 bg-[#B50141]/5 dark:bg-[#E90152]/10 text-[#B50141] dark:text-[#E90152] hover:bg-[#B50141]/15 active:scale-[0.99]'
                : 'border-gray-200 dark:border-[#2E343B] bg-gray-50 dark:bg-[#16191C] text-gray-400 dark:text-neutral-600 cursor-not-allowed'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deletingEmergency ? 'Deleting...' : t('deleteEmergencyContact')}</span>
          </button>
        </div>
      </form>

      {/* Profile Picture Action Sheet Modal (SureStaff palette & typography) */}
      {isPhotoMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-5"
          onClick={() => setIsPhotoMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={t('profilePicture')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-[28px] bg-white dark:bg-[#1D2124] border border-gray-200 dark:border-[#2E343B] shadow-2xl p-4 space-y-2.5"
          >
            <p className="text-center text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-neutral-400 pb-1">
              {t('profilePicture')}
            </p>

            {/* Camera */}
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="w-full py-3.5 px-4 rounded-full bg-[#F4F5F7] dark:bg-[#24292E] hover:bg-[#B50141]/10 dark:hover:bg-[#E90152]/15 text-gray-900 dark:text-white text-sm font-semibold flex items-center justify-center gap-2.5 active:scale-[0.98] transition"
            >
              <Camera className="w-4 h-4 text-[#B50141] dark:text-[#E90152]" />
              <span>{t('camera')}</span>
            </button>

            {/* Device Gallery */}
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="w-full py-3.5 px-4 rounded-full bg-[#F4F5F7] dark:bg-[#24292E] hover:bg-[#B50141]/10 dark:hover:bg-[#E90152]/15 text-gray-900 dark:text-white text-sm font-semibold flex items-center justify-center gap-2.5 active:scale-[0.98] transition"
            >
              <ImageIcon className="w-4 h-4 text-[#2E799E] dark:text-[#4BA3CC]" />
              <span>{t('deviceGallery')}</span>
            </button>

            {/* Delete Picture */}
            <button
              type="button"
              disabled={!avatarUrl}
              onClick={() => void handleDeletePicture()}
              className={`w-full py-3.5 px-4 rounded-full text-sm font-semibold flex items-center justify-center gap-2.5 transition ${
                avatarUrl
                  ? 'bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] hover:bg-[#B50141]/20 active:scale-[0.98]'
                  : 'bg-[#F4F5F7]/60 dark:bg-[#24292E]/50 text-gray-400 dark:text-neutral-600 cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>{t('deletePicture')}</span>
            </button>

            {/* Cancel */}
            <button
              type="button"
              onClick={() => setIsPhotoMenuOpen(false)}
              className="w-full py-3.5 px-4 rounded-full bg-white dark:bg-[#16191C] border border-gray-200 dark:border-[#2E343B] hover:bg-gray-100 dark:hover:bg-[#24292E] text-gray-700 dark:text-neutral-300 text-sm font-semibold active:scale-[0.98] transition"
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
