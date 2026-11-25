import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { CURATED_AVATARS, DEMO_STUDENTS, DEMO_STUDENT_UIDS } from '../constants/yeshivaData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  clampText,
  getTodayDateKey,
  makeSortedMatchId,
  type MatchRecord,
  type NotificationRecord,
  type Seder,
  type Shiur,
  type StudentProfile,
  type SwipeDirection,
  type SwipeRecord,
} from '../types';

export interface ProfileFormInput {
  displayName: string;
  shiur: Shiur;
  sedarim: Seder[];
  coffeeLevel: number;
  tefilaPunctuality: string;
  learningStyle: string;
  favoriteMasechet: string;
  bio: string;
  photoUrl: string;
  availableNow?: boolean;
}

export async function upsertMyProfile(
  uid: string,
  input: ProfileFormInput,
  existingProfile: StudentProfile | null
): Promise<void> {
  const path = `students/${uid}`;
  const cleanName = clampText(input.displayName, BLUEPRINT_LIMITS.displayNameMax);
  const cleanTefila = clampText(input.tefilaPunctuality, BLUEPRINT_LIMITS.tefilaMax);
  const cleanStyle = clampText(input.learningStyle, BLUEPRINT_LIMITS.learningStyleMax);
  const cleanMasechet = clampText(input.favoriteMasechet, BLUEPRINT_LIMITS.masechetMax);
  const cleanBio = clampText(input.bio, BLUEPRINT_LIMITS.bioMax);
  const cleanPhoto =
    input.photoUrl && input.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? input.photoUrl
      : CURATED_AVATARS[0].url;
  const cleanSedarim: Seder[] =
    input.sedarim.length > 0 ? input.sedarim.slice(0, 3) : ['בוקר'];
  const cleanCoffee = Math.max(1, Math.min(5, Math.round(input.coffeeLevel)));

  try {
    if (!existingProfile) {
      await setDoc(doc(db, 'students', uid), {
        uid,
        displayName: cleanName.length >= 2 ? cleanName : 'תלמיד אורות שאול',
        shiur: input.shiur,
        sedarim: cleanSedarim,
        coffeeLevel: cleanCoffee,
        tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
        learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
        favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
        bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
        photoUrl: cleanPhoto,
        isAdminAce: false,
        aceTitle: '',
        aceVoteCount: 0,
        likesReceivedCount: 0,
        superLikesReceivedCount: 0,
        lastSuperLikeDate: '',
        isDemo: false,
        isActive: true,
        availableNow: Boolean(input.availableNow),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'students', uid), {
        displayName: cleanName.length >= 2 ? cleanName : existingProfile.displayName,
        shiur: input.shiur,
        sedarim: cleanSedarim,
        coffeeLevel: cleanCoffee,
        tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : existingProfile.tefilaPunctuality,
        learningStyle: cleanStyle.length >= 2 ? cleanStyle : existingProfile.learningStyle,
        favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : existingProfile.favoriteMasechet,
        bio: cleanBio.length >= 4 ? cleanBio : existingProfile.bio,
        photoUrl: cleanPhoto,
        isActive: true,
        availableNow:
          typeof input.availableNow === 'boolean'
            ? input.availableNow
            : Boolean(existingProfile.availableNow),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingProfile ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function toggleMyAvailableNow(uid: string, nextValue: boolean): Promise<void> {
  const path = `students/${uid}`;
  try {
    await updateDoc(doc(db, 'students', uid), {
      availableNow: nextValue,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface SwipeResult {
  matched: boolean;
  matchId?: string;
  isSuperMatch?: boolean;
}

export async function performSwipe(
  myProfile: StudentProfile,
  targetProfile: StudentProfile,
  direction: SwipeDirection
): Promise<SwipeResult> {
  const swipeId = `${myProfile.uid}_${targetProfile.uid}`;
  const reverseSwipeId = `${targetProfile.uid}_${myProfile.uid}`;
  const todayKey = getTodayDateKey();

  try {
    // If user previously passed on this target, clear pass first so new swipe is a clean create
    const existingMySwipeSnap = await getDoc(doc(db, 'swipes', swipeId));
    if (existingMySwipeSnap.exists()) {
      const prevDir = existingMySwipeSnap.data()?.direction;
      if (prevDir === 'pass') {
        await deleteDoc(doc(db, 'swipes', swipeId));
      } else {
        return { matched: false };
      }
    }

    // Check if the other student already liked or super-liked us
    let isMutual = false;
    let otherWasSuper = false;
    if (direction !== 'pass') {
      const reverseSnap = await getDoc(doc(db, 'swipes', reverseSwipeId));
      if (reverseSnap.exists()) {
        const revDir = reverseSnap.data()?.direction;
        if (revDir === 'like' || revDir === 'superlike') {
          isMutual = true;
          otherWasSuper = revDir === 'superlike';
        }
      }
    }

    const batch = writeBatch(db);
    const swipeRef = doc(db, 'swipes', swipeId);
    batch.set(swipeRef, {
      fromUid: myProfile.uid,
      toUid: targetProfile.uid,
      direction,
      createdAt: serverTimestamp(),
    });

    if (direction === 'like') {
      batch.update(doc(db, 'students', targetProfile.uid), {
        likesReceivedCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else if (direction === 'superlike') {
      batch.update(doc(db, 'students', targetProfile.uid), {
        likesReceivedCount: increment(1),
        superLikesReceivedCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'students', myProfile.uid), {
        lastSuperLikeDate: todayKey,
        updatedAt: serverTimestamp(),
      });
    }

    let createdMatchId: string | undefined;
    const isSuperMatch = direction === 'superlike' || otherWasSuper;

    if (direction !== 'pass') {
      if (isMutual) {
        const [matchId, userA, userB] = makeSortedMatchId(myProfile.uid, targetProfile.uid);
        createdMatchId = matchId;
        const matchSnap = await getDoc(doc(db, 'matches', matchId));
        if (!matchSnap.exists()) {
          batch.set(doc(db, 'matches', matchId), {
            userA,
            userB,
            participants: [userA, userB],
            isSuperMatch,
            lastMessageText: isSuperMatch
              ? 'הזמנה לסדר בוקר אושרה! קובעים שעה ומסכת?'
              : 'יש חברותא! שלחו הודעה ראשונה וקבעו סדר.',
            lastMessageAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Notify the other student of the match
        const matchNotifRef = doc(collection(db, 'notifications'));
        batch.set(matchNotifRef, {
          toUid: targetProfile.uid,
          fromUid: myProfile.uid,
          fromName: clampText(myProfile.displayName, 60),
          fromShiur: myProfile.shiur,
          fromPhotoUrl: myProfile.photoUrl,
          type: 'match',
          status: 'pending',
          matchId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        // Send real-time incoming like / superlike notification to target student
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          toUid: targetProfile.uid,
          fromUid: myProfile.uid,
          fromName: clampText(myProfile.displayName, 60),
          fromShiur: myProfile.shiur,
          fromPhotoUrl: myProfile.photoUrl,
          type: direction === 'superlike' ? 'incoming_superlike' : 'incoming_like',
          status: 'pending',
          matchId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();

    return {
      matched: isMutual,
      matchId: createdMatchId,
      isSuperMatch,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `swipes/${swipeId}`);
  }
}

export async function respondToNotification(
  myProfile: StudentProfile,
  notif: NotificationRecord,
  accept: boolean
): Promise<SwipeResult> {
  const swipeId = `${myProfile.uid}_${notif.fromUid}`;
  const notifRef = doc(db, 'notifications', notif.id);

  try {
    if (notif.type === 'match') {
      await updateDoc(notifRef, {
        status: 'read',
        matchId: notif.matchId || '',
        updatedAt: serverTimestamp(),
      });
      return { matched: false, matchId: notif.matchId };
    }

    // Clear any previous 'pass' swipe so the new swipe create succeeds cleanly
    const existingSwipeSnap = await getDoc(doc(db, 'swipes', swipeId));
    let swipeAlreadyExists = false;
    if (existingSwipeSnap.exists()) {
      if (existingSwipeSnap.data()?.direction === 'pass' && accept) {
        await deleteDoc(doc(db, 'swipes', swipeId));
      } else {
        swipeAlreadyExists = true;
      }
    }

    const batch = writeBatch(db);

    if (!accept) {
      if (!swipeAlreadyExists) {
        batch.set(doc(db, 'swipes', swipeId), {
          fromUid: myProfile.uid,
          toUid: notif.fromUid,
          direction: 'pass',
          createdAt: serverTimestamp(),
        });
      }
      batch.update(notifRef, {
        status: 'declined',
        matchId: '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { matched: false };
    }

    // Accept incoming like / superlike -> Create swipe + match + notify sender
    const [matchId, userA, userB] = makeSortedMatchId(myProfile.uid, notif.fromUid);
    const isSuperMatch = notif.type === 'incoming_superlike';

    if (!swipeAlreadyExists) {
      batch.set(doc(db, 'swipes', swipeId), {
        fromUid: myProfile.uid,
        toUid: notif.fromUid,
        direction: 'like',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'students', notif.fromUid), {
        likesReceivedCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(notifRef, {
      status: 'accepted',
      matchId,
      updatedAt: serverTimestamp(),
    });

    const matchSnap = await getDoc(doc(db, 'matches', matchId));
    if (!matchSnap.exists()) {
      batch.set(doc(db, 'matches', matchId), {
        userA,
        userB,
        participants: [userA, userB],
        isSuperMatch,
        lastMessageText: isSuperMatch
          ? 'הזמנה לסדר בוקר אושרה! קובעים שעה ומסכת?'
          : 'יש חברותא! שלחו הודעה ראשונה וקבעו סדר.',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const replyNotifRef = doc(collection(db, 'notifications'));
    batch.set(replyNotifRef, {
      toUid: notif.fromUid,
      fromUid: myProfile.uid,
      fromName: clampText(myProfile.displayName, 60),
      fromShiur: myProfile.shiur,
      fromPhotoUrl: myProfile.photoUrl,
      type: 'match',
      status: 'pending',
      matchId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { matched: true, matchId, isSuperMatch };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notifications/${notif.id}`);
  }
}

export async function toggleAceVote(
  voterUid: string,
  targetUid: string,
  alreadyVoted: boolean
): Promise<void> {
  if (voterUid === targetUid) return;
  const voteId = `${voterUid}_${targetUid}`;

  try {
    const batch = writeBatch(db);
    const voteRef = doc(db, 'aceVotes', voteId);
    const studentRef = doc(db, 'students', targetUid);

    if (alreadyVoted) {
      batch.delete(voteRef);
      batch.update(studentRef, {
        aceVoteCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(voteRef, {
        voterUid,
        targetUid,
        createdAt: serverTimestamp(),
      });
      batch.update(studentRef, {
        aceVoteCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `aceVotes/${voteId}`);
  }
}

const BATCH_CHUNK_SIZE = 400;

export async function resetMyPasses(passSwipes: SwipeRecord[]): Promise<void> {
  if (passSwipes.length === 0) return;
  try {
    for (let i = 0; i < passSwipes.length; i += BATCH_CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const swipe of passSwipes.slice(i, i + BATCH_CHUNK_SIZE)) {
        batch.delete(doc(db, 'swipes', swipe.id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'swipes');
  }
}

export async function sendChatMessage(
  match: MatchRecord,
  myProfile: StudentProfile,
  rawText: string
): Promise<void> {
  const text = clampText(rawText, BLUEPRINT_LIMITS.messageMax);
  if (!text) return;
  const msgPath = `matches/${match.id}/messages`;

  try {
    const batch = writeBatch(db);
    const msgRef = doc(collection(db, 'matches', match.id, 'messages'));
    batch.set(msgRef, {
      matchId: match.id,
      senderUid: myProfile.uid,
      senderName: clampText(myProfile.displayName, 60),
      participants: match.participants,
      text,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'matches', match.id), {
      lastMessageText: text,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function adminUpdateAceStatus(
  targetUid: string,
  isAdminAce: boolean,
  aceTitle: string
): Promise<void> {
  const path = `students/${targetUid}`;
  try {
    await updateDoc(doc(db, 'students', targetUid), {
      isAdminAce,
      aceTitle: isAdminAce ? clampText(aceTitle, BLUEPRINT_LIMITS.aceTitleMax) : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminResetAllAces(aceStudents: StudentProfile[]): Promise<void> {
  if (aceStudents.length === 0) return;
  try {
    for (let i = 0; i < aceStudents.length; i += BATCH_CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const student of aceStudents.slice(i, i + BATCH_CHUNK_SIZE)) {
        batch.update(doc(db, 'students', student.uid), {
          isAdminAce: false,
          aceTitle: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'students');
  }
}

export async function adminSeedDemoStudents(
  existingStudents: StudentProfile[]
): Promise<{ added: number; removed: number }> {
  const existingUids = new Set(existingStudents.map((s) => s.uid));
  const legacyDemoStudents = existingStudents.filter(
    (s) => s.isDemo && !DEMO_STUDENT_UIDS.has(s.uid) && !s.uid.startsWith('custom_')
  );
  const missingSeeds = DEMO_STUDENTS.filter((seed) => !existingUids.has(seed.uid));

  if (legacyDemoStudents.length === 0 && missingSeeds.length === 0) {
    return { added: 0, removed: 0 };
  }

  try {
    type BatchOp = () => void;
    let currentBatch = writeBatch(db);
    let opCount = 0;
    const flushBatch = async () => {
      if (opCount > 0) {
        await currentBatch.commit();
        currentBatch = writeBatch(db);
        opCount = 0;
      }
    };
    const enqueue = async (apply: BatchOp) => {
      apply();
      opCount += 1;
      if (opCount >= BATCH_CHUNK_SIZE) {
        await flushBatch();
      }
    };

    for (const legacy of legacyDemoStudents) {
      await enqueue(() => {
        currentBatch.delete(doc(db, 'students', legacy.uid));
      });
    }

    for (const seed of missingSeeds) {
      await enqueue(() => {
        currentBatch.set(doc(db, 'students', seed.uid), {
          ...seed,
          lastSuperLikeDate: '',
          isDemo: true,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    await flushBatch();
    return { added: missingSeeds.length, removed: legacyDemoStudents.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function adminCreateStudentCard(
  input: ProfileFormInput & { isAdminAce?: boolean; aceTitle?: string }
): Promise<string> {
  const uid = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `students/${uid}`;
  const cleanName = clampText(input.displayName, BLUEPRINT_LIMITS.displayNameMax);
  const cleanTefila = clampText(input.tefilaPunctuality, BLUEPRINT_LIMITS.tefilaMax);
  const cleanStyle = clampText(input.learningStyle, BLUEPRINT_LIMITS.learningStyleMax);
  const cleanMasechet = clampText(input.favoriteMasechet, BLUEPRINT_LIMITS.masechetMax);
  const cleanBio = clampText(input.bio, BLUEPRINT_LIMITS.bioMax);
  const cleanPhoto =
    input.photoUrl && input.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? input.photoUrl
      : CURATED_AVATARS[0].url;
  const cleanSedarim: Seder[] =
    input.sedarim.length > 0 ? input.sedarim.slice(0, 3) : ['בוקר'];
  const cleanCoffee = Math.max(1, Math.min(5, Math.round(input.coffeeLevel)));
  const isAce = Boolean(input.isAdminAce);
  const cleanAceTitle = isAce
    ? clampText(input.aceTitle || '', BLUEPRINT_LIMITS.aceTitleMax)
    : '';

  try {
    await setDoc(doc(db, 'students', uid), {
      uid,
      displayName: cleanName.length >= 2 ? cleanName : 'תלמיד ישיבה',
      shiur: input.shiur,
      sedarim: cleanSedarim,
      coffeeLevel: cleanCoffee,
      tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
      learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
      favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
      bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
      photoUrl: cleanPhoto,
      isAdminAce: isAce,
      aceTitle: cleanAceTitle,
      aceVoteCount: 0,
      likesReceivedCount: 0,
      superLikesReceivedCount: 0,
      lastSuperLikeDate: '',
      isDemo: true,
      isActive: true,
      availableNow: Boolean(input.availableNow),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return uid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateStudentCard(
  targetUid: string,
  input: ProfileFormInput & { isAdminAce?: boolean; aceTitle?: string }
): Promise<void> {
  const path = `students/${targetUid}`;
  const cleanName = clampText(input.displayName, BLUEPRINT_LIMITS.displayNameMax);
  const cleanTefila = clampText(input.tefilaPunctuality, BLUEPRINT_LIMITS.tefilaMax);
  const cleanStyle = clampText(input.learningStyle, BLUEPRINT_LIMITS.learningStyleMax);
  const cleanMasechet = clampText(input.favoriteMasechet, BLUEPRINT_LIMITS.masechetMax);
  const cleanBio = clampText(input.bio, BLUEPRINT_LIMITS.bioMax);
  const cleanPhoto =
    input.photoUrl && input.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? input.photoUrl
      : CURATED_AVATARS[0].url;
  const cleanSedarim: Seder[] =
    input.sedarim.length > 0 ? input.sedarim.slice(0, 3) : ['בוקר'];
  const cleanCoffee = Math.max(1, Math.min(5, Math.round(input.coffeeLevel)));

  const payload: Record<string, unknown> = {
    displayName: cleanName.length >= 2 ? cleanName : 'תלמיד ישיבה',
    shiur: input.shiur,
    sedarim: cleanSedarim,
    coffeeLevel: cleanCoffee,
    tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
    learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
    favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
    bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
    photoUrl: cleanPhoto,
    updatedAt: serverTimestamp(),
  };

  if (typeof input.availableNow === 'boolean') {
    payload.availableNow = input.availableNow;
  }

  if (typeof input.isAdminAce === 'boolean') {
    payload.isAdminAce = input.isAdminAce;
    payload.aceTitle = input.isAdminAce
      ? clampText(input.aceTitle || '', BLUEPRINT_LIMITS.aceTitleMax)
      : '';
  }

  try {
    await updateDoc(doc(db, 'students', targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteStudentCard(targetUid: string): Promise<void> {
  const path = `students/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'students', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface AdminResetAdditionsResult {
  deletedSwipes: number;
  deletedAceVotes: number;
  deletedCustomCards: number;
  resetStudentsCount: number;
  deletedMatches: number;
  deletedNotifications: number;
}

export async function adminResetAllAdditions(
  students: StudentProfile[]
): Promise<AdminResetAdditionsResult> {
  try {
    const [swipesSnap, aceVotesSnap, notifsSnap, matchesSnap] = await Promise.all([
      getDocs(collection(db, 'swipes')),
      getDocs(collection(db, 'aceVotes')),
      getDocs(collection(db, 'notifications')),
      getDocs(collection(db, 'matches')),
    ]);

    const messageRefs = [];
    for (const mDoc of matchesSnap.docs) {
      const msgsSnap = await getDocs(collection(db, 'matches', mDoc.id, 'messages'));
      for (const msg of msgsSnap.docs) {
        messageRefs.push(msg.ref);
      }
    }

    let currentBatch = writeBatch(db);
    let opCount = 0;
    const flushBatch = async () => {
      if (opCount > 0) {
        await currentBatch.commit();
        currentBatch = writeBatch(db);
        opCount = 0;
      }
    };
    const enqueue = async (apply: () => void) => {
      apply();
      opCount += 1;
      if (opCount >= BATCH_CHUNK_SIZE) {
        await flushBatch();
      }
    };

    for (const msgRef of messageRefs) {
      await enqueue(() => currentBatch.delete(msgRef));
    }
    for (const mDoc of matchesSnap.docs) {
      await enqueue(() => currentBatch.delete(mDoc.ref));
    }
    for (const sDoc of swipesSnap.docs) {
      await enqueue(() => currentBatch.delete(sDoc.ref));
    }
    for (const vDoc of aceVotesSnap.docs) {
      await enqueue(() => currentBatch.delete(vDoc.ref));
    }
    for (const nDoc of notifsSnap.docs) {
      await enqueue(() => currentBatch.delete(nDoc.ref));
    }

    let deletedCustomCards = 0;
    let resetStudentsCount = 0;
    for (const student of students) {
      if (student.uid.startsWith('custom_')) {
        deletedCustomCards += 1;
        await enqueue(() => currentBatch.delete(doc(db, 'students', student.uid)));
      } else if (
        student.isAdminAce ||
        student.aceTitle ||
        (student.aceVoteCount || 0) > 0 ||
        (student.likesReceivedCount || 0) > 0 ||
        (student.superLikesReceivedCount || 0) > 0 ||
        student.lastSuperLikeDate
      ) {
        resetStudentsCount += 1;
        await enqueue(() =>
          currentBatch.update(doc(db, 'students', student.uid), {
            isAdminAce: false,
            aceTitle: '',
            aceVoteCount: 0,
            likesReceivedCount: 0,
            superLikesReceivedCount: 0,
            lastSuperLikeDate: '',
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    await flushBatch();

    return {
      deletedSwipes: swipesSnap.size,
      deletedAceVotes: aceVotesSnap.size,
      deletedCustomCards,
      resetStudentsCount,
      deletedMatches: matchesSnap.size,
      deletedNotifications: notifsSnap.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'adminResetAllAdditions');
  }
}

export async function adminClearDemoStudents(demoStudents: StudentProfile[]): Promise<void> {
  if (demoStudents.length === 0) return;
  try {
    for (let i = 0; i < demoStudents.length; i += BATCH_CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const student of demoStudents.slice(i, i + BATCH_CHUNK_SIZE)) {
        batch.delete(doc(db, 'students', student.uid));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students');
  }
}

export async function adminSimulateIncomingLike(
  myUid: string,
  senderStudent: StudentProfile,
  isSuperLike: boolean
): Promise<void> {
  const path = 'notifications';
  try {
    const notifRef = doc(collection(db, 'notifications'));
    await setDoc(notifRef, {
      toUid: myUid,
      fromUid: senderStudent.uid,
      fromName: clampText(senderStudent.displayName, 60),
      fromShiur: senderStudent.shiur,
      fromPhotoUrl: senderStudent.photoUrl,
      type: isSuperLike ? 'incoming_superlike' : 'incoming_like',
      status: 'pending',
      matchId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
