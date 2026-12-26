# Fire Bow

[Common Specifications](README.md) / Item ID: `bellity:fire_bow`

## Status

Blue-only soul fire is implemented and deployed to the development packs. On 2026-12-26 the user explicitly requested replacing ordinary orange fire plus small blue particles with blue flames alone, then confirmed that the revised effect visibly burns the mob with blue flames only. Testing remained in Creative mode. The effect uses an animated, body-sized Soul Fire sheet and scripted damage; it never starts native orange burning. Damage timing, full movement/camera coverage, and other detailed checks remain pending.

Source validation, syntax/whitespace checks, and all 97 mock tests (42 Fire Bow tests) passed. Development versions are BP 1.0.27 / RP 1.0.20; file-count and SHA-256 checks confirmed all 62 BP files and 63 RP files match source. No `.mcaddon` was built.

The previous BP 1.0.26 implementation was verified as ordinary burning plus surrounding blue particles; the separate BP 1.0.27 user test confirmed blue-only appearance. The resolved-arrow identity cache that fixed impact-time attribution remains in use. Detailed diagnostic traces remain disabled. Historical results are recorded in [test_checklist.md](../tests/test_checklist.md).

## Item Specifications

| Field | Specification |
|---|---|
| Category | Bow |
| Japanese Name | 火弓 |
| English Name | Fire Bow |
| Display Name Key | `item.bellity:fire_bow.name` |
| Maximum Durability | 384, matching a normal bow |
| Maximum Stack Size | 1 |
| Shooting | Native bow charging and arrows; full draw at one second |
| Ammunition | Vanilla arrows, including metadata; offhand/inventory lookup and Creative shooting enabled |
| Movement While Drawing | Native use movement modifier 0.35 |
| Enchantments | Bow slot, enchantability 1; intended vanilla bow enchantments, levels, and mutual exclusions |
| Repair | Same-item combining through `minecraft:repairable`; no additional repair material |
| Ability | Blue-only soul fire on living non-player mobs for five seconds, one damage point per second |
| Artwork | `model_data/fire_bow.png`, copied unchanged to `resource_pack/textures/items/fire_bow.png` |

Obtain it from Creative equipment or `/give @s bellity:fire_bow`. Native `minecraft:shooter` handles power, trajectory, ammunition, durability, and arrow impact damage; do not duplicate these in script. Native-bow parity, especially Power, Punch, Flame, Infinity, Unbreaking, Mending, tipped arrows, and repair on a custom item, requires device comparison.

The supplied `model_data\fire_bow\.png` reference resolves to `model_data/fire_bow.png`. Preserve `model_data/fire_bow.bbmodel` as editable source. Inventory, idle, and all three pulling texture aliases use the same PNG. The attachable uses vanilla bow geometry/animations with a namespaced render controller and vanilla glint texture. No replacement bow images are generated.

## Crafting

Craft one Fire Bow at a crafting table. `-` is empty.

```text
- A S
W - S
- A S
```

| Symbol | Material | Item ID |
|---|---|---|
| A | Arrow | `minecraft:arrow` |
| W | Warped Planks | `minecraft:warped_planks` |
| S | String | `minecraft:string` |

Recipe ID/result: `bellity:fire_bow`, count 1; pattern `[" AS", "W S", " AS"]`. Require two arrows, one Warped Planks, three String, and the specified empty slots. Other plank types do not satisfy `W`. Follow the common `crafting_table` and `AlwaysUnlocked` policy.

## Arrow Attribution

Match the shot's item-release snapshot to the new arrow by its actual projectile owner within two ticks. Draw-start snapshots recover missing release `itemStack`, including final-shot breakage; stop-use can supply missing release evidence. Consume duplicate release/stop events once per draw.

A spawn-time snapshot of Fire Bow holder IDs provides fallback evidence after a two-tick grace period. Explicit release evidence takes priority: normal-bow release excludes that shooter, while Fire Bow release includes it even after breakage. Persist eligible IDs in `bellity:fire_bow_spawn_owners` until the actual owner is identified. Do not use nearest-player guesses or equipment reads at impact or during owner retries.

Persist resolved attribution as `bellity:fire_bow_arrow` and cache it by arrow ID in memory. Native impact may leave ID/type readable after dynamic properties become unavailable; check the cache first. Restore marked arrows during entity loading and startup scanning. Prune invalid cached references after a short grace period. Weapon switching, long flight, saving/reloading, and immediate impacts must preserve attribution. Ordinary bows, crossbows, dispensers, melee, misses, and block impacts receive no added ability.

## Blue-Only Soul Fire

### Eligibility and Duration

A Fire Bow arrow hitting a living non-player mob starts a 100-tick effect. Targets in water or with Fire Resistance do not receive it; entering water, acquiring Fire Resistance, or dying ends it. Players and entities without positive health are excluded. Creative shooters are eligible. Repeated hits refresh the five-second deadline without adding independent effects or postponing an already scheduled damage pulse.

The effect never calls `setOnFire`. It immediately extinguishes native fire and continues doing so each active tick, suppressing orange fire from Flame, sunlight, or pre-existing burning while the effect is active. Other mobs and ordinary-bow targets are untouched. Environmental fire can resume after expiry. Transient rendering when another source ignites a mob in the same tick requires device verification.

### Body-Sized Blue Flames

Particle `bellity:fire_bow_soul_fire` uses vanilla `textures/blocks/soul_fire_0`, verified as a 16x512 sheet with 32 frames. It renders a vertical camera-facing flame billboard at the mob's body center. Width and height scale approximately from head-to-feet height, with bounds for unusual sizes. This is a dedicated blue flame visual rather than a recolored native mob overlay.

Refresh every two ticks with `variable.flame_width`, `variable.flame_height`, and a world-tick animation phase through `MolangVariableMap`. Each particle lasts 0.15 seconds, allowing movement following with short overlap/fade. The phase advances the texture at 20 frames per second rather than restarting each refresh. Scale, coverage, camera angles, trails, and occlusion need device checks. Do not override global fire textures or vanilla mob definitions.

### Damage and Persistence

Apply one point of `EntityDamageCause.fireTick` damage at elapsed ticks 20, 40, 60, 80, and 100: five attempted pulses in an uninterrupted effect. Engine mitigation, immunity, damage invulnerability, and rules can reject/reduce attempts. Rejected damage does not cancel blue visuals. Preserve the shooter's damage attribution where that entity is available. Fire Protection's exact interaction with scripted damage needs device testing; it does not shorten this fixed schedule.

Persist the absolute deadline, next damage tick, and shooter ID in `bellity:fire_bow_burning_until`, `bellity:fire_bow_next_damage`, and `bellity:fire_bow_burn_owner`. Restore remaining effects without native `onfire` state. Do not deliver accumulated damage bursts after unloading; clear expired effects. Damage or particle failure on one target must not stop other targets.

### Compatibility Limits

This custom effect replaces native burning. Rain does not currently extinguish it automatically; stable Script API 2.0 does not provide a reliable current-rain/exposure getter. Water and Fire Resistance are checked directly. Blue visuals may appear on fire-immune mobs while the engine rejects damage; general/custom immunity interactions need device checks.

Cooked meat drops and other loot depending on native `on_fire` are not guaranteed or emulated. Native freeze-thaw effects and all vanilla fire interactions are not recreated. No burning block, extra impact damage, or area damage is generated.

## Implementation Files

- Item/recipe: `behavior_pack/items/fire_bow.json`, `behavior_pack/recipes/fire_bow.json`
- Ability: `behavior_pack/scripts/fire_bow.js`, initialized by `behavior_pack/scripts/main.js`
- Blue flame particle: `resource_pack/particles/fire_bow_soul_fire.json`
- Bow texture/source: `resource_pack/textures/items/fire_bow.png`, `model_data/fire_bow.png`, `model_data/fire_bow.bbmodel`
- Registration/names: `resource_pack/textures/item_texture.json`, `resource_pack/texts/ja_JP.lang`, `resource_pack/texts/en_US.lang`
- Rendering: `resource_pack/attachables/fire_bow.json`, `resource_pack/render_controllers/fire_bow.render_controllers.json`
- Source validation: `tools/validate-fire-bow.mjs`, invoked by `tools/validate.mjs`
- Behavior tests: `tests/fire_bow.test.mjs`
- Device-verification record: `tests/test_checklist.md`

## Device Verification

The user confirmed blue-only burning appearance in Creative on BP 1.0.27. The following detailed checks remain pending:

- Check pack/particle loading and Content Log; both names, Creative equipment, `/give`, stack size, exact recipe, output count, and rejected plank substitutions.
- Check unchanged artwork in inventory, idle, all draw stages, release, first/third person, left-handed use, multiplayer, glint, and player arm poses.
- Compare charge, trajectory, arrow damage, critical hits, sounds, slowdown, ammunition, tipped arrows, Creative use, durability 384, breakage, enchanting, repair, and bow enchantments with a normal bow.
- Verify blue-only animated flames covering a surviving target, no orange overlay, and five-second duration in Creative and Survival. Check sunlight, pre-lit mobs, Flame-enchanted shots, moving/flying mobs, camera angles, unusual mob sizes, and other players' views.
- Measure five one-point damage attempts at one-second intervals. Check mitigation/immunity, Fire Protection, shooter credit, death, repeat hits, and no extra impact/area damage.
- Check water, Fire Resistance, rain limitation, cooked-drop differences, native-fire suppression only on affected mobs, and environmental fire after expiry.
- Retest weapon changes, final-shot breakage, long flight, immediate hits, invalidated projectiles, concurrent shooters, ordinary-bow negative controls, entity loading, dimension travel, and save/reload without duplicated effects or catch-up damage bursts.

## References

- [Native shooter](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/itemreference/examples/itemcomponents/minecraft_shooter?view=minecraft-bedrock-stable)
- [Entity damage and extinguishing API](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entity?view=minecraft-bedrock-stable)
- [Fire-tick damage cause](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entitydamagecause?view=minecraft-bedrock-stable#firetick)
- [Vanilla Soul Fire animation](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/textures/flipbook_textures.json)
- [Particle billboard](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/particlesreference/examples/particlecomponents/particle_appearance_billboard?view=minecraft-bedrock-stable)
