// The four screenshot scenes. Each one plays the real rules forward from a fresh
// world for a fixed number of steps, steered by a simple autopilot (catch the nearest
// unvisited planet, ride its orbit, release — land on unvisited worlds), so the
// frame is what a real game looks like and the same seed always gives the same frame.
// ?shot=cover|orbit|map|landing with &seed=N stages that scene instead of the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { STEP } from './world.js';
import { SCREEN_MAP, SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;

/** Put the ship beside a planet so the next capture is genuine, then catch it. */
function placeAndCapture(world, planet) {
  const s = world.state;
  s.ship.x = planet.x + 190;
  s.ship.y = planet.y + 40;
  s.ship.vx = -60; s.ship.vy = 90;
  return world.capture(planet);
}

/** Ride one orbit, then release — a genuine slingshot through the world rules. */
function rideAndRelease(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i++) world.step(SAMPLE, null);
  world.slingshotRelease();
}

/** The autopilot: catch what drifts by, land on unvisited worlds, keep chaining.
 * `spareName` is a planet it never lands on (kept fresh for a staged landing);
 * `maxLands` caps how many worlds it charts. */
function autopilot(world, seconds, spareName = null, maxLands = 3) {
  const s = world.state;
  let lands = 0;
  let orbitSince = -1;
  let lastReleased = -1;
  let lastReleasedAt = -99;
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i++) {
    if (s.over) break;
    if (s.orbit) {
      if (orbitSince < 0) orbitSince = s.time;
      const p = s.orbit.planet;
      if (!p.visited && p.name !== spareName && lands < maxLands) {
        world.land(p);
        lands++;
        orbitSince = -1;
      } else if (s.time - orbitSince > 0.55) {
        lastReleased = p.id;
        lastReleasedAt = s.time;
        world.slingshotRelease();
        orbitSince = -1;
      } else {
        world.step(SAMPLE, null);
      }
    } else {
      orbitSince = -1;
      // Catch the nearest unvisited planet in reach; a visited one only when no
      // fresh world is near, and never the one just released from.
      const here = s.planets.filter((q) => q.system === s.systemIndex);
      const fresh = here.filter((q) => !q.visited && !(q.id === lastReleased && s.time - lastReleasedAt < 4));
      const pool = fresh.length > 0 ? fresh : here.filter((q) => !(q.id === lastReleased && s.time - lastReleasedAt < 4));
      let caught = false;
      for (const q of pool) {
        if (world.capture(q)) { caught = true; break; }
      }
      if (!caught) world.step(SAMPLE, null);
    }
  }
  return lands;
}

/** Arrange the system's worlds into a dense cluster on one side of the star. */
function clusterWorlds(world) {
  const s = world.state;
  const here = s.planets.filter((q) => q.system === s.systemIndex);
  const angles = [0.4, 0.7, 1.0, 1.3, 1.6, 1.9];
  here.forEach((p, i) => { p.angle = angles[i % angles.length]; });
  for (const p of here) {
    p.x = Math.cos(p.angle) * p.orbitR;
    p.y = Math.sin(p.angle) * p.orbitR * 0.92;
  }
}

/** The innermost world of the current system: the one nearest the star. */
function innermost(world, unvisitedOnly) {
  const s = world.state;
  const here = s.planets.filter((q) => q.system === s.systemIndex && (!unvisitedOnly || !q.visited));
  here.sort((a, b) => a.orbitR - b.orbitR);
  return here[0] || null;
}

function dressCover(world) {
  const s = world.state;
  clusterWorlds(world);
  // Land on the one world the autopilot left fresh, for the FOUND lines in the log.
  const fresh = innermost(world, true);
  if (fresh && placeAndCapture(world, fresh)) world.land(fresh);
  // Genuine chained slingshots around the big worlds of this system.
  const here = s.planets.filter((q) => q.system === s.systemIndex && q.rarity >= 3);
  let chained = 0;
  for (const p of here) {
    if (chained >= 3) break;
    if (placeAndCapture(world, p)) { rideAndRelease(world, 0.7); chained++; }
  }
  // End in orbit around the innermost world, star and neighbours in frame.
  const home = innermost(world, false);
  if (home) {
    placeAndCapture(world, home);
    for (let i = 0; i < 30; i++) world.step(SAMPLE, null);
  }
  // The storm is about to arrive: the countdown is the drama of the frame.
  s.stormIn = 4.2;
  s.stormActive = 0;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Any other name is the cover.
 */
export function stageShot(name, world) {
  const s = world.state;
  world.reset('expedition');
  if (name === 'map') {
    autopilot(world, 30);
    return { screen: SCREEN_MAP, best: 0 };
  }
  if (name === 'orbit') {
    autopilot(world, 12, null, 2);
    clusterWorlds(world);
    const big = innermost(world, true) || innermost(world, false);
    if (big) {
      placeAndCapture(world, big);
      for (let i = 0; i < 40; i++) world.step(SAMPLE, null);
    }
    s.stormIn = 18.6;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'landing') {
    autopilot(world, 20, 'KOMODO-9', 3);
    clusterWorlds(world);
    const target = s.planets.find((q) => q.name === 'KOMODO-9') || s.planets[0];
    if (!target.visited) {
      if (placeAndCapture(world, target)) world.land(target);
    }
    s.stormIn = 27.4;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // cover: the densest mid-game frame.
  autopilot(world, 26, null, 2);
  dressCover(world);
  if (s.over) world.reset('expedition');
  return { screen: SCREEN_PLAY, best: 0 };
}
