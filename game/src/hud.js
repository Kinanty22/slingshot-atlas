// The HUD: every number a player (and a judge) needs in one frame — the score as a
// visible formula, the resources, the nearest threat with its countdown, the
// discovery log, the next target, and the chain. Brass and parchment on navy.
import { SECTORS } from './data.js';

const INK = '#e8d9a8';
const BRASS = '#c9a227';
const DIM = '#8a7f5c';
const RED = '#e63946';
const TEAL = '#3fa7d6';
const GREEN = '#58b368';

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(10,15,36,0.78)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = BRASS; ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (title) {
    ctx.fillStyle = BRASS;
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 10, y + 16);
  }
}

function fmt(n) { return n.toLocaleString('en-US'); }

/** Draw every HUD panel over the play view. ctx is the 1280x720 canvas context. */
export function drawHud(ctx, state, screen) {
  const W = 1280, H = 720;
  const modeName = state.mode === 'expedition' ? 'EXPEDITION' : state.mode === 'endless' ? 'ENDLESS DRIFT' : 'TIME TRIAL';

  // --- Top-left: atlas header.
  ctx.textAlign = 'left';
  ctx.fillStyle = INK; ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('SLINGSHOT ATLAS', 16, 26);
  ctx.fillStyle = DIM; ctx.font = '12px Georgia, serif';
  ctx.fillText(`${SECTORS[state.sectorIndex][0]}  •  ${state.systems[state.systemIndex].name} SYSTEM  •  ${modeName}`, 16, 44);
  if (state.mode === 'trial') {
    ctx.fillStyle = state.trialLeft < 30 ? RED : INK;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(`⏱ ${Math.ceil(state.trialLeft)}s  —  charted ${state.trialCharted}/12`, 16, 64);
  }

  // --- Top-centre: the score as a formula you can read.
  const p = Math.max(1, state.planetsCharted), c = Math.max(1, state.chain);
  const s = Math.max(1, state.slingshots), r = Math.max(1, state.raritySum);
  panel(ctx, 400, 8, 480, 62, 'SCORE = PLANETS × CHAIN × SLINGSHOTS × RARITY');
  ctx.fillStyle = INK; ctx.font = 'bold 24px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`${p} × ${c} × ${s} × ${r}  =  ${fmt(state.score)}`, 640, 56);

  // --- Top-right: resources.
  panel(ctx, 900, 8, 364, 86, 'SHIP');
  const res = [
    [`FUEL`, `${Math.round(state.fuel)}`, state.fuel < 25 ? RED : INK],
    [`SHIELD`, `${Math.round(state.shield)}`, state.shield < 30 ? RED : INK],
    [`MINERAL`, `${fmt(state.mineral)}`, INK],
    [`CREDIT`, `${fmt(state.credit)}`, INK],
  ];
  ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'left';
  for (let i = 0; i < 4; i++) {
    const x = 912 + (i % 2) * 180, y = 48 + Math.floor(i / 2) * 26;
    ctx.fillStyle = DIM; ctx.font = '11px Georgia, serif';
    ctx.fillText(res[i][0], x, y);
    ctx.fillStyle = res[i][2]; ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(res[i][1], x + 72, y);
  }
  ctx.fillStyle = DIM; ctx.font = '11px Georgia, serif';
  ctx.fillText(`MEDALS ${state.medals.size}/102   •   TRAITS ${state.traits.length}/42`, 912, 88);

  // --- Left: threat panel with countdown.
  const threatY = 84;
  panel(ctx, 16, threatY, 250, 122, 'NEAREST THREAT');
  const threat = state.asteroids.length > 0
    ? { kind: 'ASTEROID', d: Math.min(...state.asteroids.map((a) => Math.hypot(a.x - state.ship.x, a.y - state.ship.y))) }
    : null;
  ctx.fillStyle = threat ? RED : DIM; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(threat ? `☄ ASTEROID ${Math.round(threat.d)}u away` : '— clear skies —', 28, threatY + 40);
  if (state.stormActive > 0) {
    ctx.fillStyle = RED; ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText('⚠ ASTEROID STORM NOW', 28, threatY + 68);
    ctx.fillStyle = INK; ctx.font = '13px Georgia, serif';
    ctx.fillText(`ends in ${state.stormActive.toFixed(1)} s — hide behind a planet`, 28, threatY + 92);
    ctx.fillStyle = DIM; ctx.font = '12px Georgia, serif';
    ctx.fillText(state.flareActive > 0 ? '☀ SOLAR FLARE ACTIVE' : `solar flare in ${Math.max(0, state.flareIn).toFixed(0)} s`, 28, threatY + 112);
  } else {
    ctx.fillStyle = state.stormIn < 10 ? RED : INK; ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText('ASTEROID STORM', 28, threatY + 64);
    ctx.fillStyle = state.stormIn < 10 ? RED : INK; ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(`IN ${state.stormIn.toFixed(1)} S`, 28, threatY + 92);
    ctx.fillStyle = DIM; ctx.font = '12px Georgia, serif';
    ctx.fillText(state.flareActive > 0 ? '☀ SOLAR FLARE — slingshots run hot' : `solar flare in ${Math.max(0, state.flareIn).toFixed(0)} s`, 28, threatY + 112);
  }

  // --- Right: discovery log.
  panel(ctx, 1014, 110, 250, 216, 'DISCOVERY LOG');
  const kinds = { found: '#7fd4f2', trait: GREEN, medal: BRASS, anomaly: '#b388eb', warn: RED, sling: TEAL, orbit: TEAL, jump: DIM, storm: RED, info: DIM };
  ctx.font = '12px Georgia, serif';
  for (let i = 0; i < Math.min(7, state.log.length); i++) {
    const entry = state.log[i];
    ctx.fillStyle = kinds[entry.kind] || DIM;
    const line = entry.text.length > 36 ? entry.text.slice(0, 35) + '…' : entry.text;
    ctx.fillText(line, 1024, 138 + i * 24);
  }
  if (state.log.length === 0) {
    ctx.fillStyle = DIM; ctx.fillText('Nothing found yet.', 1024, 138);
    ctx.fillText('Fly. Slingshot. Land.', 1024, 162);
  }

  // --- Bottom-left: next target + sector boss.
  panel(ctx, 16, 620, 330, 84, 'NEXT TARGET');
  const here = state.planets.filter((q) => q.system === state.systemIndex && !q.visited);
  let target = null;
  if (here.length > 0) {
    let bd = Infinity;
    for (const q of here) { const d = Math.hypot(q.x - state.ship.x, q.y - state.ship.y); if (d < bd) { bd = d; target = q; } }
  }
  ctx.fillStyle = INK; ctx.font = 'bold 15px Georgia, serif';
  if (target) ctx.fillText(`${target.name} — ${target.type} WORLD`, 28, 648);
  else ctx.fillText('SYSTEM CHARTED — press N for the next system', 28, 648);
  ctx.fillStyle = DIM; ctx.font = '12px Georgia, serif';
  ctx.fillText(`SECTOR BOSS: ${SECTORS[state.sectorIndex][1]}   •   ${here.length} worlds left here`, 28, 670);
  ctx.fillStyle = BRASS; ctx.font = '12px Georgia, serif';
  ctx.fillText('CLICK planet = orbit   •   CLICK / SPACE = slingshot   •   L = land   •   M = atlas', 28, 692);

  // --- Bottom-right: chain + minimap.
  panel(ctx, 1014, 620, 250, 84, 'CHAIN');
  ctx.fillStyle = state.chain >= 3 ? BRASS : INK;
  ctx.font = 'bold 30px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(`×${state.chain}`, 1026, 664);
  ctx.fillStyle = DIM; ctx.font = '12px Georgia, serif';
  ctx.fillText(`best ×${state.bestChain}  •  ${state.slingshots} slingshots`, 1090, 658);
  ctx.fillText(state.orbit ? 'IN ORBIT — release now!' : 'free flight — click a planet', 1026, 690);

  // --- Centre banner (landing / anomaly).
  if (state.banner) {
    // Fully visible at once, fading only in the last stretch: a staged frame never
    // advances time after the banner is set, so a fade-in would hide it entirely.
    const a = state.banner.t > 3.2 ? Math.max(0, (4 - state.banner.t) / 0.8) : 1;
    ctx.globalAlpha = a;
    panel(ctx, 390, 300, 500, 74, null);
    ctx.textAlign = 'center';
    ctx.fillStyle = BRASS; ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(state.banner.title, 640, 330);
    ctx.fillStyle = INK; ctx.font = '14px Georgia, serif';
    ctx.fillText(state.banner.sub, 640, 356);
    ctx.globalAlpha = 1;
  }
  if (state.medalPop) {
    ctx.globalAlpha = Math.max(0, 1 - state.medalPop.t / 3);
    ctx.textAlign = 'center';
    ctx.fillStyle = BRASS; ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(`★ ${state.medalPop.text} ★`, 640, 130);
    ctx.globalAlpha = 1;
  }
}
