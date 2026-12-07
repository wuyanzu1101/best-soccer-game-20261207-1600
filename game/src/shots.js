// The screenshot scenes behind ?shot=cover|goal|duel|fulltime. Each one plays the real
// rules forward from a fresh seeded world, steered by a simple autopilot (chase the ball,
// dribble at goal, shoot in range, pass when crowded), so every frame is what a short
// game really looks like and the same seed always gives the same frame.
import { PITCH, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_TACKLE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;
const MID_X = (PITCH.left + PITCH.right) / 2;
const MID_Y = (PITCH.top + PITCH.bottom) / 2;

/** Steer the controlled player: chase the ball, shoot in range, pass when crowded. */
function autopilot(world) {
  const s = world.state;
  const me = s.players[s.controlled];
  const ball = s.ball;
  const input = { move: { x: 0, y: 0 }, sprint: false, shootRelease: null, pass: null };
  if (!me) return input;
  const atkX = PITCH.right;
  if (ball.owner === me) {
    const dGoal = Math.abs(atkX - me.x);
    const inFront = Math.abs(MID_Y - me.y) < 240;
    if (dGoal < 480 && inFront) {
      input.shootRelease = 0.9;
      return input;
    }
    // Dribble toward goal, veering away from the nearest opponent and sprinting
    // clear when one closes in; pass to a team-mate in space instead of
    // running into the tackle.
    const opp = s.players.filter((p) => p.team === 'away' && p.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    const oppD = opp ? Math.hypot(opp.x - me.x, opp.y - me.y) : Infinity;
    let ty = MID_Y + Math.sin((me.x + me.y) * 0.01) * 60;
    if (opp && oppD < 130) ty = me.y + (me.y < opp.y ? -110 : 110);
    // Pass to a team-mate in space when crowded far from goal; near the goal,
    // shoot instead of passing.
    if (opp && oppD < 32 && dGoal > 480) {
      const mates = s.players.filter((p) => p.team === 'home' && p !== me && p.role !== 'GK');
      const mate = mates
        .map((m) => ({ m, space: Math.min(...s.players.filter((p) => p.team === 'away').map((f) => Math.hypot(f.x - m.x, f.y - m.y))) }))
        .sort((a, b) => b.space - a.space)[0];
      if (mate && mate.space > 120) {
        input.pass = { x: mate.m.x, y: mate.m.y };
        return input;
      }
    }
    const dx = atkX - me.x;
    const dy = ty - me.y;
    const len = Math.hypot(dx, dy) || 1;
    input.move = { x: dx / len, y: dy / len };
    input.sprint = dGoal > 420 || oppD < 150;
    return input;
  }
  // Chase the ball (or the carrier) with a little lead.
  const lead = 0.15;
  const tx = ball.x + (ball.vx || 0) * lead;
  const ty = ball.y + (ball.vy || 0) * lead;
  const dx = tx - me.x;
  const dy = ty - me.y;
  const len = Math.hypot(dx, dy) || 1;
  input.move = { x: dx / len, y: dy / len };
  input.sprint = len > 140;
  return input;
}

function run(world, seconds, until) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(SAMPLE, autopilot(world));
    if (until && until(events, world)) return true;
  }
  return false;
}

/**
 * Stage the named scene and return the screen to draw over it.
 * Unknown names stage the cover.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'goal') {
    run(world, 150, (events) => (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) !== 0);
    // Let the banner settle for half a second of real play.
    run(world, 0.5);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'duel') {
    const got = run(world, 90, (events, w) => {
      if ((events & EVENT_TACKLE) === 0) return false;
      return Math.abs(w.state.ball.x - MID_X) < 320;
    });
    if (!got) run(world, 6);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'fulltime') {
    world.setClock(6);
    run(world, 20, (events) => (events & EVENT_FULLTIME) !== 0);
    return { screen: SCREEN_OVER };
  }
  // cover: lively mid-play, scoreboard and clock clearly visible.
  run(world, 20);
  return { screen: SCREEN_PLAY };
}
