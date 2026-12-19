import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../behavior_pack/scripts/tairyoku_kaifuku.js", import.meta.url), "utf8")
  .replace(/^import .*;\r?\n/gm, "").replace(/^export /gm, "");

function setup() {
  const components = new Map(), warnings = [], drops = [], queue = [];
  let breakBlock, random = 0, randomCalls = 0;
  const math = Object.create(Math);
  math.random = () => { randomCalls++; return random; };
  const dimension = { spawnItem: (item, location) => drops.push({ item, location: { ...location } }) };
  vm.runInNewContext(source + "\nregisterTairyokuKaifuku(registry);", {
    GameMode: { Creative: "Creative" },
    system: { run: (callback) => queue.push(callback) },
    ItemStack: class { constructor(typeId, amount) { this.typeId = typeId; this.amount = amount; } },
    world: { afterEvents: { playerBreakBlock: { subscribe: (callback) => { breakBlock = callback; } } } },
    Math: math,
    console: { warn: (message) => warnings.push(message) },
    registry: { registerCustomComponent: (id, component) => components.set(id, component) },
  });
  const consume = (player) => components.get("bellity:tairyoku_kaifuku").onConsume({ source: player });
  const breakLeaf = (type = "oak_leaves", mode = "Survival") => breakBlock({
    brokenBlockPermutation: { type: { id: `minecraft:${type}` } },
    player: { getGameMode: () => mode },
    block: { location: { x: -3, y: 70, z: 12 } }, dimension,
  });
  return { components, warnings, drops, dimension, consume, breakLeaf,
    flush: () => { while (queue.length) queue.shift()(); },
    setRandom: (value) => { random = value; }, randomCalls: () => randomCalls };
}

function player() {
  const result = { typeId: "minecraft:player", isValid: true, health: 7, maximum: 20,
    effect: undefined, effects: [] };
  result.getEffect = (id) => { assert.equal(id, "health_boost"); return result.effect; };
  result.addEffect = (id, duration, options) => {
    assert.equal(id, "health_boost");
    result.effect = { duration, ...options };
    result.effects.push(result.effect);
  };
  result.getComponent = (id) => {
    assert.equal(id, "minecraft:health");
    // Model a maximum-health update that becomes visible on the next tick.
    result.maximum = result.effect ? 20 + (result.effect.amplifier + 1) * 4 : 20;
    return {
      currentValue: result.health,
      resetToMaxValue: () => { result.health = result.maximum; },
    };
  };
  return result;
}

test("consumption fully heals to each increased maximum and refreshes ten minutes at the cap", () => {
  const h = setup(), p = player();
  assert.equal(h.components.size, 1);
  for (const [index, expectedMaximum] of [40, 60, 80, 100, 100].entries()) {
    if (p.effect) p.effect.duration = 37;
    p.health = 7;
    h.consume(p);
    assert.equal(20 + (p.effect.amplifier + 1) * 4, expectedMaximum);
    assert.equal(p.effect.amplifier, [4, 9, 14, 19, 19][index]);
    assert.equal(p.effect.duration, 12000);
    assert.equal(p.effect.showParticles, false);
    assert.equal(p.health, 7);
    h.flush();
    assert.equal(p.health, expectedMaximum);
  }
  assert.equal(h.warnings.length, 0);
});

test("expiry or removal of Health Boost starts the next consumption at forty maximum health", () => {
  const h = setup(), p = player();
  h.consume(p); h.consume(p);
  p.effect = undefined;
  h.consume(p);
  assert.equal(p.effect.amplifier, 4);
  assert.equal(p.effect.duration, 12000);
});

test("players have independent stacks and nonplayers receive no effect", () => {
  const h = setup(), first = player(), second = player();
  h.consume(first); h.consume(first); h.consume(second);
  h.flush();
  assert.equal(first.effect.amplifier, 9);
  assert.equal(second.effect.amplifier, 4);
  assert.equal(first.health, 60);
  assert.equal(second.health, 40);
  h.consume({ typeId: "minecraft:pig" });
  assert.equal(h.warnings.length, 0);
});

test("an unavailable player effect is logged without escaping the consumption callback", () => {
  const h = setup(), p = player();
  p.addEffect = () => { throw new Error("Player unavailable"); };
  assert.doesNotThrow(() => h.consume(p));
  assert.match(h.warnings[0], /consumption failed:.*Player unavailable/);
  h.flush();
  assert.equal(p.health, 7);
});

test("queued healing skips disconnected or dead players", () => {
  for (const state of ["disconnected", "dead"]) {
    const h = setup(), p = player();
    h.consume(p);
    if (state === "disconnected") p.isValid = false;
    else p.health = 0;
    h.flush();
    assert.equal(p.health, state === "dead" ? 0 : 7);
    assert.equal(h.warnings.length, 0);
  }
});

test("unavailable health component logs a healing failure without escaping", () => {
  const h = setup(), p = player();
  h.consume(p);
  p.getComponent = () => { throw new Error("Health unavailable"); };
  assert.doesNotThrow(() => h.flush());
  assert.match(h.warnings[0], /healing failed:.*Health unavailable/);
});

test("leaf drop rolls include zero and exclude the exact ten-percent boundary", () => {
  for (const [roll, expectedCount] of [[0, 1], [0.099999, 1], [0.1, 0], [0.999999, 0]]) {
    const h = setup(); h.setRandom(roll); h.breakLeaf();
    assert.equal(h.drops.length, expectedCount, `roll ${roll}`);
    assert.equal(h.randomCalls(), 1);
  }
});

test("all eleven leaf types add exactly one item at the broken block center", () => {
  const h = setup();
  for (const type of ["oak_leaves", "spruce_leaves", "birch_leaves", "jungle_leaves", "acacia_leaves",
    "dark_oak_leaves", "mangrove_leaves", "cherry_leaves", "pale_oak_leaves", "azalea_leaves",
    "azalea_leaves_flowered"]) h.breakLeaf(type);
  assert.equal(h.drops.length, 11);
  for (const { item, location } of h.drops) {
    assert.equal(item.typeId, "bellity:tairyoku_kaifuku");
    assert.equal(item.amount, 1);
    assert.deepEqual(location, { x: -2.5, y: 70.5, z: 12.5 });
  }
});

test("nonleaves and Creative breaking produce no roll or drop; Adventure remains eligible", () => {
  const h = setup();
  h.breakLeaf("oak_log"); h.breakLeaf("stone"); h.breakLeaf("oak_leaves", "Creative");
  assert.equal(h.randomCalls(), 0);
  assert.equal(h.drops.length, 0);
  h.breakLeaf("oak_leaves", "Adventure");
  assert.equal(h.drops.length, 1);
});

test("the extra drop leaves preexisting vanilla drops untouched", () => {
  const h = setup();
  const vanilla = { item: { typeId: "minecraft:apple", amount: 1 }, location: { x: -3, y: 70, z: 12 } };
  h.drops.push(vanilla);
  h.breakLeaf();
  assert.equal(h.drops.length, 2);
  assert.equal(h.drops[0], vanilla);
  assert.deepEqual(vanilla.item, { typeId: "minecraft:apple", amount: 1 });
});

test("spawn failure is logged without escaping the break callback", () => {
  const h = setup();
  h.dimension.spawnItem = () => { throw new Error("Chunk unavailable"); };
  assert.doesNotThrow(() => h.breakLeaf());
  assert.match(h.warnings[0], /leaf drop failed:.*Chunk unavailable/);
});
