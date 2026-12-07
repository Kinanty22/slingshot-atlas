// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between five
// screens: title, play, atlas map, paused and voyage over.
//
// ?seed=N fixes the dealt sky. ?shot=cover|orbit|map|landing (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createWorld, EVENT_ANOMALY, EVENT_LAND, EVENT_MEDAL, EVENT_OVER, EVENT_SLINGSHOT, EVENT_STORM, MODE_ENDLESS, MODE_EXPEDITION, MODE_TRIAL, STEP } from './world.js';
import { ACTION_CONFIRM, ACTION_LAND, ACTION_MAP, ACTION_NEXT, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_MAP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}

function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); }
  catch { /* storage can be off: the best then lasts this visit only */ }
}

/** Canvas pixel (1280x720 space) of a mouse event, whatever the element's size. */
function toGameCoords(click) {
  const r = canvas.getBoundingClientRect();
  return { x: click.x * (1280 / r.width), y: click.y * (720 / r.height) };
}

/** The planet of the current system under a game-space point, if any. */
function planetAt(state, gx, gy) {
  let best = null, bestD = Infinity;
  for (const p of state.planets) {
    if (p.system !== state.systemIndex) continue;
    const sx = p.x - state.ship.x + 640, sy = p.y - state.ship.y + 360;
    const d = Math.hypot(gx - sx, gy - sy);
    if (d < p.size + 26 && d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/** The system under a map-screen point, if any (same layout as the atlas draws). */
function systemAt(state, gx, gy) {
  const cx = 640, cy = 400, scale = 0.52;
  let best = null, bestD = Infinity;
  for (const sys of state.systems) {
    const x = cx + sys.x * scale, y = cy + sys.y * scale;
    const d = Math.hypot(gx - x, gy - y);
    if (d < 16 && d < bestD) { bestD = d; best = sys; }
  }
  return best;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) { status.textContent = message; }

  function startGame(mode) {
    world.reset(mode);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Playing ${mode}. Click a planet to orbit it.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) { best = world.state.score; saveBest(best); }
    announce(`Voyage over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_LAND) audio.land();
    if (events & EVENT_SLINGSHOT) audio.release();
    if (events & EVENT_ANOMALY) audio.anomaly();
    if (events & EVENT_STORM) audio.storm();
    if (events & EVENT_MEDAL) audio.medal();
    if (events & EVENT_OVER) endGame();
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    const g = toGameCoords(click);
    const s = world.state;
    audio.unlock();
    if (screen === SCREEN_TITLE) {
      // Mode cards: three boxes centred at x 250/520/790, y 440-536.
      if (g.y >= 440 && g.y <= 536) {
        if (g.x >= 130 && g.x <= 370) startGame(MODE_EXPEDITION);
        else if (g.x >= 400 && g.x <= 640) startGame(MODE_ENDLESS);
        else if (g.x >= 670 && g.x <= 910) startGame(MODE_TRIAL);
      }
      return;
    }
    if (screen === SCREEN_OVER) { startGame(s.mode); return; }
    if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; return; }
    if (screen === SCREEN_MAP) {
      const sys = systemAt(s, g.x, g.y);
      if (sys) { world.jumpToSystem(sys.id); screen = SCREEN_PLAY; audio.click(); }
      return;
    }
    // Play screen.
    if (s.orbit) {
      // In orbit: any click releases — except the LAND strip at bottom-left.
      if (g.x >= 16 && g.x <= 346 && g.y >= 620 && g.y <= 704) {
        handleEvents(world.land(s.orbit.planet));
      } else {
        handleEvents(world.slingshotRelease());
      }
      return;
    }
    const p = planetAt(s, g.x, g.y);
    if (p) {
      if (world.capture(p)) audio.capture();
      else announce(`${p.name} is out of reach — drift closer first.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const s = world.state;
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startGame(MODE_EXPEDITION);
      else if (screen === SCREEN_OVER) startGame(s.mode);
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      else if (screen === SCREEN_PLAY && s.orbit) handleEvents(world.slingshotRelease());
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_MAP) {
      if (screen === SCREEN_PLAY) screen = SCREEN_MAP;
      else if (screen === SCREEN_MAP) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_LAND && screen === SCREEN_PLAY && s.orbit) {
      handleEvents(world.land(s.orbit.planet));
    }
    if (actions & ACTION_NEXT && screen === SCREEN_PLAY) {
      world.jumpToSystem((s.systemIndex + 1) % 48);
    }
    // Number keys pick a mode on the title screen.
    if (screen === SCREEN_TITLE) {
      if (input.keys.has('Digit1')) startGame(MODE_EXPEDITION);
      else if (input.keys.has('Digit2')) startGame(MODE_ENDLESS);
      else if (input.keys.has('Digit3')) startGame(MODE_TRIAL);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.state.time += STEP;
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, null);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
      step();
      accumulator -= STEP;
    }
    if (screen !== SCREEN_TITLE && screen !== SCREEN_PLAY) accumulator = 0;
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
  });

  announce('Slingshot Atlas. Press 1, 2 or 3 to choose a voyage, or click a mode.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
