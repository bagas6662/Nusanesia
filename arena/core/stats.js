(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaStats = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // fatigue is energy: 100 when rested, falling to 0 over fatigueEmptyHours.
  // The config is kept on the object without being enumerable, so saves and comparisons ignore it.

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function createStats(config) {
    const S = {
      hunger: config.max,
      thirst: config.max,
      fatigue: config.max,
      health: config.max,
      stamina: config.max,
      bleeding: 0,
      dead: false,
    };
    Object.defineProperty(S, 'cfg', { value: config, enumerable: false });
    return S;
  }

  // ctx: { running, sneaking, resting, walking }. Mutates S and returns it.
  function tickStats(S, dt, ctx = {}) {
    if (S.dead) return S;
    const c = S.cfg;
    const hungerPerSec = c.max / (c.hungerEmptyHours * 3600);
    const thirstPerSec = c.max / (c.thirstEmptyHours * 3600);
    const fatiguePerSec = c.max / (c.fatigueEmptyHours * 3600);
    S.hunger -= hungerPerSec * dt;
    S.thirst -= thirstPerSec * dt;
    if (ctx.resting) S.fatigue += c.fatigueRecoverRest * dt;
    else S.fatigue -= fatiguePerSec * dt;

    if (ctx.running && !ctx.sneaking) S.stamina -= c.drainRun * dt;
    else if (ctx.resting) S.stamina += c.recoverRest * dt;
    else S.stamina += c.recoverWalk * dt;

    // Bleeding only lasts bleedSeconds, so it costs health for that long and no longer.
    const bleedDt = Math.min(dt, S.bleeding);
    S.health -= c.bleedPerSec * bleedDt;
    S.bleeding -= bleedDt;
    if (S.hunger <= 0) S.health -= c.starvePerSec * dt;
    if (S.thirst <= 0) S.health -= c.dehydratePerSec * dt;
    if (ctx.resting && S.hunger > 0 && S.thirst > 0) S.health += c.healthRegenRest * dt;

    S.hunger = clamp(S.hunger, 0, c.max);
    S.thirst = clamp(S.thirst, 0, c.max);
    S.fatigue = clamp(S.fatigue, 0, c.max);
    S.stamina = clamp(S.stamina, 0, c.max);
    S.health = clamp(S.health, 0, c.max);
    S.bleeding = Math.max(0, S.bleeding);
    if (S.health <= 0) S.dead = true;
    return S;
  }

  function eat(S, food) {
    if (!S.dead) S.hunger = clamp(S.hunger + food.hunger, 0, S.cfg.max);
    return S;
  }

  function drink(S, drinkItem) {
    if (!S.dead) S.thirst = clamp(S.thirst + drinkItem.thirst, 0, S.cfg.max);
    return S;
  }

  function bandage(S) {
    if (!S.dead) S.bleeding = 0;
    return S;
  }

  function hit(S, damage, bleedSeconds) {
    if (S.dead) return S;
    S.health = clamp(S.health - damage, 0, S.cfg.max);
    S.bleeding = Math.max(S.bleeding, bleedSeconds);
    if (S.health <= 0) S.dead = true;
    return S;
  }

  // The line shown once when the character dies. shown is whether it already was.
  function deathNotice(S, shown) {
    return S.dead && !shown ? 'Kamu tidak selamat. Kembali ke atlas untuk memulai lagi.' : null;
  }

  return { createStats, tickStats, eat, drink, bandage, hit, deathNotice };
});
