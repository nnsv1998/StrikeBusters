import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { requireAuth } from '../auth.js';
import { broadcastToTeam } from '../ws.js';
import {
  compactName,
  extractCricHeroesUrl,
  fetchCricHeroesPage,
  parseCricHeroesHtml,
  parseScorecardText,
  matchPlayersToSquad,
} from '../cricheroes.js';

const router = express.Router();
router.use(requireAuth);

function ballsToOvers(balls) {
  const whole = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${whole}.${rem}`;
}

function oversInputToBalls(oversInput) {
  if (oversInput === undefined || oversInput === null || oversInput === '') return 0;
  const str = String(oversInput).trim();
  if (!str) return 0;
  const [wholeStr, remStr = '0'] = str.split('.');
  const whole = Math.max(0, parseInt(wholeStr, 10) || 0);
  const rem = Math.min(5, Math.max(0, parseInt(remStr.slice(0, 1), 10) || 0));
  return whole * 6 + rem;
}

async function insertPlayerStats(tx, matchId, playerStats, validUsers) {
  if (!Array.isArray(playerStats)) return;
  const sql = `INSERT INTO player_match_stats (
    id, match_id, user_id, runs, balls_faced, fours, sixes, not_out,
    batting_chances, batting_chances_notes,
    balls_bowled, runs_conceded, wickets, maidens, wides, no_balls,
    catches, run_outs, stumpings, misfields, catches_dropped, stump_misses
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  for (const row of playerStats) {
    if (!row.user_id || !validUsers.has(row.user_id)) continue;
    const ballsBowled =
      row.balls_bowled !== undefined
        ? Math.max(0, parseInt(row.balls_bowled, 10) || 0)
        : oversInputToBalls(row.overs_bowled);

    await tx.run(
      sql,
      crypto.randomUUID(),
      matchId,
      row.user_id,
      Math.max(0, parseInt(row.runs, 10) || 0),
      Math.max(0, parseInt(row.balls_faced, 10) || 0),
      Math.max(0, parseInt(row.fours, 10) || 0),
      Math.max(0, parseInt(row.sixes, 10) || 0),
      row.not_out ? 1 : 0,
      Math.max(0, parseInt(row.batting_chances, 10) || 0),
      String(row.batting_chances_notes || '').trim(),
      ballsBowled,
      Math.max(0, parseInt(row.runs_conceded, 10) || 0),
      Math.max(0, parseInt(row.wickets, 10) || 0),
      Math.max(0, parseInt(row.maidens, 10) || 0),
      Math.max(0, parseInt(row.wides, 10) || 0),
      Math.max(0, parseInt(row.no_balls, 10) || 0),
      Math.max(0, parseInt(row.catches, 10) || 0),
      Math.max(0, parseInt(row.run_outs, 10) || 0),
      Math.max(0, parseInt(row.stumpings, 10) || 0),
      Math.max(0, parseInt(row.misfields, 10) || 0),
      Math.max(0, parseInt(row.catches_dropped, 10) || 0),
      Math.max(0, parseInt(row.stump_misses, 10) || 0)
    );
  }
}

router.get('/', async (req, res) => {
  const db = getDb();
  const teamId = req.user.team_id;

  const matches = await db.all(
    `SELECT m.*, u.name AS potm_name
     FROM matches m
     LEFT JOIN users u ON u.id = m.potm_user_id
     WHERE m.team_id = ?
     ORDER BY m.match_date DESC, m.created_at DESC`,
    teamId
  );

  const statRows = await db.all(
    `SELECT pms.*, u.name AS player_name, u.player_role, u.avatar_color
     FROM player_match_stats pms
     JOIN matches m ON m.id = pms.match_id
     JOIN users u ON u.id = pms.user_id
     WHERE m.team_id = ?`,
    teamId
  );

  const statsByMatch = new Map();
  for (const r of statRows) {
    if (!statsByMatch.has(r.match_id)) {
      statsByMatch.set(r.match_id, []);
    }
    statsByMatch.get(r.match_id).push({
      ...r,
      overs_display: ballsToOvers(r.balls_bowled),
    });
  }

  const enrichedMatches = matches.map((m) => ({
    ...m,
    player_stats: statsByMatch.get(m.id) || [],
  }));

  const members = await db.all(
    `SELECT id, name, player_role, batting_style, bowling_style, jersey_number, avatar_color
     FROM users WHERE team_id = ? AND is_active = 1 ORDER BY name ASC`,
    teamId
  );

  const careerMap = new Map();
  for (const member of members) {
    careerMap.set(member.id, {
      user_id: member.id,
      name: member.name,
      player_role: member.player_role,
      jersey_number: member.jersey_number,
      avatar_color: member.avatar_color,
      matches: 0,
      innings: 0,
      not_outs: 0,
      runs: 0,
      balls_faced: 0,
      high_score: 0,
      high_score_not_out: false,
      fours: 0,
      sixes: 0,
      thirties: 0,
      fifties: 0,
      batting_chances: 0,
      clean_innings: 0,
      balls_bowled: 0,
      runs_conceded: 0,
      wickets: 0,
      maidens: 0,
      wides: 0,
      no_balls: 0,
      best_wickets: 0,
      best_runs: 9999,
      catches: 0,
      run_outs: 0,
      stumpings: 0,
      misfields: 0,
      catches_dropped: 0,
      stump_misses: 0,
      potm_awards: 0,
    });
  }

  for (const m of matches) {
    if (m.potm_user_id && careerMap.has(m.potm_user_id)) {
      careerMap.get(m.potm_user_id).potm_awards += 1;
    }
  }

  const teamPrep = {
    wides: 0,
    no_balls: 0,
    misfields: 0,
    catches_dropped: 0,
    stump_misses: 0,
    batting_chances: 0,
  };

  for (const s of statRows) {
    teamPrep.wides += s.wides || 0;
    teamPrep.no_balls += s.no_balls || 0;
    teamPrep.misfields += s.misfields || 0;
    teamPrep.catches_dropped += s.catches_dropped || 0;
    teamPrep.stump_misses += s.stump_misses || 0;
    teamPrep.batting_chances += s.batting_chances || 0;

    const c = careerMap.get(s.user_id);
    if (!c) continue;
    c.matches += 1;
    const batted = s.balls_faced > 0 || s.runs > 0 || s.not_out;
    if (batted) {
      c.innings += 1;
      if (s.not_out) c.not_outs += 1;
      if ((s.batting_chances || 0) === 0) c.clean_innings += 1;
    }
    c.runs += s.runs;
    c.balls_faced += s.balls_faced;
    c.fours += s.fours;
    c.sixes += s.sixes;
    c.batting_chances += s.batting_chances || 0;

    if (s.runs > c.high_score || (s.runs === c.high_score && s.not_out && !c.high_score_not_out)) {
      c.high_score = s.runs;
      c.high_score_not_out = Boolean(s.not_out);
    }
    if (s.runs >= 50) c.fifties += 1;
    else if (s.runs >= 30) c.thirties += 1;

    c.balls_bowled += s.balls_bowled;
    c.runs_conceded += s.runs_conceded;
    c.wickets += s.wickets;
    c.maidens += s.maidens;
    c.wides += s.wides || 0;
    c.no_balls += s.no_balls || 0;

    if (s.balls_bowled > 0) {
      if (
        s.wickets > c.best_wickets ||
        (s.wickets === c.best_wickets && s.runs_conceded < c.best_runs)
      ) {
        c.best_wickets = s.wickets;
        c.best_runs = s.runs_conceded;
      }
    }

    c.catches += s.catches;
    c.run_outs += s.run_outs;
    c.stumpings += s.stumpings;
    c.misfields += s.misfields || 0;
    c.catches_dropped += s.catches_dropped || 0;
    c.stump_misses += s.stump_misses || 0;
  }

  const leaderboard = [...careerMap.values()].map((c) => {
    const dismissals = c.innings - c.not_outs;
    const batting_avg = dismissals > 0 ? Number((c.runs / dismissals).toFixed(2)) : c.runs;
    const strike_rate = c.balls_faced > 0 ? Number(((c.runs / c.balls_faced) * 100).toFixed(1)) : 0;
    const economy = c.balls_bowled > 0 ? Number(((c.runs_conceded / c.balls_bowled) * 6).toFixed(2)) : 0;
    const bowling_avg = c.wickets > 0 ? Number((c.runs_conceded / c.wickets).toFixed(2)) : 0;
    const extras_conceded = c.wides + c.no_balls;
    const fielding_errors = c.misfields + c.catches_dropped + c.stump_misses;
    const mvp_points =
      c.runs +
      c.wickets * 20 +
      (c.catches + c.run_outs + c.stumpings) * 10 +
      c.potm_awards * 25;

    const badges = [];
    if (c.fifties > 0) badges.push('Half-Centurion');
    if (c.best_wickets >= 3) badges.push('3-Fer Hunter');
    if (c.sixes >= 3) badges.push('Six Machine');
    if (c.clean_innings >= 1 && c.runs >= 30) badges.push('Clean Knock');
    if (c.catches + c.run_outs + c.stumpings >= 2 && fielding_errors === 0) badges.push('Safe Hands');
    if (c.balls_bowled >= 18 && extras_conceded <= 1) badges.push('Line Master');
    if (c.potm_awards > 0) badges.push('POTM Winner');

    return {
      ...c,
      batting_avg,
      strike_rate,
      overs_bowled: ballsToOvers(c.balls_bowled),
      economy,
      bowling_avg,
      best_bowling: c.balls_bowled > 0 ? `${c.best_wickets}/${c.best_runs}` : '-',
      extras_conceded,
      fielding_errors,
      mvp_points,
      badges,
    };
  });

  leaderboard.sort((a, b) => b.mvp_points - a.mvp_points || b.runs - a.runs);

  const team_record = {
    played: matches.length,
    won: matches.filter((m) => m.result === 'won').length,
    lost: matches.filter((m) => m.result === 'lost').length,
    tied: matches.filter((m) => m.result === 'tied' || m.result === 'no_result').length,
  };
  team_record.win_pct =
    team_record.played > 0 ? Math.round((team_record.won / team_record.played) * 100) : 0;

  res.json({
    team_record,
    team_prep: teamPrep,
    leaderboard,
    matches: enrichedMatches,
  });
});

router.post('/matches', async (req, res) => {
  const {
    title,
    opponent,
    ground,
    match_date,
    format = 'T20',
    overs_limit = 20,
    team_score = '',
    opponent_score = '',
    result = 'won',
    margin = '',
    potm_user_id = null,
    notes = '',
    player_stats = [],
  } = req.body || {};

  if (!opponent || !ground) {
    return res.status(400).json({ error: 'Opponent and ground are required.' });
  }

  const db = getDb();
  const teamId = req.user.team_id;
  const team = await db.get('SELECT name FROM teams WHERE id = ?', teamId);
  const validUsers = new Set(
    (await db.all('SELECT id FROM users WHERE team_id = ?', teamId)).map((u) => u.id)
  );

  const matchId = `match_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const matchTitle = String(title || `${team.name} vs ${opponent}`).trim();
  const safePotm = potm_user_id && validUsers.has(potm_user_id) ? potm_user_id : null;

  await db.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO matches (id, team_id, title, opponent, ground, match_date, format, overs_limit, team_score, opponent_score, result, margin, potm_user_id, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      matchId,
      teamId,
      matchTitle,
      String(opponent).trim(),
      String(ground).trim(),
      match_date || now.slice(0, 10),
      String(format).trim(),
      Math.max(1, parseInt(overs_limit, 10) || 20),
      String(team_score || '').trim(),
      String(opponent_score || '').trim(),
      ['won', 'lost', 'tied', 'no_result'].includes(result) ? result : 'won',
      String(margin || '').trim(),
      safePotm,
      String(notes || '').trim(),
      req.user.id,
      now
    );

    await insertPlayerStats(tx, matchId, player_stats, validUsers);
  });

  broadcastToTeam(teamId, 'stats_updated', { match_id: matchId });
  res.status(201).json({ id: matchId });
});

router.patch('/matches/:id', async (req, res) => {
  const db = getDb();
  const match = await db.get(
    'SELECT * FROM matches WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!match) {
    return res.status(404).json({ error: 'Match not found.' });
  }

  const {
    opponent,
    ground,
    match_date,
    format,
    team_score,
    opponent_score,
    result,
    margin,
    potm_user_id,
    notes,
    player_stats,
  } = req.body || {};

  const team = await db.get('SELECT name FROM teams WHERE id = ?', req.user.team_id);
  const validUsers = new Set(
    (await db.all('SELECT id FROM users WHERE team_id = ?', req.user.team_id)).map((u) => u.id)
  );
  const nextOpponent =
    opponent !== undefined ? String(opponent).trim() || match.opponent : match.opponent;
  const safePotm =
    potm_user_id !== undefined
      ? potm_user_id && validUsers.has(potm_user_id)
        ? potm_user_id
        : null
      : match.potm_user_id;

  await db.transaction(async (tx) => {
    await tx.run(
      `UPDATE matches
       SET title = ?, opponent = ?, ground = ?, match_date = ?, format = ?, team_score = ?, opponent_score = ?, result = ?, margin = ?, potm_user_id = ?, notes = ?
       WHERE id = ?`,
      `${team.name} vs ${nextOpponent}`,
      nextOpponent,
      ground !== undefined ? String(ground).trim() || match.ground : match.ground,
      match_date !== undefined ? String(match_date).trim() : match.match_date,
      format !== undefined ? String(format).trim() : match.format,
      team_score !== undefined ? String(team_score).trim() : match.team_score,
      opponent_score !== undefined ? String(opponent_score).trim() : match.opponent_score,
      result !== undefined && ['won', 'lost', 'tied', 'no_result'].includes(result)
        ? result
        : match.result,
      margin !== undefined ? String(margin).trim() : match.margin,
      safePotm,
      notes !== undefined ? String(notes).trim() : match.notes,
      match.id
    );

    if (Array.isArray(player_stats)) {
      await tx.run('DELETE FROM player_match_stats WHERE match_id = ?', match.id);
      await insertPlayerStats(tx, match.id, player_stats, validUsers);
    }
  });

  broadcastToTeam(req.user.team_id, 'stats_updated', { match_id: match.id });
  res.json({ ok: true });
});

router.delete('/matches/:id', async (req, res) => {
  const db = getDb();
  const match = await db.get(
    'SELECT * FROM matches WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!match) {
    return res.status(404).json({ error: 'Match not found.' });
  }

  const isLead = ['captain', 'admin'].includes(req.user.role);
  if (!isLead && match.created_by !== req.user.id) {
    return res
      .status(403)
      .json({ error: 'Only the match logger or captain/admin can delete this match.' });
  }

  await db.run('DELETE FROM matches WHERE id = ?', match.id);
  broadcastToTeam(req.user.team_id, 'stats_updated', { deleted_match_id: match.id });
  res.json({ ok: true });
});

router.post('/parse-cricheroes', async (req, res) => {
  const { url = '', raw_text = '' } = req.body || {};
  const trimmedUrl = String(url || '').trim();
  const trimmedText = String(raw_text || '').trim();

  if (!trimmedUrl && !trimmedText) {
    return res
      .status(400)
      .json({ error: 'Paste a CricHeroes scorecard link or scorecard text.' });
  }

  const db = getDb();
  const team = await db.get('SELECT name FROM teams WHERE id = ?', req.user.team_id);
  const members = await db.all(
    'SELECT id, name, player_role FROM users WHERE team_id = ? AND is_active = 1',
    req.user.team_id
  );

  let parsed = {
    meta: {
      opponent: '',
      ground: '',
      match_date: new Date().toISOString().slice(0, 10),
      format: 'T20',
      teamA: '',
      teamB: '',
      scoreA: '',
      scoreB: '',
      margin: '',
      notes: '',
    },
    players: [],
  };
  let urlWarning = '';

  let resolvedUrl = '';
  if (trimmedUrl) {
    resolvedUrl = extractCricHeroesUrl(trimmedUrl) || '';
    if (!resolvedUrl) {
      return res.status(400).json({
        error:
          'Please enter a valid CricHeroes link (chshare.link, crhero.link, cricheroes.in, cricheroes.com, or WhatsApp share text with the link).',
      });
    }

    try {
      const fetched = await fetchCricHeroesPage(resolvedUrl);
      if (fetched.unsafeRedirect) {
        return res.status(400).json({
          error: 'Link redirected outside CricHeroes. Please paste the direct CricHeroes URL or scorecard text.',
        });
      }
      resolvedUrl = fetched.finalUrl || resolvedUrl;
      if (fetched.blocked) {
        parsed = parseCricHeroesHtml('', resolvedUrl);
        urlWarning =
          'CricHeroes blocked cloud server link reading (Cloudflare). Open the scorecard on your phone/browser, select & copy the Batting/Bowling scorecard text, and paste it below to extract & auto-match all players.';
      } else if (fetched.status < 200 || fetched.status >= 300) {
        parsed = parseCricHeroesHtml('', resolvedUrl);
        urlWarning = `CricHeroes returned HTTP ${fetched.status}. You can paste the copied scorecard text below instead.`;
      } else {
        parsed = parseCricHeroesHtml(fetched.html, resolvedUrl);
        if (parsed.players.length === 0) {
          urlWarning =
            'Loaded match header from the link, but CricHeroes loads player tables in the browser—copy & paste the scorecard text below to import all player stats.';
        }
      }
    } catch (err) {
      urlWarning = `Could not fetch CricHeroes link (${err.message}). Paste the scorecard text below instead.`;
    }
  }

  // Also check share message text around the URL for team/result hints if missing
  if (trimmedUrl && !parsed.meta.teamA && !parsed.meta.opponent) {
    const shareTextParsed = parseScorecardText(trimmedUrl);
    if (shareTextParsed.meta.opponent) {
      parsed.meta.opponent = shareTextParsed.meta.opponent;
    }
    if (shareTextParsed.meta.margin && !parsed.meta.margin) {
      parsed.meta.margin = shareTextParsed.meta.margin;
    }
  }

  if (trimmedText) {
    const textParsed = parseScorecardText(trimmedText);
    parsed.meta = {
      ...parsed.meta,
      teamA: textParsed.meta.teamA || parsed.meta.teamA,
      teamB: textParsed.meta.teamB || parsed.meta.teamB,
      scoreA: textParsed.meta.scoreA || parsed.meta.scoreA,
      scoreB: textParsed.meta.scoreB || parsed.meta.scoreB,
      ground: textParsed.meta.ground || parsed.meta.ground,
      match_date: textParsed.meta.match_date || parsed.meta.match_date,
      opponent: textParsed.meta.opponent || parsed.meta.opponent,
      margin: textParsed.meta.margin || parsed.meta.margin,
    };
    if (textParsed.players.length > 0) {
      parsed.players = textParsed.players;
      urlWarning = '';
    }
  }

  // Determine opponent, our team, scores & match result relative to our club name
  const clubComp = compactName((team?.name || '').replace(/\bXI\b/gi, ''));
  const teamA = parsed.meta.teamA || '';
  const teamB = parsed.meta.teamB || '';
  const teamAComp = compactName(teamA);
  const teamBComp = compactName(teamB);
  const matchesClub = (tComp) =>
    Boolean(
      clubComp &&
        tComp &&
        (tComp === clubComp ||
          tComp.includes(clubComp) ||
          clubComp.includes(tComp))
    );

  let ourTeamName = '';
  let opponent = parsed.meta.opponent || teamB || teamA || '';
  let team_score = parsed.meta.scoreA || '';
  let opponent_score = parsed.meta.scoreB || '';

  if (teamA && teamB && clubComp) {
    const aMatchesUs = matchesClub(teamAComp);
    const bMatchesUs = matchesClub(teamBComp);
    if (bMatchesUs && !aMatchesUs) {
      ourTeamName = teamB;
      opponent = teamA;
      team_score = parsed.meta.scoreB || '';
      opponent_score = parsed.meta.scoreA || '';
    } else if (aMatchesUs && !bMatchesUs) {
      ourTeamName = teamA;
      opponent = teamB;
    }
  }

  // If the scorecard contained both innings & we identified our club, keep only our team's players
  let relevantPlayers = parsed.players;
  if (ourTeamName && parsed.players.some((p) => p.team_name)) {
    const ourComp = compactName(ourTeamName);
    const filtered = parsed.players.filter((p) => compactName(p.team_name) === ourComp);
    if (filtered.length > 0) {
      relevantPlayers = filtered;
    }
  }

  const marginLower = String(parsed.meta.margin || '').toLowerCase();
  let matchResult = 'won';
  if (/\btied\b/i.test(marginLower)) {
    matchResult = 'tied';
  } else if (/\bno\s*result\b|\babandoned\b/i.test(marginLower)) {
    matchResult = 'no_result';
  } else if (
    opponent &&
    marginLower.includes('won by') &&
    compactName(marginLower).startsWith(compactName(opponent))
  ) {
    matchResult = 'lost';
  }

  const matchedPlayers = matchPlayersToSquad(relevantPlayers, members);

  res.json({
    warning: urlWarning,
    resolved_url: resolvedUrl,
    match: {
      opponent,
      ground: parsed.meta.ground || '',
      match_date: parsed.meta.match_date || new Date().toISOString().slice(0, 10),
      format: parsed.meta.format || 'T20',
      team_score,
      opponent_score,
      result: matchResult,
      margin: parsed.meta.margin || '',
      notes: parsed.meta.notes || (resolvedUrl ? `CricHeroes: ${resolvedUrl}` : ''),
    },
    extracted_players: matchedPlayers,
  });
});

export default router;
