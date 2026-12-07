// The look: a celestial atlas — hand-inked star chart on deep navy, brass and
// parchment panels, dashed orbit lines, constellation threads. Everything the judge
// sees is drawn here, from the world state, one frame at a time.
import { PLANET_TYPES, SECTORS } from './data.js';
import { releasePreview } from './physics.js';
import { drawHud } from './hud.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_MAP = 'map';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INK = '#e8d9a8';
const BRASS = '#c9a227';
const DIM = '#8a7f5c';
const RED = '#e63946';
const TEAL = '#3fa7d6';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = 1280, H = 720;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = '100%'; canvas.style.height = '100%';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function circle(x, y, r, fill, stroke, width = 1) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function drawStarfield(state, cam) {
    ctx.fillStyle = '#0a0f24';
    ctx.fillRect(0, 0, W, H);
    for (const s of state.stars) {
      const x = s.x - cam.x + W / 2, y = s.y - cam.y + H / 2;
      if (x < -4 || x > W + 4 || y < -4 || y > H + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(state.time * 1.5 + s.tw);
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#e8e4d0';
      ctx.fillRect(x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    // Faint constellation threads between the system's planets.
    ctx.strokeStyle = 'rgba(201,162,39,0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 7]);
    const here = state.planets.filter((p) => p.system === state.systemIndex);
    for (let i = 0; i < here.length - 1; i++) {
      ctx.beginPath();
      ctx.moveTo(here[i].x - cam.x + W / 2, here[i].y - cam.y + H / 2);
      ctx.lineTo(here[i + 1].x - cam.x + W / 2, here[i + 1].y - cam.y + H / 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function drawStar(cam) {
    const x = -cam.x + W / 2, y = -cam.y + H / 2;
    const g = ctx.createRadialGradient(x, y, 4, x, y, 120);
    g.addColorStop(0, 'rgba(255,236,170,0.95)');
    g.addColorStop(0.25, 'rgba(255,200,90,0.55)');
    g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 120, 0, Math.PI * 2); ctx.fill();
    circle(x, y, 26, '#ffdf8a', '#c9a227', 2);
    ctx.strokeStyle = 'rgba(255,223,138,0.7)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30);
      ctx.lineTo(x + Math.cos(a) * 46, y + Math.sin(a) * 46);
      ctx.stroke();
    }
    ctx.fillStyle = INK; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('SURYA', x, y + 62);
  }

  function drawPlanets(state, cam) {
    const here = state.planets.filter((p) => p.system === state.systemIndex);
    for (const p of here) {
      const x = p.x - cam.x + W / 2, y = p.y - cam.y + H / 2;
      if (x < -120 || x > W + 120 || y < -120 || y > H + 120) continue;
      const info = PLANET_TYPES[p.type];
      // Orbit path.
      ctx.strokeStyle = 'rgba(232,217,168,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.ellipse(-cam.x + W / 2, -cam.y + H / 2, p.orbitR, p.orbitR * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Glow, body, ring for gas worlds.
      const g = ctx.createRadialGradient(x, y, p.size * 0.2, x, y, p.size * 2.1);
      g.addColorStop(0, info.glow + '55'); g.addColorStop(1, info.glow + '00');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, p.size * 2.1, 0, Math.PI * 2); ctx.fill();
      circle(x, y, p.size, info.color, p.visited ? '#7fd4f2' : BRASS, p.visited ? 2.5 : 1.5);
      // Surface marks.
      ctx.fillStyle = 'rgba(10,15,36,0.35)';
      circle(x - p.size * 0.3, y - p.size * 0.2, p.size * 0.28);
      circle(x + p.size * 0.35, y + p.size * 0.25, p.size * 0.18);
      if (p.type === 'GAS' || p.type === 'RUIN') {
        ctx.strokeStyle = 'rgba(232,217,168,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y, p.size * 1.7, p.size * 0.5, -0.4, 0, Math.PI * 2); ctx.stroke();
      }
      // Label: name, type, rarity stars, visited tick.
      ctx.textAlign = 'center';
      ctx.fillStyle = p.visited ? '#7fd4f2' : INK;
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(`${p.visited ? '✓ ' : ''}${p.name}`, x, y - p.size - 22);
      ctx.fillStyle = DIM;
      ctx.font = '11px Georgia, serif';
      ctx.fillText(`${p.type}  ${'★'.repeat(p.rarity)}${'☆'.repeat(5 - p.rarity)}`, x, y - p.size - 8);
      if (state.orbit && state.orbit.planet === p) {
        ctx.strokeStyle = '#7fd4f2'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
        circle(x, y, state.orbit.radius + 6, null, '#7fd4f2', 2);
        ctx.setLineDash([]);
      }
    }
  }

  function drawAsteroids(state, cam) {
    for (const a of state.asteroids) {
      const x = a.x - cam.x + W / 2, y = a.y - cam.y + H / 2;
      if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      ctx.fillStyle = '#9a8f7a';
      ctx.beginPath();
      ctx.moveTo(x - a.r, y); ctx.lineTo(x - a.r * 0.4, y - a.r * 0.8); ctx.lineTo(x + a.r * 0.7, y - a.r * 0.5);
      ctx.lineTo(x + a.r, y + a.r * 0.4); ctx.lineTo(x + a.r * 0.2, y + a.r); ctx.lineTo(x - a.r * 0.8, y + a.r * 0.6);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = RED; ctx.lineWidth = 1; ctx.stroke();
    }
  }

  function drawShip(state, cam) {
    const s = state.ship;
    const x = s.x - cam.x + W / 2, y = s.y - cam.y + H / 2;
    // Trail.
    const trail = state.trail || [];
    if (trail.length > 1) {
      ctx.strokeStyle = 'rgba(127,212,242,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trail[0].x - cam.x + W / 2, trail[0].y - cam.y + H / 2);
      for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x - cam.x + W / 2, trail[i].y - cam.y + H / 2);
      ctx.stroke();
    }
    // Release preview while in orbit.
    if (state.orbit) {
      const pts = releasePreview(state.orbit, state.chain, 0);
      ctx.fillStyle = '#7fd4f2';
      for (const pt of pts) {
        ctx.globalAlpha = 0.9;
        circle(pt.x - cam.x + W / 2, pt.y - cam.y + H / 2, 3);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#7fd4f2';
      ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('◈ IN ORBIT — CLICK OR SPACE TO SLINGSHOT ◈', W / 2, 96);
    }
    // The ship: a brass dart with a parchment sail.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#e8d9a8';
    ctx.strokeStyle = BRASS; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-10, -8); ctx.lineTo(-5, 0); ctx.lineTo(-10, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = TEAL;
    ctx.beginPath(); ctx.arc(2, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = INK; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('KRI ATLAS', x, y + 26);
  }

  function drawAtlasMap(state) {
    ctx.fillStyle = '#0a0f24'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK; ctx.textAlign = 'center';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('— THE ATLAS —', W / 2, 46);
    ctx.font = '15px Georgia, serif'; ctx.fillStyle = DIM;
    ctx.fillText('48 systems  •  6 sectors  •  120 worlds  •  click a system to jump, M to return', W / 2, 72);
    const cx = W / 2, cy = 400, scale = 0.52;
    // Constellation threads: systems of a sector in order, then sector hubs.
    ctx.strokeStyle = 'rgba(201,162,39,0.45)'; ctx.lineWidth = 1.2;
    for (let sec = 0; sec < 6; sec++) {
      ctx.beginPath();
      for (let slot = 0; slot < 8; slot++) {
        const sys = state.systems[sec * 8 + slot];
        const x = cx + sys.x * scale, y = cy + sys.y * scale;
        if (slot === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(63,167,214,0.35)'; ctx.setLineDash([3, 6]);
    ctx.beginPath();
    for (let sec = 0; sec < 6; sec++) {
      const sys = state.systems[sec * 8 + 3];
      const x = cx + sys.x * scale, y = cy + sys.y * scale;
      if (sec === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);
    for (const sys of state.systems) {
      const x = cx + sys.x * scale, y = cy + sys.y * scale;
      const done = state.planets.filter((p) => p.system === sys.id).every((p) => p.visited);
      const some = state.planets.some((p) => p.system === sys.id && p.visited);
      circle(x, y, sys.id === state.systemIndex ? 9 : 6, sys.id === state.systemIndex ? '#7fd4f2' : (done ? '#58b368' : '#e8d9a8'), BRASS, 1.5);
      ctx.fillStyle = some ? '#7fd4f2' : DIM;
      ctx.font = '10px Georgia, serif';
      // Alternate the label above/below the node so neighbours stop colliding.
      ctx.fillText(sys.name, x, y + (sys.id % 2 === 0 ? 18 : -13));
      if (sys.id === state.systemIndex) {
        ctx.fillStyle = INK; ctx.font = 'bold 11px Georgia, serif';
        ctx.fillText('◈ YOU ARE HERE', x, y - 28);
      }
    }
    // Sector labels + boss names.
    ctx.textAlign = 'left';
    for (let sec = 0; sec < 6; sec++) {
      const sys = state.systems[sec * 8 + 3];
      const x = cx + sys.x * scale, y = cy + sys.y * scale;
      ctx.fillStyle = SECTORS[sec][2];
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(`${sec + 1}. ${SECTORS[sec][0]}`, 40, 120 + sec * 22);
      ctx.fillStyle = DIM; ctx.font = '12px Georgia, serif';
      ctx.fillText(`boss: ${SECTORS[sec][1]}`, 260, 120 + sec * 22);
    }
    ctx.fillStyle = DIM; ctx.font = '13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('N — next system   •   1-6 — jump to a sector   •   M / click — back to flight', W / 2, 690);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = '#0a0f24'; ctx.fillRect(0, 0, W, H);
    for (const s of state.stars.slice(0, 120)) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(state.time + s.tw);
      ctx.fillStyle = '#e8e4d0';
      ctx.fillRect((s.x * 0.4 + W / 2) % W, (s.y * 0.33 + H / 2) % H, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    // Compass rose.
    ctx.strokeStyle = 'rgba(201,162,39,0.6)'; ctx.lineWidth = 1.5;
    circle(W / 2, 150, 62, null, 'rgba(201,162,39,0.6)', 1.5);
    ctx.beginPath(); ctx.moveTo(W / 2, 78); ctx.lineTo(W / 2, 222); ctx.moveTo(W / 2 - 72, 150); ctx.lineTo(W / 2 + 72, 150); ctx.stroke();
    ctx.fillStyle = BRASS; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('N', W / 2, 70);
    ctx.fillStyle = INK;
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText('SLINGSHOT ATLAS', W / 2, 300);
    ctx.fillStyle = BRASS;
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText('No engine. Fly by gravity alone.', W / 2, 336);
    ctx.fillStyle = DIM; ctx.font = '15px Georgia, serif';
    ctx.fillText('Click a planet to orbit it — release at the right moment to slingshot away.', W / 2, 366);
    ctx.fillText('Chain slingshots to go faster. Land to chart worlds and earn traits.', W / 2, 390);
    // Mode cards.
    const modes = [
      ['1 — EXPEDITION', 'Chart all 120 worlds', 'across 6 sectors'],
      ['2 — ENDLESS DRIFT', 'Score chase, no end', 'storms never stop'],
      ['3 — TIME TRIAL', 'Chart 12 worlds in 180 s', 'against the clock'],
    ];
    for (let i = 0; i < 3; i++) {
      const x = 250 + i * 270, y = 440;
      ctx.fillStyle = 'rgba(232,217,168,0.07)';
      ctx.fillRect(x - 120, y, 240, 96);
      ctx.strokeStyle = BRASS; ctx.lineWidth = 1.5; ctx.strokeRect(x - 120, y, 240, 96);
      ctx.fillStyle = INK; ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText(modes[i][0], x, y + 30);
      ctx.fillStyle = DIM; ctx.font = '13px Georgia, serif';
      ctx.fillText(modes[i][1], x, y + 56);
      ctx.fillText(modes[i][2], x, y + 78);
    }
    ctx.fillStyle = DIM; ctx.font = '14px Georgia, serif';
    ctx.fillText('CLICK a mode, or press 1 / 2 / 3  •  Mouse + keyboard  •  M atlas  •  P pause', W / 2, 580);
    if (best > 0) {
      ctx.fillStyle = BRASS; ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText(`BEST SCORE ${best.toLocaleString('en-US')}`, W / 2, 620);
    }
    ctx.fillStyle = DIM; ctx.font = '12px Georgia, serif';
    ctx.fillText('6 sectors  •  48 systems  •  120 named worlds  •  42 ship traits  •  30 anomalies  •  102 medals', W / 2, 660);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(10,15,36,0.82)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.won ? '#58b368' : INK;
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(state.won ? 'THE ATLAS IS YOURS' : 'VOYAGE ENDED', W / 2, 250);
    ctx.fillStyle = INK; ctx.font = '20px Georgia, serif';
    ctx.fillText(`SCORE ${state.score.toLocaleString('en-US')}   •   ${state.planetsCharted} worlds charted   •   ${state.slingshots} slingshots   •   best chain x${state.bestChain}`, W / 2, 300);
    ctx.fillStyle = DIM; ctx.font = '15px Georgia, serif';
    ctx.fillText(`${state.medals.size} medals earned of ${102}   •   best ${best.toLocaleString('en-US')}`, W / 2, 332);
    ctx.fillStyle = BRASS; ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText('Press SPACE or CLICK to fly again', W / 2, 400);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,15,36,0.7)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK; ctx.textAlign = 'center';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText('— PAUSED —', W / 2, 340);
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = DIM;
    ctx.fillText('P or click to resume  •  M for the atlas', W / 2, 380);
  }

  return {
    draw(state, screen, best) {
      const cam = { x: state.ship.x, y: state.ship.y };
      if (screen === SCREEN_TITLE) { drawTitle(state, best); return; }
      if (screen === SCREEN_MAP) { drawAtlasMap(state); return; }
      drawStarfield(state, cam);
      drawStar(cam);
      drawPlanets(state, cam);
      drawAsteroids(state, cam);
      drawShip(state, cam);
      drawHud(ctx, state, screen);
      if (screen === SCREEN_PAUSED) drawPaused();
      if (screen === SCREEN_OVER) drawOver(state, best);
    },
    // Screen-space point of a world point (for click hit-testing in main.js).
    toScreen(wx, wy, state) {
      return { x: wx - state.ship.x + W / 2, y: wy - state.ship.y + H / 2 };
    },
    W, H,
  };
}
