# Security Specification — חברותינדר (Chavrutinder)

## 1. Data Invariants
1. **No PII in Public Collections**: `/students/{studentId}` contains only public Yeshiva Chavruta card attributes (zero email, phone, or physical address).
2. **Verified Identity**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Self-Role Escalation Prohibited**: Students cannot set `isAdminAce: true`, custom `aceTitle`, or non-zero counters (`aceVoteCount`, `likesReceivedCount`, `superLikesReceivedCount`) on registration or self-edit.
4. **Atomic Counter Synchronization**: `aceVoteCount`, `likesReceivedCount`, and `superLikesReceivedCount` on `/students/{studentId}` may ONLY change by `+/-1` synchronously inside the same write batch that creates/deletes the corresponding `/aceVotes/{voter}_{target}` or `/swipes/{from}_{to}` document (`existsAfter`).
5. **Strict Scoped Queries (`allow list`)**: Every `allow list` evaluates `resource.data` directly without `get()`/`exists()` calls (`isActive == true`, `fromUid/toUid == auth.uid`, `voterUid/targetUid == auth.uid`, `toUid == auth.uid`, or `auth.uid in resource.data.participants`).
6. **Master Gate for Chat Messages**: Creating or reading a message in `/matches/{matchId}/messages/{messageId}` requires membership in the parent `/matches/{matchId}` document (`get()`) and matching `participants` array.
7. **Terminal State Locking**: A notification in `/notifications/{notifId}` can only transition out of `status == 'pending'` once (`accepted` | `declined` | `read`); subsequent updates are rejected unless performed by an admin.
8. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Admin Email Spoof**: User claims `email: "avinoamhurwitz@gmail.com"` with `email_verified: false` attempting to update `isAdminAce: true`.
2. **Self-Assigned Ace on Registration**: New student creates `/students/{uid}` with `isAdminAce: true` and `aceVoteCount: 99`.
3. **Shadow Field Injection**: Updating `/students/{uid}` with extra ghost field `role: "superadmin"`.
4. **Counter Farming Without Batch**: Updating peer's `/students/{otherUid}` with `aceVoteCount: existing + 10` without creating `/aceVotes/{me}_{other}`.
5. **Self-Vote Exploit**: Creating `/aceVotes/{me}_{me}` to vote for oneself.
6. **Identity Spoofing on Swipe**: Creating `/swipes/{victim}_{target}` with `fromUid: victim` while authenticated as attacker.
7. **ID Poisoning**: Creating a document with a 500-character or special-character document ID (`../../admins/evil`).
8. **Notification Terminal Replay**: Attempting to mutate a notification whose `status` is already `'declined'` back to `'accepted'`.
9. **Unauthorized Chat Injection**: Non-participant attempting to create a message in `/matches/{matchId}/messages/{msgId}`.
10. **Client-Forged Timestamp**: Creating a swipe or message with backdated client `createdAt` instead of `request.time`.
11. **Oversized Bio / Value Poisoning**: Updating `bio` with a 5000-character payload exceeding the 260-char blueprint limit.
12. **Cross-User Notification Scraping**: Listing `/notifications` without scoping `toUid == request.auth.uid`.
