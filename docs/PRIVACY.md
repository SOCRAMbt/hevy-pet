# Privacy (engineering summary; the user-facing text is public/privacy.html)
- Read: workouts and exercise list (scopes read-workout, read-exercise), username. Read-only.
  The feed shows the user their own workout titles, exercise names, dates, durations, volumes, sets and best weights in their browser.
  Exercise pictures load in the browser straight from Hevy's image host. Workout descriptions, routine and media are only checked for presence; nothing written in them is shown.
  Hevy's consent screen also lists the profile photo; the app does not use it.
- Why: to compute the facts behind the jokes for the person who connected.
- Stored: in server memory only. Workout cache 5 minutes; session and tokens 2 h idle, 24 h maximum.
  Rate limiting keeps IP addresses in memory until old entries are cleared (at 10,000) or the server restarts. The browser's localStorage keeps language, kg/lb, seen joke ids, whether the intro played, and the newest workout's id and start time (erased on Disconnect).
- Not stored: nothing on disk; no database.
- Not done: no selling, sharing, cross-user statistics or AI training. Posters leave the device only when
  the user shares them.
- Delete: Disconnect. Revoke at Hevy: settings, "Apps and AI plugins".
- Users must be 16+ (Hevy terms §7).
