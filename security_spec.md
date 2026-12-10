# Vastav AI Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every unmatched Firestore path denies read and write.
2. **PII Isolation & Non-Destructive Accounts (`users/{userId}`)**: User profile documents contain PII (`email`) and persisted workspace preferences (`circuitMotion`, `cursorReticle`). Only the authenticated owner (`request.auth.uid == userId`) can `get`, `create`, or perform action-scoped `update`s; `list` and `delete` are strictly denied.
3. **Master Gate Long-Term Vault (`users/{userId}/scans/{scanId}`)**: Scans stored under a user's private subcollection require an existing parent profile document (`exists(/databases/$(database)/documents/users/$(userId))`) for single-document reads/writes/deletes, strictly enforce `userId == request.auth.uid`, and forbid `update` so forensic verdicts remain tamper-proof forever.
4. **Legacy Top-Level Collection Protection (`scans/{scanId}`)**: Retained with identical owner-only, verified-write, immutable-verdict rules so existing records remain protected during transparent migration.
5. **Verified Identity & Temporal Integrity**: All write operations require `request.auth.token.email_verified == true`. All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string and list enforces explicit bounds matching `firebase-blueprint.json`, `createdAt` and `lastLoginAt` are validated against `request.time`, and strict key allowlists block ghost fields.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Scan Read**: `get /users/u1/scans/scan_1` with `auth: null`.
2. **Cross-User PII Read**: `get /users/victim_uid` signed in as `attacker_uid`.
3. **Users Collection Scraping**: `list /users` signed in as `attacker_uid`.
4. **Cross-User Subcollection List**: `list /users/victim_uid/scans` signed in as `attacker_uid`.
5. **Orphaned Subcollection Write (Master Gate)**: `create /users/attacker_uid/scans/scan_1` when `/users/attacker_uid` does not exist.
6. **Identity Spoofing on Scan Create**: `create /users/attacker_uid/scans/scan_99` with `userId: "victim_uid"`.
7. **Shadow / Ghost Field Injection**: `create /users/attacker_uid` with extra field `isAdmin: true`.
8. **Unverified Email Write**: `create /users/attacker_uid/scans/scan_100` where `auth.token.email_verified == false`.
9. **Client-Spoofed Timestamp**: `create /users/attacker_uid/scans/scan_101` with client timestamp instead of `request.time`.
10. **ID Poisoning**: `create /users/attacker_uid/scans/bad$id..chars` violating `^[a-zA-Z0-9_\-]+$`.
11. **Oversized Payload / Unbounded Array**: `create /users/attacker_uid/scans/scan_102` with 30 findings (`> 25`) or 4,000-char `simpleExplanation` (`> 2000`).
12. **Immutable Field / Verdict Tampering**: `update /users/attacker_uid` modifying `uid`/`email`/`createdAt`, `delete /users/attacker_uid`, or `update /users/attacker_uid/scans/scan_1` altering a recorded verdict.
