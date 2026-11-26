import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  Award,
  BarChart3,
  BellRing,
  Check,
  Crop,
  Edit3,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  ACE_TITLE_PRESETS,
  CURATED_AVATARS,
  DEMO_STUDENTS,
  DEMO_STUDENT_UIDS,
  LEARNING_STYLE_OPTIONS,
  MASECHET_OPTIONS,
  SEDER_OPTIONS,
  SHIUR_OPTIONS,
  TEFILA_OPTIONS,
} from '../constants/yeshivaData';
import type { AdminResetAdditionsResult, ProfileFormInput } from '../services/chavrutaService';
import { BLUEPRINT_LIMITS, type Seder, type Shiur, type StudentProfile } from '../types';
import { AdminStatsView } from './AdminStatsView';
import { ImageCropperModal } from './ImageCropperModal';
import { ProfileSetupModal } from './ProfileSetupModal';

interface AdminPanelProps {
  students: StudentProfile[];
  myUid: string;
  onUpdateAce: (targetUid: string, isAdminAce: boolean, aceTitle: string) => Promise<void>;
  onResetAllAces: (aceStudents: StudentProfile[]) => Promise<void>;
  onResetAllAdditions: (students: StudentProfile[]) => Promise<AdminResetAdditionsResult>;
  onCreateStudentCard: (
    input: ProfileFormInput & { isAdminAce?: boolean; aceTitle?: string }
  ) => Promise<void>;
  onEditStudentCard: (targetUid: string, input: ProfileFormInput) => Promise<void>;
  onDeleteStudentCard: (student: StudentProfile) => Promise<void>;
  onSeedDemoStudents: () => Promise<void>;
  onClearDemoStudents: () => Promise<void>;
  onSimulateIncomingLike: (sender: StudentProfile, isSuperLike: boolean) => Promise<void>;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  students,
  myUid,
  onUpdateAce,
  onResetAllAces,
  onResetAllAdditions,
  onCreateStudentCard,
  onEditStudentCard,
  onDeleteStudentCard,
  onSeedDemoStudents,
  onClearDemoStudents,
  onSimulateIncomingLike,
}) => {
  const [adminSubTab, setAdminSubTab] = useState<'manage' | 'stats'>('manage');
  const [search, setSearch] = useState('');
  const [sortAlpha, setSortAlpha] = useState(false);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editingCardStudent, setEditingCardStudent] = useState<StudentProfile | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Admin Create Card Form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newShiur, setNewShiur] = useState<Shiur>(SHIUR_OPTIONS[0]);
  const [newSedarim, setNewSedarim] = useState<Seder[]>(['בוקר', 'ערב']);
  const [newMasechet, setNewMasechet] = useState(MASECHET_OPTIONS[0]);
  const [newStyle, setNewStyle] = useState(LEARNING_STYLE_OPTIONS[0]);
  const [newTefila, setNewTefila] = useState(TEFILA_OPTIONS[0]);
  const [newCoffee, setNewCoffee] = useState(3);
  const [newBio, setNewBio] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState<string>(CURATED_AVATARS[0].url);
  const [newOriginalUploadSrc, setNewOriginalUploadSrc] = useState<string | null>(null);
  const [newPendingCropSrc, setNewPendingCropSrc] = useState<string | null>(null);
  const [newIsAce, setNewIsAce] = useState(false);
  const [newAceTitle, setNewAceTitle] = useState(ACE_TITLE_PRESETS[0]);
  const addPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const demoStudents = useMemo(
    () => students.filter((s) => s.isDemo && !s.uid.startsWith('custom_')),
    [students]
  );
  const realRosterCount = useMemo(
    () => demoStudents.filter((s) => DEMO_STUDENT_UIDS.has(s.uid)).length,
    [demoStudents]
  );
  const hasLegacyDemo = useMemo(
    () => demoStudents.some((s) => !DEMO_STUDENT_UIDS.has(s.uid)),
    [demoStudents]
  );
  const totalRosterCount = DEMO_STUDENTS.length;
  const aceStudents = useMemo(() => students.filter((s) => s.isAdminAce), [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? [...students]
      : students.filter(
          (s) =>
            s.displayName.toLowerCase().includes(q) ||
            s.shiur.toLowerCase().includes(q) ||
            s.aceTitle.toLowerCase().includes(q)
        );
    if (sortAlpha) {
      list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'he'));
    }
    return list;
  }, [students, search, sortAlpha]);

  const handleToggleAce = async (student: StudentProfile) => {
    setBusyAction(student.uid);
    setFeedback(null);
    try {
      const nextAce = !student.isAdminAce;
      const defaultTitle = student.aceTitle || ACE_TITLE_PRESETS[0];
      await onUpdateAce(student.uid, nextAce, nextAce ? defaultTitle : '');
      setFeedback(
        nextAce
          ? `${student.displayName} הוגדר כאס רשמי של הישיבה.`
          : `תג האס הרשמי הוסר מ-${student.displayName}.`
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTitle = async (student: StudentProfile) => {
    setBusyAction(student.uid);
    setFeedback(null);
    try {
      await onUpdateAce(student.uid, true, titleDraft || ACE_TITLE_PRESETS[0]);
      setEditingUid(null);
      setFeedback(`תואר הכבוד של ${student.displayName} עודכן.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (trimmed.length < 2) {
      setFeedback('יש להזין שם מלא של לפחות 2 תווים.');
      return;
    }
    setBusyAction('create-card');
    setFeedback(null);
    try {
      await onCreateStudentCard({
        displayName: trimmed,
        shiur: newShiur,
        sedarim: newSedarim.length > 0 ? newSedarim : ['בוקר'],
        coffeeLevel: newCoffee,
        tefilaPunctuality: newTefila,
        learningStyle: newStyle,
        favoriteMasechet: newMasechet,
        bio: newBio.trim().length >= 4 ? newBio.trim() : 'מחפש חברותא טובה בבית המדרש.',
        photoUrl: newPhotoUrl,
        isAdminAce: newIsAce,
        aceTitle: newIsAce ? newAceTitle : '',
      });
      setNewName('');
      setNewBio('');
      setNewIsAce(false);
      setNewPhotoUrl(CURATED_AVATARS[0].url);
      setNewOriginalUploadSrc(null);
      setShowAddForm(false);
      setFeedback(`הכרטיסייה של ${trimmed} נוספה בהצלחה!`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddCardPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result);
      setNewOriginalUploadSrc(raw);
      setNewPendingCropSrc(raw);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteCard = async (student: StudentProfile) => {
    setBusyAction(student.uid);
    setFeedback(null);
    try {
      await onDeleteStudentCard(student);
      setConfirmDeleteUid(null);
      setFeedback(`הכרטיסייה של ${student.displayName} הוסרה.`);
    } finally {
      setBusyAction(null);
    }
  };

  const firstPeer = students.find((s) => s.uid !== myUid) || null;

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E7E5E0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1E3A8A]">
            <Shield className="w-4 h-4" />
            <span>פאנל ניהול בלעדי — ישיבת אורות שאול</span>
          </div>
          <h2 className="mt-1 font-display text-3xl font-bold text-[#1C1917]">
            ניהול כרטיסיות ואסים
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            הוסף או הסר כרטיסיות תלמידים, מיין לפי א-ב, וסמן אסים רשמיים.
          </p>
        </div>

        {adminSubTab === 'manage' && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] transition-colors shrink-0 cursor-pointer"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddForm ? 'סגור טופס הוספה' : 'הוסף כרטיסייה'}</span>
          </button>
        )}
      </div>

      {/* Admin Sub-Navigation: Roster Management vs Full Statistics */}
      <div className="flex items-center gap-2 border-b border-[#E7E5E0] pb-1">
        <button
          type="button"
          onClick={() => setAdminSubTab('manage')}
          className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            adminSubTab === 'manage'
              ? 'bg-[#1E3A8A] text-white shadow-sm'
              : 'bg-white text-[#57534E] border border-[#E7E5E0] hover:bg-[#F1EFEA]'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>ניהול כרטיסיות ואסים</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminSubTab('stats')}
          className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            adminSubTab === 'stats'
              ? 'bg-[#1E3A8A] text-white shadow-sm'
              : 'bg-white text-[#57534E] border border-[#E7E5E0] hover:bg-[#F1EFEA]'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>סטטיסטיקות מלאות (נדחה / אהב)</span>
        </button>
      </div>

      {adminSubTab === 'stats' ? (
        <AdminStatsView students={students} />
      ) : (
        <>
          {feedback && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#15803D] font-medium flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

      {/* Admin-Only Add Student Card Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleCreateCard(e)}
          className="bg-white rounded-2xl border border-[#D6D3CD] p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-3">
            <h3 className="font-display text-xl font-bold text-[#1C1917]">
              הוספת כרטיסיית תלמיד חדשה
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                שם התלמיד *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={BLUEPRINT_LIMITS.displayNameMax}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="לדוגמה: דוד כהן"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D6D3CD] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                שיעור
              </label>
              <select
                value={newShiur}
                onChange={(e) => setNewShiur(e.target.value as Shiur)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D6D3CD] text-sm text-[#1C1917] bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              >
                {SHIUR_OPTIONS.map((sh) => (
                  <option key={sh} value={sh}>
                    {sh}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                מסכת אהובה
              </label>
              <select
                value={newMasechet}
                onChange={(e) => setNewMasechet(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D6D3CD] text-sm text-[#1C1917] bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              >
                {MASECHET_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                סגנון לימוד
              </label>
              <select
                value={newStyle}
                onChange={(e) => setNewStyle(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D6D3CD] text-sm text-[#1C1917] bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              >
                {LEARNING_STYLE_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                דיוק לתפילה
              </label>
              <select
                value={newTefila}
                onChange={(e) => setNewTefila(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D6D3CD] text-sm text-[#1C1917] bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
              >
                {TEFILA_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                רמת קפה ({newCoffee}/5)
              </label>
              <input
                type="range"
                min={1}
                max={5}
                value={newCoffee}
                onChange={(e) => setNewCoffee(Number(e.target.value))}
                className="w-full accent-[#B45309]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#1C1917] mb-1.5">סדרים</span>
            <div className="flex items-center gap-2 flex-wrap">
              {SEDER_OPTIONS.map((s) => {
                const selected = newSedarim.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      const next = selected
                        ? newSedarim.filter((x) => x !== s)
                        : [...newSedarim, s];
                      if (next.length > 0) setNewSedarim(next);
                    }}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                      selected
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0]'
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <span className="block text-xs font-semibold text-[#1C1917]">תמונה לכרטיסייה</span>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
              <div className="w-32 aspect-[3/2] rounded-xl overflow-hidden border border-[#D6D3CD] bg-[#F1EFEA] shrink-0">
                <img
                  src={newPhotoUrl}
                  alt="תצוגה מקדימה לכרטיסייה"
                  className={`w-full h-full object-cover ${
                    newPhotoUrl.startsWith('data:image/') ? 'object-center' : 'object-top'
                  }`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => addPhotoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-[#D6D3CD] bg-white text-xs font-semibold text-[#1C1917] hover:bg-[#F1EFEA] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>העלה וחתוך תמונה</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewPendingCropSrc(newOriginalUploadSrc || newPhotoUrl)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-[#1E3A8A]/30 bg-blue-50/70 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-100/70 cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>חתוך / מקם פנים</span>
                </button>
                <input
                  ref={addPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAddCardPhotoChange}
                  className="hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CURATED_AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => {
                    setNewOriginalUploadSrc(null);
                    setNewPhotoUrl(av.url);
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-xs font-medium cursor-pointer ${
                    newPhotoUrl === av.url
                      ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                      : 'border-[#E7E5E0] bg-[#FAF9F7] text-[#57534E]'
                  }`}
                >
                  <img
                    src={av.url}
                    alt={av.label}
                    className="w-8 h-8 rounded-lg object-cover object-top shrink-0"
                  />
                  <span className="truncate">{av.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1">
              תיאור קצר בכרטיסייה
            </label>
            <textarea
              rows={2}
              maxLength={BLUEPRINT_LIMITS.bioMax}
              value={newBio}
              onChange={(e) => setNewBio(e.target.value)}
              placeholder="מחפש חברותא טובה בבית המדרש..."
              className="w-full p-3 rounded-xl border border-[#D6D3CD] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#92400E] cursor-pointer">
              <input
                type="checkbox"
                checked={newIsAce}
                onChange={(e) => setNewIsAce(e.target.checked)}
                className="w-4 h-4 accent-[#B45309]"
              />
              <span>סמן מראש כאס רשמי</span>
            </label>

            {newIsAce && (
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.aceTitleMax}
                value={newAceTitle}
                onChange={(e) => setNewAceTitle(e.target.value)}
                placeholder="תואר אס"
                className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-xl border border-amber-300 text-xs text-[#1C1917]"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F1EFEA]">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[40px] px-4 rounded-xl border border-[#D6D3CD] text-xs font-semibold text-[#57534E] hover:bg-[#F1EFEA] cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={busyAction === 'create-card'}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>צור כרטיסייה</span>
            </button>
          </div>
        </form>
      )}

      {/* Admin-Only Full Reset of All Additions */}
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-bold text-[#9F1239]">
            מחיקת כל ההוספות והפעילות (מנהל בלבד)
          </h3>
          <p className="mt-1 text-xs text-[#881337] leading-relaxed">
            מוחק במכה אחת את כל מי שסימנת כאס, כל הצבעות האס, כל הסוויפים והלייקים, התראות, מאצ׳ים,
            וכרטיסיות שהוספת ידנית — ומחזיר את כרטיסיות התלמידים למצב נקי.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {!confirmResetAll ? (
            <button
              type="button"
              disabled={busyAction === 'reset-all-additions'}
              onClick={() => setConfirmResetAll(true)}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#BE123C] text-white text-xs font-semibold hover:bg-rose-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              <span>מחק את כל ההוספות</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busyAction === 'reset-all-additions'}
                onClick={async () => {
                  setBusyAction('reset-all-additions');
                  setFeedback(null);
                  try {
                    const res = await onResetAllAdditions(students);
                    setConfirmResetAll(false);
                    setFeedback(
                      `נמחקו כל ההוספות: ${res.deletedSwipes} סוויפים, ${res.deletedAceVotes} הצבעות אס, ${res.deletedCustomCards} כרטיסיות ידניות, ${res.deletedMatches} מאצ׳ים ואופסו ${res.resetStudentsCount} פרופילים.`
                    );
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#9F1239] text-white text-xs font-bold hover:bg-rose-950 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{busyAction === 'reset-all-additions' ? 'מוחק...' : 'אשר מחיקה מלאה'}</span>
              </button>
              <button
                type="button"
                disabled={busyAction === 'reset-all-additions'}
                onClick={() => setConfirmResetAll(false)}
                className="min-h-[42px] px-3 rounded-xl border border-[#D6D3CD] bg-white text-xs font-semibold text-[#57534E] hover:bg-[#F1EFEA] cursor-pointer"
              >
                ביטול
              </button>
            </>
          )}
        </div>
      </div>

      {/* Quick Admin Tools Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-bold text-[#1C1917]">
              כרטיסיות תלמידי הישיבה ({realRosterCount}/{totalRosterCount})
            </h3>
            <p className="mt-1 text-xs text-[#57534E] leading-relaxed">
              טען את כל {totalRosterCount} כרטיסיות התלמידים לפי רשימת השיעורים באורות שאול. אפשר
              לנקות או לרענן בלחיצה אחת.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            {(realRosterCount < totalRosterCount || hasLegacyDemo) && (
              <button
                type="button"
                disabled={busyAction === 'seed'}
                onClick={async () => {
                  setBusyAction('seed');
                  try {
                    await onSeedDemoStudents();
                    setFeedback(`כל ${totalRosterCount} כרטיסיות התלמידים נטענו למסד הנתונים!`);
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172554] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {hasLegacyDemo
                    ? `החלף ל-${totalRosterCount} תלמידי הישיבה`
                    : realRosterCount === 0
                    ? `טען ${totalRosterCount} כרטיסיות תלמידים`
                    : `השלם ל-${totalRosterCount} תלמידים (+${totalRosterCount - realRosterCount})`}
                </span>
              </button>
            )}

            {demoStudents.length > 0 && (
              <button
                type="button"
                disabled={busyAction === 'clear'}
                onClick={async () => {
                  setBusyAction('clear');
                  try {
                    await onClearDemoStudents();
                    setFeedback('כל כרטיסיות הדוגמה הוסרו.');
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#D6D3CD] bg-white text-[#BE123C] text-xs font-semibold hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>נקה דוגמאות</span>
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-bold text-[#1C1917]">
              בדיקת התראת סוויפ נכנסת
            </h3>
            <p className="mt-1 text-xs text-[#57534E] leading-relaxed">
              שלח לעצמך התראה חיה כאילו אחד התלמידים עשה עליך סוויפ ימינה או שלח הזמנה לסדר בוקר,
              ובדוק את ההתראה והאישור בלחיצה.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              disabled={!firstPeer || busyAction === 'sim-like'}
              onClick={async () => {
                if (!firstPeer) return;
                setBusyAction('sim-like');
                try {
                  await onSimulateIncomingLike(firstPeer, false);
                  setFeedback(`נשלחה התראת סוויפ ימינה מ-${firstPeer.displayName}!`);
                } finally {
                  setBusyAction(null);
                }
              }}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors cursor-pointer disabled:opacity-50"
            >
              <BellRing className="w-4 h-4" />
              <span>דמה לייק נכנס</span>
            </button>

            <button
              type="button"
              disabled={!firstPeer || busyAction === 'sim-super'}
              onClick={async () => {
                if (!firstPeer) return;
                setBusyAction('sim-super');
                try {
                  await onSimulateIncomingLike(firstPeer, true);
                  setFeedback(`נשלחה הזמנה לסדר בוקר מ-${firstPeer.displayName}!`);
                } finally {
                  setBusyAction(null);
                }
              }}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#B45309] text-white text-xs font-semibold hover:bg-[#92400E] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>דמה סופר-לייק</span>
            </button>
          </div>
        </div>
      </div>

      {/* Student Roster for Management, A-B Sorting, and Ace Designation */}
      <div className="bg-white rounded-2xl border border-[#E7E5E0] overflow-hidden">
        <div className="p-4 border-b border-[#E7E5E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="font-display text-xl font-bold text-[#1C1917]">
              רשימת התלמידים ({filtered.length}) · אסים מסומנים: {aceStudents.length}
            </h3>

            <button
              type="button"
              onClick={() => setSortAlpha((v) => !v)}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                sortAlpha
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                  : 'bg-[#FAF9F7] text-[#1C1917] border-[#D6D3CD] hover:bg-[#F1EFEA]'
              }`}
            >
              <ArrowDownAZ className="w-3.5 h-3.5" />
              <span>{sortAlpha ? 'ממוין לפי סדר הא-ב ✓' : 'הצג לפי סדר הא-ב'}</span>
            </button>

            {aceStudents.length > 0 && (
              <button
                type="button"
                disabled={busyAction === 'reset-aces'}
                onClick={async () => {
                  setBusyAction('reset-aces');
                  try {
                    await onResetAllAces(aceStudents);
                    setFeedback('כל האסים אופסו — כעת אף כרטיסייה אינה אס עד שתסמן מחדש.');
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg border border-amber-300 bg-[#FFFBEB] text-[#B45309] text-xs font-semibold hover:bg-amber-100 transition-colors cursor-pointer"
              >
                אפס את כל האסים
              </button>
            )}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#78716C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חפש לפי שם או שיעור..."
              className="w-full min-h-[40px] pr-9 pl-3 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-xs text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:bg-white"
            />
          </div>
        </div>

        <div className="divide-y divide-[#E7E5E0]">
          {filtered.map((student) => {
            const isEditing = editingUid === student.uid;
            const isConfirmingDelete = confirmDeleteUid === student.uid;
            const busy = busyAction === student.uid;
            const isCustom = student.uid.startsWith('custom_');
            return (
              <div key={student.uid} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-12 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0">
                      {student.photoUrl ? (
                        <img
                          src={student.photoUrl}
                          alt={student.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#78716C]">
                          <User className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[#1C1917]">
                          {student.displayName}
                        </span>
                        <span className="text-xs text-[#78716C]">· {student.shiur}</span>
                        {isCustom && (
                          <span className="text-[11px] font-medium text-[#15803D]">(נוסף ידנית)</span>
                        )}
                      </div>
                      <p className="text-xs text-[#57534E] mt-0.5">
                        {student.isAdminAce
                          ? `אס רשמי: ${student.aceTitle || 'ללא כותרת'}`
                          : student.aceVoteCount > 0
                          ? `${student.aceVoteCount} הצבעות אס מהקהילה`
                          : 'תלמיד רגיל (לא אס)'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setEditingCardStudent(student)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#1E3A8A]/30 bg-white text-[#1E3A8A] text-xs font-semibold hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>ערוך כרטיסייה</span>
                    </button>

                    {student.isAdminAce && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUid(isEditing ? null : student.uid);
                          setTitleDraft(student.aceTitle || ACE_TITLE_PRESETS[0]);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[#D6D3CD] text-xs font-medium text-[#1C1917] hover:bg-[#F1EFEA] cursor-pointer"
                      >
                        ערוך תואר
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleAce(student)}
                      className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        student.isAdminAce
                          ? 'bg-[#B45309] text-white border-[#B45309] hover:bg-[#92400E]'
                          : 'bg-white text-[#1C1917] border-[#D6D3CD] hover:bg-[#FFFBEB] hover:border-[#D97706]'
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>{student.isAdminAce ? 'אס רשמי ✓' : 'סמן כאס'}</span>
                    </button>

                    {student.uid !== myUid &&
                      (isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteCard(student)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#BE123C] text-white text-xs font-semibold hover:bg-rose-800 cursor-pointer"
                          >
                            אשר הסרה
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteUid(null)}
                            className="min-h-[38px] px-2.5 rounded-xl border border-[#D6D3CD] text-xs font-medium text-[#57534E] hover:bg-[#F1EFEA] cursor-pointer"
                          >
                            ביטול
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteUid(student.uid)}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-rose-200 bg-white text-[#BE123C] text-xs font-semibold hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>הסר כרטיסייה</span>
                        </button>
                      ))}
                  </div>
                </div>

                {isEditing && (
                  <div className="pt-2 border-t border-[#F1EFEA] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.aceTitleMax}
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      placeholder="תואר כבוד (למשל: עילוי של שיעור ג׳)"
                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#D6D3CD] text-xs text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#B45309]/25"
                    />
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      {ACE_TITLE_PRESETS.slice(0, 3).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setTitleDraft(preset)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F1EFEA] text-[11px] text-[#57534E] hover:text-[#1C1917] whitespace-nowrap cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveTitle(student)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172554] cursor-pointer whitespace-nowrap"
                    >
                      שמור תואר
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
        </>
      )}

      {/* Admin Full Card Editor Modal */}
      {editingCardStudent && (
        <ProfileSetupModal
          existingProfile={editingCardStudent}
          defaultDisplayName={editingCardStudent.displayName}
          isFirstTime={false}
          modalTitle={`עריכת כרטיסייה — ${editingCardStudent.displayName}`}
          modalSubtitle="עריכת כל פרטי הכרטיסייה (זמין למנהל המערכת בלבד)"
          onSave={async (input) => {
            await onEditStudentCard(editingCardStudent.uid, input);
            setFeedback(`הכרטיסייה של ${input.displayName} עודכנה בהצלחה!`);
          }}
          onClose={() => setEditingCardStudent(null)}
        />
      )}
      {/* Admin Add Card Image Cropper Modal */}
      {newPendingCropSrc && (
        <ImageCropperModal
          imageSrc={newPendingCropSrc}
          onConfirm={(cropped) => {
            setNewPhotoUrl(cropped);
            setNewPendingCropSrc(null);
          }}
          onCancel={() => setNewPendingCropSrc(null)}
        />
      )}
    </div>
  );
};
