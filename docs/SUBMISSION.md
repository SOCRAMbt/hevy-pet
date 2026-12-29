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
Connect Hevy and your recent workouts come back as a familiar feed, except a very confident baby gorilla posted them.
He comments on each one with facts from your log, likes his own posts and argues with your replies. A pinned roast
prints its receipt. Export any stolen post as a 4:5 or 9:16 image and share it yourself. English and Spanish.

## How to test
1. Open the live link and press "Connect Hevy"; approve the read-only access. Without an account, "Try the demo".
2. Scroll the feed, tap a reply chip and read his comeback.
3. Press "Share" on a post and download the PNG.
4. Disconnect removes your session; "Privacy" says exactly what is read.

The server may take about a minute to wake up on the first visit.

## Permissions, data and privacy
- Scopes: read-workout, read-exercise. No write scope.
- Workouts and tokens stay in server memory only; disconnect deletes them. Policy: /privacy.html
- No AI receives Hevy data at run time. No analytics, no cross-user statistics, no training.
- Sharing (declare for Developer Terms section 5): a user can export an image of one post (title, duration, volume, sets,
  up to three exercises and the comment) or one roast from their own log and share it themselves. Nothing is published by the app.
- Built with AI-assisted tools (allowed by the rules). Mascot art generated with Canva.
