# Hevy Labs submission pack

Rules: https://www.hevyapp.com/labs/rules/ . Deadline: 16 January 2027, 23:59 PST (07:59 UTC on 17 January).
The intake form (reportedly a Typeform) has not been seen; adjust these answers to its fields.

- **Project:** HEVY PET
- **Main award category:** Funniest Idea
- **One line:** A gorilla stole your Hevy account: your real workouts, posted by him, with your name crossed out.
- **Live link:** https://hevy-pet.onrender.com
- **Repository:** https://github.com/SOCRAMbt/hevy-pet
- **Screenshots:** docs/screenshots/ (three, synthetic demo data). **Trailer:** docs/trailer/hevy-pet-trailer.mp4

## Description
Connect Hevy and a baby gorilla takes over your account in front of you. Your recent workouts come back as a familiar
feed, posted by him: exercise pictures he photobombs, records he claims, comments built from your own log, and
arguments you can start and export. A five-card Gorilla Report sums up your last 90 days for stories, his profile
charts your weeks, and after enough fighting he offers you a custody agreement. English and Spanish, kg or lb.

## How to test
1. Open the live link and press "Connect Hevy"; approve the read-only access. Without an account, "Try the demo".
2. Watch (or skip) the takeover, then tap a reply under a post and "Share the argument".
3. Open "Report" and save a card; open "His profile".
4. Reply five times to get the custody agreement.
5. Disconnect removes your session; "Privacy" says exactly what is read.

The server may take about a minute to wake up on the first visit.

## Permissions, data and privacy
- Scopes: read-workout, read-exercise. No write scope.
- Workouts and tokens stay in server memory only; disconnect deletes them. Policy: /privacy.html
- No AI receives Hevy data at run time. No analytics, no cross-user statistics, no training.
- Sharing (declare for Developer Terms section 5): a user can export images they choose to share: one post (title,
  duration, volume, sets, up to three exercises, the comment), an exchange with the gorilla, a report card (totals and
  top exercise for 90 days), the custody agreement (counts and volume) or one roast. Nothing is posted by the app.
- Built with AI-assisted tools (allowed by the rules). Mascot art generated with Canva.
