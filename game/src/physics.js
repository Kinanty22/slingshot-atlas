// Gravity and the slingshot: the ship has NO engine. It flies only by falling toward
// planets, being caught into orbit, and being released at the right moment. A release
// keeps the ship's speed, adds a boost, and lengthens the chain; landing breaks it.
export const GRAVITY = 120000;     // star pull, world units
export const PLANET_GRAVITY = 40000;
export const CAPTURE_RANGE = 260;  // click a planet this close to catch its orbit
export const MAX_SPEED = 980;

/** Distance between two points. */
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

/** Clamp a vector's length to a maximum. */
export function clampSpeed(vx, vy, max) {
  const s = Math.hypot(vx, vy);
  if (s <= max || s === 0) return [vx, vy];
  return [vx / s * max, vy / s * max];
}

/**
 * One gravity step for a free ship: the star pulls, every nearby planet pulls, and the
 * ship drifts. Returns nothing; mutates the ship's velocity in place.
 */
export function applyGravity(ship, planets, dt) {
  const sx = -ship.x, sy = -ship.y; // star sits at the origin
  const dStar = Math.hypot(sx, sy) || 1;
  const pull = GRAVITY / (dStar + 150);
  ship.vx += (sx / dStar) * pull * dt;
  ship.vy += (sy / dStar) * pull * dt;
  for (const p of planets) {
    const dx = p.x - ship.x, dy = p.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 520 && d > p.size + 4) {
      const f = PLANET_GRAVITY * p.size / (d * d + 400);
      ship.vx += (dx / d) * f * dt;
      ship.vy += (dy / d) * f * dt;
    }
  }
  const capped = clampSpeed(ship.vx, ship.vy, MAX_SPEED);
  ship.vx = capped[0]; ship.vy = capped[1];
}

/**
 * Catch a planet's orbit: the ship's velocity is bent into a circular orbit at its
 * current distance, keeping its speed. Returns the orbit state, or null when the
 * planet is out of reach.
 */
export function captureOrbit(ship, planet) {
  const d = dist(ship.x, ship.y, planet.x, planet.y);
  if (d > CAPTURE_RANGE || d < planet.size + 6) return null;
  const speed = Math.max(90, Math.hypot(ship.vx, ship.vy));
  const ang = Math.atan2(ship.y - planet.y, ship.x - planet.x);
  // Orbit direction follows the ship's motion around the planet.
  const cross = (ship.x - planet.x) * ship.vy - (ship.y - planet.y) * ship.vx;
  const dir = cross >= 0 ? 1 : -1;
  return { planet, radius: d, angle: ang, dir, speed };
}

/** Advance an orbit by dt; returns the ship's new position on the ring. */
export function stepOrbit(orbit, dt) {
  const w = orbit.speed / orbit.radius; // angular speed
  orbit.angle += w * orbit.dir * dt;
  return {
    x: orbit.planet.x + Math.cos(orbit.angle) * orbit.radius,
    y: orbit.planet.y + Math.sin(orbit.angle) * orbit.radius,
  };
}

/** The release velocity: tangent to the orbit, boosted by the chain. */
export function releaseVelocity(orbit, chain, boostBonus) {
  const tangent = orbit.angle + (Math.PI / 2) * orbit.dir;
  const boost = 1 + 0.22 * Math.min(chain, 12) + boostBonus;
  const speed = Math.min(MAX_SPEED, orbit.speed * boost);
  return { vx: Math.cos(tangent) * speed, vy: Math.sin(tangent) * speed, speed, boost };
}

/** Where the ship will be if released now, sampled along the exit line. */
export function releasePreview(orbit, chain, boostBonus, steps = 14) {
  const v = releaseVelocity(orbit, chain, boostBonus);
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    pts.push({
      x: orbit.planet.x + Math.cos(orbit.angle) * orbit.radius + v.vx * 0.09 * i,
      y: orbit.planet.y + Math.sin(orbit.angle) * orbit.radius + v.vy * 0.09 * i,
    });
  }
  return pts;
}
