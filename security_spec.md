# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path under `/databases/{database}/documents` is strictly denied.
2. **Verified Identity**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Authority**: Admin privileges are derived strictly from the trusted server-bootstrapped email (`mg.catuiran@gmail.com` with `email_verified == true`) or existence of `/admins/$(request.auth.uid)`. Client claims are never trusted.
4. **PII Isolation**: Homeowner records (`/homeowners`), payments (`/payments`), and service tickets (`/tickets`) contain PII or financial balances and can only be read/listed by Admins or the owning resident (`resource.data.ownerUid == request.auth.uid`).
5. **Financial Integrity**: Residents cannot record `Manual Payment` or `Cash / Check` payments, cannot alter `Refunded` transactions, and cannot delete any `/payments` record.
6. **Secret Exclusion**: SMTP passwords are NEVER stored in `/smtpConfig`. `/admins`, `/roles`, `/adminUsers`, `/workforce`, and `/smtpConfig` are strictly Admin-only.
7. **Strict Key & Size Bounds**: Every write validates required/allowed keys (`hasAll` + `hasOnly`), string `.size()` limits, and path ID regex `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read of `/homeowners/ho-001`.
2. Authenticated non-admin resident reading another homeowner `/homeowners/ho-003`.
3. Unverified email (`email_verified: false`) user claiming admin email `mg.catuiran@gmail.com` to write `/tenant/default`.
4. Non-admin resident creating a payment with `method: "Manual Payment"`.
5. Non-admin resident creating a payment with `ownerUid` set to another user's UID.
6. Non-admin resident updating their own `monthlyDuesBalance` to `0` on `/homeowners/{id}`.
7. Non-admin resident injecting a shadow field (`isAdmin: true` or `ghostField: 1`) into `/tickets/{id}`.
8. Any user attempting `delete` on `/payments/{paymentId}`.
9. Non-admin resident updating a `Closed` ticket on `/tickets/{id}`.
10. Non-admin user reading `/workforce/emp-001` or `/adminUsers/adm-001` or `/smtpConfig/default`.
11. Any write with oversized document ID (>128 chars) or invalid characters (`foo/bar` or `..`).
12. Any write with oversized string field (e.g., `title` > 180 chars on `/announcements`).
