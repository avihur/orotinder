import React, { useRef, useState } from 'react';
import { Camera, Coffee, Crop, Save, Upload, X } from 'lucide-react';
import {
  COFFEE_LEVEL_LABELS,
  CURATED_AVATARS,
  LEARNING_STYLE_OPTIONS,
  MASECHET_OPTIONS,
  SEDER_OPTIONS,
  SHIUR_OPTIONS,
  TEFILA_OPTIONS,
} from '../constants/yeshivaData';
import type { ProfileFormInput } from '../services/chavrutaService';
import { BLUEPRINT_LIMITS, type Seder, type Shiur, type StudentProfile } from '../types';
import { ImageCropperModal } from './ImageCropperModal';

interface ProfileSetupModalProps {
  existingProfile: StudentProfile | null;
  defaultDisplayName: string;
  isFirstTime: boolean;
  modalTitle?: string;
  modalSubtitle?: string;
  onSave: (input: ProfileFormInput) => Promise<void>;
  onClose?: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

export const ProfileSetupModal: React.FC<ProfileSetupModalProps> = ({
  existingProfile,
  defaultDisplayName,
  isFirstTime,
  modalTitle,
  modalSubtitle,
  onSave,
  onClose,
}) => {
  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || defaultDisplayName || ''
  );
  const [shiur, setShiur] = useState<Shiur>(existingProfile?.shiur || "שיעור ב'");
  const [sedarim, setSedarim] = useState<Seder[]>(
    existingProfile?.sedarim?.length ? existingProfile.sedarim : ['בוקר']
  );
  const [coffeeLevel, setCoffeeLevel] = useState<number>(existingProfile?.coffeeLevel || 3);
  const [tefilaPunctuality, setTefilaPunctuality] = useState(
    existingProfile?.tefilaPunctuality || TEFILA_OPTIONS[0]
  );
  const [learningStyle, setLearningStyle] = useState(
    existingProfile?.learningStyle || LEARNING_STYLE_OPTIONS[0]
  );
  const [favoriteMasechet, setFavoriteMasechet] = useState(
    existingProfile?.favoriteMasechet || MASECHET_OPTIONS[0]
  );
  const [bio, setBio] = useState(
    existingProfile?.bio ||
      'מחפש חברותא טובה בבית המדרש, ראש פתוח וקפה שחור לפני שפותחים תוספות.'
  );
  const [photoUrl, setPhotoUrl] = useState(
    existingProfile?.photoUrl || CURATED_AVATARS[0].url
  );
  const [availableNow, setAvailableNow] = useState<boolean>(
    Boolean(existingProfile?.availableNow)
  );
  const [originalUploadSrc, setOriginalUploadSrc] = useState<string | null>(null);
  const [pendingCropSrc, setPendingCropSrc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggleSeder = (s: Seder) => {
    setSedarim((prev) => {
      if (prev.includes(s)) {
        return prev.length > 1 ? prev.filter((item) => item !== s) : prev;
      }
      return [...prev, s];
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setError(null);
      const rawDataUrl = await readFileAsDataUrl(file);
      setOriginalUploadSrc(rawDataUrl);
      setPendingCropSrc(rawDataUrl);
    } catch {
      setError('לא הצלחנו לפתוח את התמונה. נסה קובץ JPG או PNG אחר.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < BLUEPRINT_LIMITS.displayNameMin) {
      setError('יש להזין שם מלא (לפחות 2 תווים).');
      return;
    }
    if (bio.trim().length < BLUEPRINT_LIMITS.bioMin) {
      setError('כתוב משפט פתיחה קצר של לפחות 4 תווים.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        displayName,
        shiur,
        sedarim,
        coffeeLevel,
        tefilaPunctuality,
        learningStyle,
        favoriteMasechet,
        bio,
        photoUrl,
        availableNow,
      });
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? 'שגיאה בשמירת הכרטיסייה. נסה שוב.' : 'שגיאה בשמירה.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#E7E5E0] max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1C1917]">
              {modalTitle || (isFirstTime ? 'הקמת כרטיסיית החברותא שלך' : 'עריכת הכרטיסייה שלי')}
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              {modalSubtitle || 'כך החבר׳ה בישיבת אורות שאול יראו אותך בחפיסת הסוויפים'}
            </p>
          </div>
          {!isFirstTime && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57534E] hover:bg-[#F1EFEA] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Avatar Selection + Upload */}
          <div>
            <label className="block text-sm font-semibold text-[#1C1917] mb-3">
              תמונת כרטיסייה
            </label>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-36 aspect-[3/2] rounded-xl overflow-hidden border border-[#E7E5E0] bg-[#F1EFEA] shrink-0 relative">
                <img
                  src={photoUrl}
                  alt="תצוגה מקדימה"
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover ${
                    photoUrl.startsWith('data:image/') ? 'object-center' : 'object-top'
                  }`}
                />
              </div>

              <div className="flex-1 space-y-3 w-full">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#D6D3CD] bg-white text-xs font-medium text-[#1C1917] hover:bg-[#F1EFEA] transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>העלה וחתוך תמונה</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingCropSrc(originalUploadSrc || photoUrl)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#1E3A8A]/30 bg-blue-50/70 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100/70 transition-colors cursor-pointer"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>חתוך / מקם פנים</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>

                <div>
                  <p className="text-xs text-[#57534E] mb-2 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" />
                    <span>או בחר איור בית מדרש מוכן:</span>
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {CURATED_AVATARS.map((av) => {
                      const active = photoUrl === av.url;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => {
                            setOriginalUploadSrc(null);
                            setPhotoUrl(av.url);
                          }}
                          className={`group rounded-xl overflow-hidden border-2 transition-all text-right cursor-pointer ${
                            active
                              ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20'
                              : 'border-[#E7E5E0] hover:border-[#A8A29E]'
                          }`}
                        >
                          <div className="aspect-[3/4] bg-[#F1EFEA]">
                            <img
                              src={av.url}
                              alt={av.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="px-1.5 py-1 text-[11px] font-medium text-[#1C1917] truncate bg-white">
                            {av.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Name & Shiur */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className="block text-sm font-semibold text-[#1C1917] mb-1.5">
                שם תצוגה
              </label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="למשל: אבינועם הורביץ"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D6D3CD] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label htmlFor="profile-shiur" className="block text-sm font-semibold text-[#1C1917] mb-1.5">
                שיעור בישיבה
              </label>
              <select
                id="profile-shiur"
                value={shiur}
                onChange={(e) => setShiur(e.target.value as Shiur)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D6D3CD] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              >
                {SHIUR_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Preferred Sedarim */}
          <div>
            <span className="block text-sm font-semibold text-[#1C1917] mb-2">
              לאילו סדרים אתה מחפש חברותא?
            </span>
            <div className="grid grid-cols-3 gap-2">
              {SEDER_OPTIONS.map((s) => {
                const active = sedarim.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleSeder(s)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-white text-[#57534E] border-[#D6D3CD] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    סדר {s}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Humorous Coffee Meter */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-sm font-semibold text-[#1C1917] flex items-center gap-1.5">
                <Coffee className="w-4 h-4 text-[#B45309]" />
                <span>מדד קפה בסדר</span>
              </span>
              <span className="text-xs font-medium text-[#B45309]">
                {coffeeLevel}/5 · {COFFEE_LEVEL_LABELS[coffeeLevel]}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setCoffeeLevel(level)}
                  className={`min-h-[42px] rounded-xl text-sm font-mono-num font-semibold border transition-colors cursor-pointer ${
                    coffeeLevel === level
                      ? 'bg-[#B45309] text-white border-[#B45309]'
                      : 'bg-white text-[#57534E] border-[#D6D3CD] hover:bg-[#F1EFEA]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          {/* Tefila, Learning Style, Masechet */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="profile-tefila" className="block text-sm font-semibold text-[#1C1917] mb-1.5">
                דיוק לתפילה
              </label>
              <select
                id="profile-tefila"
                value={tefilaPunctuality}
                onChange={(e) => setTefilaPunctuality(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6D3CD] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              >
                {TEFILA_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-style" className="block text-sm font-semibold text-[#1C1917] mb-1.5">
                סגנון לימוד
              </label>
              <select
                id="profile-style"
                value={learningStyle}
                onChange={(e) => setLearningStyle(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6D3CD] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              >
                {LEARNING_STYLE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-masechet" className="block text-sm font-semibold text-[#1C1917] mb-1.5">
                מסכת מועדפת
              </label>
              <select
                id="profile-masechet"
                value={favoriteMasechet}
                onChange={(e) => setFavoriteMasechet(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6D3CD] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              >
                {MASECHET_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bio */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="profile-bio" className="text-sm font-semibold text-[#1C1917]">
                משפט פתיחה לחברותא (סתלבט מתקבל בברכה)
              </label>
              <span className="text-xs font-mono-num text-[#78716C]">
                {bio.length}/{BLUEPRINT_LIMITS.bioMax}
              </span>
            </div>
            <textarea
              id="profile-bio"
              rows={3}
              required
              maxLength={BLUEPRINT_LIMITS.bioMax}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="ספר בקצרה איך זה ללמוד איתך..."
              className="w-full p-3.5 rounded-xl border border-[#D6D3CD] bg-white text-sm text-[#1C1917] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
            />
          </div>

          {/* Available Now Toggle */}
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-[#E7E5E0] bg-[#FAF9F7] cursor-pointer">
            <div>
              <span className="block text-sm font-semibold text-[#1C1917]">
                פנוי לסדר עכשיו
              </span>
              <span className="block text-xs text-[#57534E]">
                הצג תג ירוק בולט על הכרטיסייה למי שמחפש חברותא דחופה להיום
              </span>
            </div>
            <input
              type="checkbox"
              checked={availableNow}
              onChange={(e) => setAvailableNow(e.target.checked)}
              className="w-5 h-5 accent-[#15803D] shrink-0"
            />
          </label>

          {error && (
            <p className="text-sm text-[#BE123C] font-medium" role="alert">
              {error}
            </p>
          )}

          {/* Footer Submit */}
          <div className="pt-2 pb-2 flex items-center justify-end gap-3">
            {!isFirstTime && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#D6D3CD] bg-white text-sm font-medium text-[#57534E] hover:bg-[#F1EFEA] transition-colors cursor-pointer"
              >
                ביטול
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#1E3A8A] text-white text-sm font-semibold hover:bg-[#172554] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'שומר...' : isFirstTime ? 'יאללה לבית המדרש' : 'שמור שינויים'}</span>
            </button>
          </div>
        </form>
      </div>

      {pendingCropSrc && (
        <ImageCropperModal
          imageSrc={pendingCropSrc}
          onConfirm={(cropped) => {
            setPhotoUrl(cropped);
            setPendingCropSrc(null);
          }}
          onCancel={() => setPendingCropSrc(null)}
        />
      )}
    </div>
  );
};
