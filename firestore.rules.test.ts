/**
 * Firestore Security Rules TDD Specification (Dirty Dozen Verification Suite)
 * Run against Firebase Rules Unit Testing / Emulator when available.
 */
export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unverified Admin Email Spoof',
    collectionPath: 'students/student_b',
    operation: 'update',
    auth: { uid: 'attacker', email: 'avinoamhurwitz@gmail.com', email_verified: false },
    payload: { isAdminAce: true, aceTitle: 'אס מזויף' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Self-Assigned Ace on Registration',
    collectionPath: 'students/student_a',
    operation: 'create',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    payload: { uid: 'student_a', isAdminAce: true, aceVoteCount: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Student Update',
    collectionPath: 'students/student_a',
    operation: 'update',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    payload: { bio: 'שלום', role: 'superadmin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Counter Farming Without Atomic Vote Batch',
    collectionPath: 'students/student_b',
    operation: 'update',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    payload: { aceVoteCount: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Self Ace Vote Exploit',
    collectionPath: 'aceVotes/student_a_student_a',
    operation: 'create',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    payload: { voterUid: 'student_a', targetUid: 'student_a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Identity Spoofing on Swipe Creation',
    collectionPath: 'swipes/victim_target',
    operation: 'create',
    auth: { uid: 'attacker', email: 'att@example.com', email_verified: true },
    payload: { fromUid: 'victim', toUid: 'target', direction: 'like' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Document ID Poisoning',
    collectionPath: 'students/' + 'x'.repeat(200),
    operation: 'create',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    payload: { uid: 'student_a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Notification Terminal State Replay',
    collectionPath: 'notifications/notif_1',
    operation: 'update',
    auth: { uid: 'student_b', email: 'b@example.com', email_verified: true },
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unauthorized Chat Message Injection',
    collectionPath: 'matches/student_a_student_b/messages/msg_1',
    operation: 'create',
    auth: { uid: 'outsider', email: 'out@example.com', email_verified: true },
    payload: { matchId: 'student_a_student_b', senderUid: 'outsider', text: 'היי' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-Forged Timestamp',
    collectionPath: 'swipes/student_a_student_b',
    operation: 'create',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    payload: { fromUid: 'student_a', toUid: 'student_b', direction: 'like', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized Bio Value Poisoning',
    collectionPath: 'students/student_a',
    operation: 'update',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    payload: { bio: 'א'.repeat(5000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-User Notification Scraping',
    collectionPath: 'notifications',
    operation: 'list',
    auth: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
