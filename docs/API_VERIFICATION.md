# Hevy API verification
Date 2026-12-28. "Docs" = read on developers.hevy.com or its openapi.json (local snapshot, not published).
The table records documentation checks. On 2026-12-28 the flow was also run against one real account: authorize with the
above parameters, denial, code exchange and workout/template reads worked. The consent screen also grants username and
profile photo. Refresh rotation was not exercised against the real service.

| Claim | Official source | Method | Result | Evidence |
|---|---|---|---|---|
| Authorize URL https://hevy.com/oauth/authorize with client_id, redirect_uri, state | /authentication | read in browser | documented | no scope or PKCE parameter shown |
| Denial returns error=access_denied; code single use, 10 min | /authentication | read | documented | |
| Token endpoint POST https://hevy.com/api/token; expires_in 3600 | /authentication | read | documented | response includes user_id, username, profile_pic |
| Refresh token single use | /authentication | read | documented | "Each refresh token works once" |
| Scopes read-workout, read-exercise | /authentication | read | documented | chosen at app creation |
| Workouts paginated, pageSize max 10 | openapi.json | fetched | in schema | page, page_count, workouts[] |
| Workout ordering | openapi.json | fetched | NOT documented | code must not assume it |
| Exercise templates pageSize max 100 | openapi.json | fetched | in schema | |
| primary/secondary muscle groups, is_custom | openapi.json | fetched | in schema | ExerciseTemplate |
| Set types normal, warmup, dropset, failure | openapi.json | fetched | in description, not an enum | unknown values counted apart |
| reps, weight_kg, duration_seconds, distance_meters, rpe nullable | openapi.json | fetched | in schema | |
| start_time, end_time ISO 8601 | openapi.json | fetched | in schema | |
| Rate limit 1000 requests / 5 min / IP; 429 empty, no Retry-After | /rate-limits | read | documented | all users share the server IP |
| OAuth works for up to 10 accounts before review | / | read | documented | not approved for unlimited users |
| Creating an app needs Hevy Pro; approval needed before offering it to others | /terms §4 | read | documented | |
| No training AI on Hevy data; delete on disconnect; no Hevy logo in app logo; users 16+ | /terms §6, §9, §11, §7 | read | documented | |
| Sharing a score/workouts with others needs approval | /terms §5 | read | documented | declare the share card in the review |
| Error response body shapes, custom-exercise classification quality, partial responses | — | — | NOT VERIFIED | handled defensively |
| Token revocation endpoint | /authentication, /terms §7 | read | none documented | users revoke in Hevy "Apps and AI plugins" |
