/**
 * Safe parser for CricHeroes scorecard URLs and copied CricHeroes scorecard text.
 */

const EXACT_ALLOWED_HOSTS = new Set([
  'cricheroes.com',
  'cricheroes.in',
  'crhero.link',
  'chshare.link',
  'crich.in',
  'cricheroes.page.link',
  'cricheroes.app.link',
  'cricheroes.onelink.me',
]);

export function isAllowedCricHeroesHost(hostname) {
  const h = String(hostname || '')
    .toLowerCase()
    .replace(/\.$/, '');
  if (!h) return false;
  if (EXACT_ALLOWED_HOSTS.has(h)) return true;
  return (
    h.endsWith('.cricheroes.com') ||
    h.endsWith('.cricheroes.in') ||
    h.endsWith('.crhero.link') ||
    h.endsWith('.chshare.link') ||
    h.endsWith('.crich.in')
  );
}

export function isValidCricHeroesUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      isAllowedCricHeroesHost(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Extracts and validates a CricHeroes URL from a raw link or WhatsApp/app share message.
 */
export function extractCricHeroesUrl(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) return null;

  const cleanCandidate = (raw) =>
    String(raw || '')
      .trim()
      .replace(/[.,);!?"']+$/, '');

  // 1. Look for explicit http(s) URLs anywhere in pasted share text
  const urlMatches = text.match(/https?:\/\/[^\s<>"']+/gi) || [];
  for (const raw of urlMatches) {
    const cleaned = cleanCandidate(raw);
    if (isValidCricHeroesUrl(cleaned)) return cleaned;
  }

  // 2. Fallback for bare domain links pasted without protocol (e.g. chshare.link/..., crhero.link/abc, cricheroes.in/...)
  const bareMatch = text.match(
    /(?:^|\s)((?:[\w-]+\.)?(?:cricheroes\.(?:com|in)|crhero\.link|chshare\.link|crich\.in|cricheroes\.(?:page|app)\.link|cricheroes\.onelink\.me)(?:\/[^\s<>"']*)?)/i
  );
  if (bareMatch) {
    const cleaned = `https://${cleanCandidate(bareMatch[1])}`;
    if (isValidCricHeroesUrl(cleaned)) return cleaned;
  }

  return null;
}

function findHtmlRedirectUrl(html, currentUrl) {
  let nextDataLinkUrl = null;
  const ndMatch = html.match(
    /<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (ndMatch) {
    try {
      const ndJson = JSON.parse(ndMatch[1]);
      nextDataLinkUrl = ndJson?.props?.pageProps?.link_data?.url || null;
    } catch {
      // Ignore malformed __NEXT_DATA__
    }
  }

  const candidates = [
    nextDataLinkUrl,
    html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i)?.[1],
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i)?.[1],
    html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"'\s>]+)/i)?.[1],
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1],
    html.match(/window\.location(?:\.href)?\s*=\s*["']([^"']+)["']/i)?.[1],
  ].filter(Boolean);

  for (const raw of candidates) {
    try {
      const resolved = new URL(raw, currentUrl).toString();
      if (resolved !== currentUrl && isValidCricHeroesUrl(resolved)) {
        return resolved;
      }
    } catch {
      // Ignore invalid HTML redirect target
    }
  }
  return null;
}

/**
 * Fetches a CricHeroes page safely, following up to 6 redirects only within allowed CricHeroes hosts.
 */
export async function fetchCricHeroesPage(startUrl) {
  let currentUrl = startUrl;
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  for (let hop = 0; hop < 6; hop += 1) {
    const resp = await fetch(currentUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
      headers,
    });

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) {
        return { finalUrl: currentUrl, status: resp.status, html: '', blocked: false };
      }
      const nextUrl = new URL(loc, currentUrl).toString();
      if (!isValidCricHeroesUrl(nextUrl)) {
        return {
          finalUrl: currentUrl,
          status: 400,
          html: '',
          blocked: false,
          unsafeRedirect: nextUrl,
        };
      }
      currentUrl = nextUrl;
      continue;
    }

    const html = await resp.text();
    const blocked =
      resp.status === 403 ||
      html.includes('cf-browser-verification') ||
      html.includes('Just a moment');

    if (resp.ok && !blocked && hop < 4) {
      const currentHost = new URL(currentUrl).hostname.toLowerCase();
      const isShortHost =
        currentHost.includes('crhero.link') ||
        currentHost.includes('chshare.link') ||
        currentHost.includes('crich.in') ||
        currentHost.includes('page.link') ||
        currentHost.includes('app.link') ||
        currentHost.includes('onelink.me');
      if (isShortHost) {
        const nextHtmlUrl = findHtmlRedirectUrl(html, currentUrl);
        if (nextHtmlUrl) {
          currentUrl = nextHtmlUrl;
          continue;
        }
      }
    }

    return { finalUrl: currentUrl, status: resp.status, html, blocked };
  }

  return { finalUrl: currentUrl, status: 508, html: '', blocked: false };
}

function unescapeNextFChunk(chunk) {
  return chunk
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
    .replace(/\\n/g, '\n');
}

function extractBalancedJsonObjects(text) {
  const results = [];
  const markers = [
    '"matchDetails":',
    '"scorecard":',
    '"teamA":',
    '"team_a":',
    '"batting":',
  ];

  for (const marker of markers) {
    let startIdx = text.indexOf(marker);
    while (startIdx !== -1) {
      const braceStart = text.indexOf('{', startIdx);
      if (braceStart !== -1) {
        let depth = 0;
        let inStr = false;
        let escaped = false;
        for (let i = braceStart; i < Math.min(text.length, braceStart + 250000); i += 1) {
          const ch = text[i];
          if (escaped) {
            escaped = false;
            continue;
          }
          if (ch === '\\' && inStr) {
            escaped = true;
            continue;
          }
          if (ch === '"') {
            inStr = !inStr;
            continue;
          }
          if (!inStr) {
            if (ch === '{') depth += 1;
            else if (ch === '}') {
              depth -= 1;
              if (depth === 0) {
                try {
                  results.push(JSON.parse(text.slice(braceStart, i + 1)));
                } catch {
                  // Ignore malformed partial object
                }
                break;
              }
            }
          }
        }
      }
      startIdx = text.indexOf(marker, startIdx + marker.length);
    }
  }
  return results;
}

function normalizeOvers(val) {
  if (val === undefined || val === null || val === '') return '0.0';
  const str = String(val).trim();
  const match = str.match(/\d+(?:\.\d+)?/);
  return match ? match[0] : '0.0';
}

function mergePlayerStat(map, rawName, partial) {
  const name = String(rawName || '').trim();
  if (!name || name.length < 2) return;
  const key = name.toLowerCase();
  const existing = map.get(key) || {
    player_name: name,
    runs: 0,
    balls_faced: 0,
    fours: 0,
    sixes: 0,
    not_out: false,
    overs_bowled: '0.0',
    runs_conceded: 0,
    wickets: 0,
    maidens: 0,
    wides: 0,
    no_balls: 0,
    catches: 0,
    run_outs: 0,
    stumpings: 0,
  };
  map.set(key, { ...existing, ...partial, player_name: existing.player_name });
}

function collectPlayersFromJsonObject(obj, playerMap, meta) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const item of obj) collectPlayersFromJsonObject(item, playerMap, meta);
    return;
  }

  if (obj.ground_name && !meta.ground) meta.ground = String(obj.ground_name);
  if (obj.ground && typeof obj.ground === 'string' && !meta.ground) meta.ground = obj.ground;
  if (obj.match_result && !meta.margin) meta.margin = String(obj.match_result);
  if (obj.win_by && !meta.margin) meta.margin = String(obj.win_by);
  if (obj.match_date && !meta.match_date) meta.match_date = String(obj.match_date).slice(0, 10);
  if (obj.team_a?.name && !meta.teamA) {
    meta.teamA = String(obj.team_a.name);
    if (obj.team_a.summary) meta.scoreA = String(obj.team_a.summary);
  }
  if (obj.team_b?.name && !meta.teamB) {
    meta.teamB = String(obj.team_b.name);
    if (obj.team_b.summary) meta.scoreB = String(obj.team_b.summary);
  }

  // Detect batting entry
  if (
    (obj.player_name || obj.batsman_name || obj.name) &&
    (obj.runs !== undefined || obj.run !== undefined) &&
    (obj.balls !== undefined || obj.ball !== undefined || obj.balls_faced !== undefined)
  ) {
    const pName = obj.player_name || obj.batsman_name || obj.name;
    const outStr = String(obj.how_to_out || obj.out_status || obj.dismissal || '').toLowerCase();
    mergePlayerStat(playerMap, pName, {
      runs: Number(obj.runs ?? obj.run) || 0,
      balls_faced: Number(obj.balls_faced ?? obj.balls ?? obj.ball) || 0,
      fours: Number(obj.fours ?? obj['4s']) || 0,
      sixes: Number(obj.sixes ?? obj['6s']) || 0,
      not_out: Boolean(obj.not_out || outStr.includes('not out')),
    });
  }

  // Detect bowling entry
  if (
    (obj.player_name || obj.bowler_name || obj.name) &&
    (obj.overs !== undefined || obj.over !== undefined || obj.balls_bowled !== undefined) &&
    (obj.wickets !== undefined || obj.wicket !== undefined)
  ) {
    const pName = obj.player_name || obj.bowler_name || obj.name;
    mergePlayerStat(playerMap, pName, {
      overs_bowled: normalizeOvers(obj.overs ?? obj.over),
      maidens: Number(obj.maidens ?? obj.maiden) || 0,
      runs_conceded: Number(obj.runs_conceded ?? obj.runs ?? obj.run) || 0,
      wickets: Number(obj.wickets ?? obj.wicket) || 0,
      wides: Number(obj.wides ?? obj.wide ?? obj.wd) || 0,
      no_balls: Number(obj.no_balls ?? obj.noball ?? obj.nb) || 0,
    });
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectPlayersFromJsonObject(val, playerMap, meta);
    }
  }
}

export function parseCricHeroesHtml(html, sourceUrl = '') {
  const meta = {
    opponent: '',
    ground: '',
    match_date: new Date().toISOString().slice(0, 10),
    format: 'T20',
    teamA: '',
    teamB: '',
    scoreA: '',
    scoreB: '',
    margin: '',
    notes: sourceUrl ? `Imported from ${sourceUrl}` : '',
  };

  // Extract from URL slug if available (e.g. /scorecard/12345/individual/team-a-vs-team-b)
  if (sourceUrl) {
    try {
      const pathSegments = new URL(sourceUrl).pathname.split('/').filter(Boolean);
      const vsSegment = [...pathSegments].reverse().find((seg) => /-vs-/i.test(seg));
      if (vsSegment) {
        const vsParts = decodeURIComponent(vsSegment).replace(/-/g, ' ').split(/\bvs\b/i);
        if (vsParts.length >= 2) {
          const toTitle = (s) =>
            s
              .trim()
              .replace(/\b\w/g, (c) => c.toUpperCase());
          meta.teamA = toTitle(vsParts[0]);
          meta.teamB = toTitle(vsParts.slice(1).join(' vs '));
        }
      }
    } catch {
      // Ignore malformed sourceUrl
    }
  }

  const title =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ||
    '';
  const desc =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    '';

  if (title) {
    const vsTitle = title.match(/(.+?)\s+vs\s+(.+?)(?:\s*[-|•]|$)/i);
    if (vsTitle) {
      meta.teamA = meta.teamA || vsTitle[1].trim();
      meta.teamB = meta.teamB || vsTitle[2].replace(/live.*|scorecard.*/i, '').trim();
    }
  }

  if (desc) {
    const scoreMatches = [...desc.matchAll(/(\d+\/\d+\s*\([^)]+\))/g)].map((m) => m[1]);
    if (scoreMatches[0]) meta.scoreA = scoreMatches[0];
    if (scoreMatches[1]) meta.scoreB = scoreMatches[1];
    const wonMatch = desc.match(/([^.,]+?\s+won\s+by\s+[^.,]+)/i);
    if (wonMatch) meta.margin = wonMatch[1].trim();
  }

  const playerMap = new Map();

  // 1. Check __NEXT_DATA__
  const nextDataMatch = html.match(
    /<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (nextDataMatch) {
    try {
      const parsed = JSON.parse(nextDataMatch[1]);
      collectPlayersFromJsonObject(parsed, playerMap, meta);
    } catch {
      // Continue to RSC chunks
    }
  }

  // 2. Check Next.js App Router self.__next_f.push chunks
  const nextFChunks = [...html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)].map((m) =>
    unescapeNextFChunk(m[1])
  );
  if (nextFChunks.length > 0) {
    const joined = nextFChunks.join('\n');
    for (const obj of extractBalancedJsonObjects(joined)) {
      collectPlayersFromJsonObject(obj, playerMap, meta);
    }
  }

  return {
    meta,
    players: [...playerMap.values()],
  };
}

function cleanExtractedPlayerName(raw) {
  let s = String(raw || '')
    .replace(/\t+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hasStar = s.includes('*') || /\bnot\s*out\b/i.test(s);
  // Strip role markers like (c), (wk), (vc)
  s = s.replace(/\((?:c|wk|vc|captain|sub)\)/gi, ' ');
  // Cut dismissal description if present (e.g. "c Kiran b Ravi", "c. Kiran b. Ravi", "b Ravi", "lbw b Ravi", "not out", "run out")
  const dismissalIdx = s.search(
    /\s+(?:not\s*out|c\.?\s*&\s*b\.?\s+|c\.?\s+|b\.?\s+|lbw\.?\b|st\.?\s+|run\s*out\b|hit\s*wicket\b|retired\b)/i
  );
  if (dismissalIdx > 0) {
    s = s.slice(0, dismissalIdx);
  }
  s = s.replace(/[*†]+/g, '').replace(/\s+/g, ' ').trim();
  return { name: s, notOut: hasStar };
}

function isNoiseScorecardLine(line) {
  return /^(?:batters?|batting|bowlers?|bowling|extras|total|did\s*not\s*bat|yet\s*to\s*bat|fall\s*of\s*wickets|powerplay|innings|scorecard|r\s+b\s+4s|o\s+m\s+r\s+w)/i.test(
    line.trim()
  );
}

/**
 * Parses pasted scorecard text from CricHeroes app/web (batting & bowling lines, tabular or multi-line).
 */
export function parseScorecardText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/[\t|•·—–]+/g, ' ')
        .replace(/\b(\d+)\.O\b/g, '$1.0')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean);

  const playerMap = new Map();
  const meta = {
    opponent: '',
    ground: '',
    match_date: new Date().toISOString().slice(0, 10),
    format: 'T20',
    teamA: '',
    teamB: '',
    scoreA: '',
    scoreB: '',
    margin: '',
  };

  let section = null; // 'batting' | 'bowling' | null
  let pendingPlayer = null; // { name, notOut }
  let pendingNums = [];

  const flushPendingNums = () => {
    if (!pendingPlayer || pendingNums.length < 4) {
      pendingNums = [];
      return;
    }
    const [n0, n1, n2, n3, , n5 = 0, n6 = 0] = pendingNums;
    const looksLikeOvers = String(n0).includes('.') && Number(n1) <= 10 && Number(n3) <= 10;
    if (section === 'bowling' || (section !== 'batting' && looksLikeOvers)) {
      mergePlayerStat(playerMap, pendingPlayer.name, {
        overs_bowled: normalizeOvers(n0),
        maidens: Number(n1) || 0,
        runs_conceded: Number(n2) || 0,
        wickets: Number(n3) || 0,
        wides: Number(n5) || 0,
        no_balls: Number(n6) || 0,
      });
    } else {
      mergePlayerStat(playerMap, pendingPlayer.name, {
        runs: Number(n0) || 0,
        balls_faced: Number(n1) || 0,
        fours: Number(n2) || 0,
        sixes: Number(n3) || 0,
        not_out: pendingPlayer.notOut,
      });
    }
    pendingPlayer = null;
    pendingNums = [];
  };

  for (const line of lines) {
    // Section switches
    if (/^(?:batters?|batting)\b/i.test(line) || /\bR\s+B\s+4s\s+6s\b/i.test(line)) {
      flushPendingNums();
      pendingPlayer = null;
      section = 'batting';
      continue;
    }
    if (/^(?:bowlers?|bowling)\b/i.test(line) || /\bO\s+M\s+R\s+W\b/i.test(line)) {
      flushPendingNums();
      pendingPlayer = null;
      section = 'bowling';
      continue;
    }

    // Match summary hints (e.g. "Vikings Of Guntur vs Strike Busters" and scores like "165/5 (20.0)")
    const vsLine = line.match(/^(.+?)\s+vs\s+(.+)$/i);
    if (vsLine && !meta.teamA && line.length < 90) {
      meta.teamA = vsLine[1].trim();
      meta.teamB = vsLine[2].replace(/[-|•].*$/, '').trim();
      if (!meta.opponent) meta.opponent = meta.teamB;
    }
    const scorePair = [...line.matchAll(/(\d+\/\d+\s*\([^)]+\))/g)].map((m) => m[1]);
    for (const sc of scorePair) {
      if (!meta.scoreA) meta.scoreA = sc;
      else if (!meta.scoreB && sc !== meta.scoreA) meta.scoreB = sc;
    }
    const wonLine = line.match(/(.+?\bwon by\b.+)/i);
    if (wonLine && !meta.margin) {
      meta.margin = wonLine[1].trim();
    }

    if (isNoiseScorecardLine(line)) {
      flushPendingNums();
      pendingPlayer = null;
      continue;
    }

    // Single-number line (when mobile browser splits table columns across lines)
    if (pendingPlayer && /^\d+(?:\.\d+)?$/.test(line)) {
      pendingNums.push(line);
      if (pendingNums.length >= 5) {
        flushPendingNums();
      }
      continue;
    }

    // Numbers-only row for pendingPlayer (e.g. "45 28 5 2 160.71" or "4.0 0 22 3 5.50")
    if (
      pendingPlayer &&
      /^\d+(?:\.\d+)?(?:\s+\d+(?:\.\d+)?){3,6}$/.test(line)
    ) {
      pendingNums = line.split(/\s+/);
      flushPendingNums();
      continue;
    }

    // Batting line with parens: e.g. "Rohit Sharma* 71 (46) 8 3" or "Gopi guduru b Ravi 45 (28) 5 2"
    const batParen = line.match(
      /^(.+?)\s+(\d{1,3})\s*\((\d{1,3})\)(?:\s+(\d{1,2})\s+(\d{1,2}))?(?:\s+\d+(?:\.\d+)?)?$/
    );
    if (batParen && /[A-Za-z]{2,}/.test(batParen[1])) {
      flushPendingNums();
      pendingPlayer = null;
      const [, prefix, runs, balls, fours = '0', sixes = '0'] = batParen;
      const cleaned = cleanExtractedPlayerName(prefix);
      if (cleaned.name.length >= 2) {
        mergePlayerStat(playerMap, cleaned.name, {
          runs: Number(runs),
          balls_faced: Number(balls),
          fours: Number(fours),
          sixes: Number(sixes),
          not_out: cleaned.notOut,
        });
      }
      continue;
    }

    // Dash-separated bowling figure: "Vikram Rao 4.0-0-24-2" or "4-0-24-2"
    const bowlDash = line.match(
      /^(.+?)\s+(\d+(?:\.[0-5])?)-(\d{1,2})-(\d{1,3})-(\d{1,2})\b/
    );
    if (bowlDash && /[A-Za-z]{2,}/.test(bowlDash[1])) {
      flushPendingNums();
      pendingPlayer = null;
      const [, prefix, overs, maidens, runsConceded, wickets] = bowlDash;
      const cleaned = cleanExtractedPlayerName(prefix);
      if (cleaned.name.length >= 2) {
        mergePlayerStat(playerMap, cleaned.name, {
          overs_bowled: normalizeOvers(overs),
          maidens: Number(maidens),
          runs_conceded: Number(runsConceded),
          wickets: Number(wickets),
        });
      }
      continue;
    }

    // Slash bowling summary: "Vikram Rao 3/22 (4.0)"
    const bowlSlash = line.match(
      /^(.+?)\s+(\d{1,2})\/(\d{1,3})\s*\((\d+(?:\.[0-5])?)\)/
    );
    if (bowlSlash && /[A-Za-z]{2,}/.test(bowlSlash[1])) {
      flushPendingNums();
      pendingPlayer = null;
      const [, prefix, wickets, runsConceded, overs] = bowlSlash;
      const cleaned = cleanExtractedPlayerName(prefix);
      if (cleaned.name.length >= 2) {
        mergePlayerStat(playerMap, cleaned.name, {
          overs_bowled: normalizeOvers(overs),
          runs_conceded: Number(runsConceded),
          wickets: Number(wickets),
        });
      }
      continue;
    }

    // Single-line row ending with 4..7 stat numbers (supports dismissal text in middle & 6-col batting with 0s + SR!)
    const rowTail = line.match(
      /^(.+?)\s+(\d+(?:\.[0-5])?)\s+(\d{1,3})\s+(\d{1,3})\s+(\d{1,2})(?:\s+(\d+(?:\.\d+)?))?(?:\s+(\d+(?:\.\d+)?))?(?:\s+(\d+(?:\.\d+)?))?$/
    );
    if (rowTail && /[A-Za-z]{2,}/.test(rowTail[1])) {
      flushPendingNums();
      pendingPlayer = null;
      const [, prefix, n0, n1, n2, n3, , n5 = '0', n6 = '0'] = rowTail;
      const cleaned = cleanExtractedPlayerName(prefix);
      if (cleaned.name.length >= 2) {
        const looksLikeOvers = n0.includes('.') && Number(n1) <= 10 && Number(n3) <= 10;
        if (section === 'bowling' || (section !== 'batting' && looksLikeOvers)) {
          mergePlayerStat(playerMap, cleaned.name, {
            overs_bowled: normalizeOvers(n0),
            maidens: Number(n1),
            runs_conceded: Number(n2),
            wickets: Number(n3),
            wides: Number(n5),
            no_balls: Number(n6),
          });
        } else {
          mergePlayerStat(playerMap, cleaned.name, {
            runs: Number(n0),
            balls_faced: Number(n1),
            fours: Number(n2),
            sixes: Number(n3),
            not_out: cleaned.notOut,
          });
        }
      }
      continue;
    }

    // Multi-line block: dismissal line following a pending player name
    if (
      pendingPlayer &&
      /^(?:not\s*out|c\s*&\s*b\b|c\s+|b\s+|lbw\b|st\s+|run\s*out\b|retired\b|hit\s*wicket\b)/i.test(
        line
      )
    ) {
      if (/\bnot\s*out\b/i.test(line)) pendingPlayer.notOut = true;
      continue;
    }

    // Otherwise, if line looks like a standalone player name, buffer it for the following stats lines
    if (/^[A-Za-z][A-Za-z\s.'()*†-]{1,36}$/.test(line) && !/\bvs\b/i.test(line)) {
      flushPendingNums();
      const cleaned = cleanExtractedPlayerName(line);
      if (cleaned.name.length >= 2) {
        pendingPlayer = cleaned;
        pendingNums = [];
      }
    }
  }

  flushPendingNums();

  return {
    meta,
    players: [...playerMap.values()],
  };
}

function tokenizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function compactName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function scoreNameMatch(playerName, memberName) {
  const pClean = String(playerName || '').toLowerCase().trim().replace(/\s+/g, ' ');
  const mClean = String(memberName || '').toLowerCase().trim().replace(/\s+/g, ' ');
  const pComp = compactName(playerName);
  const mComp = compactName(memberName);
  if (!pComp || !mComp) return 0;

  // 1. Exact full name or exact space-stripped match ("nagasai" <-> "Naga sai")
  if (pClean === mClean || pComp === mComp) {
    return 100;
  }

  const pTokens = tokenizeName(playerName);
  const mTokens = tokenizeName(memberName);
  if (pTokens.length === 0 || mTokens.length === 0) return 0;

  // 2. Leading multi-word join match (e.g. "Nagasai K" <-> "Naga Sai", or "Naga Sai Guduru" <-> "Nagasai")
  if (mComp.length >= 5 && pTokens[0] === mComp) return 90;
  if (pComp.length >= 5 && mTokens[0] === pComp) return 90;
  if (mComp.length >= 5 && pTokens.length >= 2 && `${pTokens[0]}${pTokens[1]}` === mComp) return 90;
  if (pComp.length >= 5 && mTokens.length >= 2 && `${mTokens[0]}${mTokens[1]}` === pComp) return 90;

  // 3. Reversed or subset multi-token match (all significant tokens of shorter name present in longer)
  const pSig = pTokens.filter((t) => t.length >= 3);
  const mSig = mTokens.filter((t) => t.length >= 3);
  if (pSig.length >= 2 && mSig.length >= 2) {
    const shorter = pSig.length <= mSig.length ? pSig : mSig;
    const longerSet = new Set(pSig.length <= mSig.length ? mSig : pSig);
    if (shorter.every((t) => longerSet.has(t))) {
      return 80;
    }
  }

  // 4. Exact first-name match (>= 4 chars) without substring prefix guesses (so "Ravi" never matches "Ravindra")
  const pFirst = pTokens[0];
  const mFirst = mTokens[0];
  if (pFirst && mFirst && pFirst.length >= 4 && pFirst === mFirst) {
    return 60;
  }

  return 0;
}

/**
 * Matches extracted scorecard player names to squad members with strict 1-to-1 best-match scoring:
 * - Prevents false prefix matches (e.g. "Ravi" will NOT match "Ravindra Bhaskar")
 * - Matches space variations cleanly (e.g. "nagasai" <-> "Naga sai")
 * - Prevents common tokens (like "Sai") from matching unrelated players when multiple candidates exist
 */
export function matchPlayersToSquad(extractedPlayers, squadMembers) {
  const candidates = [];

  extractedPlayers.forEach((p, pIdx) => {
    squadMembers.forEach((m) => {
      const score = scoreNameMatch(p.player_name, m.name);
      if (score > 0) {
        candidates.push({ pIdx, member: m, score });
      }
    });
  });

  // Sort highest score first so exact/compact matches always win over fuzzy first-name matches
  candidates.sort((a, b) => b.score - a.score);

  const assignedByPlayer = new Map();
  const usedMemberIds = new Set();

  for (const cand of candidates) {
    if (assignedByPlayer.has(cand.pIdx) || usedMemberIds.has(cand.member.id)) {
      continue;
    }

    // For fuzzy matches (score < 80), skip if tied with another squad member or another extracted player
    if (cand.score < 80) {
      const memberTie = candidates.some(
        (other) =>
          other.pIdx === cand.pIdx &&
          other.member.id !== cand.member.id &&
          !usedMemberIds.has(other.member.id) &&
          other.score >= cand.score
      );
      const playerTie = candidates.some(
        (other) =>
          other.member.id === cand.member.id &&
          other.pIdx !== cand.pIdx &&
          !assignedByPlayer.has(other.pIdx) &&
          other.score >= cand.score
      );
      if (memberTie || playerTie) {
        continue;
      }
    }

    assignedByPlayer.set(cand.pIdx, cand.member);
    usedMemberIds.add(cand.member.id);
  }

  return extractedPlayers.map((p, idx) => {
    const matched = assignedByPlayer.get(idx) || null;
    return {
      ...p,
      matched_user_id: matched ? matched.id : null,
      matched_user_name: matched ? matched.name : null,
    };
  });
}
