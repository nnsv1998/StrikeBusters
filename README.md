# StrikeBusters Cricket Hub

A responsive full-stack cricket club web application connecting players over the internet with real-time WebSocket sync for:
- **Money Splits & UPI Settlements (₹)**: Equal & custom expense splits, exact paise math, simplified "who owes whom" transfers, `upi://pay` links, and settlement history.
- **Cricket Stats, Discipline & Scorecards**: Career leaderboards (MVP, Batting & Chances, Bowling & Extras, Fielding & Misfields, Prep Focus), batsman lucky chances (`batting_chances` + notes for catch drops / stump misses), wides, no-balls, misfields, catch drops, and stumping misses.
- **Match Planning, Playing XI & Polls**: Availability RSVPs (`IN` / `MAYBE` / `OUT`), batting order / Playing XI editor, kit/gear checklist, live polls, and club playbook notes.
- **Live Discussions**: Real-time channels (`#general`, `#match-day`, `#strategy`, `#money-talk`) with message pinning and online presence.
- **Team Invite Code & Roles**: Join via invite code (e.g. `STRIKE-2026`) or create a new club with Captain, Admin, and Player roles.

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

## Free ($0/month) Hosting Options for a 15-Player Squad

1. **Cloudflare Tunnel (100% Free, Persistent SQLite on Your PC)**:
   Run `npm start` on your PC and expose `http://localhost:3000` over the internet with `cloudflared tunnel --url http://localhost:3000` (no port forwarding, HTTPS + WebSockets included, zero hosting fees, all SQLite data stays safely on your machine).
2. **Oracle Cloud Always Free VM ($0 Forever)**:
   Run the included `Dockerfile` or `npm start` on an Always Free ARM/AMD instance with permanent disk storage.
3. **Render Free Web Service**:
   Note that Render's free plan sleeps after 15 minutes of inactivity and resets local disk files on restart/redeploy (persistent disks require a paid plan). To keep data permanent on a free PaaS, attach a free external database (like Neon/Supabase Postgres) or host via option 1 or 2 above.
