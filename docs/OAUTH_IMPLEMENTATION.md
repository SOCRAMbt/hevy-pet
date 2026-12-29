# OAuth implementation
Code: `src/server/oauth.js`, `sessions.js`, `hevy.js`. Facts and sources: API_VERIFICATION.md.

1. `GET /oauth/start`: random `state`, bound to the session cookie, 10 minute expiry, single use.
2. Redirect to Hevy with `client_id`, the exact `${APP_ORIGIN}/oauth/callback`, `state`.
3. Callback checks and consumes `state`, exchanges the code server side, rotates the session id.
4. Access token is sent as Bearer for GET calls only.
5. Refresh: one in-flight refresh per session; the new refresh token is stored before use. Only a 400/401 from
   the token endpoint drops the connection; temporary failures keep the tokens.
6. Disconnect drops tokens and cache and aborts in-flight work. Hevy documents no revocation endpoint.

No scope parameter and no PKCE appear in Hevy's documentation; scopes are set on the app.
Automated tests run against `test/mock-hevy.js`. Consent, denial, code exchange and reads were also run by hand against
one real account (2026-12-28). Refresh rotation has not been exercised against the real service.
