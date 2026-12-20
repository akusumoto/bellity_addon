import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../behavior_pack/scripts/sanshoku_dango.js", import.meta.url), "utf8")
  .replace(/^import .*;\r?\n/gm, "").replace(/^export /gm, "");

function setup() {
  const queue = [], drops = [], warnings = [], handlers = {};
  let component;
  const dimension = { spawnItem(item, location) {
    const replacement = { item, location, isValid: true, clearVelocity() {},
      applyImpulse(velocity) { this.velocity = velocity; }, remove() { this.isValid = false; } };
    drops.push(replacement);
    return replacement;
  } };
  vm.runInNewContext(source + "\nregisterSanshokuDango(registry);", {
    GameMode: { Creative: "Creative", Survival: "Survival" },
    ItemStack: class { constructor(typeId, amount) { Object.assign(this, { typeId, amount }); } },
    system: { run: (callback) => queue.push(callback) },
    world: { afterEvents: Object.fromEntries(["entitySpawn", "entityLoad"].map((name) =>
      [name, { subscribe(callback) { handlers[name] = callback; } }])) },
    console: { warn: (message) => warnings.push(message) },
    registry: { registerCustomComponent(id, value) { assert.equal(id, "bellity:sanshoku_dango"); component = value; } },
  });
  return { drops, warnings, dimension, handlers,
    consume: (player, typeId = player.items?.[player.selectedSlotIndex]?.typeId ?? "bellity:sanshoku_dango") =>
      component.onConsume({ source: player, itemStack: { typeId, amount: 1 } }),
    flush() { while (queue.length) queue.shift()(); },
    entity(typeId = "bellity:sanshoku_dango_3", amount = 1) {
      return { typeId: "minecraft:item", isValid: true, dimension,
        location: { x: 2, y: 64, z: -5 },
        getVelocity: () => ({ x: 0.1, y: 0.2, z: -0.1 }),
        getComponent: () => ({ itemStack: { typeId, amount } }),
        remove() { this.isValid = false; } };
    },
  };
}

function player(currentValue = 7, effectiveMax = 20) {
  const health = { currentValue, effectiveMax, setCurrentValue(value) { this.currentValue = value; } };
  const items = Array(36).fill(undefined);
  items[0] = { typeId: "bellity:sanshoku_dango", amount: 1 };
  const container = {
    size: items.length,
    getItem: (slot) => items[slot],
    setItem: (slot, item) => { items[slot] = item; },
    addItem(item) {
      const slot = items.findIndex((entry) => entry === undefined);
      if (slot === -1) return item;
      items[slot] = item;
    },
  };
  const result = { typeId: "minecraft:player", id: "player", isValid: true, health, items, container,
    selectedSlotIndex: 0, mode: "Survival",
    getGameMode: () => result.mode,
    getComponent: (id) => id === "minecraft:health" ? health : id === "minecraft:inventory" ? { container } : undefined };
  return result;
}

test("three completed bites heal and replace the consumed slot without any item drop", () => {
  const h = setup(), p = player();
  for (const [index, expected] of [9, 11, 13].entries()) {
    h.consume(p);
    assert.equal(p.health.currentValue, expected);
    // Model native consumption occurring after the component callback returns.
    p.items[0] = undefined;
    h.flush();
    assert.equal(p.items[0]?.typeId, `bellity:sanshoku_dango_${index + 1}`);
    assert.equal(p.items[0]?.amount, 1);
    assert.equal(p.items.filter(Boolean).length, 1);
    assert.equal(h.drops.length, 0);
  }
  assert.equal(h.warnings.length, 0);
});

test("replacement uses captured slot even after switching the selected hotbar slot", () => {
  const h = setup(), p = player();
  const sword = { typeId: "minecraft:diamond_sword", amount: 1 };
  p.items[1] = sword;
  h.consume(p);
  p.items[0] = undefined;
  p.selectedSlotIndex = 1;
  h.flush();
  assert.equal(p.items[0]?.typeId, "bellity:sanshoku_dango_1");
  assert.equal(p.items[1], sword);
  assert.equal(h.drops.length, 0);
});

test("full inventory still returns the next state to the vacated consumption slot", () => {
  const h = setup(), p = player();
  for (let slot = 1; slot < p.items.length; slot++) p.items[slot] = { typeId: "minecraft:stone", amount: 64 };
  h.consume(p);
  p.items[0] = undefined;
  h.flush();
  assert.equal(p.items[0]?.typeId, "bellity:sanshoku_dango_1");
  assert.equal(p.items.filter(Boolean).length, 36);
  assert.equal(h.drops.length, 0);
});

test("Creative replaces the unconsumed original in place", () => {
  const h = setup(), p = player();
  p.mode = "Creative";
  h.consume(p);
  h.flush();
  assert.equal(p.items[0]?.typeId, "bellity:sanshoku_dango_1");
  assert.equal(p.items.filter(Boolean).length, 1);
  assert.equal(h.drops.length, 0);
});

test("an unrelated item moved into the original slot is preserved", () => {
  const h = setup(), p = player();
  h.consume(p);
  const stone = { typeId: "minecraft:stone", amount: 64 };
  p.items[0] = stone;
  h.flush();
  assert.equal(p.items[0], stone);
  assert.equal(p.items[1]?.typeId, "bellity:sanshoku_dango_1");
  assert.equal(h.drops.length, 0);
});

test("unexpected full inventory never overwrites an item or creates a drop", () => {
  const h = setup(), p = player();
  h.consume(p);
  p.items.fill({ typeId: "minecraft:stone", amount: 64 });
  h.flush();
  assert(p.items.every((item) => item.typeId === "minecraft:stone"));
  assert.equal(h.drops.length, 0);
  assert(h.warnings.length > 0);
});

test("empty skewers and unrelated items cannot invoke healing or state replacement", () => {
  const h = setup(), p = player();
  for (const typeId of ["bellity:sanshoku_dango_3", "minecraft:stick"]) h.consume(p, typeId);
  h.flush();
  assert.equal(p.health.currentValue, 7);
  assert.equal(p.items[0]?.typeId, "bellity:sanshoku_dango");
  assert.equal(h.drops.length, 0);
});

test("death or disconnect before deferred replacement cannot resurrect or recreate an item", () => {
  for (const state of ["death", "disconnect"]) {
    const h = setup(), p = player();
    h.consume(p);
    p.items[0] = undefined;
    if (state === "death") p.health.currentValue = 0;
    else p.isValid = false;
    h.flush();
    assert.equal(p.items[0], undefined);
    assert.equal(h.drops.length, 0);
  }
});

test("healing clamps to normal and boosted effective maximum", () => {
  const h = setup();
  for (const [current, maximum, expected] of [[19, 20, 20], [20, 20, 20], [37, 40, 39], [39, 40, 40]]) {
    const p = player(current, maximum);
    h.consume(p);
    assert.equal(p.health.currentValue, expected);
  }
});

test("dead players and nonplayers are not healed; player state is independent", () => {
  const h = setup(), dead = player(0), other = player();
  h.consume(dead);
  h.consume({ typeId: "minecraft:pig" });
  assert.equal(dead.health.currentValue, 0);
  assert.equal(other.health.currentValue, 7);
});

test("unavailable health is logged without escaping callback", () => {
  const h = setup();
  h.consume({ typeId: "minecraft:player", getComponent() { throw new Error("gone"); } });
  assert.match(h.warnings[0], /consumption failed:.*gone/);
});

test("spawn and load convert empty skewers once, preserve counts, location and velocity", () => {
  for (const name of ["entitySpawn", "entityLoad"]) {
    const h = setup(), entity = h.entity(undefined, 3);
    h.handlers[name]({ entity });
    h.handlers[name]({ entity });
    assert.equal(h.drops.length, 0);
    h.flush();
    assert.equal(entity.isValid, false);
    assert.equal(h.drops.length, 1);
    assert.equal(h.drops[0].item.typeId, "minecraft:stick");
    assert.equal(h.drops[0].item.amount, 3);
    assert.deepEqual(h.drops[0].location, entity.location);
    assert.deepEqual(h.drops[0].velocity, entity.getVelocity());
    assert.equal(h.warnings.length, 0);
  }
});

test("all edible states, normal sticks, nonitems and removed entities are untouched", () => {
  const h = setup();
  for (const type of ["bellity:sanshoku_dango", "bellity:sanshoku_dango_1", "bellity:sanshoku_dango_2", "minecraft:stick"]) {
    const entity = h.entity(type);
    h.handlers.entitySpawn({ entity });
    h.flush();
    assert.equal(entity.isValid, true);
  }
  h.handlers.entitySpawn({ entity: { typeId: "minecraft:pig" } });
  const removed = h.entity();
  h.handlers.entitySpawn({ entity: removed });
  removed.isValid = false;
  h.flush();
  assert.equal(h.drops.length, 0);
});

test("failed spawn preserves the original skewer", () => {
  const h = setup(), entity = h.entity();
  h.dimension.spawnItem = () => { throw new Error("unloaded"); };
  h.handlers.entitySpawn({ entity });
  h.flush();
  assert.equal(entity.isValid, true);
  assert.match(h.warnings[0], /conversion failed:.*unloaded/);
});

test("failed original removal rolls back the replacement to avoid duplication", () => {
  const h = setup(), entity = h.entity();
  entity.remove = () => { throw new Error("cannot remove"); };
  h.handlers.entitySpawn({ entity });
  h.flush();
  assert.equal(entity.isValid, true);
  assert.equal(h.drops[0].isValid, false);
  assert.match(h.warnings[0], /conversion failed:.*cannot remove/);
});
