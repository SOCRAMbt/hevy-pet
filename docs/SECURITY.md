# Security
- Secrets only in server environment variables; `.env` is git-ignored.
- Cookie: HttpOnly, SameSite=Lax, Secure when APP_ORIGIN is https. Session id rotates on connect.
- POSTs need the CSRF token and an exact Origin match. OAuth state is single use and session bound.
- Strict CSP (`default-src 'self'`), nosniff and related headers; user text rendered with textContent/canvas.
- Per-IP rate limit; upstream request budget; redacted logging; upstream redirects refused.
- Upstream URLs can be overridden only outside production (for the test mock).
- Key mode: loopback only, non-production.
- Tokens and workouts live in memory only, so there is nothing at rest to encrypt.

Known limits: single instance; no revocation at Hevy; rate limit needs TRUST_PROXY behind a proxy.
Report a suspected credential exposure by rotating the Hevy client secret and notifying Hevy without undue delay (Developer Terms §10) at pavel@hevyapp.com
(address from §15): known facts, scope, containment and a contact.
