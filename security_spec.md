# Security Specification — Titanes del Abismo (Firestore)

## 1. Data Invariants
1. **Private PII Isolation**: `/users/{userId}/private/profile` stores `email` and `photoURL`. Only the verified owner (`request.auth.uid == userId`) or verified admin can read/write it.
2. **Public Card Safety**: `/users/{userId}/public/card` never stores email or private tokens; only public callsign, baseLevel, totalKills, and allianceTag.
3. **Role Immutability**: A user profile `role` is fixed to `'player'` on create and cannot be escalated to `'admin'` by client writes.
4. **Base Ownership**: `/users/{userId}/base/layout` accepts at most 60 placed structures and can only be written by the owner with `uid == request.auth.uid` and `updatedAt == request.time`.
5. **Cloud Save Integrity**: `/users/{userId}/saves/main` requires owner UID match, non-negative integer resource counters, and server timestamp.
6. **Live Chat Integrity**: `/chat_messages/{messageId}` requires authenticated, email-verified senders, `uid == request.auth.uid`, channel in `['global', 'alliance', 'titan']`, `text` length `1..280`, `createdAt == request.time`, and immutable messages (no client updates). `list` queries enforce `resource.data.channel in ['global', 'alliance', 'titan']`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. Shadow field injection on `/users/{uid}/private/profile` (`{ isAdmin: true }`).
2. Email spoofing with `email_verified: false` attempting admin or write access.
3. Cross-user PII read: User B reading `/users/userA/private/profile`.
4. Privilege escalation: User setting `role: 'admin'` during profile creation.
5. Path poisoning: ID exceeding 128 chars or containing spaces/slashes on `/chat_messages/bad id!`.
6. Unauthenticated read or write on `/chat_messages`.
7. Sender impersonation: User A creating a chat message with `uid: 'userB'`.
8. Invalid chat channel (`channel: 'private_secret'`).
9. Oversized chat payload (`text` > 280 chars).
10. Client-forged timestamp (`createdAt: '2020-01-01T00:00:00Z'`).
11. Unbounded base layout array (> 60 items) on `/users/{uid}/base/layout`.
12. Cross-user base overwrite: User B writing to `/users/userA/base/layout`.
