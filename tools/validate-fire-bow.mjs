import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// Source wiring checks. Runtime arrow attribution and burning have separate mocks
// and still require Minecraft verification.
export function validateFireBow(root) {
  const read = (path) => readFileSync(resolve(root, path));
  const text = (path) => read(path).toString("utf8");
  const json = (path) => JSON.parse(text(path));
  const item = json("behavior_pack/items/fire_bow.json")["minecraft:item"];
  assert.equal(item.description.identifier, "bellity:fire_bow");
  assert.deepEqual(item.description.menu_category, {
    category: "equipment", group: "minecraft:itemGroup.name.bow",
  });
  const c = item.components;
  assert.deepEqual(c["minecraft:display_name"], { value: "item.bellity:fire_bow.name" });
  assert.equal(c["minecraft:icon"], "fire_bow");
  assert.equal(c["minecraft:max_stack_size"], 1);
  assert.equal(c["minecraft:hand_equipped"], true);
  assert.deepEqual(c["minecraft:tags"], { tags: ["minecraft:is_bow"] });
  assert.deepEqual(c["minecraft:durability"], { max_durability: 384 });
  assert.deepEqual(c["minecraft:enchantable"], { slot: "bow", value: 1 });
  assert.deepEqual(c["minecraft:repairable"], { repair_items: [] });
  assert.equal(c["minecraft:use_animation"], "bow");
  assert.deepEqual(c["minecraft:use_modifiers"], { use_duration: 72000, movement_modifier: 0.35 });
  assert.deepEqual(c["minecraft:shooter"], {
    ammunition: [{ item: "minecraft:arrow", use_offhand: true, search_inventory: true, use_in_creative: true }],
    max_draw_duration: 1, scale_power_by_draw_duration: true, charge_on_draw: false,
  });
  const recipe = json("behavior_pack/recipes/fire_bow.json");
  assert.equal(recipe.format_version, "1.20.10");
  assert.deepEqual(recipe["minecraft:recipe_shaped"], {
    description: { identifier: "bellity:fire_bow" },
    tags: ["crafting_table"], unlock: { context: "AlwaysUnlocked" },
    pattern: [" AS", "W S", " AS"],
    key: { A: { item: "minecraft:arrow" }, W: { item: "minecraft:warped_planks" }, S: { item: "minecraft:string" } },
    result: { item: "bellity:fire_bow", count: 1 },
  });
  assert.equal(json("resource_pack/textures/item_texture.json").texture_data.fire_bow.textures, "textures/items/fire_bow");
  const png = read("resource_pack/textures/items/fire_bow.png");
  assert.deepEqual(png, read("model_data/fire_bow.png"));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 16);
  assert.equal(png.readUInt32BE(20), 16);
  for (const [locale, name] of [["ja_JP", "火弓"], ["en_US", "Fire Bow"]]) {
    assert(text(`resource_pack/texts/${locale}.lang`).split(/\r?\n/).includes(`item.bellity:fire_bow.name=${name}`));
  }
  const attachable = json("resource_pack/attachables/fire_bow.json")["minecraft:attachable"].description;
  assert.equal(attachable.identifier, "bellity:fire_bow");
  for (const alias of ["default", "bow_pulling_0", "bow_pulling_1", "bow_pulling_2"]) {
    assert.equal(attachable.textures[alias], "textures/items/fire_bow");
    assert.equal(attachable.geometry[alias], `geometry.${alias === "default" ? "bow_standby" : alias}`);
  }
  assert.equal(attachable.textures.enchanted, "textures/misc/enchanted_item_glint");
  assert.deepEqual(attachable.render_controllers, ["controller.render.bellity.fire_bow"]);
  assert.equal(attachable.animations.wield, "animation.bow.wield");
  assert.equal(attachable.animations.wield_first_person_pull, "animation.bow.wield_first_person_pull");
  const controller = json("resource_pack/render_controllers/fire_bow.render_controllers.json")
    .render_controllers[attachable.render_controllers[0]];
  assert(controller);
  for (const entry of controller.arrays.textures["array.bellity_fire_bow_textures"]) {
    assert(attachable.textures[entry.replace("texture.", "")]);
  }
  for (const entry of controller.arrays.geometries["array.bellity_fire_bow_geometry"]) {
    assert(attachable.geometry[entry.replace("geometry.", "")]);
  }
  assert.match(controller.geometry, /variable\.bellity_fire_bow_frame/);
  assert(attachable.scripts.pre_animation.some((line) => line.includes("variable.bellity_fire_bow_frame =")));
  const main = text("behavior_pack/scripts/main.js");
  assert.match(main, /import \{ registerFireBow \} from "\.\/fire_bow\.js"/);
  assert.match(main, /registerFireBow\(\)/);
  const script = text("behavior_pack/scripts/fire_bow.js");
  assert.match(script, /const FIRE_BOW_ID = "bellity:fire_bow"/);
  assert.match(script, /const ARROW_PROPERTY = "bellity:fire_bow_arrow"/);
  assert.match(script, /const BURN_SECONDS = 5;/);
  assert.match(script, /const PARTICLE_ID = "bellity:fire_bow_soul_fire"/);
  assert.doesNotMatch(script, /\.setOnFire\s*\(/, "Fire Bow must not start native orange burning");
  assert.match(script, /extinguishFire\(true\)/);
  assert.match(script, /cause: EntityDamageCause\.fireTick/);
  assert.match(script, /entity\.applyDamage\(1, options\)/);
  for (const variable of ["flame_width", "flame_height", "flame_phase"]) {
    assert(script.includes(`setFloat("variable.${variable}"`));
  }
  const particle = json("resource_pack/particles/fire_bow_soul_fire.json").particle_effect;
  assert.equal(particle.description.identifier, "bellity:fire_bow_soul_fire");
  assert.equal(particle.description.basic_render_parameters.texture, "textures/blocks/soul_fire_0");
  assert.equal(particle.description.basic_render_parameters.material, "particles_alpha");
  const billboard = particle.components["minecraft:particle_appearance_billboard"];
  assert.deepEqual(billboard.size, ["variable.flame_width / 2.0", "variable.flame_height / 2.0"]);
  assert.equal(billboard.facing_camera_mode, "lookat_y");
  assert.equal(billboard.uv.texture_width, 16);
  assert.equal(billboard.uv.texture_height, 512);
  assert.deepEqual(billboard.uv.uv_size, [16, 16]);
  assert.match(billboard.uv.uv[1], /variable\.flame_phase/);
  assert.equal(particle.components["minecraft:particle_lifetime_expression"].max_lifetime, 0.15);
  assert.match(script, /typeId: event\.itemStack\?\.typeId/);
  assert.match(script, /getDynamicProperty\(ARROW_PROPERTY\) === true/);
  assert.match(script, /setDynamicProperty\(ARROW_PROPERTY, true\)/);
  for (const event of ["itemStartUse", "itemReleaseUse", "itemStopUse", "entitySpawn", "projectileHitEntity", "entityLoad"]) {
    assert(script.includes(`world.afterEvents.${event}.subscribe`));
  }
  for (const path of ["resource_pack/textures/blocks/fire_0.png", "resource_pack/textures/blocks/fire_1.png",
    "resource_pack/entity/arrow.entity.json", "behavior_pack/entities/arrow.json", "resource_pack/entity/player.entity.json"]) {
    assert(!existsSync(resolve(root, path)), `Fire Bow must not override shared vanilla assets: ${path}`);
  }
}
