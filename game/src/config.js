// Fixed dimensions and tuning for Sunday League Strikers.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch sits below the scoreboard bar.
export const PITCH = {
  left: 70,
  top: 96,
  right: 1210,
  bottom: 664,
};
export const GOAL_HALF = 78; // half the mouth height, in px
export const GOAL_DEPTH = 26;
export const BALL_R = 9;

export const MATCH_SECONDS = 120; // a 2:00 match
export const GOAL_PAUSE = 2.2; // seconds the GOAL banner holds the game
export const KICKOFF_PAUSE = 1.2; // seconds of stillness after a kickoff reset

export const TEAM_HOME = {
  key: 'home',
  name: 'Ember Rovers',
  short: 'EMB',
  shirt: '#d93b2b',
  trim: '#ffffff',
  attackX: 1, // attacks the right-hand goal
};
export const TEAM_AWAY = {
  key: 'away',
  name: 'Harbour Blues',
  short: 'HAR',
  shirt: '#2b6fd9',
  trim: '#ffffff',
  attackX: -1, // attacks the left-hand goal
};

export const COLOURS = {
  grassA: '#3f9e4d',
  grassB: '#379146',
  line: 'rgba(255,255,255,0.92)',
  hud: '#101820',
  hudPanel: '#1b2836',
  text: '#f2f5f7',
  muted: '#9fb0bd',
  gold: '#f2c94c',
  banner: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'sunday-league-strikers.best';
