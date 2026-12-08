/**
 * Generates personalized skill-building tracks and daily fitness/accuracy exercises
 * based on a cricketer's selected role, batting hand, bowling style, and club stats.
 */

export const ROLE_OPTIONS = [
  'Batsman',
  'Batting All-rounder',
  'Bowling All-rounder',
  'All-rounder',
  'Bowler',
  'Wicketkeeper',
];

export const BATTING_STYLE_OPTIONS = ['Right-hand bat', 'Left-hand bat'];

export const BOWLING_STYLE_OPTIONS = [
  'Right-arm fast',
  'Right-arm medium-fast',
  'Left-arm fast',
  'Left-arm medium-fast',
  'Right-arm off-spin',
  'Right-arm leg-spin',
  'Left-arm orthodox spin',
  'Left-arm wrist spin',
  'Part-time / None',
];

export function classifyBowlingType(bowlingStyle = '') {
  const s = String(bowlingStyle || '').toLowerCase();
  if (!s || s.includes('none') || s.includes('part-time')) return 'none';
  if (s.includes('leg') || s.includes('wrist') || s.includes('chinaman') || s.includes('googly')) {
    return 'leg_spin';
  }
  if (s.includes('off') || s.includes('orthodox') || s.includes('finger') || s.includes('spin')) {
    return 'off_spin';
  }
  if (s.includes('medium')) return 'medium';
  if (s.includes('fast') || s.includes('pace') || s.includes('seam')) return 'fast';
  return 'medium';
}

const BATTING_SKILLS = [
  {
    title: 'Strike Rotation & Anti-Dot Game',
    tag: 'Batting IQ',
    detail: 'Drop-and-run soft hands into mid-wicket/point pockets so you never face 3+ consecutive dots.',
  },
  {
    title: 'Playing Late Under the Eyes',
    tag: 'Technique',
    detail: 'Let the ball come close to the front pad before committing; keep head still through contact.',
  },
  {
    title: 'Pick Your Scoring Zones vs Spin & Pace',
    tag: 'Matchups',
    detail: 'Pre-plan 1 safe boundary option (inside-out loft or sweep) and 2 low-risk single areas.',
  },
];

const KEEPER_SKILLS = [
  {
    title: 'Stay Low Through the Bounce',
    tag: 'Keeping',
    detail: 'Rise smoothly with the ball rather than standing up early, especially when standing up to spinners.',
  },
  {
    title: 'Soft Hands & Quick Leg-Side Gather',
    tag: 'Reflexes',
    detail: 'Track inside edges and down-leg wides cleanly by sliding laterally before transferring to the stumps.',
  },
  {
    title: 'Field & Angle Communication',
    tag: 'Leadership',
    detail: 'Call out subtle pace/turn cues to your bowler and adjust slip/short-third angles early.',
  },
];

const BOWLER_SKILLS_BY_TYPE = {
  fast: [
    {
      title: 'Seam Position & Wrist Behind the Ball',
      tag: 'Fast Bowling',
      detail: 'Lock the wrist upright at release to generate late swing/movement off the pitch instead of spraying wide.',
    },
    {
      title: 'Death-Overs Yorker & Hard-Length Plan',
      tag: 'Accuracy',
      detail: 'Practice hitting the base of off-stump and top-of-off from round/over the wicket under fatigue.',
    },
    {
      title: 'Disguised Slower Ball & Crease Discipline',
      tag: 'Variations',
      detail: 'Keep identical arm speed for off-cutters/back-of-the-hand slower balls while checking front-foot line.',
    },
  ],
  medium: [
    {
      title: 'Top-of-Off Wobble Seam Channel',
      tag: 'Medium Pace',
      detail: 'Hold a tight 4th-stump channel on a 6–7m length to induce edges without relying on pure express pace.',
    },
    {
      title: 'Cross-Seam & Cutter Change-Ups',
      tag: 'Variations',
      detail: 'Roll fingers down the side of the ball on slower turfs so hitters lose timing on lofted shots.',
    },
    {
      title: 'Bowling to Your Field Ring',
      tag: 'Execution',
      detail: 'Bowl strictly to the strong side of your field setup; avoid giving easy width outside off.',
    },
  ],
  off_spin: [
    {
      title: 'Over-Spin, Drift & Dip',
      tag: 'Off-Spin',
      detail: 'Rip over the top of the ball at 45° seam angle so it dips late before hitting the batter’s blind spot.',
    },
    {
      title: 'Arm Ball / Undercutter Variation',
      tag: 'Variations',
      detail: 'Slide the ball straight on from the same release point to trap batters playing for turn.',
    },
    {
      title: 'Crease Depth & Pace Modulation',
      tag: 'Control',
      detail: 'Vary speed from 78–88 km/h and use wider crease angles especially when bowling to left-handers.',
    },
  ],
  leg_spin: [
    {
      title: 'Consistent Stock Leg-Break Length',
      tag: 'Leg-Spin',
      detail: 'Prioritize landing 5 out of 6 balls on a tight good length before adding big turn or variations.',
    },
    {
      title: 'Googly & Top-Spinner Disguise',
      tag: 'Variations',
      detail: 'Keep shoulder rotation and release height identical while rotating the wrist cleanly behind the ear.',
    },
    {
      title: 'Target the Rough & Stump Line',
      tag: 'Attack',
      detail: 'Aim outside off/leg stump according to pitch grip so mis-hits go straight to deep mid-wicket or cover.',
    },
  ],
};

const DAILY_EXERCISES_BASE = [
  {
    name: '20-Min Core + Plank Circuit',
    schedule: '3 sets · 45s hold',
    goal: 'Fitness & Balance',
    detail: 'Front plank, side planks, Russian twists & hollow holds to keep your torso braced at crease & delivery.',
  },
  {
    name: 'Cone Agility & 20m Shuttle Sprints',
    schedule: '6 sprints · 20s rest',
    goal: 'Match Endurance',
    detail: 'Sharp turn-and-run between wickets plus 20m sprint bursts for quick singles and boundary saves.',
  },
  {
    name: 'Single-Ball Wall Catching & Reflexes',
    schedule: '50 catches / day',
    goal: 'Fielding & Hands',
    detail: 'One-hand tennis ball rebounds off a wall from 3m away to sharpen slip/close-in catching reflexes.',
  },
];

const BOWLER_DAILY_EXERCISES = {
  fast: [
    {
      name: 'Single-Leg RDL & Split-Squat Stability',
      schedule: '3 × 10 reps/leg',
      goal: 'Landing Power & Accuracy',
      detail: 'Prevents front-knee collapse at bracing stride so your release point stays consistent over 4 overs.',
    },
    {
      name: 'Resistance-Band Rotator Cuff Prehab',
      schedule: '3 × 15 reps',
      goal: 'Shoulder Protection',
      detail: 'External/internal shoulder rotations + scapular Y-T-W raises to prevent fast-bowling shoulder soreness.',
    },
    {
      name: '30-Ball Spot / Cone Target Drill',
      schedule: '30 balls (yorker + 4th stump)',
      goal: 'Pinpoint Accuracy',
      detail: 'Place a marker/shoe on off-stump yorker & good-length spots; track hit rate without a batter.',
    },
  ],
  medium: [
    {
      name: 'Run-Up Rhythm Bounds & Single-Leg Hops',
      schedule: '3 × 20m bounds',
      goal: 'Repeatable Action',
      detail: 'Builds elastic ankle/hip snap so every ball hits the crease at the exact same stride length.',
    },
    {
      name: 'Resistance-Band Shoulder & Upper-Back Work',
      schedule: '3 × 15 reps',
      goal: 'Over-After-Over Stamina',
      detail: 'Face pulls + external rotations keep arm speed high in the 3rd & 4th over.',
    },
    {
      name: 'One-Stump Target Bowling (Channel Drill)',
      schedule: '24 balls/day',
      goal: 'Line Discipline',
      detail: 'Bowl strictly at a single off-stump cone from 22 yards to cut down leg-side wides.',
    },
  ],
  off_spin: [
    {
      name: 'Finger & Wrist Forearm Squeeze + Ball Spin Drills',
      schedule: '3 × 20 reps + 40 spins',
      goal: 'Revs & Dip',
      detail: 'Toss a cricket ball vertically with max index/middle-finger rip to build spin RPMs and seam control.',
    },
    {
      name: 'Hip Mobility & Pivot Rotation Twists',
      schedule: '3 × 12 twists/side',
      goal: 'Body Follow-Through',
      detail: 'Keeps hip and chest driving squarely through the crease so the ball drifts and finishes sharply.',
    },
    {
      name: '2-Cone Length Accuracy Grid',
      schedule: '30 balls/day',
      goal: 'Flight & Length Control',
      detail: 'Alternate flat arm-balls and flighted top-spinners landing between two length cones.',
    },
  ],
  leg_spin: [
    {
      name: 'Wrist-Snap Flicks & Grip-Strength Putty/Squeeze',
      schedule: '50 flicks/day',
      goal: 'Sharp Wrist Turn',
      detail: 'Short 5m partner wrist-flick catches strengthen the 3rd/4th finger pivot for leg-breaks and googlies.',
    },
    {
      name: '30-Ball Target Mat Accuracy Session',
      schedule: '24 stock + 6 googlies',
      goal: 'Control Full Tosses & Drag-Downs',
      detail: 'Strict 4:1 ratio (4 stock leg-breaks to 1 variation) aimed at a 1m target zone outside off.',
    },
    {
      name: 'Thoracic Mobility & Glute Bridges',
      schedule: '3 × 15 reps',
      goal: 'High Release Point',
      detail: 'Strong glute drive helps you stay tall through the crease instead of dropping shoulder height.',
    },
  ],
};

const BATTING_DAILY_EXERCISES = [
  {
    name: 'Shadow Batting Balance & Trigger Checks',
    schedule: '50 shadow swings/day',
    goal: 'Bat Path & Footwork',
    detail: 'Practice front-foot drives, back-foot punches, and sweep alignment in front of a mirror for clean balance.',
  },
  {
    name: 'Forearm Twist & Wrist Roller Conditioning',
    schedule: '3 × 12 reps',
    goal: 'Bat Speed & Timing',
    detail: 'Builds top-hand control and bottom-hand power for clearing the inner ring late in the innings.',
  },
];

export function getPersonalizedCoachPlan({
  playerRole = 'All-rounder',
  battingStyle = 'Right-hand bat',
  bowlingStyle = 'Right-arm medium',
  myStats = null,
}) {
  const roleLower = String(playerRole || '').toLowerCase();
  const bowlType = classifyBowlingType(bowlingStyle);
  const isKeeper = roleLower.includes('keeper');
  const isPureBowler = roleLower === 'bowler';
  const isBattingFocus =
    roleLower.includes('batsman') ||
    roleLower.includes('batting') ||
    roleLower.includes('all-rounder');

  const skills = [];
  if (isKeeper) {
    skills.push(...KEEPER_SKILLS.slice(0, 2));
  }
  if (isBattingFocus || !isPureBowler) {
    const batPickCount = isPureBowler ? 1 : roleLower.includes('all-rounder') ? 2 : 3;
    skills.push(...BATTING_SKILLS.slice(0, batPickCount));
  }
  if (bowlType !== 'none' && BOWLER_SKILLS_BY_TYPE[bowlType]) {
    const bowlPickCount = roleLower.includes('batsman') ? 1 : 3;
    skills.push(...BOWLER_SKILLS_BY_TYPE[bowlType].slice(0, bowlPickCount));
  }

  // Personalize using live club match stats if present
  const statAlerts = [];
  if (myStats && myStats.matches > 0) {
    if ((myStats.wides || 0) + (myStats.no_balls || 0) >= 3) {
      statAlerts.push({
        title: 'Priority Fix: Extras Control',
        tag: 'From Your Stats',
        detail: `You bowled ${myStats.wides || 0} wides & ${myStats.no_balls || 0} no-balls recently — run the 24-ball single-stump channel drill before every match.`,
      });
    }
    if ((myStats.catches_dropped || 0) + (myStats.misfields || 0) >= 2) {
      statAlerts.push({
        title: 'Priority Fix: Clean Catching & Ground Pickups',
        tag: 'From Your Stats',
        detail: `${myStats.catches_dropped || 0} drops & ${myStats.misfields || 0} misfields logged — add 10 mins of close-range wall catches daily.`,
      });
    }
    if (isBattingFocus && myStats.balls_faced >= 20 && myStats.strike_rate < 110) {
      statAlerts.push({
        title: 'Priority Fix: Powerplay Strike Rate',
        tag: 'From Your Stats',
        detail: `Current SR is ${myStats.strike_rate} — practice drop-and-run singles plus 1 boundary release shot against pace & spin.`,
      });
    }
  }

  const dailyExercises = [...DAILY_EXERCISES_BASE];
  if (bowlType !== 'none' && BOWLER_DAILY_EXERCISES[bowlType]) {
    dailyExercises.unshift(...BOWLER_DAILY_EXERCISES[bowlType]);
  }
  if (isBattingFocus || isKeeper) {
    dailyExercises.push(...BATTING_DAILY_EXERCISES);
  }

  const bowlLabel =
    bowlType === 'leg_spin'
      ? 'Leg-Spin / Wrist Spin'
      : bowlType === 'off_spin'
      ? 'Off-Spin / Finger Spin'
      : bowlType === 'fast'
      ? 'Fast Bowling'
      : bowlType === 'medium'
      ? 'Medium-Fast Seam'
      : 'No Primary Bowling';

  return {
    headline: `${playerRole} · ${bowlLabel}`,
    subheadline: `${battingStyle}${bowlingStyle ? ` · ${bowlingStyle}` : ''}`,
    skills: [...statAlerts, ...skills],
    dailyExercises: dailyExercises.slice(0, 6),
  };
}
