import React, { useMemo, useState } from 'react';
import { Lock, LogOut } from 'lucide-react';
import { DEMO_STUDENTS, type DemoStudentSeed } from '../constants/yeshivaData';
import type { ProfileFormInput } from '../services/chavrutaService';
import type { StudentProfile } from '../types';
import { ProfileSetupModal } from './ProfileSetupModal';

interface ClaimCardModalProps {
  students: StudentProfile[];
  initialRosterUid?: string;
  onClaimCard: (
    targetRosterUid: string,
    seedCard: StudentProfile | DemoStudentSeed | null,
    input: ProfileFormInput
  ) => Promise<void>;
  onSignOut: () => void;
}

export const ClaimCardModal: React.FC<ClaimCardModalProps> = ({
  students,
  initialRosterUid = '',
  onClaimCard,
  onSignOut,
}) => {
  const claimedRosterUids = useMemo(() => {
    const claimed = new Set<string>();
    for (const st of students) {
      if (st.claimedFromUid) {
        claimed.add(st.claimedFromUid);
      }
      if (st.claimedByUid) {
        claimed.add(st.uid);
      }
    }
    return claimed;
  }, [students]);

  const studentsByUid = useMemo(() => {
    const map = new Map<string, StudentProfile>();
    for (const s of students) map.set(s.uid, s);
    return map;
  }, [students]);

  const [claimFailedAlreadyTaken, setClaimFailedAlreadyTaken] = useState(false);

  const activeSeed = useMemo(() => {
    if (!initialRosterUid) return null;
    const liveDoc = studentsByUid.get(initialRosterUid);
    if (liveDoc) return liveDoc;
    return DEMO_STUDENTS.find((s) => s.uid === initialRosterUid) || null;
  }, [initialRosterUid, studentsByUid]);

  const isAlreadyClaimed =
    claimFailedAlreadyTaken ||
    (Boolean(initialRosterUid) && claimedRosterUids.has(initialRosterUid));

  // If the user selected an unclaimed name BEFORE signing in with Google, show locked profile setup (no name switching)
  if (initialRosterUid && activeSeed && !isAlreadyClaimed) {
    const seedAsProfile: StudentProfile = {
      uid: activeSeed.uid,
      displayName: activeSeed.displayName,
      shiur: activeSeed.shiur,
      sedarim: activeSeed.sedarim,
      coffeeLevel: activeSeed.coffeeLevel,
      tefilaPunctuality: activeSeed.tefilaPunctuality,
      learningStyle: activeSeed.learningStyle,
      favoriteMasechet: activeSeed.favoriteMasechet,
      bio: activeSeed.bio,
      photoUrl: activeSeed.photoUrl,
      tags: 'tags' in activeSeed && Array.isArray(activeSeed.tags) ? activeSeed.tags : [],
      isAdminAce: activeSeed.isAdminAce,
      aceTitle: activeSeed.aceTitle,
      aceVoteCount: activeSeed.aceVoteCount,
      likesReceivedCount: activeSeed.likesReceivedCount,
      superLikesReceivedCount: activeSeed.superLikesReceivedCount,
      lastSuperLikeDate: '',
      isDemo: true,
      isActive: true,
    };

    return (
      <ProfileSetupModal
        existingProfile={seedAsProfile}
        defaultDisplayName={activeSeed.displayName}
        isFirstTime={true}
        lockDisplayName={true}
        modalTitle={`השלמת כרטיסייה — ${activeSeed.displayName}`}
        modalSubtitle="מלא את הפרטים שלך ובחר עד 5 תגיות שמתארות אותך. השם נעול לפי בחירתך לפני הכניסה."
        submitLabel="אשר והיכנס לבית המדרש"
        onSignOut={onSignOut}
        onSave={async (input) => {
          try {
            await onClaimCard(initialRosterUid, activeSeed, input);
          } catch (err) {
            if (err instanceof Error && err.message === 'CARD_ALREADY_CLAIMED') {
              setClaimFailedAlreadyTaken(true);
              return;
            }
            throw err;
          }
        }}
      />
    );
  }

  // No post-login name picker / Claim Name switching: guide user back to sign-in screen
  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E7E5E0] p-6 shadow-2xl space-y-4 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 text-[#BE123C] flex items-center justify-center border border-rose-200">
          <Lock className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-bold text-[#1C1917]">
            {isAlreadyClaimed ? 'הכרטיסייה כבר משויכת' : 'החשבון עדיין לא משויך לכרטיסייה'}
          </h2>
          <p className="text-sm text-[#57534E] leading-relaxed">
            {isAlreadyClaimed
              ? 'הכרטיסייה שנבחרה כבר שויכה לחשבון Google אחר. חזור למסך הכניסה כדי לבחור את שמך או להתחבר עם החשבון המשויך.'
              : 'לא ניתן להחליף או לבחור שם לאחר ההתחברות עם האימייל. חזור למסך הכניסה, בחר את שמך מרשימת הישיבה והתחבר שוב עם Google.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#1E3A8A] text-white text-sm font-semibold hover:bg-[#172554] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>חזור למסך הכניסה</span>
        </button>
      </div>
    </div>
  );
};
