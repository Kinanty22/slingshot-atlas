// The world: six sectors, forty-eight systems, one hundred and twenty named planets,
// the ship that cannot thrust, and everything the score is made of.
// SCORE = PLANETS x CHAIN x SLINGSHOTS x RARITY — shown live in the HUD as a formula.
import { PLANETS, SYSTEMS, SECTORS, TRAITS, ANOMALIES, MEDALS, PLANET_TYPES } from './data.js';
import { createRandom } from './random.js';
import { applyGravity, captureOrbit, stepOrbit, releaseVelocity, dist } from './physics.js';

export const STEP = 1 / 60;
export const MODE_EXPEDITION = 'expedition';
export const MODE_ENDLESS = 'endless';
export const MODE_TRIAL = 'trial';
export const SYSTEM_RADIUS = 1500;

export const EVENT_NONE = 0;
export const EVENT_LAND = 1;
export const EVENT_SLINGSHOT = 2;
export const EVENT_STORM = 4;
export const EVENT_OVER = 8;
export const EVENT_ANOMALY = 16;
export const EVENT_MEDAL = 32;

/** Build every planet of every system from the tables, with deterministic orbits. */
function buildPlanets(rng) {
  const planets = [];
  for (let i = 0; i < PLANETS.length; i++) {
    const [name, type, rarity] = PLANETS[i];
    const system = Math.floor(i * SYSTEMS.length / PLANETS.length);
    const inSystem = planets.filter((p) => p.system === system).length;
    const orbitR = 240 + inSystem * 210 + rng.range(-20, 20);
    planets.push({
      id: i, name, type, rarity, system,
      orbitR, size: 15 + rarity * 5 + rng.range(-2, 3),
      angle: rng.range(0, Math.PI * 2),
      orbitSpeed: (0.05 + rng.range(0, 0.05)) * (rng.next() < 0.5 ? 1 : -1),
      x: 0, y: 0, visited: false, trait: null,
    });
  }
  return planets;
}

/** Place the 48 systems on the atlas: six sector rings, hand-spaced, deterministic. */
function buildSystems(rng) {
  return SYSTEMS.map(([name, starClass], i) => {
    const sector = Math.floor(i / 8);
    const slot = i % 8;
    const ang = (sector / 6) * Math.PI * 2 + (slot - 3.5) * 0.16;
    const rad = 620 + (slot % 3) * 90 + rng.range(-20, 20);
    return {
      id: i, name, starClass, sector,
      x: Math.cos(ang) * rad, y: Math.sin(ang) * rad * 0.62,
      visited: false,
    };
  });
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const planets = buildPlanets(rng);
  const systems = buildSystems(rng);
  const stars = [];
  for (let i = 0; i < 260; i++) stars.push({ x: rng.range(-1600, 1600), y: rng.range(-1100, 1100), r: rng.range(0.5, 2.1), tw: rng.range(0, 6.28) });

  const state = {
    seed, rng, time: 0, mode: MODE_EXPEDITION,
    systemIndex: 0, sectorIndex: 0,
    ship: { x: 420, y: 300, vx: -40, vy: -30, angle: 0 },
    orbit: null, // { planet, radius, angle, dir, speed }
    fuel: 100, shield: 100, mineral: 0, credit: 0,
    planetsCharted: 0, chain: 0, bestChain: 0, slingshots: 0, raritySum: 0,
    score: 0, traits: [], anomaliesSeen: 0, stormsSurvived: 0, cleanLandings: 0,
    stormIn: 45, stormActive: 0, stormTimer: 0, asteroids: [],
    log: [], medals: new Set(), medalPop: null, banner: null, trail: [],
    over: false, won: false, trialLeft: 180, trialCharted: 0,
    anomalyCooldown: 20, flareIn: 90, flareActive: 0,
    planets, systems, stars,
    stats: { maxSpeed: 0, totalTime: 0 },
  };

  function log(text, kind = 'info') {
    state.log.unshift({ t: state.time, text, kind });
    if (state.log.length > 7) state.log.pop();
  }

  function recomputeScore() {
    const p = Math.max(1, state.planetsCharted);
    const c = Math.max(1, state.chain);
    const s = Math.max(1, state.slingshots);
    const r = Math.max(1, state.raritySum);
    state.score = p * c * s * r;
  }

  function traitBonus(kind) {
    let total = 0;
    for (const t of state.traits) if (t.kind === kind) total += t.value;
    return total;
  }

  function awardMedal(id, silent) {
    if (state.medals.has(id)) return false;
    state.medals.add(id);
    if (!silent) {
      state.medalPop = { text: `MEDAL: ${id}`, t: 0 };
      log(`MEDAL EARNED — ${id}`, 'medal');
    }
    return true;
  }

  function checkMedals() {
    let gained = 0;
    const v = {
      planets: state.planetsCharted, slingshots: state.slingshots, chain: state.bestChain,
      anomalies: state.anomaliesSeen, traits: state.traits.length, storms: state.stormsSurvived,
      mineral: state.mineral, credit: state.credit, score: state.score,
      speed: state.stats.maxSpeed, clean: state.cleanLandings, time: state.time,
      sectors: new Set(state.planets.filter((p) => p.visited).map((p) => Math.floor(p.system / 8))).size,
      persector: new Set(state.planets.filter((p) => p.visited).map((p) => Math.floor(p.system / 8))).size,
      trial12: state.mode === MODE_TRIAL && state.trialCharted >= 12,
      drift10000: state.mode === MODE_ENDLESS && state.score >= 10000,
    };
    for (const [id, , test] of MEDALS) {
      const m = /^([a-z]+)>=(\d+)$/.exec(test);
      if (m) { if ((v[m[1]] ?? 0) >= Number(m[2]) && awardMedal(id)) gained++; continue; }
      if (test === 'trial12' && v.trial12 && awardMedal(id)) gained++;
      if (test === 'drift10000' && v.drift10000 && awardMedal(id)) gained++;
    }
    // Derived medals: one per system fully charted, one per sector boss landed.
    for (const sys of state.systems) {
      const ps = state.planets.filter((p) => p.system === sys.id);
      if (ps.length > 0 && ps.every((p) => p.visited) && awardMedal(`CHARTED ${sys.name}`)) gained++;
    }
    for (const [sectorName, boss] of SECTORS) {
      const p = state.planets.find((q) => q.name === boss);
      if (p && p.visited && awardMedal(`BOSS OF ${sectorName}`)) gained++;
    }
    if (gained > 0) return EVENT_MEDAL;
    return EVENT_NONE;
  }

  function nearestThreat() {
    let best = null, bestD = Infinity;
    for (const a of state.asteroids) {
      const d = dist(state.ship.x, state.ship.y, a.x, a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best ? { kind: 'ASTEROID', d: bestD } : null;
  }

  function nextTarget() {
    const here = state.planets.filter((p) => p.system === state.systemIndex && !p.visited);
    if (here.length > 0) {
      let best = here[0], bd = Infinity;
      for (const p of here) { const d = dist(state.ship.x, state.ship.y, p.x, p.y); if (d < bd) { bd = d; best = p; } }
      return { name: best.name, kind: PLANET_TYPES[best.type] ? best.type : 'WORLD', d: bd };
    }
    const boss = SECTORS[state.sectorIndex][1];
    return { name: boss, kind: 'SECTOR BOSS', d: 0 };
  }

  function maybeAnomaly() {
    if (state.anomalyCooldown > 0) return EVENT_NONE;
    if (state.rng.next() > 0.22) return EVENT_NONE;
    const a = state.rng.pick(ANOMALIES);
    state.anomalyCooldown = 26;
    state.anomaliesSeen++;
    const [name, text, kind, value] = a;
    if (kind === 'fuel') state.fuel = Math.min(100, state.fuel + value);
    if (kind === 'shield') state.shield = Math.min(100 + traitBonus('shield'), state.shield + value);
    if (kind === 'mineral') state.mineral += value;
    if (kind === 'credit') state.credit += value;
    if (kind === 'chain') state.chain += value;
    if (kind === 'storm') state.stormIn += value;
    log(`ANOMALY: ${name} — ${text}`, 'anomaly');
    state.banner = { title: `ANOMALY: ${name}`, sub: text, t: 0 };
    return EVENT_ANOMALY;
  }

  function land(planet) {
    if (state.orbit === null || state.orbit.planet !== planet) return EVENT_NONE;
    if (state.fuel < 10) { log('NOT ENOUGH FUEL TO LAND — slingshot to a station world', 'warn'); return EVENT_NONE; }
    state.fuel -= 10;
    state.orbit = null;
    planet.visited = true;
    state.planetsCharted++;
    state.raritySum += planet.rarity;
    const typeInfo = PLANET_TYPES[planet.type];
    const mineralGain = (10 + planet.rarity * 8) * typeInfo.yield + Math.floor(traitBonus('mineral') / 10);
    const creditGain = 15 + planet.rarity * 12 + traitBonus('credit');
    state.mineral += mineralGain;
    state.credit += creditGain;
    state.systems[planet.system].visited = true;
    if (state.mode === MODE_TRIAL) state.trialCharted++;
    if (state.shield >= 100) state.cleanLandings++;
    // A trait from this world, one per planet, drawn from the table in order.
    const traitDef = TRAITS[(planet.id * 7 + 3) % TRAITS.length];
    const trait = { name: traitDef[0], kind: traitDef[1], value: traitDef[2], from: planet.name };
    state.traits.push(trait);
    log(`FOUND: ${planet.name} — ${planet.type} WORLD +${mineralGain} MINERAL, +${creditGain} CR`, 'found');
    log(`TRAIT: ${trait.name} (+${trait.value} ${trait.kind.toUpperCase()})`, 'trait');
    state.banner = { title: `LANDED: ${planet.name}`, sub: `${planet.type} WORLD  •  RARITY ${planet.rarity}/5  •  TRAIT: ${trait.name}`, t: 0 };
    recomputeScore();
    let ev = EVENT_LAND | maybeAnomaly() | checkMedals();
    if (state.mode === MODE_EXPEDITION && state.planetsCharted >= 120) { state.won = true; state.over = true; ev |= EVENT_OVER; }
    if (state.mode === MODE_TRIAL && state.trialCharted >= 12) { state.won = true; state.over = true; ev |= EVENT_OVER; }
    return ev;
  }

  function slingshotRelease() {
    if (state.orbit === null) return EVENT_NONE;
    const boostBonus = traitBonus('boost') / 100;
    const v = releaseVelocity(state.orbit, state.chain, boostBonus);
    state.ship.vx = v.vx; state.ship.vy = v.vy;
    state.ship.angle = Math.atan2(v.vy, v.vx);
    state.orbit = null;
    state.slingshots++;
    state.chain++;
    state.bestChain = Math.max(state.bestChain, state.chain);
    log(`SLINGSHOT x${state.chain} — ${Math.round(v.speed)} u/s (boost x${v.boost.toFixed(2)})`, 'sling');
    recomputeScore();
    return EVENT_SLINGSHOT | checkMedals();
  }

  function capture(planet) {
    if (state.orbit !== null) return false;
    const orbit = captureOrbit(state.ship, planet);
    if (!orbit) return false;
    state.orbit = orbit;
    log(`ORBIT CAPTURED: ${planet.name} — release to slingshot`, 'orbit');
    return true;
  }

  function jumpToSystem(index) {
    state.systemIndex = index;
    state.sectorIndex = Math.floor(index / 8);
    state.ship = { x: 420, y: 300, vx: -40, vy: -30, angle: 0 };
    state.orbit = null;
    state.asteroids = [];
    log(`JUMPED TO ${state.systems[index].name} SYSTEM — ${SECTORS[state.sectorIndex][0]}`, 'jump');
  }

  function step(dt, actions) {
    if (state.over) return EVENT_NONE;
    state.time += dt;
    state.stats.totalTime += dt;
    if (state.medalPop) { state.medalPop.t += dt; if (state.medalPop.t > 3) state.medalPop = null; }
    if (state.banner) { state.banner.t += dt; if (state.banner.t > 4) state.banner = null; }

    // Planets orbit the star.
    for (const p of state.planets) {
      p.angle += p.orbitSpeed * dt;
      p.x = Math.cos(p.angle) * p.orbitR;
      p.y = Math.sin(p.angle) * p.orbitR * 0.92;
    }

    // Storms and flares.
    let ev = EVENT_NONE;
    if (state.stormActive > 0) {
      state.stormActive -= dt;
      state.stormTimer -= dt;
      if (state.stormTimer <= 0) {
        state.stormTimer = 0.9;
        const ang = state.rng.range(0, Math.PI * 2);
        const r = 900;
        state.asteroids.push({
          x: state.ship.x + Math.cos(ang) * r, y: state.ship.y + Math.sin(ang) * r,
          vx: -Math.cos(ang) * state.rng.range(180, 320), vy: -Math.sin(ang) * state.rng.range(180, 320),
          r: state.rng.range(6, 16),
        });
      }
      if (state.stormActive <= 0) {
        state.stormsSurvived++;
        log('ASTEROID STORM PASSED — hull holds', 'storm');
        state.stormIn = 55 + state.rng.range(0, 15);
        ev |= checkMedals();
      }
    } else {
      state.stormIn -= dt;
      if (state.stormIn <= 0) {
        state.stormActive = 9;
        state.stormTimer = 0;
        log('WARNING: ASTEROID STORM — take cover behind a planet', 'warn');
        ev |= EVENT_STORM;
      }
    }
    if (state.flareActive > 0) state.flareActive -= dt;
    else {
      state.flareIn -= dt;
      if (state.flareIn <= 0) {
        state.flareActive = 6;
        state.flareIn = 80 + state.rng.range(0, 40);
        log('SOLAR FLARE — gravity is unsteady, slingshots run hot', 'warn');
      }
    }
    if (state.anomalyCooldown > 0) state.anomalyCooldown -= dt;

    // Actions from input.
    if (actions) {
      if (actions.capturePlanet !== undefined && actions.capturePlanet !== null) capture(actions.capturePlanet);
      if (actions.release) ev |= slingshotRelease();
      if (actions.land && state.orbit) ev |= land(state.orbit.planet);
      if (actions.jump !== undefined && actions.jump !== null && actions.jump !== state.systemIndex) jumpToSystem(actions.jump);
      if (actions.nextSystem) jumpToSystem((state.systemIndex + 1) % SYSTEMS.length);
    }

    // Move the ship.
    if (state.orbit) {
      const pos = stepOrbit(state.orbit, dt);
      state.ship.x = pos.x; state.ship.y = pos.y;
      state.ship.angle = state.orbit.angle + (Math.PI / 2) * state.orbit.dir;
      state.ship.vx = 0; state.ship.vy = 0;
    } else {
      const here = state.planets.filter((p) => p.system === state.systemIndex);
      applyGravity(state.ship, here, dt);
      state.ship.x += state.ship.vx * dt;
      state.ship.y += state.ship.vy * dt;
      state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
      const d = Math.hypot(state.ship.x, state.ship.y);
      if (d > SYSTEM_RADIUS) { // drifted out: the star pulls the ship back in
        state.ship.x *= SYSTEM_RADIUS / d; state.ship.y *= SYSTEM_RADIUS / d;
        const pull = 120;
        state.ship.vx -= (state.ship.x / SYSTEM_RADIUS) * pull * dt * 10;
        state.ship.vy -= (state.ship.y / SYSTEM_RADIUS) * pull * dt * 10;
        if (state.chain > 0) { state.chain = 0; log('CHAIN BROKEN — drifted out of the system', 'warn'); }
      }
      const speed = Math.hypot(state.ship.vx, state.ship.vy);
      state.stats.maxSpeed = Math.max(state.stats.maxSpeed, speed);
    }
    // Trail follows the ship (the renderer draws it).
    state.trail.push({ x: state.ship.x, y: state.ship.y });
    if (state.trail.length > 42) state.trail.shift();

    // Asteroids move and can hit.
    for (let i = state.asteroids.length - 1; i >= 0; i--) {
      const a = state.asteroids[i];
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (dist(a.x, a.y, state.ship.x, state.ship.y) < a.r + 10) {
        state.asteroids.splice(i, 1);
        const dmg = Math.max(5, 25 - traitBonus('storm') / 4);
        state.shield -= dmg;
        state.chain = 0;
        log(`HIT BY ASTEROID — shield -${Math.round(dmg)}`, 'warn');
        if (state.shield <= 0) {
          state.shield = 0; state.over = true;
          log('HULL BREACH — the atlas keeps your chart', 'warn');
          ev |= EVENT_OVER;
        }
      } else if (dist(a.x, a.y, state.ship.x, state.ship.y) > 2400) state.asteroids.splice(i, 1);
    }

    // Time Trial clock.
    if (state.mode === MODE_TRIAL && !state.over) {
      state.trialLeft -= dt;
      if (state.trialLeft <= 0) {
        state.trialLeft = 0; state.over = true;
        log('TIME TRIAL OVER — the chart is what it is', 'info');
        ev |= EVENT_OVER;
      }
    }
    return ev;
  }

  function reset(mode) {
    const fresh = createWorld(state.seed).state;
    for (const k of Object.keys(fresh)) state[k] = fresh[k];
    state.mode = mode || MODE_EXPEDITION;
    log('SLINGSHOT ATLAS — no engine. Fly by gravity alone.', 'info');
    log('CLICK a planet to orbit it. CLICK again (or SPACE) to slingshot away.', 'info');
    log('LAND with L while in orbit. Chart worlds, chain slingshots, beat the storm.', 'info');
  }

  // Public surface the renderer, input and screenshots use.
  return {
    state,
    step, reset, land, capture, slingshotRelease, jumpToSystem,
    recomputeScore, checkMedals, nearestThreat, nextTarget, traitBonus,
    totalMedals() {
      return MEDALS.length + state.systems.length + SECTORS.length;
    },
    medalList() {
      const out = MEDALS.map(([id]) => ({ id, got: state.medals.has(id) }));
      for (const sys of state.systems) {
        const ps = state.planets.filter((p) => p.system === sys.id);
        out.push({ id: `CHARTED ${sys.name}`, got: ps.length > 0 && ps.every((p) => p.visited) });
      }
      for (const [sectorName] of SECTORS) out.push({ id: `BOSS OF ${sectorName}`, got: state.medals.has(`BOSS OF ${sectorName}`) });
      return out;
    },
  };
}
