(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? { G: require('./geom.js'), C: require('./collide.js') }
    : { G: root.ArenaGeom, C: root.ArenaCollide };
  const api = factory(deps.G, deps.C);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaInfected = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (G, C) {
  const RADIUS = 0.3;
  const TAU = Math.PI * 2;

  // traits come from rollTraits; the default is a plain zombie at the base speed.
  function createInfected(id, pos, traits = { pace: 1, phase: 0 }) {
    return {
      id,
      pos: { x: pos.x, y: pos.y },
      pace: traits.pace,
      phase: traits.phase,
      clock: 0,
      pauseTimer: 0,
      facing: 0,
      state: 'wander',
      lostTimer: 0,
      alertTimer: 0,
      alertPos: null,
      lastSeen: null,
      cooldown: 0,
      stun: 0,
      attackReady: false,
      wanderTarget: null,
      wanderTimer: 0,
    };
  }

  // Most zombies shamble, some lurch faster, and about one in eight sprints faster than the player walks.
  function rollTraits(rng) {
    const r = rng();
    let pace;
    if (r < 0.12) pace = 1.5 + rng() * 0.3;
    else if (r < 0.4) pace = 1.05 + rng() * 0.25;
    else pace = 0.75 + rng() * 0.25;
    return { pace, phase: rng() * TAU };
  }

  function canSee(I, player, segments, cfg) {
    const dx = player.pos.x - I.pos.x;
    const dy = player.pos.y - I.pos.y;
    const d = Math.hypot(dx, dy);
    if (d > cfg.sightRange) return false;
    if (d > 1e-9) {
      const bearing = Math.atan2(dy, dx);
      const diff = Math.atan2(Math.sin(bearing - I.facing), Math.cos(bearing - I.facing));
      if (Math.abs(diff) > (cfg.sightHalfAngleDeg * Math.PI) / 180) return false;
    }
    for (const s of segments) {
      if (!s.open && G.segmentsIntersect(I.pos, player.pos, s.a, s.b)) return false;
    }
    return true;
  }

  // sway bends the step sideways, so a wandering zombie weaves instead of walking straight.
  function moveToward(I, target, maxStep, segments, sway = 0) {
    const dx = target.x - I.pos.x;
    const dy = target.y - I.pos.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-9) return;
    const s = Math.min(maxStep, d);
    const side = sway * s * Math.sin(I.clock * 2.5 + I.phase);
    const vx = (dx / d) * s - (dy / d) * side;
    const vy = (dy / d) * s + (dx / d) * side;
    const r = C.moveAndSlide(I.pos, { x: vx, y: vy }, RADIUS, segments);
    I.pos = { x: r.x, y: r.y };
    I.facing = Math.atan2(dy, dx);
  }

  // ctx: { player: {pos, noise, hidden}, segments, rng, config: stats.json infected section }.
  // Mutates I and returns it. attackReady is true for one call each time an attack is due.
  function updateInfected(I, dt, ctx) {
    const { player, segments, rng, config: cfg } = ctx;
    I.cooldown = Math.max(0, I.cooldown - dt);
    I.attackReady = false;
    I.clock += dt;
    if (I.stun > 0) {
      I.stun = Math.max(0, I.stun - dt);
      return I;
    }

    const d = Math.hypot(player.pos.x - I.pos.x, player.pos.y - I.pos.y);
    const seen = !player.hidden && canSee(I, player, segments, cfg);
    if (seen) {
      I.state = 'chase';
      I.lostTimer = 0;
      I.lastSeen = { x: player.pos.x, y: player.pos.y };
    } else if (I.state === 'chase') {
      I.lostTimer += dt;
      if (I.lostTimer >= cfg.loseAfter) {
        I.state = 'wander';
        I.lostTimer = 0;
        I.lastSeen = null;
      }
    }
    if (!seen && I.state !== 'chase' && player.noise > 0 && player.noise > d) {
      I.state = 'alert';
      I.alertPos = { x: player.pos.x, y: player.pos.y };
      I.alertTimer = cfg.alertFor;
    }

    if (I.state === 'chase') {
      if (d <= cfg.attackRange) {
        if (I.cooldown === 0) {
          I.attackReady = true;
          I.cooldown = cfg.attackCooldown;
        }
        I.facing = Math.atan2(player.pos.y - I.pos.y, player.pos.x - I.pos.x);
        return I;
      }
      moveToward(I, seen ? player.pos : I.lastSeen || player.pos, cfg.speed * I.pace * dt, segments);
    } else if (I.state === 'alert') {
      I.alertTimer -= dt;
      const reached = Math.hypot(I.alertPos.x - I.pos.x, I.alertPos.y - I.pos.y) < 0.2;
      if (I.alertTimer <= 0 || reached) I.state = 'wander';
      else moveToward(I, I.alertPos, cfg.speed * I.pace * dt, segments, 0.6);
    } else if (I.pauseTimer > 0) {
      I.pauseTimer -= dt;
    } else {
      const reached =
        !I.wanderTarget || Math.hypot(I.wanderTarget.x - I.pos.x, I.wanderTarget.y - I.pos.y) < 0.2;
      if (reached || I.wanderTimer <= 0) {
        const a = rng() * TAU;
        const r = 1 + rng() * 2;
        I.wanderTarget = { x: I.pos.x + Math.cos(a) * r, y: I.pos.y + Math.sin(a) * r };
        I.wanderTimer = 4 + rng() * 4;
        // Many zombies stand still for a moment before they shamble on.
        if (rng() < 0.3) I.pauseTimer = 1 + rng() * 3;
      }
      I.wanderTimer -= dt;
      moveToward(I, I.wanderTarget, cfg.speed * 0.4 * I.pace * dt, segments, 0.6);
    }
    return I;
  }

  return { createInfected, updateInfected, rollTraits };
});
