// Painting: the pitch, goals, players, ball, scoreboard HUD, banners and screens.
import { BALL_R, COLOURS, FONT, GOAL_DEPTH, GOAL_HALF, MATCH_SECONDS, PITCH, TEAM_AWAY, TEAM_HOME, VIEW_H, VIEW_W } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MID_X = (PITCH.left + PITCH.right) / 2;
const MID_Y = (PITCH.top + PITCH.bottom) / 2;

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function pitch() {
    // Mowing stripes.
    const stripeW = (PITCH.right - PITCH.left) / 12;
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? COLOURS.grassA : COLOURS.grassB;
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    ctx.strokeStyle = COLOURS.line;
    ctx.lineWidth = 3;
    // Boundary.
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(MID_X, PITCH.top);
    ctx.lineTo(MID_X, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(MID_X, MID_Y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLOURS.line;
    ctx.beginPath();
    ctx.arc(MID_X, MID_Y, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes.
    for (const left of [true, false]) {
      const x = left ? PITCH.left : PITCH.right - 150;
      ctx.strokeRect(x, MID_Y - 150, 150, 300);
      const sx = left ? PITCH.left : PITCH.right - 62;
      ctx.strokeRect(sx, MID_Y - 78, 62, 156);
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function goals() {
    for (const [gx, dir] of [[PITCH.left, -1], [PITCH.right, 1]]) {
      const x0 = gx + (dir < 0 ? -GOAL_DEPTH : 0);
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x0, MID_Y - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0 + (GOAL_DEPTH * i) / 4, MID_Y - GOAL_HALF);
        ctx.lineTo(x0 + (GOAL_DEPTH * i) / 4, MID_Y + GOAL_HALF);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0, MID_Y - GOAL_HALF + (GOAL_HALF * 2 * i) / 6);
        ctx.lineTo(x0 + GOAL_DEPTH, MID_Y - GOAL_HALF + (GOAL_HALF * 2 * i) / 6);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, MID_Y - GOAL_HALF);
      ctx.lineTo(gx + dir * GOAL_DEPTH, MID_Y - GOAL_HALF);
      ctx.lineTo(gx + dir * GOAL_DEPTH, MID_Y + GOAL_HALF);
      ctx.lineTo(gx, MID_Y + GOAL_HALF);
      ctx.stroke();
    }
  }

  function players(state) {
    for (const p of state.players) {
      const team = p.team === 'home' ? TEAM_HOME : TEAM_AWAY;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(p.x + 3, p.y + 13, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Body.
      ctx.fillStyle = team.shirt;
      ctx.strokeStyle = p.role === 'GK' ? '#ffd94d' : team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.faceX * 15, p.y + p.faceY * 15);
      ctx.stroke();
      // Number.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
    }
    // Ring around the controlled player.
    const c = state.players[state.controlled];
    if (c) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('YOU', c.x, c.y - 30);
    }
  }

  function ball(state) {
    const b = state.ball;
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(b.x + 3, b.y + BALL_R + 4, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(b.x - 2, b.y - 1, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x + 4, b.y + 3, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function hud(state, charge) {
    // Top bar.
    ctx.fillStyle = COLOURS.hud;
    ctx.fillRect(0, 0, VIEW_W, 72);
    ctx.fillStyle = COLOURS.hudPanel;
    ctx.fillRect(0, 72, VIEW_W, 4);
    ctx.textBaseline = 'middle';
    // Home side.
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAM_HOME.shirt;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(TEAM_HOME.name, 480, 32);
    ctx.fillStyle = COLOURS.text;
    ctx.font = 'bold 40px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, 640, 34);
    // Away side.
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAM_AWAY.shirt;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(TEAM_AWAY.name, 800, 32);
    // Clock.
    ctx.fillStyle = COLOURS.gold;
    ctx.font = 'bold 30px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText(fmtClock(state.clock), 1240, 34);
    ctx.fillStyle = COLOURS.muted;
    ctx.font = '15px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('SUNDAY LEAGUE STRIKERS', 40, 32);
    ctx.fillText('2:00 match · first to the whistle', 40, 56);
    // Shot-charge bar (only while charging).
    if (charge > 0) {
      const w = 220;
      const x = (VIEW_W - w) / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 8, 84, w + 16, 22);
      ctx.fillStyle = '#3a4a5a';
      ctx.fillRect(x, 90, w, 10);
      ctx.fillStyle = charge > 0.66 ? '#e5534b' : COLOURS.gold;
      ctx.fillRect(x, 90, w * charge, 10);
      ctx.fillStyle = COLOURS.text;
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('SHOT POWER', VIEW_W / 2, 88);
    }
  }

  function controlsHint() {
    ctx.fillStyle = 'rgba(16,24,32,0.72)';
    ctx.fillRect(0, VIEW_H - 30, VIEW_W, 30);
    ctx.fillStyle = COLOURS.muted;
    ctx.font = '14px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / arrows move · SPACE hold to charge, release to shoot · CLICK to pass · SHIFT sprint · P pause · R restart', VIEW_W / 2, VIEW_H - 14);
  }

  function banner(text, sub) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = COLOURS.banner;
    ctx.font = 'bold 92px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW_W / 2, VIEW_H / 2 - 20);
    if (sub) {
      ctx.fillStyle = COLOURS.text;
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillText(sub, VIEW_W / 2, VIEW_H / 2 + 52);
    }
  }

  function panel(title, lines, foot) {
    ctx.fillStyle = 'rgba(10,16,22,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = COLOURS.hudPanel;
    const w = 640;
    const h = 120 + lines.length * 34;
    const x = (VIEW_W - w) / 2;
    const y = (VIEW_H - h) / 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = COLOURS.gold;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = COLOURS.text;
    ctx.font = 'bold 40px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, VIEW_W / 2, y + 52);
    ctx.font = '21px ' + FONT;
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 106 + i * 34));
    if (foot) {
      ctx.fillStyle = COLOURS.muted;
      ctx.font = '16px ' + FONT;
      ctx.fillText(foot, VIEW_W / 2, y + h - 24);
    }
  }

  function resultLine(state) {
    const { home, away } = state.score;
    if (home > away) return ['YOU WIN!', `${TEAM_HOME.name} ${home} – ${away} ${TEAM_AWAY.name}`];
    if (away > home) return ['YOU LOSE', `${TEAM_HOME.name} ${home} – ${away} ${TEAM_AWAY.name}`];
    return ['DRAW', `${TEAM_HOME.name} ${home} – ${away} ${TEAM_AWAY.name}`];
  }

  return {
    draw(state, screen, charge = 0, best = null) {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#2c6b34';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      pitch();
      goals();
      players(state);
      ball(state);
      hud(state, charge);

      if (state.phase === 'goal' && screen === SCREEN_PLAY) {
        const scorer = state.scorer === 'home' ? TEAM_HOME : TEAM_AWAY;
        banner('GOAL!', `${scorer.name} score — ${state.score.home} : ${state.score.away}`);
      } else if (state.phase === 'kickoff' && screen === SCREEN_PLAY) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.fillStyle = COLOURS.text;
        ctx.font = 'bold 44px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('KICKOFF', VIEW_W / 2, VIEW_H / 2);
      }

      if (screen === SCREEN_PLAY) {
        controlsHint();
      } else if (screen === SCREEN_TITLE) {
        panel('SUNDAY LEAGUE STRIKERS', [
          'Ember Rovers (red, you) vs Harbour Blues (blue)',
          '5-a-side plus goalies · 2:00 on the clock · most goals wins',
          'Move with WASD or arrows · hold SPACE to charge a shot',
          'Click to pass toward the click · SHIFT to sprint',
        ], 'Press ENTER or click to kick off');
      } else if (screen === SCREEN_PAUSED) {
        panel('PAUSED', [`${TEAM_HOME.short} ${state.score.home} – ${state.score.away} ${TEAM_AWAY.short} · ${fmtClock(state.clock)} left`], 'Press P to resume · R to restart');
      } else if (screen === SCREEN_OVER) {
        const [title, score] = resultLine(state);
        const lines = [score, `Full time · ${MATCH_SECONDS / 60}:00 played`];
        if (best !== null) lines.push(`Best result so far: ${best}`);
        panel(title, lines, 'Press R to play again');
      }
    },
  };
}
