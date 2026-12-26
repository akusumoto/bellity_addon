import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../behavior_pack/scripts/fire_bow.js", import.meta.url), "utf8")
  .replace(/^import .*;\r?\n/gm, "").replace(/^export /gm, "");

function setup() {
  const callbacks = {}, intervals = [], queue = [], particles = [], warnings = [];
  const entities = new Map(), players = [];
  const dimension = {
    id: "minecraft:overworld", getEntities: () => [...entities.values()],
    spawnParticle: (...args) => particles.push(args),
  };
  const system = {
    currentTick: 0, run: (fn) => queue.push(fn),
    runTimeout: (fn, delay = 1) => queue.push(() => { if (delay <= 1) fn(); }),
    runInterval: (fn, period = 1) => intervals.push({ fn, period }),
  };
  const afterEvents = new Proxy({}, { get: (_, key) => ({ subscribe: (fn) => { callbacks[key] = fn; } }) });
  const world = {
    afterEvents, getAbsoluteTime: () => system.currentTick, getAllPlayers: () => players,
    getDimension: () => dimension, getEntity: (id) => entities.get(id),
  };
  vm.runInNewContext(source + "\nregisterFireBow();", {
    system, world, EntityDamageCause: { fireTick: "fireTick" }, EquipmentSlot: { Mainhand: "Mainhand" },
    MolangVariableMap: class {
      setColorRGB(key, value) { this[key] = value; }
      setFloat(key, value) { this[key] = value; }
    },
    console: { warn: (...args) => warnings.push(args) },
  });
  function flush() { while (queue.length) queue.shift()(); }
  function tick(count = 1) {
    for (let n = 0; n < count; n++) {
      system.currentTick++;
      for (const entity of entities.values()) if (entity.fireTicks > 0) entity.fireTicks--;
      flush();
      for (const { fn, period } of intervals) if (system.currentTick % period === 0) fn();
    }
  }
  const player = (id = "player") => {
    const owner = {
      id, typeId: "minecraft:player", isValid: true, dimension, heldItem: undefined,
      gameMode: "Survival", getGameMode: () => owner.gameMode,
      getComponent: (key) => key === "minecraft:equippable"
        ? { getEquipment: () => owner.heldItem } : undefined,
    };
    players.push(owner); entities.set(id, owner);
    return owner;
  };
  function arrow(owner, id = "arrow") {
    const properties = new Map();
    const projectile = {
      id, typeId: "minecraft:arrow", isValid: true, owner, dimension,
      getComponent: (key) => key === "minecraft:projectile" ? { owner: projectile.owner } : undefined,
      getDynamicProperty: (key) => properties.get(key),
      setDynamicProperty: (key, value) => properties.set(key, value),
    };
    entities.set(id, projectile);
    return projectile;
  }
  function mob(id = "mob") {
    const properties = new Map();
    const entity = {
      id, typeId: "minecraft:zombie", isValid: true, health: 20, fireTicks: 0,
      location: { x: 0, y: 0, z: 0 }, dimension, ignitions: [], extinguishes: [], damages: [],
      isInWater: false, fireResistance: false, acceptsDamage: true,
      getEffect: () => entity.fireResistance ? {} : undefined,
      extinguishFire: (effects) => { entity.extinguishes.push(effects); entity.fireTicks = 0; },
      applyDamage: (amount, options) => {
        entity.damages.push({ tick: system.currentTick, amount, options });
        if (!entity.acceptsDamage) return false;
        entity.health -= amount; return true;
      },
      getHeadLocation: () => ({ x: 0, y: 1.8, z: 0 }),
      getDynamicProperty: (key) => properties.get(key),
      setDynamicProperty: (key, value) => properties.set(key, value),
      getComponent: (key) => key === "minecraft:health" ? { currentValue: entity.health }
        : key === "minecraft:onfire" && entity.fireTicks > 0 ? { onFireTicksRemaining: entity.fireTicks } : undefined,
      setOnFire: (seconds, effects) => {
        entity.ignitions.push([seconds, effects]);
        throw new Error("Soul fire must never enable orange native burning");
      },
    };
    entities.set(id, entity);
    return entity;
  }
  const release = (owner, typeId = "bellity:fire_bow") => callbacks.itemReleaseUse({ source: owner, itemStack: { typeId } });
  const spawn = (projectile) => callbacks.entitySpawn({ entity: projectile });
  const hit = (projectile, target, owner = projectile.owner) => callbacks.projectileHitEntity({
    projectile, source: owner, getEntityHit: () => ({ entity: target }), dimension,
  });
  function shoot(owner = player(), typeId = "bellity:fire_bow", id = "arrow") {
    release(owner, typeId);
    const projectile = arrow(owner, id); spawn(projectile); flush(); tick();
    return projectile;
  }
  return { callbacks, system, dimension, player, arrow, mob, spawn, release, hit, shoot, flush, tick, particles, warnings };
}

test("fire arrows retain attribution during long flight and activate custom soul fire", () => {
  const h = setup(), projectile = h.shoot(), target = h.mob();
  h.tick(300); h.hit(projectile, target); h.flush();
  assert(target.extinguishes.length > 0); assert.equal(target.ignitions.length, 0);
  assert(h.particles.some(([id]) => id === "bellity:fire_bow_soul_fire"));
  assert(h.particles[0][2]["variable.flame_width"] > 0);
  assert(h.particles[0][2]["variable.flame_height"] > 0);
});

test("spawn and release may arrive in either order, with delayed projectile owner", () => {
  for (const spawnFirst of [false, true]) {
    const h = setup(), owner = h.player(), projectile = h.arrow(undefined), target = h.mob();
    if (spawnFirst) { h.spawn(projectile); h.release(owner); }
    else { h.release(owner); h.spawn(projectile); }
    projectile.owner = owner; h.tick(); h.hit(projectile, target); h.flush();
    assert(target.extinguishes.length > 0);
  }
});

test("close-range impact can precede release notification", () => {
  const h = setup(), owner = h.player(), projectile = h.arrow(owner), target = h.mob();
  h.spawn(projectile); h.hit(projectile, target); h.release(owner); h.tick();
  assert(target.extinguishes.length > 0);
});

test("vanilla arrow does not acquire the ability from a later weapon change", () => {
  const h = setup(), owner = h.player(), projectile = h.shoot(owner, "minecraft:bow"), target = h.mob();
  h.tick(10); h.release(owner); h.hit(projectile, target); h.tick();
  assert.equal(target.extinguishes.length, 0);
});

test("another player's Fire Bow release cannot authorize an ordinary arrow", () => {
  const h = setup(), owner = h.player("regular"), other = h.player("fire"), target = h.mob();
  h.release(other); h.release(owner, "minecraft:bow");
  const projectile = h.arrow(owner); h.spawn(projectile); h.tick(); h.hit(projectile, target); h.flush();
  assert.equal(target.extinguishes.length, 0);
});

test("a release older than the attribution window cannot authorize a new arrow", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  h.release(owner); h.tick(4);
  const projectile = h.arrow(owner); h.spawn(projectile); h.tick(); h.hit(projectile, target); h.tick();
  assert.equal(target.extinguishes.length, 0);
});

test("persistent arrow marker works without an in-memory shot record", () => {
  const h = setup(), projectile = h.arrow(undefined), target = h.mob();
  projectile.setDynamicProperty("bellity:fire_bow_arrow", true);
  h.hit(projectile, target); h.flush();
  assert(target.extinguishes.length > 0);
});

test("players, dead entities and non-living entities are excluded", () => {
  for (const change of [(m) => { m.typeId = "minecraft:player"; }, (m) => { m.health = 0; },
    (m) => { m.getComponent = () => undefined; }, (m) => { m.isValid = false; }]) {
    const h = setup(), projectile = h.shoot(), target = h.mob(); change(target);
    h.hit(projectile, target); h.tick(); assert.equal(target.extinguishes.length, 0);
  }
});

test("wet targets and Fire Resistance reject soul fire", () => {
  for (const effect of ["water", "resistance"]) {
    const h = setup(), projectile = h.shoot(), target = h.mob();
    target.isInWater = effect === "water"; target.fireResistance = effect === "resistance";
    h.hit(projectile, target); h.tick(100);
    assert.equal(h.particles.length, 0); assert.equal(target.damages.length, 0);
  }
});

test("visual emission stops at five seconds and on water, death or removal", () => {
  for (const end of ["duration", "water", "remove", "death"]) {
    const h = setup(), projectile = h.shoot(), target = h.mob(); h.hit(projectile, target); h.tick(10);
    assert(h.particles.length > 0);
    if (end === "duration") h.tick(100);
    else if (end === "water") target.isInWater = true;
    else if (end === "remove") target.isValid = false;
    else target.health = 0;
    h.tick(5); const count = h.particles.length; h.tick(15);
    assert.equal(h.particles.length, count);
  }
});

test("a repeat hit refreshes the five-second window", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  h.hit(h.shoot(owner), target); h.tick(70);
  h.hit(h.shoot(owner, "bellity:fire_bow", "second"), target); h.tick(40);
  const before = h.particles.length; h.tick(10);
  assert(h.particles.length > before); assert(target.extinguishes.length > 0);
});

test("entity load restores unexpired soul fire without native orange burning", () => {
  const h = setup(), target = h.mob();
  h.flush();
  target.fireTicks = 80;
  target.setDynamicProperty("bellity:fire_bow_burning_until", 80);
  h.callbacks.entityLoad({ entity: target }); h.tick(5);
  assert(h.particles.length > 0);
  assert.equal(target.ignitions.length, 0);
  h.tick(80); const count = h.particles.length; h.tick(10);
  assert.equal(h.particles.length, count);
  assert.equal(target.getDynamicProperty("bellity:fire_bow_burning_until"), undefined);
});

test("expired saved burning marker is cleared without emitting particles", () => {
  const h = setup(), target = h.mob(); h.flush(); h.tick(10);
  target.fireTicks = 80;
  target.setDynamicProperty("bellity:fire_bow_burning_until", 9);
  h.callbacks.entityLoad({ entity: target }); h.tick(5);
  assert.equal(h.particles.length, 0);
  assert.equal(target.getDynamicProperty("bellity:fire_bow_burning_until"), undefined);
});

test("particle errors on one burning mob do not interrupt another mob", () => {
  const h = setup(), first = h.mob("first"), second = h.mob("second");
  first.dimension = { ...h.dimension, spawnParticle: () => { throw new Error("unloaded particle position"); } };
  h.hit(h.shoot(h.player(), "bellity:fire_bow", "a"), first);
  h.hit(h.shoot(h.player(), "bellity:fire_bow", "b"), second);
  const count = h.particles.length; h.tick(10);
  assert(h.warnings.length > 0); assert(h.particles.length > count);
  assert(first.extinguishes.length > 0); assert(second.extinguishes.length > 0);
});

test("a nearby arrow spawn does not ignite nearby mobs without an entity impact", () => {
  const h = setup(), target = h.mob(); h.shoot(); h.tick(120);
  assert.equal(target.extinguishes.length, 0); assert.equal(h.particles.length, 0);
});

test("an arrow without a release snapshot has no fire effect", () => {
  const h = setup(), projectile = h.arrow(h.player()), target = h.mob();
  h.spawn(projectile); h.hit(projectile, target); h.tick(5);
  assert.equal(target.extinguishes.length, 0);
});

test("point-blank pending hit survives an unreadable removed projectile", () => {
  const h = setup(), owner = h.player(), projectile = h.arrow(owner), target = h.mob();
  h.spawn(projectile);
  projectile.getDynamicProperty = () => { throw new Error("InvalidEntityError"); };
  h.hit(projectile, target); h.release(owner); h.tick();
  assert(target.extinguishes.length > 0);
});

test("spawn snapshot authorizes Fire Bow arrow when native release notification is missing", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  owner.heldItem = { typeId: "bellity:fire_bow" };
  const projectile = h.arrow(owner); h.spawn(projectile);
  owner.heldItem = { typeId: "minecraft:stick" };
  h.tick(10); h.hit(projectile, target); h.tick();
  assert(target.extinguishes.length > 0); assert.equal(target.ignitions.length, 0);
});

test("holding Fire Bow after arrow spawn cannot retroactively authorize it", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  owner.heldItem = { typeId: "minecraft:bow" };
  const projectile = h.arrow(owner); h.spawn(projectile);
  owner.heldItem = { typeId: "bellity:fire_bow" };
  h.tick(10); h.hit(projectile, target); h.tick();
  assert.equal(target.extinguishes.length, 0);
});

test("spawn owner snapshot survives missing owner until a much later hit", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  owner.heldItem = { typeId: "bellity:fire_bow" };
  const projectile = h.arrow(undefined); h.spawn(projectile);
  owner.heldItem = undefined; h.tick(300);
  h.hit(projectile, target, owner); h.tick();
  assert(target.extinguishes.length > 0);
});

test("persistent spawn owner snapshot survives loss of in-memory spawn tracking", () => {
  const h = setup(), owner = h.player(), target = h.mob(), projectile = h.arrow(undefined);
  projectile.setDynamicProperty("bellity:fire_bow_spawn_owners", JSON.stringify([owner.id]));
  h.tick(300); h.hit(projectile, target, owner); h.tick();
  assert(target.extinguishes.length > 0);
});

test("a missing itemStack on release uses the start-use snapshot of the broken bow", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  h.callbacks.itemStartUse({ source: owner, itemStack: { typeId: "bellity:fire_bow" } });
  h.tick(20);
  h.callbacks.itemReleaseUse({ source: owner });
  const projectile = h.arrow(owner); h.spawn(projectile); h.tick(5); h.hit(projectile, target);
  assert(target.extinguishes.length > 0);
});

test("stop-use notification can authorize a shot when release-use is absent", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  h.callbacks.itemStartUse({ source: owner, itemStack: { typeId: "bellity:fire_bow" } });
  h.tick(20);
  const projectile = h.arrow(owner); h.spawn(projectile);
  h.callbacks.itemStopUse({ source: owner, itemStack: { typeId: "bellity:fire_bow" } });
  h.tick(5); h.hit(projectile, target);
  assert(target.extinguishes.length > 0);
});

test("unknown owner and a different player's owner cannot use Fire Bow holder snapshot", () => {
  for (const useDifferentOwner of [false, true]) {
    const h = setup(), fireOwner = h.player("fire"), other = h.player("other"), target = h.mob();
    fireOwner.heldItem = { typeId: "bellity:fire_bow" };
    const projectile = h.arrow(undefined); h.spawn(projectile); h.tick(10);
    h.hit(projectile, target, useDifferentOwner ? other : undefined); h.tick();
    assert.equal(target.extinguishes.length, 0);
  }
});

test("an explicit normal-bow release overrides Fire Bow equipment snapshot", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  owner.heldItem = { typeId: "bellity:fire_bow" };
  const projectile = h.arrow(owner); h.spawn(projectile);
  h.release(owner, "minecraft:bow"); h.tick(10); h.hit(projectile, target); h.tick();
  assert.equal(target.extinguishes.length, 0);
});

test("duplicate stop and release callbacks cannot authorize a second unrelated arrow", () => {
  for (const delay of [0, 1]) {
    const h = setup(), owner = h.player(), target = h.mob();
    h.callbacks.itemStartUse({ source: owner, itemStack: { typeId: "bellity:fire_bow" } });
    const first = h.arrow(owner, "first"); h.spawn(first); h.release(owner); h.tick(delay);
    h.callbacks.itemStopUse({ source: owner, itemStack: { typeId: "bellity:fire_bow" } });
    const second = h.arrow(owner, "second"); h.spawn(second); h.tick(5);
    h.hit(second, target); h.tick();
    assert.equal(target.extinguishes.length, 0);
  }
});

test("explicit normal release remains an exclusion when owner is only readable at late impact", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  owner.heldItem = { typeId: "bellity:fire_bow" };
  const projectile = h.arrow(undefined); h.spawn(projectile);
  h.release(owner, "minecraft:bow");
  owner.heldItem = undefined;
  h.tick(300); h.hit(projectile, target, owner); h.tick();
  assert.equal(target.extinguishes.length, 0);
});

test("explicit fire release survives missing held bow and owner until late impact", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  const projectile = h.arrow(undefined); h.spawn(projectile);
  h.release(owner, "bellity:fire_bow");
  h.tick(300); h.hit(projectile, target, owner); h.tick();
  assert(target.extinguishes.length > 0); assert.equal(target.ignitions.length, 0);
});

test("Creative shooter receives five-second custom burning and blue body flames on a Fire Bow hit", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  owner.gameMode = "Creative";
  owner.heldItem = { typeId: "bellity:fire_bow" };
  h.hit(h.shoot(owner), target); h.tick();
  assert(target.extinguishes.length > 0); assert.equal(target.ignitions.length, 0);
  const particle = h.particles.find(([id]) => id === "bellity:fire_bow_soul_fire");
  assert(particle);
  assert(particle[2]["variable.flame_width"] > 0);
  assert(particle[2]["variable.flame_height"] > 0);
});

test("Creative shooter remains eligible when the native release notification is missing", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  owner.gameMode = "Creative";
  owner.heldItem = { typeId: "bellity:fire_bow" };
  const projectile = h.arrow(owner); h.spawn(projectile); h.tick(5);
  h.hit(projectile, target); h.tick();
  assert(target.extinguishes.length > 0); assert.equal(target.ignitions.length, 0);
  assert(h.particles.some(([id]) => id === "bellity:fire_bow_soul_fire"));
});

test("resolved fire arrow still ignites when impact invalidates its persistent property", () => {
  for (const throws of [false, true]) {
    const h = setup(), projectile = h.shoot(), target = h.mob();
    assert.equal(projectile.getDynamicProperty("bellity:fire_bow_arrow"), true);
    projectile.isValid = false;
    projectile.getDynamicProperty = () => {
      if (throws) throw new Error("InvalidEntityError");
      return undefined;
    };
    h.hit(projectile, target); h.tick();
    assert(target.extinguishes.length > 0); assert.equal(target.ignitions.length, 0);
  }
});

test("entity load restores fire arrow identity before impact removes its property", () => {
  const h = setup(), projectile = h.arrow(h.player()), target = h.mob();
  projectile.setDynamicProperty("bellity:fire_bow_arrow", true);
  h.callbacks.entityLoad({ entity: projectile });
  projectile.isValid = false;
  projectile.getDynamicProperty = () => { throw new Error("InvalidEntityError"); };
  h.hit(projectile, target); h.tick();
  assert(target.extinguishes.length > 0); assert.equal(target.ignitions.length, 0);
});

test("soul fire deals exactly five one-point pulses and never creates orange fire", () => {
  const h = setup(), owner = h.player(), projectile = h.shoot(owner), target = h.mob();
  target.fireTicks = 200;
  const start = h.system.currentTick;
  h.hit(projectile, target);
  assert.equal(target.fireTicks, 0);
  h.tick(19); assert.equal(target.damages.length, 0);
  h.tick(81);
  assert.deepEqual(target.damages.map((d) => d.tick - start), [20, 40, 60, 80, 100]);
  for (const damage of target.damages) {
    assert.equal(damage.amount, 1); assert.equal(damage.options.cause, "fireTick");
    assert.equal(damage.options.damagingEntity?.id, owner.id);
  }
  assert.equal(target.health, 15); assert.equal(target.ignitions.length, 0);
  assert(target.extinguishes.every((effects) => effects === true));
  const count = h.particles.length; h.tick(20);
  assert.equal(target.damages.length, 5); assert.equal(h.particles.length, count);
});

test("repeated hits refresh expiry without postponing the next burn pulse", () => {
  const h = setup(), owner = h.player(), target = h.mob();
  h.hit(h.shoot(owner, "bellity:fire_bow", "first"), target);
  const start = h.system.currentTick;
  h.tick(9);
  h.hit(h.shoot(owner, "bellity:fire_bow", "second"), target);
  h.tick(10);
  assert.equal(target.damages.length, 1); assert.equal(target.damages[0].tick - start, 20);
  assert.equal(target.getDynamicProperty("bellity:fire_bow_burning_until"), start + 110);
});

test("water and newly acquired Fire Resistance stop active damage and visuals", () => {
  for (const effect of ["water", "resistance"]) {
    const h = setup(), target = h.mob(); h.hit(h.shoot(), target); h.tick(20);
    assert.equal(target.damages.length, 1);
    target.isInWater = effect === "water"; target.fireResistance = effect === "resistance";
    h.tick(2); const count = h.particles.length; h.tick(100);
    assert.equal(h.particles.length, count); assert.equal(target.damages.length, 1);
    assert.equal(target.getDynamicProperty("bellity:fire_bow_burning_until"), undefined);
  }
});

test("load restores the saved next damage time without a native onfire component", () => {
  const h = setup(), target = h.mob(); h.flush();
  target.setDynamicProperty("bellity:fire_bow_burning_until", 100);
  target.setDynamicProperty("bellity:fire_bow_next_damage", 7);
  h.callbacks.entityLoad({ entity: target }); h.tick(6);
  assert.equal(target.damages.length, 0); h.tick();
  assert.equal(target.damages.length, 1); assert.equal(target.damages[0].tick, 7);
  assert(h.particles.length > 0); assert.equal(target.ignitions.length, 0);
});

test("load does not deliver a burst of catch-up damage for missed seconds", () => {
  const h = setup(), target = h.mob(); h.flush(); h.tick(65);
  target.setDynamicProperty("bellity:fire_bow_burning_until", 100);
  target.setDynamicProperty("bellity:fire_bow_next_damage", 20);
  h.callbacks.entityLoad({ entity: target }); h.tick();
  assert.equal(target.damages.length, 1); h.tick();
  assert.equal(target.damages.length, 1);
});

test("fireproof damage rejection does not suppress blue visual or another target's damage", () => {
  const h = setup(), first = h.mob("fireproof"), second = h.mob("normal");
  first.acceptsDamage = false;
  h.hit(h.shoot(h.player("a"), "bellity:fire_bow", "a"), first);
  h.hit(h.shoot(h.player("b"), "bellity:fire_bow", "b"), second);
  const count = h.particles.length; h.tick(100);
  assert.equal(first.damages.length, 5); assert.equal(second.damages.length, 5);
  assert.equal(first.health, 20); assert.equal(second.health, 15);
  assert(h.particles.length > count);
});

test("a target's damage exception neither retries every tick nor interrupts another target", () => {
  const h = setup(), first = h.mob("throws"), second = h.mob("healthy");
  const attempts = [];
  first.applyDamage = () => { attempts.push(h.system.currentTick); throw new Error("damage unavailable"); };
  h.hit(h.shoot(h.player("a"), "bellity:fire_bow", "a"), first);
  h.hit(h.shoot(h.player("b"), "bellity:fire_bow", "b"), second);
  h.tick(100);
  assert.equal(attempts.length, 5); assert.equal(second.damages.length, 5);
  for (let index = 1; index < attempts.length; index++) assert.equal(attempts[index] - attempts[index - 1], 20);
});

test("every active tick suppresses externally reapplied orange fire", () => {
  const h = setup(), target = h.mob(); h.hit(h.shoot(), target);
  const initial = target.extinguishes.length;
  for (let tick = 0; tick < 40; tick++) {
    target.fireTicks = 200; h.tick();
    assert.equal(target.fireTicks, 0);
    assert.equal(target.extinguishes.length, initial + tick + 1);
  }
  assert.equal(target.ignitions.length, 0);
});

test("ordinary bow impacts leave native fire untouched", () => {
  const h = setup(), owner = h.player(), projectile = h.shoot(owner, "minecraft:bow"), target = h.mob();
  target.fireTicks = 200;
  h.hit(projectile, target); h.tick(10);
  assert.equal(target.extinguishes.length, 0); assert.equal(target.fireTicks, 190);
  assert.equal(h.particles.length, 0); assert.equal(target.damages.length, 0);
});

test("restored burn credits a still-valid saved shooter at its next scheduled pulse", () => {
  const h = setup(), owner = h.player("restored-shooter"), target = h.mob(); h.flush();
  target.setDynamicProperty("bellity:fire_bow_burning_until", 100);
  target.setDynamicProperty("bellity:fire_bow_next_damage", 20);
  target.setDynamicProperty("bellity:fire_bow_burn_owner", owner.id);
  h.callbacks.entityLoad({ entity: target }); h.tick(20);
  assert.equal(target.damages.length, 1);
  assert.equal(target.damages[0].options.damagingEntity, owner);
});
