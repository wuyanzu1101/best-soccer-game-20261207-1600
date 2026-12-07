// The match itself: players, ball physics, tackles, passes, shots, goals and the clock.
// Everything runs in fixed 1/60 s steps so a seeded replay is deterministic.
import {
  BALL_R, GOAL_DEPTH, GOAL_HALF, GOAL_PAUSE, KICKOFF_PAUSE, MATCH_SECONDS,
  PITCH, STEP, TEAM_AWAY, TEAM_HOME,
} from './config.js';
import { range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_TACKLE = 8;
export const EVENT_KICK = 16;

const MID_X = (PITCH.left + PITCH.right) / 2;
const MID_Y = (PITCH.top + PITCH.bottom) / 2;
const OUT_SPEED = 215;
const SPRINT_SPEED = 305;
const GK_SPEED = 250;
const CONTROL_R = 30; // how close a player must be to take a loose ball
const TACKLE_R = 27;
const TACKLE_TIME = 0.8;
const BALL_FRICTION = 1.5;
const MAX_SHOT = 980;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Formation spots for one team, as fractions across the pitch from its own goal. */
function formationSpots(team) {
  const dir = team.attackX; // +1 attacks right, -1 attacks left
  const gx = dir > 0 ? PITCH.left : PITCH.right;
  const fx = (f) => (dir > 0 ? PITCH.left + f * (PITCH.right - PITCH.left) : PITCH.right - f * (PITCH.right - PITCH.left));
  return [
    { role: 'GK', x: gx + dir * 26, y: MID_Y },
    { role: 'DF', x: fx(0.2), y: MID_Y - 135 },
    { role: 'DF', x: fx(0.2), y: MID_Y + 135 },
    { role: 'MF', x: fx(0.38), y: MID_Y - 95 },
    { role: 'MF', x: fx(0.38), y: MID_Y + 95 },
    { role: 'FW', x: fx(0.47), y: MID_Y },
  ];
}

function makePlayer(team, index, spot) {
  return {
    team: team.key,
    name: team.short,
    role: spot.role,
    num: index + 1,
    x: spot.x,
    y: spot.y,
    homeX: spot.x,
    homeY: spot.y,
    vx: 0,
    vy: 0,
    faceX: team.attackX,
    faceY: 0,
    tackleT: 0,
    speed: spot.role === 'GK' ? GK_SPEED : OUT_SPEED,
  };
}

export function createWorld(rng) {
  const state = {
    players: [],
    ball: { x: MID_X, y: MID_Y, vx: 0, vy: 0, owner: null, lastTouch: null },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: 'play', // play | goal | kickoff | over
    phaseT: 0,
    scorer: null, // 'home' | 'away' while the GOAL banner shows
    controlled: 5, // index into players: the home forward at kickoff
    goals: [], // {team, at} log of goals this match
  };

  function resetPositions(kickoffTeam) {
    state.players = [];
    for (const [team, spots] of [[TEAM_HOME, formationSpots(TEAM_HOME)], [TEAM_AWAY, formationSpots(TEAM_AWAY)]]) {
      spots.forEach((spot, i) => state.players.push(makePlayer(team, i, spot)));
    }
    const fw = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    state.ball.x = MID_X;
    state.ball.y = MID_Y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = fw;
    state.ball.lastTouch = fw;
    state.controlled = kickoffTeam === 'home' ? 5 : nearestHomeToBall();
  }

  function nearestHomeToBall() {
    let best = 0;
    let bestD = Infinity;
    state.players.forEach((p, i) => {
      if (p.team !== 'home' || p.role === 'GK') return;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  function nearestToBall(team, excludeGK = false) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== team) continue;
      if (excludeGK && p.role === 'GK') continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function goalLineX(team) {
    // The x of the goal the team defends.
    return team === 'home' ? PITCH.left : PITCH.right;
  }
  function attackGoalX(team) {
    return team === 'home' ? PITCH.right : PITCH.left;
  }

  function kickBall(player, tx, ty, power) {
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / len) * power;
    state.ball.vy = (dy / len) * power;
    state.ball.owner = null;
    state.ball.lastTouch = player;
    player.faceX = dx / len;
    player.faceY = dy / len;
  }

  function shoot(player) {
    const gx = attackGoalX(player.team);
    const aimY = MID_Y + range(rng, -GOAL_HALF * 0.85, GOAL_HALF * 0.85);
    kickBall(player, gx, aimY, MAX_SHOT * range(rng, 0.82, 1));
    return EVENT_KICK;
  }

  function passTo(player, target) {
    const lead = 0.25;
    const tx = target.x + (target.vx || 0) * lead;
    const ty = target.y + (target.vy || 0) * lead;
    kickBall(player, tx, ty, 430);
    return EVENT_KICK;
  }

  function doGoal(scoringTeam) {
    if (scoringTeam === 'home') state.score.home += 1;
    else state.score.away += 1;
    state.goals.push({ team: scoringTeam, at: MATCH_SECONDS - state.clock });
    state.scorer = scoringTeam;
    state.phase = 'goal';
    state.phaseT = GOAL_PAUSE;
    return scoringTeam === 'home' ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  function kickoff(concedingTeam) {
    resetPositions(concedingTeam);
    state.phase = 'kickoff';
    state.phaseT = KICKOFF_PAUSE;
  }

  function movePlayer(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 4) {
      p.vx *= 0.8;
      p.vy *= 0.8;
    } else {
      p.vx = (dx / len) * speed;
      p.vy = (dy / len) * speed;
      p.faceX = dx / len;
      p.faceY = dy / len;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.left - GOAL_DEPTH, PITCH.right + GOAL_DEPTH);
    p.y = clamp(p.y + p.vy * dt, PITCH.top, PITCH.bottom);
  }

  function separatePlayers() {
    // Cheap pairwise push-apart so players never stand inside each other.
    const ps = state.players;
    for (let i = 0; i < ps.length; i += 1) {
      for (let j = i + 1; j < ps.length; j += 1) {
        const a = ps[i];
        const b = ps[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 30) {
          const push = (30 - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function aiTarget(p) {
    const ball = state.ball;
    const ownGoalX = goalLineX(p.team);
    const atkX = attackGoalX(p.team);
    const myTeamHasBall = ball.owner && ball.owner.team === p.team;
    const iHaveBall = ball.owner === p;

    if (p.role === 'GK') {
      // Shuffle along the goal line, tracking the ball; charge out at a close shot.
      const guardX = ownGoalX + (p.team === 'home' ? 30 : -30);
      const ballThreat = Math.abs(ball.x - ownGoalX) < 520 && ball.vx * (ownGoalX - ball.x) > 0;
      if (ballThreat && (!ball.owner || ball.owner.team !== p.team)) {
        const t = clamp(Math.abs(ball.vx) > 1 ? (ownGoalX - ball.x) / ball.vx : 0, 0, 1);
        return { x: guardX, y: clamp(ball.y + ball.vy * t, MID_Y - GOAL_HALF - 20, MID_Y + GOAL_HALF + 20), speed: GK_SPEED * 1.9 };
      }
      return { x: guardX, y: clamp(MID_Y + (ball.y - MID_Y) * 0.35, MID_Y - GOAL_HALF, MID_Y + GOAL_HALF), speed: GK_SPEED };
    }

    if (iHaveBall) {
      // Dribble toward the goal they attack, veering away from the nearest opponent,
      // and burst past a defender who closes in.
      let tx = atkX;
      let ty = MID_Y + Math.sin((p.x + p.y) * 0.01) * 60;
      const opp = nearestToBall(p.team === 'home' ? 'away' : 'home');
      const oppD = opp ? dist(p.x, p.y, opp.x, opp.y) : Infinity;
      if (opp && oppD < 120) ty = p.y + (p.y < opp.y ? -110 : 110);
      const burst = oppD < 100 ? 1.2 : 1.0;
      return { x: tx, y: clamp(ty, PITCH.top + 20, PITCH.bottom - 20), speed: p.speed * burst };
    }

    if (myTeamHasBall) {
      // Support: push up-field into space ahead of the ball carrier.
      const ahead = ball.owner.x + (p.team === 'home' ? 130 : -130);
      const lane = p.homeY + (ball.y - MID_Y) * 0.25;
      return { x: clamp(ahead + (p.homeX - MID_X) * 0.4, PITCH.left + 40, PITCH.right - 40), y: clamp(lane, PITCH.top + 20, PITCH.bottom - 20), speed: p.speed * 0.85 };
    }

    // Defending: the nearest outfield player presses the ball, the rest mark goal-side.
    const chaser = nearestToBall(p.team, true);
    if (chaser === p) {
      const lead = 0.12;
      const dBall = dist(p.x, p.y, ball.x, ball.y);
      // A defender closing in sets for the tackle instead of running through
      // the carrier: up close they slow down, so a burst of pace beats them.
      const speed = dBall < 40 ? p.speed * 0.9 : p.speed * 1.02;
      return { x: ball.x + (ball.vx || 0) * lead, y: ball.y + (ball.vy || 0) * lead, speed };
    }
    const gx = ownGoalX + (p.team === 'home' ? 150 : -150);
    return {
      x: clamp(ball.x * 0.55 + gx * 0.45, PITCH.left + 40, PITCH.right - 40),
      y: clamp(ball.y * 0.6 + p.homeY * 0.4, PITCH.top + 20, PITCH.bottom - 20),
      speed: p.speed * 0.85,
    };
  }

  function aiDecide(p, events) {
    const ball = state.ball;
    if (ball.owner !== p) return events;
    const atkX = attackGoalX(p.team);
    const dGoal = Math.abs(atkX - p.x);
    const dGoalY = Math.abs(MID_Y - p.y);
    // Shoot when close and roughly in front of goal.
    if (dGoal < 420 && dGoalY < 220 && rng() < 0.03) return events | shoot(p);
    // Pass when an opponent is breathing down their neck.
    const opp = nearestToBall(p.team === 'home' ? 'away' : 'home');
    if (opp && dist(p.x, p.y, opp.x, opp.y) < 55 && rng() < 0.015) {
      const mates = state.players.filter((m) => m.team === p.team && m !== p && m.role !== 'GK');
      const mate = mates[Math.floor(rng() * mates.length)];
      if (mate) return events | passTo(p, mate);
    }
    return events;
  }

  function stepBall(dt) {
    const ball = state.ball;
    let events = EVENT_NONE;
    if (ball.owner) {
      const o = ball.owner;
      const wobble = Math.sin((o.x * 0.7 + o.y) * 0.05) * 3;
      ball.x = o.x + o.faceX * 20 - o.faceY * wobble * 0.2;
      ball.y = o.y + o.faceY * 20 + o.faceX * wobble * 0.2;
      ball.vx = 0;
      ball.vy = 0;
      return events;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.max(0, 1 - BALL_FRICTION * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 8) {
      ball.vx = 0;
      ball.vy = 0;
    }

    // Goal posts: small circles at the mouth corners bounce the ball.
    for (const gx of [PITCH.left, PITCH.right]) {
      for (const py of [MID_Y - GOAL_HALF, MID_Y + GOAL_HALF]) {
        const dx = ball.x - gx;
        const dy = ball.y - py;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < BALL_R + 5) {
          const nx = dx / d;
          const ny = dy / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
          }
          ball.x = gx + nx * (BALL_R + 5);
          ball.y = py + ny * (BALL_R + 5);
        }
      }
    }

    const inMouth = Math.abs(ball.y - MID_Y) < GOAL_HALF - 2;
    // Top / bottom walls (the ball stays in play along the touchlines).
    if (ball.y < PITCH.top + BALL_R) {
      ball.y = PITCH.top + BALL_R;
      ball.vy = Math.abs(ball.vy) * 0.7;
    } else if (ball.y > PITCH.bottom - BALL_R) {
      ball.y = PITCH.bottom - BALL_R;
      ball.vy = -Math.abs(ball.vy) * 0.7;
    }
    // End walls, except through the goal mouths.
    if (ball.x < PITCH.left + BALL_R && !inMouth) {
      ball.x = PITCH.left + BALL_R;
      ball.vx = Math.abs(ball.vx) * 0.7;
    } else if (ball.x > PITCH.right - BALL_R && !inMouth) {
      ball.x = PITCH.right - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 0.7;
    }
    // Goals: the ball has crossed the line inside the mouth.
    if (ball.x < PITCH.left - GOAL_DEPTH + 4 && inMouth) return doGoal('away');
    if (ball.x > PITCH.right + GOAL_DEPTH - 4 && inMouth) return doGoal('home');
    // A goalie in the way parries a live shot: the ball bounces off them.
    if (ball.vx !== 0 || ball.vy !== 0) {
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 60) {
        for (const p of state.players) {
          if (p.role !== 'GK') continue;
          const dx = ball.x - p.x;
          const dy = ball.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.01 && d < BALL_R + 9) {
            const nx = dx / d;
            const ny = dy / d;
            const dot = ball.vx * nx + ball.vy * ny;
            if (dot < 0) {
              ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
              ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
              ball.x = p.x + nx * (BALL_R + 9);
              ball.y = p.y + ny * (BALL_R + 9);
            }
            break;
          }
        }
      }
    }
    // A loose ball that stops is picked up by the nearest player in reach.
    if (ball.vx === 0 && ball.vy === 0) {
      let best = null;
      let bestD = Infinity;
      for (const p of state.players) {
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best && bestD < CONTROL_R) {
        ball.owner = best;
        ball.lastTouch = best;
      }
    }
    return events;
  }

  function stepTackles(dt) {
    const ball = state.ball;
    if (!ball.owner) return EVENT_NONE;
    const owner = ball.owner;
    // A carrier bursting at pace cannot be tackled: sprinting beats the press.
    if (Math.hypot(owner.vx, owner.vy) > 260) {
      for (const p of state.players) p.tackleT = 0;
      return EVENT_NONE;
    }
    let events = EVENT_NONE;
    for (const p of state.players) {
      if (p.team === owner.team) continue;
      if (dist(p.x, p.y, owner.x, owner.y) < TACKLE_R) {
        p.tackleT += dt;
        if (p.tackleT >= TACKLE_TIME) {
          p.tackleT = 0;
          ball.owner = p;
          ball.lastTouch = p;
          events |= EVENT_TACKLE;
          break;
        }
      } else {
        p.tackleT = 0;
      }
    }
    return events;
  }

  function step(dt, input) {
    let events = EVENT_NONE;
    if (state.phase === 'over') return events;
    if (state.phase === 'goal' || state.phase === 'kickoff') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        if (state.phase === 'goal') kickoff(state.scorer === 'home' ? 'away' : 'home');
        else state.phase = 'play';
      }
      return events;
    }

    // The clock only runs while the ball is live.
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return EVENT_FULLTIME;
    }

    const controlled = state.players[state.controlled];
    // Controlled player: steer with the input, or stand off when no input.
    if (controlled && input) {
      const mv = input.move || { x: 0, y: 0 };
      const speed = (input.sprint ? SPRINT_SPEED : OUT_SPEED) * (state.ball.owner === controlled ? 0.92 : 1);
      controlled.vx = mv.x * speed;
      controlled.vy = mv.y * speed;
      if (mv.x !== 0 || mv.y !== 0) {
        controlled.faceX = mv.x;
        controlled.faceY = mv.y;
      }
      controlled.x = clamp(controlled.x + controlled.vx * dt, PITCH.left - GOAL_DEPTH, PITCH.right + GOAL_DEPTH);
      controlled.y = clamp(controlled.y + controlled.vy * dt, PITCH.top, PITCH.bottom);
    }

    // Everyone else plays their AI.
    state.players.forEach((p, i) => {
      if (i === state.controlled) return;
      const t = aiTarget(p);
      movePlayer(p, t.x, t.y, t.speed, dt);
    });
    // AI decisions (shoot / pass) for the away team and home teammates.
    for (const p of state.players) {
      if (p === controlled) continue;
      events |= aiDecide(p, EVENT_NONE);
    }

    // The controlled player's kick: shoot on release, pass on click.
    if (controlled && input && state.ball.owner === controlled) {
      if (input.shootRelease !== null && input.shootRelease !== undefined) {
        const power = 520 + input.shootRelease * 460;
        const gx = attackGoalX('home');
        const aimY = MID_Y + clamp((input.move ? input.move.y : 0) * 90, -GOAL_HALF * 0.8, GOAL_HALF * 0.8);
        kickBall(controlled, gx, aimY, power);
        events |= EVENT_KICK;
      } else if (input.pass) {
        kickBall(controlled, input.pass.x, input.pass.y, 430);
        events |= EVENT_KICK;
      }
    }
    // After a pass, control jumps to the home player nearest the ball.
    if (input && input.pass) state.controlled = nearestHomeToBall();

    events |= stepTackles(dt);
    events |= stepBall(dt);
    separatePlayers();

    // If the other team has the ball, control follows the nearest home player.
    // If a team-mate has it, control jumps to the carrier so you always drive the play.
    if (state.ball.owner) {
      if (state.ball.owner.team === 'away') state.controlled = nearestHomeToBall();
      else state.controlled = state.players.indexOf(state.ball.owner);
    }
    return events;
  }

  function reset() {
    state.score.home = 0;
    state.score.away = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'play';
    state.phaseT = 0;
    state.scorer = null;
    state.goals = [];
    resetPositions('home');
  }

  reset();
  return {
    state,
    reset,
    step,
    nearestHomeToBall,
    /** For shot staging: shorten the clock without touching anything else. */
    setClock(seconds) {
      state.clock = seconds;
    },
  };
}
