# StrikeBusters Cricket Hub

A responsive full-stack cricket club web + Android/iOS Capacitor application with real-time WebSocket sync for:
- **Money Splits & UPI Settlements (₹)**: Equal & custom expense splits, exact paise math, simplified "who owes whom" transfers, `upi://pay` links, and settlement history.
- **Cricket Stats, Discipline & Scorecards**: Career leaderboards, batsman lucky chances (`batting_chances` + notes for catch drops / stump misses), wides, no-balls, misfields, catch drops, and stumping misses.
- **Interactive Pitch & Field Settings**: Captain-only interactive field placement with drag-and-drop, 30-yard ring checker, phone-sized 22-yard real-time pitch length detector, and live side-angle wicket bounce trajectory.
- **Match Planning, Playing XI & Polls**: Availability RSVPs (`IN` / `MAYBE` / `OUT`), batting order / Playing XI editor, kit/gear checklist, live polls, and club playbook notes.
- **Live Discussions**: Real-time channels (`#general`, `#match-day`, `#strategy`, `#money-talk`).

## Free (\$0/month) 24/7 Cloud Deployment: Neon Postgres + Render Free

1. **Create Free Database on Neon (no credit card):**
   - Sign up free at https://neon.tech → Create a project → Copy your **`DATABASE_URL`** connection string (PostgreSQL).
2. **Deploy Free Web Service on Render (no credit card):**
   - Sign in at https://dashboard.render.com with GitHub → **New** → **Blueprint** → select **`nnsv1998/StrikeBusters`**.
   - Paste your Neon **`DATABASE_URL`** when prompted and click **Apply**.
   - Render builds and hosts your permanent URL (e.g. `https://strikebusters-cricket-app.onrender.com`) with all data safely stored in Neon Postgres!
3. **Update Your Android APK Once:**
   - Open GitHub Actions → **Build Mobile Apps (Android APK & iOS)** → **Run workflow** → paste your permanent Render URL into `api_url`.

## Local Development

```bash
npm install
npm run build
npm start
```

Demo credentials (pre-seeded):
- Invite Code: `STRIKE-2026`
- Captain: `arjun@strikebusters.in` / `strike123`
- Player: `vikram@strikebusters.in` / `strike123`
