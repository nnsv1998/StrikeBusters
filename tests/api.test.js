import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createApp } from '../server/index.js';
import { computeEqualSplits, simplifyDebts } from '../server/money.js';
import { convertPlaceholders } from '../server/db.js';
import {
  extractCricHeroesUrl,
  isValidCricHeroesUrl,
  matchPlayersToSquad,
  parseCricHeroesHtml,
  parseScorecardText,
} from '../server/cricheroes.js';
import { getPersonalizedCoachPlan } from '../src/lib/cricketCoach.js';

let server;
let baseUrl;
let wsBaseUrl;

test.before(async () => {
  process.env.SEED_DEMO = 'true';
  const created = await createApp({ dbPath: ':memory:' });
  server = created.server;
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      wsBaseUrl = `ws://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('parseCricHeroesHtml and parseScorecardText extract match and player stats', () => {
  const sampleHtml = `
    <html>
      <head><title>Bangalore Challengers vs Royal XI - CricHeroes</title></head>
      <body>
        <script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
          props: {
            pageProps: {
              matchDetails: {
                ground_name: 'HSR Turf',
                match_result: 'Bangalore Challengers won by 15 runs',
                team_a: { name: 'Bangalore Challengers', summary: '165/5 (20.0)' },
                team_b: { name: 'Royal XI', summary: '150/8 (20.0)' },
                batting: [
                  { player_name: 'Kiran Captain', runs: 55, balls: 34, fours: 6, sixes: 2 },
                ],
                bowling: [
                  { player_name: 'Manish Bowler', overs: '4.0', maidens: 0, runs_conceded: 22, wickets: 3 },
                ],
              },
            },
          },
        })}</script>
      </body>
    </html>
  `;
  const htmlParsed = parseCricHeroesHtml(
    sampleHtml,
    'https://cricheroes.com/scorecard/12345/bangalore-challengers-vs-royal-xi'
  );
  assert.equal(htmlParsed.meta.ground, 'HSR Turf');
  assert.equal(htmlParsed.players.length, 2);

  const textParsed = parseScorecardText(
    'Kiran Captain* 55 (34) 6 2\nManish Bowler 4.0 0 22 3 5.50 1 0'
  );
  assert.equal(textParsed.players.length, 2);
  assert.equal(textParsed.players[0].not_out, true);
  assert.equal(textParsed.players[1].wickets, 3);
  assert.equal(textParsed.players[1].wides, 1);

  assert.equal(
    extractCricHeroesUrl('Check out StrikeBusters vs Lions on CricHeroes! https://crhero.link/abc123.'),
    'https://crhero.link/abc123'
  );
  assert.equal(
    extractCricHeroesUrl('cricheroes.in/scorecard/9988/strikebusters-vs-lions'),
    'https://cricheroes.in/scorecard/9988/strikebusters-vs-lions'
  );
  assert.equal(isValidCricHeroesUrl('https://chshare.link/scorecard/hAy93h'), true);
  assert.equal(
    extractCricHeroesUrl('https://chshare.link/scorecard/hAy93h'),
    'https://chshare.link/scorecard/hAy93h'
  );
  assert.equal(isValidCricHeroesUrl('https://m.cricheroes.com/match/123'), true);
  assert.equal(isValidCricHeroesUrl('https://cricheroes.page.link/xyz'), true);
  assert.equal(isValidCricHeroesUrl('https://crich.in/score123'), true);
  assert.equal(extractCricHeroesUrl('https://cricheroes.com.evil.com/scorecard/123'), null);
  assert.equal(extractCricHeroesUrl('http://127.0.0.1:3000/secret'), null);

  const nestedSlugParsed = parseCricHeroesHtml(
    '<html><head><title>CricHeroes</title></head><body></body></html>',
    'https://cricheroes.in/scorecard/28593565/individual/vikings-of-guntur-vs-strike-busters'
  );
  assert.equal(nestedSlugParsed.meta.teamA, 'Vikings Of Guntur');
  assert.equal(nestedSlugParsed.meta.teamB, 'Strike Busters');

  // Test copied CricHeroes web/app formats (dismissal text + multi-line) & unique name matching
  const copiedText = `
    Batting
    Gopi guduru   c Ravi b Kiran   45   28   5   2   160.71
    Manish
    not out
    32
    19
    4
    1
    Bowling
    Gopi guduru   4.0   0   24   2   6.00
  `;
  const copiedParsed = parseScorecardText(copiedText);
  assert.equal(copiedParsed.players.length, 2);
  const gopiParsed = copiedParsed.players.find((p) => p.player_name === 'Gopi guduru');
  assert.equal(gopiParsed.runs, 45);
  assert.equal(gopiParsed.wickets, 2);

  // Squad has "Gopi Krishna" -> matches "Gopi guduru" uniquely when no other Gopi exists
  const uniqueSquadMatch = matchPlayersToSquad(copiedParsed.players, [
    { id: 'u1', name: 'Gopi Krishna' },
    { id: 'u2', name: 'Manish Kumar' },
  ]);
  assert.equal(uniqueSquadMatch[0].matched_user_id, 'u1');
  assert.equal(uniqueSquadMatch[1].matched_user_id, 'u2');

  // When two Gopis exist in squad, do not ambiguously auto-assign "Gopi guduru"
  const ambiguousSquadMatch = matchPlayersToSquad([{ player_name: 'Gopi guduru', runs: 45 }], [
    { id: 'u1', name: 'Gopi Krishna' },
    { id: 'u3', name: 'Gopi Rao' },
  ]);
  assert.equal(ambiguousSquadMatch[0].matched_user_id, null);

  // CricHeroes PDF table text (with team header, scorelines, 6-col batting with 0s+SR)
  const pdfText = `
    Vikings Of Guntur vs Strike Busters
    158/6 (20.0 Ov) 162/4 (18.4 Ov)
    Strike Busters won by 6 wickets
    Batting
    Ravi Verma c. Kiran b. Arjun 38 24 4 1 10 158.33
    Bowling
    Kiran Nair 4.0 0 26 2 6.50 1 0
  `;
  const pdfParsed = parseScorecardText(pdfText);
  assert.equal(pdfParsed.meta.teamA, 'Vikings Of Guntur');
  assert.equal(pdfParsed.meta.teamB, 'Strike Busters');
  assert.equal(pdfParsed.meta.scoreA, '158/6 (20.0 Ov)');
  assert.equal(pdfParsed.meta.scoreB, '162/4 (18.4 Ov)');
  assert.equal(pdfParsed.players.length, 2);
  assert.equal(pdfParsed.players[0].runs, 38);
  assert.equal(pdfParsed.players[0].sixes, 1);
  assert.equal(pdfParsed.players[1].overs_bowled, '4.0');
  assert.equal(pdfParsed.players[1].wickets, 2);

  // Strict matching regressions: nagasai <-> Naga sai, no false Sai matches, Ravi != Ravindra Bhaskar
  const regressionMatch = matchPlayersToSquad(
    [
      { player_name: 'nagasai', runs: 42 },
      { player_name: 'Sai Kiran', runs: 18 },
      { player_name: 'Venkat Sai', runs: 9 },
      { player_name: 'Ravi', runs: 25 },
    ],
    [
      { id: 'u_naga', name: 'Naga sai' },
      { id: 'u_ravindra', name: 'Ravindra Bhaskar' },
    ]
  );
  assert.equal(regressionMatch[0].matched_user_id, 'u_naga');
  assert.equal(regressionMatch[1].matched_user_id, null);
  assert.equal(regressionMatch[2].matched_user_id, null);
  assert.equal(regressionMatch[3].matched_user_id, null);

  // Full 2-innings CricHeroes PDF layout (M column, 10-col bowling, V I J A Y, Malli -> Mallikarjuna, Ravi -> Ravi Teja, Nagasai -> naga sai venkatesh)
  const fullPdfSample = `
    Best Performances - Batsmen Best Performances - Bowlers
    Players Name R B 4s 6s SR Players Name O M R W Eco
    Ravindra Bhaskar 87 42 12 4 207.14 Jaya Sai Kiran 6.0 0 46 4 7.67
    Vikings of Guntur 398/8 (30.0 Ov) (1st Innings) Ravindra Bhaskar (Vikings of Guntur)
    No Batsman Status R B M 4s 6s SR
    4 Ravindra Bhaskar (c) (RHB) c Achyiuth Thulluri b Ravi Rock 87 42 69 12 4 207.14
    No Bowler O M R W 0s 4s 6s WD NB Eco
    1 Gopi Guduru 5 0 55 0 14 5 3 4 0 11.00
    2 Ravi Rock 4 0 47 1 8 8 1 2 0 11.75
    3 Nagasai 3 0 59 0 3 9 2 5 0 19.67
    7 V I J A Y 1 0 19 0 2 3 1 1 0 19.00
    8 Mallikarjuna Rao(bapatla) 4 0 66 1 6 5 5 4 2 16.50
    Strike busters 173/11 (23.0 Ov) (1st Innings) Jayasai Yasam (Strike busters)
    No Batsman Status R B M 4s 6s SR
    1 Dr Manikandan Samba (LHB) c Tamma Kumar b vamsi kiran 42 49 100 8 0 85.71
    3 V I J A Y (RHB) b vamsi kiran 5 5 12 1 0 100.00
    7 Gopi Guduru (RHB) c Rajasekhara Reddy b TARUN MESSI 9 9 16 0 1 100.00
    8 Ravi Rock (RHB) b TARUN MESSI 4 2 1 1 0 200.00
    9 Nagasai (RHB) c vamsi kiran b Tamma Kumar 17 25 41 1 0 68.00
    12 Mallikarjuna Rao(bapatla) (RHB) c Pavan b Tamma Kumar 0 4 1 0 0 0.00
  `;
  const fullPdfParsed = parseScorecardText(fullPdfSample);
  const sbOnly = fullPdfParsed.players.filter((p) => p.team_name === 'Strike busters');
  assert.equal(sbOnly.length, 6);
  const sbMatched = matchPlayersToSquad(sbOnly, [
    { id: 'u1', name: 'naga sai venkatesh' },
    { id: 'u2', name: 'Ravi Teja' },
    { id: 'u3', name: 'Gopi Krishna' },
    { id: 'u4', name: 'Malli' },
    { id: 'u5', name: 'Vijay Kumar' },
    { id: 'u6', name: 'Ravindra Bhaskar' },
  ]);
  const vijay = sbMatched.find((p) => p.player_name === 'V I J A Y');
  assert.equal(vijay.matched_user_id, 'u5');
  assert.equal(vijay.runs, 5);
  assert.equal(vijay.fours, 1);
  assert.equal(vijay.overs_bowled, '1');
  assert.equal(vijay.runs_conceded, 19);
  assert.equal(vijay.wides, 1);
  assert.equal(sbMatched.find((p) => p.player_name === 'Mallikarjuna Rao').matched_user_id, 'u4');
  assert.equal(sbMatched.find((p) => p.player_name === 'Nagasai').matched_user_id, 'u1');
  assert.equal(sbMatched.find((p) => p.player_name === 'Ravi Rock').matched_user_id, 'u2');
  assert.equal(sbMatched.find((p) => p.player_name === 'Gopi Guduru').matched_user_id, 'u3');
});

test('getPersonalizedCoachPlan tailors skills and exercises by role and bowling style', () => {
  const legSpinAllRounder = getPersonalizedCoachPlan({
    playerRole: 'Batting All-rounder',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm leg-spin',
    myStats: { matches: 2, wides: 4, no_balls: 1, catches_dropped: 0, misfields: 0, balls_faced: 30, strike_rate: 135 },
  });
  assert.ok(legSpinAllRounder.headline.includes('Leg-Spin'));
  assert.ok(legSpinAllRounder.skills.some((s) => s.title.includes('Googly')));
  assert.ok(legSpinAllRounder.skills.some((s) => s.title.includes('Extras Control')));
  assert.ok(legSpinAllRounder.dailyExercises.length >= 5);

  const fastBowler = getPersonalizedCoachPlan({
    playerRole: 'Bowler',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Left-arm fast',
  });
  assert.ok(fastBowler.headline.includes('Fast Bowling'));
  assert.ok(fastBowler.skills.some((s) => s.title.includes('Yorker')));
  assert.ok(fastBowler.dailyExercises.some((e) => e.name.includes('Rotator Cuff')));
});

test('convertPlaceholders transforms SQLite ? to Postgres $1..$n safely', () => {
  const sql = "SELECT * FROM users WHERE email = ? AND status = 'ok?' AND role = ?";
  assert.equal(
    convertPlaceholders(sql),
    "SELECT * FROM users WHERE email = $1 AND status = 'ok?' AND role = $2"
  );
});

test('computeEqualSplits preserves exact total paise with remainder distribution', () => {
  const splits = computeEqualSplits(100000, ['u1', 'u2', 'u3']);
  assert.equal(splits.length, 3);
  const sum = splits.reduce((acc, s) => acc + s.amount_paise, 0);
  assert.equal(sum, 100000);
  assert.deepEqual(
    splits.map((s) => s.amount_paise),
    [33334, 33333, 33333]
  );
});

test('simplifyDebts minimizes transfers and nets to zero', () => {
  const transfers = simplifyDebts([
    { user_id: 'a', name: 'A', upi_id: 'a@upi', net_paise: 150000 },
    { user_id: 'b', name: 'B', upi_id: '', net_paise: -50000 },
    { user_id: 'c', name: 'C', upi_id: '', net_paise: -100000 },
  ]);
  assert.equal(transfers.length, 2);
  const totalMoved = transfers.reduce((s, t) => s + t.amount_paise, 0);
  assert.equal(totalMoved, 150000);
});

test('end-to-end club creation, invite join, money split, stats, planning & WebSocket sync', async () => {
  // 1. Register a brand new club
  const reg = await api('/api/auth/register-team', {
    method: 'POST',
    body: {
      team_name: 'Bangalore Challengers',
      home_ground: 'Chinnaswamy Nets',
      name: 'Kiran Captain',
      email: 'kiran@challengers.in',
      password: 'password123',
      upi_id: 'kiran@okicici',
    },
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.data.token);
  assert.equal(reg.data.user.role, 'captain');
  const inviteCode = reg.data.team.invite_code;

  // 2. Second player joins using the invite code
  const join = await api('/api/auth/join', {
    method: 'POST',
    body: {
      invite_code: inviteCode,
      name: 'Manish Bowler',
      email: 'manish@challengers.in',
      password: 'password123',
      player_role: 'Bowler',
      upi_id: 'manish@ybl',
    },
  });
  assert.equal(join.status, 201);
  assert.equal(join.data.user.role, 'player');
  const captainToken = reg.data.token;
  const playerToken = join.data.token;
  const captainId = reg.data.user.id;
  const playerId = join.data.user.id;

  // 3. Connect WebSocket for player and listen for real-time chat broadcast
  const ws = new WebSocket(`${wsBaseUrl}/ws?token=${encodeURIComponent(playerToken)}`);
  const receivedEvents = [];
  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });
  ws.on('message', (raw) => {
    receivedEvents.push(JSON.parse(raw.toString()));
  });

  // 4. Captain adds a ₹1000 equal split expense
  const exp = await api('/api/money/expenses', {
    method: 'POST',
    token: captainToken,
    body: {
      title: 'Match Turf Booking',
      category: 'ground',
      amount_rupees: 1000,
      paid_by: captainId,
      split_type: 'equal',
      participant_ids: [captainId, playerId],
    },
  });
  assert.equal(exp.status, 201);

  let moneyRes = await api('/api/money', { token: playerToken });
  assert.equal(moneyRes.status, 200);
  assert.equal(moneyRes.data.summary.total_spend_paise, 100000);
  assert.equal(moneyRes.data.summary.suggested_transfers.length, 1);
  assert.equal(moneyRes.data.summary.suggested_transfers[0].amount_paise, 50000);
  assert.equal(moneyRes.data.summary.suggested_transfers[0].from_user_id, playerId);

  // 5. Player settles ₹500 via UPI
  const settle = await api('/api/money/settlements', {
    method: 'POST',
    token: playerToken,
    body: {
      from_user_id: playerId,
      to_user_id: captainId,
      amount_rupees: 500,
      method: 'UPI',
      upi_ref: 'UTR-998877',
    },
  });
  assert.equal(settle.status, 201);

  moneyRes = await api('/api/money', { token: captainToken });
  assert.equal(moneyRes.data.summary.suggested_transfers.length, 0);

  // 6. Log a cricket match and verify career leaderboard
  const matchRes = await api('/api/stats/matches', {
    method: 'POST',
    token: captainToken,
    body: {
      opponent: 'South Zone XI',
      ground: 'Chinnaswamy Nets',
      match_date: '2026-12-07',
      format: 'T20',
      team_score: '165/5 (20.0 ov)',
      opponent_score: '150/8 (20.0 ov)',
      result: 'won',
      margin: 'Won by 15 runs',
      potm_user_id: captainId,
      player_stats: [
        {
          user_id: captainId,
          runs: 55,
          balls_faced: 34,
          fours: 6,
          sixes: 2,
          batting_chances: 2,
          batting_chances_notes: 'Dropped on 18, stump miss on 44',
          overs_bowled: '3.0',
          runs_conceded: 24,
          wickets: 1,
          wides: 2,
          no_balls: 1,
          catches: 1,
          misfields: 1,
        },
        {
          user_id: playerId,
          runs: 10,
          balls_faced: 8,
          fours: 1,
          sixes: 0,
          batting_chances: 0,
          overs_bowled: '4.0',
          runs_conceded: 22,
          wickets: 3,
          wides: 3,
          no_balls: 0,
          catches: 0,
          catches_dropped: 1,
          stump_misses: 1,
        },
      ],
    },
  });
  assert.equal(matchRes.status, 201);

  const statsRes = await api('/api/stats', { token: playerToken });
  assert.equal(statsRes.status, 200);
  assert.equal(statsRes.data.team_record.won, 1);
  assert.equal(statsRes.data.team_prep.wides, 5);
  assert.equal(statsRes.data.team_prep.no_balls, 1);
  assert.equal(statsRes.data.team_prep.misfields, 1);
  assert.equal(statsRes.data.team_prep.catches_dropped, 1);
  assert.equal(statsRes.data.team_prep.stump_misses, 1);
  assert.equal(statsRes.data.team_prep.batting_chances, 2);

  const kiranStats = statsRes.data.leaderboard.find((p) => p.user_id === captainId);
  const manishStats = statsRes.data.leaderboard.find((p) => p.user_id === playerId);
  assert.equal(kiranStats.runs, 55);
  assert.equal(kiranStats.batting_chances, 2);
  assert.equal(kiranStats.misfields, 1);
  assert.ok(kiranStats.badges.includes('Half-Centurion'));
  assert.equal(manishStats.wickets, 3);
  assert.ok(manishStats.badges.includes('3-Fer Hunter'));

  // Test CricHeroes endpoint SSRF guard & text parse matching
  const badUrlRes = await api('/api/stats/parse-cricheroes', {
    method: 'POST',
    token: captainToken,
    body: { url: 'http://127.0.0.1:3000/secret' },
  });
  assert.equal(badUrlRes.status, 400);

  const parseTextRes = await api('/api/stats/parse-cricheroes', {
    method: 'POST',
    token: captainToken,
    body: { raw_text: 'Kiran Captain* 62 (38) 7 2\nManish Bowler 4.0 0 21 2' },
  });
  assert.equal(parseTextRes.status, 200);
  assert.equal(parseTextRes.data.extracted_players[0].matched_user_id, captainId);
  assert.equal(parseTextRes.data.extracted_players[1].matched_user_id, playerId);
  assert.equal(manishStats.overs_bowled, '4.0');
  assert.equal(manishStats.catches_dropped, 1);
  assert.equal(manishStats.stump_misses, 1);

  // Edit match scorecard
  const editMatchRes = await api(`/api/stats/matches/${matchRes.data.id}`, {
    method: 'PATCH',
    token: captainToken,
    body: { margin: 'Won by 15 runs (revised)' },
  });
  assert.equal(editMatchRes.status, 200);

  // 7. Create a match plan with waitlist cap, RSVP, 1-tap Split Match Fee + Club Kitty, poll & vote
  const planRes = await api('/api/planning/plans', {
    method: 'POST',
    token: captainToken,
    body: {
      title: 'Weekend Practice Clash',
      ground: 'HSR Turf',
      match_datetime: '2026-12-14T07:00',
      fee_per_player_rupees: 400,
      max_players: 1,
    },
  });
  assert.equal(planRes.status, 201);

  const rsvpRes = await api(`/api/planning/plans/${planRes.data.id}/rsvp`, {
    method: 'POST',
    token: playerToken,
    body: { status: 'in', note: 'Bringing new balls' },
  });
  assert.equal(rsvpRes.status, 200);

  // With max_players=1, second IN player (playerId) lands on Reserve #1
  const planCheck1 = await api('/api/planning', { token: captainToken });
  const createdPlan1 = planCheck1.data.plans.find((p) => p.id === planRes.data.id);
  const waitlistedRsvp = createdPlan1.rsvps.find((r) => r.user_id === playerId);
  assert.equal(waitlistedRsvp.is_waitlisted, true);
  assert.equal(waitlistedRsvp.waitlist_rank, 1);

  // Expand cap to 11 so both players are confirmed and test Club Kitty + 1-tap RSVP Split Fee
  await api(`/api/planning/plans/${planRes.data.id}`, {
    method: 'PATCH',
    token: captainToken,
    body: { max_players: 11 },
  });

  const kittyDepositRes = await api('/api/money/kitty', {
    method: 'POST',
    token: captainToken,
    body: { tx_type: 'deposit', user_id: captainId, amount_rupees: 2000, note: 'Season advance' },
  });
  assert.equal(kittyDepositRes.status, 201);

  const splitFeeRes = await api(`/api/planning/plans/${planRes.data.id}/split-fee`, {
    method: 'POST',
    token: captainToken,
    body: {
      amount_rupees: 900,
      paid_by: captainId,
      guest_count: 1,
      guest_host_id: captainId,
      guest_names: 'Ringer Guest',
      deduct_from_kitty: true,
    },
  });
  assert.equal(splitFeeRes.status, 201);
  assert.equal(splitFeeRes.data.participant_count, 2);
  assert.equal(splitFeeRes.data.guest_count, 1);

  const moneyAfterSplit = await api('/api/money', { token: captainToken });
  assert.equal(moneyAfterSplit.status, 200);
  // Kitty pool: 2000 deposited - 900 deducted = 1100 (110000 paise)
  assert.equal(moneyAfterSplit.data.kitty.total_pool_paise, 110000);
  assert.ok(moneyAfterSplit.data.expenses.some((e) => e.id === splitFeeRes.data.expense_id));

  const pollRes = await api('/api/planning/polls', {
    method: 'POST',
    token: captainToken,
    body: { question: 'Kit color?', options: ['Green', 'Blue'] },
  });
  assert.equal(pollRes.status, 201);

  const voteRes = await api(`/api/planning/polls/${pollRes.data.id}/vote`, {
    method: 'POST',
    token: playerToken,
    body: { option_index: 0 },
  });
  assert.equal(voteRes.status, 200);

  // 8. Pitch & Field setup — Captain can set field, non-captain player gets 403
  const forbiddenField = await api('/api/field', {
    method: 'POST',
    token: playerToken,
    body: {
      name: 'Player Unauthorized Field',
      positions: [{ id: 'f1', role: 'fielder', label: 'Slip', x: 43, y: 28 }],
    },
  });
  assert.equal(forbiddenField.status, 403);

  const captainField = await api('/api/field', {
    method: 'POST',
    token: captainToken,
    body: {
      name: 'Captain Powerplay Trap',
      phase: 'Powerplay (1-6)',
      bowler_type: 'Right-Arm Fast',
      batter_hand: 'RHB',
      pitch_condition: 'Green / Seam Movement',
      pitch_target_x: 45,
      pitch_target_y: 42,
      pitch_notes: 'Hit top of off',
      positions: [
        { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 27, fixed: true, player_name: 'Rahul' },
        { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, fixed: true },
        { id: 'f1', role: 'fielder', label: '1st Slip', x: 43, y: 28, player_id: playerId },
      ],
      is_active: true,
    },
  });
  assert.equal(captainField.status, 201);

  const getField = await api('/api/field', { token: playerToken });
  assert.equal(getField.status, 200);
  assert.equal(getField.data.setups[0].name, 'Captain Powerplay Trap');
  assert.equal(getField.data.setups[0].positions[0].player_name, 'Rahul');

  const appVer = await api('/api/app-version');
  assert.equal(appVer.status, 200);
  assert.ok(appVer.data.android.latest_version_code >= 3);
  assert.ok(appVer.data.android.download_url.endsWith('StrikeBusters.apk'));

  // 9. Post a discussion message and verify WebSocket delivery
  const chatRes = await api('/api/planning/messages', {
    method: 'POST',
    token: captainToken,
    body: { channel: 'strategy', body: 'Bowl yorkers at the death!' },
  });
  assert.equal(chatRes.status, 201);

  await new Promise((r) => setTimeout(r, 100));
  ws.close();

  const chatEvent = receivedEvents.find((e) => e.type === 'chat_message');
  assert.ok(chatEvent, 'Player WebSocket should receive real-time chat_message');
  assert.equal(chatEvent.payload.message.body, 'Bowl yorkers at the death!');

  // 10. Forgot password -> Captain reset code -> Reset & Login -> Change Password
  const forgotReq = await api('/api/auth/forgot-password', {
    method: 'POST',
    body: { email: 'manish@challengers.in' },
  });
  assert.equal(forgotReq.status, 200);

  const teamBeforeReset = await api('/api/team', { token: captainToken });
  assert.equal(teamBeforeReset.status, 200);
  assert.ok(
    teamBeforeReset.data.pending_resets.some(
      (r) => r.user_id === playerId && r.status === 'requested'
    )
  );

  // Non-lead player cannot generate a reset code
  const forbiddenResetGen = await api(`/api/team/members/${captainId}/reset-code`, {
    method: 'POST',
    token: playerToken,
  });
  assert.equal(forbiddenResetGen.status, 403);

  const issueReset = await api(`/api/team/members/${playerId}/reset-code`, {
    method: 'POST',
    token: captainToken,
  });
  assert.equal(issueReset.status, 200);
  assert.equal(issueReset.data.reset_code.length, 6);

  const wrongCodeRes = await api('/api/auth/reset-password', {
    method: 'POST',
    body: {
      email: 'manish@challengers.in',
      reset_code: 'WRONG1',
      new_password: 'newpassword99',
    },
  });
  assert.equal(wrongCodeRes.status, 400);

  const resetOkRes = await api('/api/auth/reset-password', {
    method: 'POST',
    body: {
      email: 'manish@challengers.in',
      reset_code: issueReset.data.reset_code,
      new_password: 'newpassword99',
    },
  });
  assert.equal(resetOkRes.status, 200);
  assert.ok(resetOkRes.data.token);

  // Code cannot be reused
  const reuseCodeRes = await api('/api/auth/reset-password', {
    method: 'POST',
    body: {
      email: 'manish@challengers.in',
      reset_code: issueReset.data.reset_code,
      new_password: 'anotherpassword',
    },
  });
  assert.equal(reuseCodeRes.status, 400);

  const changePwRes = await api('/api/auth/change-password', {
    method: 'POST',
    token: resetOkRes.data.token,
    body: { current_password: 'newpassword99', new_password: 'finalpassword1' },
  });
  assert.equal(changePwRes.status, 200);

  // 11. Remove player by captain
  const forbiddenRemove = await api(`/api/team/members/${captainId}`, {
    method: 'DELETE',
    token: playerToken,
  });
  assert.equal(forbiddenRemove.status, 403);

  const selfRemove = await api(`/api/team/members/${captainId}`, {
    method: 'DELETE',
    token: captainToken,
  });
  assert.equal(selfRemove.status, 400);

  const captainRemove = await api(`/api/team/members/${playerId}`, {
    method: 'DELETE',
    token: captainToken,
  });
  assert.equal(captainRemove.status, 200);

  const teamAfterRemove = await api('/api/team', { token: captainToken });
  assert.equal(
    teamAfterRemove.data.members.some((m) => m.id === playerId),
    false
  );

  // Removed player token & login are rejected immediately
  const removedMe = await api('/api/auth/me', { token: resetOkRes.data.token });
  assert.equal(removedMe.status, 401);

  const removedLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'manish@challengers.in', password: 'finalpassword1' },
  });
  assert.equal(removedLogin.status, 401);
});
