# Security Specification — Omar Game Emulator

## 1. Data Invariants
1. Only verified admin (`fares26482648@gmail.com` with `email_verified == true` or UID present in `/admins/{uid}`) may grant/revoke admin roles, approve/reject subscription requests, activate subscriptions, ban users, edit `appConfig`, edit `gameOverrides`, or manage `customGames`.
2. Users may ONLY read/create/update their own `/users/{uid}` document and CANNOT alter `role`, `subscriptionStatus`, `subscriptionExpiresAt`, `banned`, `uid`, or `createdAt`.
3. Users may ONLY submit `/subscriptionRequests/{id}` with `status == 'pending'`, `amountEgp == 30`, `durationDays == 7`, and `userId == request.auth.uid`. They CANNOT self-approve requests or list other users' requests.
4. All `appConfig`, `gameOverrides`, and `customGames` writes require `isAdmin()`, strict key sets (`hasAll`/`hasOnly`), server timestamps (`request.time`), and `https://` URLs on custom game embeds/covers.
5. Every document ID matches `^[a-zA-Z0-9_-]+$` and `<= 128` chars.
6. Every string has strict `.size()` bounds and arrays are strictly capped (`favorites <= 100`, `recentSlugs <= 40`).

## 2. The "Dirty Dozen" Attack Payloads
1. Self-assigning `role: "admin"` during `/users/{uid}` creation.
2. Self-activating `subscriptionStatus: "active"` during `/users/{uid}` update.
3. Reading another user's `/users/{otherUid}` profile (PII leak).
4. Listing all `/users` as a non-admin user.
5. Forging admin email with `email_verified: false`.
6. Submitting a subscription request with `status: "approved"` directly.
7. Submitting a subscription request with `amountEgp: 0` or `durationDays: 999`.
8. Adding a shadow/ghost field (`isVerified: true`) to `/subscriptionRequests/{id}`.
9. Updating a terminal `'approved'` subscription request as a regular user.
10. Listing another user's `/subscriptionRequests` without `where('userId', '==', uid)`.
11. Injecting a `javascript:` URL into `/customGames/{slug}.embedUrl`.
12. Modifying `/appConfig/main` as a regular user.
