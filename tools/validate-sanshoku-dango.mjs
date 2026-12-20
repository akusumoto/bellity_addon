import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export function validateSanshokuDango(root) {
  const read = (path) => readFileSync(resolve(root, path));
  const json = (path) => JSON.parse(read(path).toString("utf8"));
  const atlas = json("resource_pack/textures/item_texture.json").texture_data;
  for (let stage = 0; stage < 4; stage++) {
    const id = `sanshoku_dango${stage ? `_${stage}` : ""}`;
    const item = json(`behavior_pack/items/${id}.json`)["minecraft:item"];
    assert.equal(item.description.identifier, `bellity:${id}`);
    assert.equal(item.description.menu_category?.category, stage === 0 ? "nature" : undefined);
    const c = item.components;
    assert.equal(c["minecraft:max_stack_size"], 1);
    assert.equal(c["minecraft:display_name"].value, `item.bellity:${id}.name`);
    assert.equal(c["minecraft:icon"], `sanshoku_dango_${stage}`);
    assert.equal(atlas[`sanshoku_dango_${stage}`].textures, `textures/items/sanshoku_dango_${stage}`);
    const png = read(`resource_pack/textures/items/sanshoku_dango_${stage}.png`);
    assert.deepEqual(png, read(`model_data/3shoku_dango_${stage}.png`));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
    for (const [locale, name] of [["ja_JP", stage === 3 ? "三色団子（串のみ）" : "三色団子"],
      ["en_US", stage === 3 ? "San-Shoku Dnago (Empty Skewer)" : "San-Shoku Dnago"]]) {
      assert(read(`resource_pack/texts/${locale}.lang`).toString("utf8").split(/\r?\n/)
        .includes(`item.bellity:${id}.name=${name}`));
    }
    if (stage < 3) {
      assert.deepEqual(c["minecraft:food"], {
        nutrition: 0, saturation_modifier: 0, can_always_eat: true,
      });
      assert.equal(c["minecraft:use_animation"], "eat");
      assert.deepEqual(c["minecraft:use_modifiers"], { use_duration: 1.6, movement_modifier: 0.35 });
      assert.deepEqual(c["bellity:sanshoku_dango"], {});
    } else {
      assert.deepEqual(Object.keys(c).sort(), [
        "minecraft:display_name", "minecraft:icon", "minecraft:max_stack_size",
      ]);
    }
    if (stage > 0) assert(!existsSync(resolve(root, `behavior_pack/recipes/${id}.json`)));
  }
  const recipe = json("behavior_pack/recipes/sanshoku_dango.json");
  assert.equal(recipe.format_version, "1.20.10");
  assert.deepEqual(recipe["minecraft:recipe_shaped"], {
    description: { identifier: "bellity:sanshoku_dango" },
    tags: ["crafting_table"], unlock: { context: "AlwaysUnlocked" },
    pattern: ["  C", " C ", "S  "],
    key: { C: { item: "minecraft:wheat" }, S: { item: "minecraft:stick" } },
    result: { item: "bellity:sanshoku_dango", count: 1 },
  });
  const main = read("behavior_pack/scripts/main.js").toString("utf8");
  assert.match(main, /import \{ registerSanshokuDango \} from "\.\/sanshoku_dango\.js"/);
  assert.match(main, /registerSanshokuDango\(itemComponentRegistry\)/);
  assert(existsSync(resolve(root, "spec/sanshoku_dango.md")));
  for (const doc of ["README.md", "spec/README.md"]) {
    assert(read(doc).toString("utf8").includes("(sanshoku_dango.md)") ||
      read(doc).toString("utf8").includes("(spec/sanshoku_dango.md)"));
  }
}
