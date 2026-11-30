# ADR-0002: Cookie sessions with CSRF, not JWT

Status: Accepted. Date: 2026-11-30. Owner: ORACLE. Reviewer: AEGIS.

## Context

All v1 clients are first-party browser applications served from the same origin family as the API: the customer portal, the operations console and the technician PWA. There are no third-party API consumers and no mobile native client yet. The product needs immediate revocation (suspend a user, revoke a stolen laptop), server-side session listing and an audit trail of sign-ins.

The risks that matter are session theft through XSS, cross-site request forgery, and credential stuffing.

## Decision

Use server-side sessions stored in MySQL and delivered as an opaque cookie.

- Login verifies the password with scrypt (N=16384, r=8, p=1, 16-byte salt, 64-byte key, timing-safe compare).
- The API generates a 32-byte random token, stores only its SHA-256 hash in `sessions.token_hash`, and sets `aftercare_session` with `httpOnly`, `SameSite=Lax`, `Secure` in production and a 7-day sliding expiry.
- Every non-GET request must send `x-csrf-token` matching the readable `aftercare_csrf` cookie (double submit), with an `Origin` check when the header is present. Login, register, forgot-password and reset-password are exempt.
- Logout, password change, password reset, user suspension and organization suspension set `revoked_at` and clear the cookie.
- The session guard loads user, roles and permissions on every request; nothing authoritative is trusted from the cookie beyond the opaque token.
- Login accepts an optional `organizationSlug` because email is unique per organization, not globally. When an email exists in several organizations, the API asks for the workspace instead of guessing.

## Consequences

Positive:

- Revocation is immediate and visible; an admin can list and revoke sessions.
- No access token sits in JavaScript-accessible storage, so XSS cannot exfiltrate the session cookie.
- CSRF is blocked by a value the attacker cannot read cross-origin.
- The audit log can record login success and failure with IP and user agent.
- The same model works for SSR and browser requests because the cookie travels automatically.

Negative and limits:

- Every authenticated request costs one indexed session lookup. Mitigation: the lookup joins user and roles in one query; `last_seen_at` is written at most every 5 minutes.
- Cookie auth requires CSRF handling on every write. That is centralized in one guard.
- Cross-site embedding and third-party API clients are not supported. A future public API needs a separate token mechanism.
- A compromised database exposes session hashes, not tokens. A stolen cookie is still a valid session until revoked or expired; HTTPS and `httpOnly` are mandatory.

## Alternatives considered

- **JWT access token in memory plus refresh token in a cookie.** Rejected: revocation needs a denylist anyway, and the access token adds complexity without removing the session store.
- **JWT in localStorage.** Rejected: XSS reads it directly, and logout cannot revoke it.
- **OAuth2/OIDC with an external identity provider.** Rejected for v1: adds a dependency and a migration for enterprise SSO that is not yet a requirement. The session model can sit behind OIDC later.
- **Basic auth.** Rejected: no session control, no CSRF model, poor UX.

## References

- `docs/ARCHITECTURE.md` section 5.
- `packages/shared/src/identity.ts`.
- OWASP Session Management and CSRF Prevention cheat sheets.
