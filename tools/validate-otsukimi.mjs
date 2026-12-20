import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

export function validateOtsukimi(root) {
  const read = (path) => readFileSync(resolve(root, path));
  const json = (path) => JSON.parse(read(path).toString("utf8"));
  const atlas = json("resource_pack/textures/item_texture.json").texture_data;
  for (const [id, source, japanese, english, stack] of [
    ["otsukimi", "picture_otsukimi", "お月見", "Otsukimi", 1],
    ["moon", "moon", "月", "Moon", 64],
  ]) {
    const definition = json(`behavior_pack/items/${id}.json`);
    assert.equal(definition.format_version, "1.21.110");
    const item = definition["minecraft:item"];
    assert.equal(item.description.identifier, `bellity:${id}`);
    assert.deepEqual(item.description.menu_category, { category: "items" });
    const c = item.components;
    const expected = {
      "minecraft:display_name": { value: `item.bellity:${id}.name` },
      "minecraft:icon": id, "minecraft:max_stack_size": stack,
    };
    if (id === "otsukimi") Object.assign(expected, {
      "minecraft:interact_button": true,
      "minecraft:use_modifiers": { use_duration: 0.1, movement_modifier: 1.0 },
      "bellity:otsukimi": {},
    });
    assert.deepEqual(c, expected);
    assert.equal(atlas[id].textures, `textures/items/${id}`);
    const png = read(`resource_pack/textures/items/${id}.png`);
    assert.deepEqual(png, read(`model_data/${source}.png`));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
    for (const [locale, name] of [["ja_JP", japanese], ["en_US", english]]) {
      assert(read(`resource_pack/texts/${locale}.lang`).toString("utf8").split(/\r?\n/)
        .includes(`item.bellity:${id}.name=${name}`));
    }
    assert(!existsSync(resolve(root, `behavior_pack/recipes/${id}.json`)));
    assert(existsSync(resolve(root, `spec/${id}.md`)));
    assert(read("spec/README.md").toString("utf8").includes(`(${id}.md)`));
    assert(read("README.md").toString("utf8").includes(`(spec/${id}.md)`));
  }
  for (const file of readdirSync(resolve(root, "behavior_pack/recipes"))) {
    if (file.endsWith(".json")) assert(!read(`behavior_pack/recipes/${file}`).toString("utf8").includes("bellity:moon"),
      "Moon recipe use is not defined yet");
  }
  const main = read("behavior_pack/scripts/main.js").toString("utf8");
  assert.match(main, /import \{ registerOtsukimi \} from "\.\/otsukimi\.js"/);
  assert.match(main, /registerOtsukimi\(itemComponentRegistry\)/);
}
