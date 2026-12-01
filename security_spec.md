# Los Solis VI — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Only PII Isolation (`/users/{userId}`)**:
   - Every `PlayerProfile` document contains PII (`email`, `displayName`, `photoUrl`).
   - Blanket `isSignedIn()` reads and `list` queries on `/users` are strictly forbidden (`allow list: if false`).
   - Only the authenticated owner (`request.auth.uid == userId`) can `get`, `create`, `update`, or `delete` their own `/users/{userId}` document.
2. **Verified Identity & Immutability**:
   - All writes require `request.auth != null && request.auth.token.email_verified == true`.
   - `uid`, `email`, and `createdAt` are immutable after document creation.
   - `createdAt` (on create) and `updatedAt` (on create/update) must equal server `request.time`.
3. **Volumetric & Regex Guardrails**:
   - Path variable `{userId}` must satisfy `^[a-zA-Z0-9_-]+$` and `<= 128` chars.
   - `callsign` must be 2–24 chars matching `^[a-zA-Z0-9_- ]+$`.
   - `preferredProtagonist` must be `'jason'` or `'lucia'`.
   - Numeric career stats (`totalCashEarned`, `highestCash`, `missionsCompleted`, `peakWantedStars`, `totalPlaySeconds`) are bounded to non-negative safe ranges.
   - Ghost / shadow fields (e.g. `isAdmin`, `role`) are rejected by strict `keys().hasAll(...)` / `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Unauthenticated Create/Read**: Request with `request.auth == null` targeting `/users/user_abc`. -> `PERMISSION_DENIED`
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting `create` or `update`. -> `PERMISSION_DENIED`
3. **Cross-Tenant Impersonation (Path Spoof)**: User `uidA` writing to `/users/uidB`. -> `PERMISSION_DENIED`
4. **Payload UID Spoof**: User `uidA` writing to `/users/uidA` with `uid: "uidB"` in document body. -> `PERMISSION_DENIED`
5. **Email Spoofing**: User `uidA` setting `email` different from `request.auth.token.email` or mutating `email` on update. -> `PERMISSION_DENIED`
6. **Privilege Escalation / Ghost Field ("Shadow Update")**: Payload injecting `isAdmin: true` or `role: "admin"` alongside valid fields. -> `PERMISSION_DENIED`
7. **ID Poisoning**: Document ID containing path traversal or oversized junk string (`> 128` chars or `$`/spaces). -> `PERMISSION_DENIED`
8. **Blanket Collection Listing / PII Scraping**: Authenticated user running `list` on `/users`. -> `PERMISSION_DENIED`
9. **Cross-Tenant PII Read (`get`)**: Authenticated user `uidA` reading `/users/uidB`. -> `PERMISSION_DENIED`
10. **Immutable Field Tampering (`createdAt` / `uid`)**: Updating `createdAt` to an older timestamp or mutating `uid`. -> `PERMISSION_DENIED`
11. **Client Timestamp Forgery**: Creating or updating with a client-supplied `updatedAt` != `request.time`. -> `PERMISSION_DENIED`
12. **Value / Resource Exhaustion Poisoning**: Setting `callsign` > 24 chars or regex-violating HTML/script chars, `preferredProtagonist: "hacker"`, `peakWantedStars: 99`, or `displayName` > 60 chars. -> `PERMISSION_DENIED`

## 3. Smartphone Companion Link (`/users/{userId}/phoneLink/device`)
- **Master Gate**: Parent `/users/{userId}` document must exist (`exists(...)`), `{userId}` must match `request.auth.uid`, and `{linkId}` must strictly equal `'device'`.
- **No Collection Listing**: `allow list: if false` prevents subcollection enumeration.
- **Strict Blueprint**: `deviceOs` (`galaxy|ios|pixel|custom`), `wallpaperId`, `accentColor` (`^#[0-9a-fA-F]{6}$`), `batteryPct` (`0..100`), bounded `personalContactsJson` (`<= 2048`), bounded `pinnedAppsJson` (`<= 512`), allowlisted `remoteCommand`, and server-enforced `request.time` on `lastPairedAt` and `updatedAt`.

