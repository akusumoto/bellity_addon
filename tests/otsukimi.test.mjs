import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../behavior_pack/scripts/otsukimi.js", import.meta.url), "utf8")
  .replace(/^import .*;\r?\n/gm, "").replace(/^export /gm, "");

function setup() {
  const warnings = [];
  let component, random = 0, rolls = 0;
  const math = Object.create(Math);
  math.random = () => { rolls++; return random; };
  vm.runInNewContext(source + "\nregisterOtsukimi(registry);", {
    ItemStack: class { constructor(typeId, amount) { Object.assign(this, { typeId, amount }); } },
    Math: math,
    console: { warn: (message) => warnings.push(message) },
    registry: { registerCustomComponent(id, value) {
      assert.equal(id, "bellity:otsukimi"); component = value;
    } },
  });
  return { warnings, use: (player) => component.onUse({ source: player }),
    setRandom: (value) => { random = value; }, rolls: () => rolls };
}

function player() {
  const drops = [];
  const held = Object.freeze({ typeId: "bellity:otsukimi", amount: 1 });
  return { typeId: "minecraft:player", isValid: true, held, drops,
    getHeadLocation: () => ({ x: -2, y: 65.6, z: 8 }),
    getViewDirection: () => ({ x: 0.6, y: 0, z: 0.8 }),
    dimension: { spawnItem: (item, location) => drops.push({ item, location: { ...location } }) },
  };
}

test("random thirds produce exactly one, two or three Moon items", () => {
  for (const [roll, expected] of [[0, 1], [1 / 3 - 1e-10, 1], [1 / 3, 2],
    [2 / 3 - 1e-10, 2], [2 / 3, 3], [0.999999999, 3]]) {
    const h = setup(), p = player();
    h.setRandom(roll); h.use(p);
    assert.equal(p.drops.length, 1);
    assert.equal(p.drops[0].item.typeId, "bellity:moon");
    assert.equal(p.drops[0].item.amount, expected);
    assert.equal(h.rolls(), 1);
    assert.equal(h.warnings.length, 0);
  }
});

test("Moon drops one block along the view vector from the player's head", () => {
  const h = setup(), p = player();
  p.getViewDirection = () => ({ x: 0, y: -1, z: 0 });
  h.use(p);
  assert.deepEqual(p.drops[0].location, { x: -2, y: 64.6, z: 8 });
});

test("repeated use retains Otsukimi and creates independent drops", () => {
  const h = setup(), p = player(), held = p.held;
  for (const roll of [0, 0.5, 0.99]) { h.setRandom(roll); h.use(p); }
  assert.deepEqual(p.drops.map(({ item }) => item.amount), [1, 2, 3]);
  assert.equal(p.held, held);
  assert.equal(held.amount, 1);
});

test("different players drop in their own dimensions without shared state", () => {
  const h = setup(), first = player(), second = player();
  second.getHeadLocation = () => ({ x: 100, y: 80, z: -40 });
  h.setRandom(0); h.use(first);
  h.setRandom(0.99); h.use(second);
  assert.equal(first.drops.length, 1);
  assert.equal(second.drops.length, 1);
  assert.equal(first.drops[0].item.amount, 1);
  assert.equal(second.drops[0].item.amount, 3);
  assert.deepEqual(second.drops[0].location, { x: 100.6, y: 80, z: -39.2 });
});

test("nonplayers and invalid players neither roll nor drop", () => {
  const h = setup(), p = player();
  p.isValid = false;
  h.use(p);
  h.use({ typeId: "minecraft:pig" });
  assert.equal(h.rolls(), 0);
  assert.equal(p.drops.length, 0);
  assert.equal(h.warnings.length, 0);
});

test("spawn failure is logged and a subsequent use can succeed", () => {
  const h = setup(), p = player(), spawn = p.dimension.spawnItem;
  p.dimension.spawnItem = () => { throw new Error("unloaded location"); };
  assert.doesNotThrow(() => h.use(p));
  assert.match(h.warnings[0], /Moon drop failed:.*unloaded location/);
  assert.equal(p.held.amount, 1);
  p.dimension.spawnItem = spawn;
  h.use(p);
  assert.equal(p.drops.length, 1);
});
