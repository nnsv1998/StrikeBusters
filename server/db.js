import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hashPassword } from './auth.js';

let dbInstance = null;

export function getDb() {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return dbInstance;
}

export function initDb(customPath) {
  const dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const dbPath = customPath || process.env.DB_PATH || path.join(dataDir, 'strikebusters.sqlite');

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  createSchema(db);
  dbInstance = db;

  if (process.env.SEED_DEMO !== 'false') {
    seedInitialData(db);
    ensureSeededFieldSetups(db);
  }

  return db;
}

function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      invite_code TEXT UNIQUE NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      home_ground TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player',
      batting_style TEXT NOT NULL DEFAULT 'Right-hand bat',
      bowling_style TEXT NOT NULL DEFAULT 'Right-arm medium',
      player_role TEXT NOT NULL DEFAULT 'All-rounder',
      jersey_number INTEGER,
      upi_id TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#10b981',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'ground',
      amount_paise INTEGER NOT NULL,
      paid_by TEXT NOT NULL REFERENCES users(id),
      split_type TEXT NOT NULL DEFAULT 'equal',
      match_id TEXT,
      expense_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_splits (
      id TEXT PRIMARY KEY,
      expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount_paise INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settlements (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      from_user_id TEXT NOT NULL REFERENCES users(id),
      to_user_id TEXT NOT NULL REFERENCES users(id),
      amount_paise INTEGER NOT NULL,
      method TEXT NOT NULL DEFAULT 'UPI',
      upi_ref TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'completed',
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      opponent TEXT NOT NULL,
      ground TEXT NOT NULL,
      match_date TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'T20',
      overs_limit INTEGER NOT NULL DEFAULT 20,
      team_score TEXT NOT NULL DEFAULT '',
      opponent_score TEXT NOT NULL DEFAULT '',
      result TEXT NOT NULL DEFAULT 'won',
      margin TEXT NOT NULL DEFAULT '',
      potm_user_id TEXT REFERENCES users(id),
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS player_match_stats (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      runs INTEGER NOT NULL DEFAULT 0,
      balls_faced INTEGER NOT NULL DEFAULT 0,
      fours INTEGER NOT NULL DEFAULT 0,
      sixes INTEGER NOT NULL DEFAULT 0,
      not_out INTEGER NOT NULL DEFAULT 0,
      batting_chances INTEGER NOT NULL DEFAULT 0,
      batting_chances_notes TEXT NOT NULL DEFAULT '',
      balls_bowled INTEGER NOT NULL DEFAULT 0,
      runs_conceded INTEGER NOT NULL DEFAULT 0,
      wickets INTEGER NOT NULL DEFAULT 0,
      maidens INTEGER NOT NULL DEFAULT 0,
      wides INTEGER NOT NULL DEFAULT 0,
      no_balls INTEGER NOT NULL DEFAULT 0,
      catches INTEGER NOT NULL DEFAULT 0,
      run_outs INTEGER NOT NULL DEFAULT 0,
      stumpings INTEGER NOT NULL DEFAULT 0,
      misfields INTEGER NOT NULL DEFAULT 0,
      catches_dropped INTEGER NOT NULL DEFAULT 0,
      stump_misses INTEGER NOT NULL DEFAULT 0,
      UNIQUE(match_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS match_plans (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      opponent TEXT NOT NULL DEFAULT '',
      ground TEXT NOT NULL,
      match_datetime TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'T20',
      estimated_cost_paise INTEGER NOT NULL DEFAULT 0,
      fee_per_player_paise INTEGER NOT NULL DEFAULT 0,
      strategy_notes TEXT NOT NULL DEFAULT '',
      playing_xi_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'upcoming',
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_rsvps (
      id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL REFERENCES match_plans(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(plan_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS kit_checklist (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      plan_id TEXT REFERENCES match_plans(id) ON DELETE CASCADE,
      item_name TEXT NOT NULL,
      assigned_to TEXT REFERENCES users(id),
      is_ready INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS polls (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      is_closed INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS poll_votes (
      id TEXT PRIMARY KEY,
      poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      option_index INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(poll_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      channel TEXT NOT NULL DEFAULT 'general',
      user_id TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      reply_to_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_notes (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'strategy',
      content TEXT NOT NULL,
      updated_by TEXT NOT NULL REFERENCES users(id),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS field_setups (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phase TEXT NOT NULL DEFAULT 'Powerplay (1-6)',
      bowler_type TEXT NOT NULL DEFAULT 'Right-Arm Fast',
      batter_hand TEXT NOT NULL DEFAULT 'RHB',
      pitch_condition TEXT NOT NULL DEFAULT 'Turf / Balanced',
      pitch_target_x REAL NOT NULL DEFAULT 50,
      pitch_target_y REAL NOT NULL DEFAULT 36,
      pitch_notes TEXT NOT NULL DEFAULT '',
      positions_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL REFERENCES users(id),
      updated_at TEXT NOT NULL
    );
  `);

  // Safe migrations for existing SQLite databases
  const statCols = db
    .prepare(`PRAGMA table_info(player_match_stats)`)
    .all()
    .map((c) => c.name);
  const migrations = [
    ['batting_chances', 'INTEGER NOT NULL DEFAULT 0'],
    ['batting_chances_notes', "TEXT NOT NULL DEFAULT ''"],
    ['wides', 'INTEGER NOT NULL DEFAULT 0'],
    ['no_balls', 'INTEGER NOT NULL DEFAULT 0'],
    ['misfields', 'INTEGER NOT NULL DEFAULT 0'],
    ['catches_dropped', 'INTEGER NOT NULL DEFAULT 0'],
    ['stump_misses', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [col, def] of migrations) {
    if (!statCols.includes(col)) {
      db.exec(`ALTER TABLE player_match_stats ADD COLUMN ${col} ${def};`);
    }
  }
}

function seedInitialData(db) {
  const existingTeam = db.prepare('SELECT id FROM teams LIMIT 1').get();
  if (existingTeam) return;

  const now = new Date().toISOString();
  const teamId = 'team_strikebusters';

  db.prepare(`
    INSERT INTO teams (id, name, slug, invite_code, currency, home_ground, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    teamId,
    'StrikeBusters XI',
    'strikebusters-xi',
    'STRIKE-2026',
    'INR',
    'HSR Turf Arena & Koramangala Nets',
    'Weekend leather-ball & turf cricket squad — match splits, career stats, XI planning, and team banter.',
    now
  );

  const demoPasswordHash = hashPassword('strike123');
  const players = [
    {
      id: 'usr_arjun',
      name: 'Arjun Mehta',
      email: 'arjun@strikebusters.in',
      role: 'captain',
      batting_style: 'Right-hand bat',
      bowling_style: 'Right-arm off-spin',
      player_role: 'All-rounder',
      jersey_number: 18,
      upi_id: 'arjun.mehta@okicici',
      phone: '+91 98450 11223',
      avatar_color: '#10b981',
    },
    {
      id: 'usr_rohit',
      name: 'Rohit Nair',
      email: 'rohit@strikebusters.in',
      role: 'admin',
      batting_style: 'Left-hand bat',
      bowling_style: 'Right-arm medium',
      player_role: 'Batsman',
      jersey_number: 45,
      upi_id: 'rohit.nair@oksbi',
      phone: '+91 98450 22334',
      avatar_color: '#3b82f6',
    },
    {
      id: 'usr_vikram',
      name: 'Vikram Rao',
      email: 'vikram@strikebusters.in',
      role: 'player',
      batting_style: 'Right-hand bat',
      bowling_style: 'Right-arm fast',
      player_role: 'Bowler',
      jersey_number: 93,
      upi_id: 'vikram.rao@ybl',
      phone: '+91 98450 33445',
      avatar_color: '#f59e0b',
    },
    {
      id: 'usr_kabir',
      name: 'Kabir Sharma',
      email: 'kabir@strikebusters.in',
      role: 'player',
      batting_style: 'Right-hand bat',
      bowling_style: 'Wicketkeeper',
      player_role: 'Wicketkeeper',
      jersey_number: 7,
      upi_id: 'kabir7@okaxis',
      phone: '+91 98450 44556',
      avatar_color: '#8b5cf6',
    },
    {
      id: 'usr_dev',
      name: 'Dev Patel',
      email: 'dev@strikebusters.in',
      role: 'player',
      batting_style: 'Left-hand bat',
      bowling_style: 'Left-arm orthodox',
      player_role: 'All-rounder',
      jersey_number: 8,
      upi_id: 'dev.patel@paytm',
      phone: '+91 98450 55667',
      avatar_color: '#ec4899',
    },
    {
      id: 'usr_siddharth',
      name: 'Siddharth Iyer',
      email: 'sid@strikebusters.in',
      role: 'player',
      batting_style: 'Right-hand bat',
      bowling_style: 'Right-arm leg-spin',
      player_role: 'Bowler',
      jersey_number: 99,
      upi_id: 'sid.iyer@okhdfcbank',
      phone: '+91 98450 66778',
      avatar_color: '#06b6d4',
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, team_id, name, email, password_hash, role, batting_style, bowling_style, player_role, jersey_number, upi_id, phone, avatar_color, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of players) {
    insertUser.run(
      p.id,
      teamId,
      p.name,
      p.email,
      demoPasswordHash,
      p.role,
      p.batting_style,
      p.bowling_style,
      p.player_role,
      p.jersey_number,
      p.upi_id,
      p.phone,
      p.avatar_color,
      now
    );
  }

  // Seed matches & stats
  const match1Id = 'match_01';
  const match2Id = 'match_02';
  const insertMatch = db.prepare(`
    INSERT INTO matches (id, team_id, title, opponent, ground, match_date, format, overs_limit, team_score, opponent_score, result, margin, potm_user_id, notes, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertMatch.run(
    match1Id,
    teamId,
    'StrikeBusters XI vs Royal Challengers Turf',
    'Royal Challengers Turf',
    'HSR Turf Arena',
    '2026-11-29',
    'T20',
    20,
    '182/5 (20.0 ov)',
    '168/8 (20.0 ov)',
    'won',
    'Won by 14 runs',
    'usr_arjun',
    'Strong powerplay by Rohit & Arjun; Vikram defended 18 in the final over.',
    'usr_arjun',
    now
  );
  insertMatch.run(
    match2Id,
    teamId,
    'StrikeBusters XI vs Metro Mavericks',
    'Metro Mavericks',
    'Koramangala Cricket Ground',
    '2026-12-06',
    'T20',
    20,
    '156/4 (18.4 ov)',
    '154/7 (20.0 ov)',
    'won',
    'Won by 6 wickets',
    'usr_rohit',
    'Chased down 155 cleanly. Sid choked the middle overs with 3/22.',
    'usr_arjun',
    now
  );

  const insertStat = db.prepare(`
    INSERT INTO player_match_stats (
      id, match_id, user_id, runs, balls_faced, fours, sixes, not_out,
      batting_chances, batting_chances_notes,
      balls_bowled, runs_conceded, wickets, maidens, wides, no_balls,
      catches, run_outs, stumpings, misfields, catches_dropped, stump_misses
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const seedStats = [
    ['stat_1', match1Id, 'usr_arjun', 64, 41, 7, 2, 0, 1, 'Dropped at deep mid-wicket on 42', 24, 28, 2, 0, 2, 0, 1, 0, 0, 0, 0, 0],
    ['stat_2', match1Id, 'usr_rohit', 48, 33, 6, 1, 0, 0, '', 0, 0, 0, 0, 0, 0, 2, 0, 0, 1, 0, 0],
    ['stat_3', match1Id, 'usr_kabir', 31, 20, 3, 1, 1, 1, 'Stumping missed on 19', 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1, 1],
    ['stat_4', match1Id, 'usr_vikram', 12, 9, 1, 1, 0, 0, '', 24, 29, 3, 0, 3, 1, 0, 0, 0, 1, 0, 0],
    ['stat_5', match1Id, 'usr_dev', 19, 14, 2, 0, 1, 0, '', 24, 31, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0],
    ['stat_6', match1Id, 'usr_siddharth', 0, 0, 0, 0, 0, 0, '', 24, 26, 2, 0, 2, 0, 0, 0, 0, 2, 0, 0],
    ['stat_7', match2Id, 'usr_rohit', 71, 46, 8, 3, 1, 2, 'Slip catch dropped on 12; missed run-out on 54', 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    ['stat_8', match2Id, 'usr_arjun', 38, 27, 4, 1, 0, 0, '', 18, 21, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0],
    ['stat_9', match2Id, 'usr_kabir', 24, 19, 2, 1, 1, 0, '', 0, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0],
    ['stat_10', match2Id, 'usr_dev', 15, 12, 2, 0, 0, 1, 'Caught off no-ball on 9', 24, 28, 2, 0, 0, 1, 1, 0, 0, 1, 0, 0],
    ['stat_11', match2Id, 'usr_vikram', 0, 0, 0, 0, 0, 0, '', 24, 30, 1, 0, 4, 2, 0, 0, 0, 0, 1, 0],
    ['stat_12', match2Id, 'usr_siddharth', 0, 0, 0, 0, 0, 0, '', 24, 22, 3, 1, 1, 0, 1, 0, 0, 0, 0, 0],
  ];
  for (const s of seedStats) {
    insertStat.run(...s);
  }

  // Seed expenses & splits
  const exp1Id = 'exp_01';
  const exp2Id = 'exp_02';
  const exp3Id = 'exp_03';
  const insertExpense = db.prepare(`
    INSERT INTO expenses (id, team_id, title, category, amount_paise, paid_by, split_type, match_id, expense_date, notes, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertExpense.run(
    exp1Id,
    teamId,
    'HSR Turf Sunday Morning Slot',
    'ground',
    420000,
    'usr_arjun',
    'equal',
    match1Id,
    '2026-11-29',
    'Booked 7AM-10AM turf slot (₹4,200 split 6 ways = ₹700 each)',
    'usr_arjun',
    now
  );
  insertExpense.run(
    exp2Id,
    teamId,
    'SG Club Leather Balls (3x) + Grips',
    'equipment',
    180000,
    'usr_rohit',
    'equal',
    null,
    '2026-12-03',
    'Picked up from Decathlon & local sports shop',
    'usr_rohit',
    now
  );
  insertExpense.run(
    exp3Id,
    teamId,
    'Post-Match Chai, Poha & Hydration',
    'refreshments',
    90000,
    'usr_kabir',
    'equal',
    match2Id,
    '2026-12-06',
    'Gatorade + breakfast after Metro Mavericks win',
    'usr_kabir',
    now
  );

  const insertSplit = db.prepare(`
    INSERT INTO expense_splits (id, expense_id, user_id, amount_paise)
    VALUES (?, ?, ?, ?)
  `);
  const allUserIds = players.map((p) => p.id);
  for (const uid of allUserIds) {
    insertSplit.run(crypto.randomUUID(), exp1Id, uid, 70000);
    insertSplit.run(crypto.randomUUID(), exp2Id, uid, 30000);
    insertSplit.run(crypto.randomUUID(), exp3Id, uid, 15000);
  }

  // One settlement already made
  db.prepare(`
    INSERT INTO settlements (id, team_id, from_user_id, to_user_id, amount_paise, method, upi_ref, notes, status, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'settle_01',
    teamId,
    'usr_vikram',
    'usr_arjun',
    70000,
    'UPI',
    'UPI-634190221',
    'Turf share paid via GPay',
    'completed',
    'usr_vikram',
    now
  );

  // Seed upcoming match plan
  const planId = 'plan_next_sunday';
  db.prepare(`
    INSERT INTO match_plans (id, team_id, title, opponent, ground, match_datetime, format, estimated_cost_paise, fee_per_player_paise, strategy_notes, playing_xi_json, status, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    planId,
    teamId,
    'Sunday T20 Clash vs Indiranagar Titans',
    'Indiranagar Titans',
    'HSR Turf Arena (Pitch 2)',
    '2026-12-13T07:00',
    'T20',
    450000,
    45000,
    'Target 175+ if batting first. Rohit & Arjun open, Kabir at 3, Dev finishes. Keep 2 overs of Sid + Vikram for death overs.',
    JSON.stringify(['usr_rohit', 'usr_arjun', 'usr_kabir', 'usr_dev', 'usr_vikram', 'usr_siddharth']),
    'upcoming',
    'usr_arjun',
    now
  );

  const insertRsvp = db.prepare(`
    INSERT INTO match_rsvps (id, plan_id, user_id, status, note, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertRsvp.run(crypto.randomUUID(), planId, 'usr_arjun', 'in', 'Bringing kit bag + stumps', now);
  insertRsvp.run(crypto.randomUUID(), planId, 'usr_rohit', 'in', 'Will reach by 6:45 AM', now);
  insertRsvp.run(crypto.randomUUID(), planId, 'usr_kabir', 'in', 'Gloves ready', now);
  insertRsvp.run(crypto.randomUUID(), planId, 'usr_vikram', 'maybe', 'Checking work shift tonight', now);
  insertRsvp.run(crypto.randomUUID(), planId, 'usr_dev', 'in', 'In!', now);
  insertRsvp.run(crypto.randomUUID(), planId, 'usr_siddharth', 'in', 'Bringing extra tennis & leather balls', now);

  const insertKit = db.prepare(`
    INSERT INTO kit_checklist (id, team_id, plan_id, item_name, assigned_to, is_ready, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertKit.run('kit_1', teamId, planId, 'Team Kit Bag (3 Bats, Pads, Helmets)', 'usr_arjun', 1, now);
  insertKit.run('kit_2', teamId, planId, '2x New Match Leather Balls', 'usr_siddharth', 1, now);
  insertKit.run('kit_3', teamId, planId, 'Spring Stumps & Bails', 'usr_dev', 0, now);
  insertKit.run('kit_4', teamId, planId, 'First-Aid Spray & Ice Pack', 'usr_kabir', 0, now);

  // Seed poll
  const pollId = 'poll_01';
  db.prepare(`
    INSERT INTO polls (id, team_id, question, options_json, is_closed, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    pollId,
    teamId,
    'Next weekend practice nets — which slot works best?',
    JSON.stringify(['Saturday 7:00 AM @ Koramangala', 'Saturday 5:00 PM Floodlights', 'Sunday 6:30 AM Match Simulation']),
    0,
    'usr_arjun',
    now
  );
  const insertVote = db.prepare(`
    INSERT INTO poll_votes (id, poll_id, user_id, option_index, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertVote.run(crypto.randomUUID(), pollId, 'usr_arjun', 0, now);
  insertVote.run(crypto.randomUUID(), pollId, 'usr_rohit', 0, now);
  insertVote.run(crypto.randomUUID(), pollId, 'usr_kabir', 2, now);
  insertVote.run(crypto.randomUUID(), pollId, 'usr_dev', 1, now);

  // Seed discussions
  const insertMsg = db.prepare(`
    INSERT INTO messages (id, team_id, channel, user_id, body, is_pinned, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertMsg.run(
    'msg_1',
    teamId,
    'general',
    'usr_arjun',
    'Great chase against Metro Mavericks yesterday boys! Let us lock RSVPs for Sunday vs Indiranagar Titans by Thursday night.',
    1,
    now
  );
  insertMsg.run(
    'msg_2',
    teamId,
    'strategy',
    'usr_rohit',
    'Titans open with a left-arm pacer who swings it in. Let us take singles first 2 overs and target their 3rd bowler.',
    1,
    now
  );
  insertMsg.run(
    'msg_3',
    teamId,
    'money-talk',
    'usr_kabir',
    'Added the ₹900 post-match refreshments split to Money Hub — check your UPI net balances whenever free!',
    0,
    now
  );
  insertMsg.run(
    'msg_4',
    teamId,
    'match-day',
    'usr_siddharth',
    'Got 2 fresh match balls ready in my trunk for Sunday morning.',
    0,
    now
  );

  // Seed team notes
  const insertNote = db.prepare(`
    INSERT INTO team_notes (id, team_id, title, category, content, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertNote.run(
    'note_1',
    teamId,
    'Powerplay & Death Bowling Plan',
    'strategy',
    '1. First 6 overs: keep wickets in hand, target 45-50 runs.\n2. Middle overs (7-15): Sid + Dev bowl in tandem to choke boundaries.\n3. Death overs (16-20): Vikram wide yorkers, Arjun into the pitch.',
    'usr_arjun',
    now
  );
  insertNote.run(
    'note_2',
    teamId,
    'Match Fee & Turf Cancellation Policy',
    'finance',
    'Players who confirm IN and drop out within 12 hours of match time still split the turf booking fee unless a replacement joins.',
    'usr_rohit',
    now
  );
}

function ensureSeededFieldSetups(db) {
  const team = db.prepare('SELECT id FROM teams WHERE id = ?').get('team_strikebusters');
  if (!team) return;
  const existingField = db
    .prepare('SELECT id FROM field_setups WHERE team_id = ? LIMIT 1')
    .get(team.id);
  if (existingField) return;

  const now = new Date().toISOString();
  const insertField = db.prepare(`
    INSERT INTO field_setups (
      id, team_id, name, phase, bowler_type, batter_hand, pitch_condition,
      pitch_target_x, pitch_target_y, pitch_notes, positions_json, is_active, updated_by, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const powerplayPositions = [
    { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 27, player_id: 'usr_kabir', fixed: true },
    { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, player_id: 'usr_vikram', fixed: true },
    { id: 'f1', role: 'fielder', label: '1st Slip', x: 43, y: 28, player_id: 'usr_rohit' },
    { id: 'f2', role: 'fielder', label: 'Gully', x: 35, y: 33, player_id: 'usr_dev' },
    { id: 'f3', role: 'fielder', label: 'Backward Point', x: 27, y: 41, player_id: 'usr_arjun' },
    { id: 'f4', role: 'fielder', label: 'Cover', x: 28, y: 55, player_id: 'usr_siddharth' },
    { id: 'f5', role: 'fielder', label: 'Mid-off', x: 39, y: 67, player_id: null },
    { id: 'f6', role: 'fielder', label: 'Mid-on', x: 61, y: 67, player_id: null },
    { id: 'f7', role: 'fielder', label: 'Mid-wicket', x: 70, y: 55, player_id: null },
    { id: 'f8', role: 'fielder', label: 'Third Man', x: 24, y: 18, player_id: null },
    { id: 'f9', role: 'fielder', label: 'Fine Leg', x: 74, y: 18, player_id: null },
  ];

  const deathPositions = [
    { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 27, player_id: 'usr_kabir', fixed: true },
    { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, player_id: 'usr_vikram', fixed: true },
    { id: 'f1', role: 'fielder', label: 'Third Man', x: 22, y: 16, player_id: 'usr_siddharth' },
    { id: 'f2', role: 'fielder', label: 'Deep Point', x: 12, y: 42, player_id: 'usr_dev' },
    { id: 'f3', role: 'fielder', label: 'Extra Cover', x: 32, y: 56, player_id: 'usr_arjun' },
    { id: 'f4', role: 'fielder', label: 'Long-off', x: 31, y: 84, player_id: 'usr_rohit' },
    { id: 'f5', role: 'fielder', label: 'Long-on', x: 69, y: 84, player_id: null },
    { id: 'f6', role: 'fielder', label: 'Deep Mid-wicket', x: 86, y: 61, player_id: null },
    { id: 'f7', role: 'fielder', label: 'Deep Square Leg', x: 88, y: 41, player_id: null },
    { id: 'f8', role: 'fielder', label: 'Short Fine Leg', x: 65, y: 28, player_id: null },
    { id: 'f9', role: 'fielder', label: 'Short Mid-wicket', x: 66, y: 54, player_id: null },
  ];

  insertField.run(
    'field_pp',
    team.id,
    'Powerplay Attack (2 Outside)',
    'Powerplay (1-6)',
    'Right-Arm Fast',
    'RHB',
    'Turf / Good Bounce',
    46,
    42,
    'Hit top of off-stump on a 5-6m length. Keep slip & gully catching for first 3 overs.',
    JSON.stringify(powerplayPositions),
    1,
    'usr_arjun',
    now
  );

  insertField.run(
    'field_death',
    team.id,
    'Death Overs Wide Yorkers',
    'Death Overs (16-20)',
    'Right-Arm Fast',
    'RHB',
    'Turf / Good Bounce',
    38,
    24,
    'Bowl wide outside off-stump yorkers. Protect straight boundaries + deep mid-wicket.',
    JSON.stringify(deathPositions),
    0,
    'usr_arjun',
    now
  );
}
