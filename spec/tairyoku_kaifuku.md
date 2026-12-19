# Tairyoku Kaifuku

## Identity and Use

- ID: `bellity:tairyoku_kaifuku`.
- Japanese display name: `タイリョクカイフク`; English: `Tairyoku Kaifuku`.
- Category: food; stack size: 64.
- Eating takes 1.6 seconds and is allowed at full hunger. Nutrition and saturation are zero.
- Consumption increases maximum health by 20 health points (10 hearts) and fully restores current health to the increased maximum.
- Duration: 10 minutes (12,000 simulation ticks). Each completed consumption adds 20 maximum health, up to 100 total (50 hearts) for a standard player with base health 20: 40, 60, 80, 100 after one through four foods.
- Each consumption refreshes the entire bonus to 10 minutes, including consumption at the cap. There are no independent timers per food. Expiration returns maximum health to normal; the next food starts at 40 again.
- Uses vanilla Health Boost levels V, X, XV, and XX (zero-based amplifiers 4, 9, 14, 19). After applying the effect, the next script tick restores health to the effective maximum, including the added hearts and any existing damage. Eating at the maximum-health cap also fully heals. The healing callback only applies to a valid, living player and cannot resurrect a player who dies before it runs. Milk, death, and effect-clearing commands remove the bonus according to vanilla rules. Saving/reloading retains the vanilla effect and its remaining duration.
- Health Boost is a shared vanilla effect slot. Other sources of Health Boost interact with this item; it is intended for standard base-health-20 players, and cannot guarantee an absolute 100 cap with other add-ons modifying base health. Absorption hearts are separate.

## Acquisition

Breaking a vanilla leaf block in Survival or Adventure makes one independent 10% roll to drop one item at the block center, in addition to normal drops. All eleven leaf types available in the target version are included: oak, spruce, birch, jungle, acacia, dark oak, mangrove, cherry, pale oak, azalea, and flowering azalea. Tools, including shears and Silk Touch, do not change this additional roll; Fortune does not change the probability. Creative breaking, natural decay, explosions, and commands do not trigger the player-break handler. Placed leaves are eligible too. No crafting recipe is provided.

The item is also available through Creative inventory and `/give @s bellity:tairyoku_kaifuku`.

## Implementation Files

- `behavior_pack/items/tairyoku_kaifuku.json`: food definition and consumption component.
- `behavior_pack/scripts/tairyoku_kaifuku.js`: consumption behavior and additional leaf drops.
- `behavior_pack/scripts/main.js`: component registration.
- `resource_pack/textures/items/tairyoku_kaifuku.png`: exact copy of the supplied `model_data/tairyokukaifuru.png` (original filename retained).
- `resource_pack/textures/item_texture.json` and `resource_pack/texts/{ja_JP,en_US}.lang`: icon and localization.
- `tests/tairyoku_kaifuku.test.mjs`: mocked consumption and leaf-drop regressions.

## Source Verification

Full-heal update on 2026-12-19: pack validation, changed-script syntax, and all 11 food/drop regression tests passed. Behavior Pack version is 1.0.17. Development packs were updated and verified by file count and SHA-256 (50 Behavior Pack files and 53 Resource Pack files). Full-heal behavior remains pending device verification; no `.mcaddon` was built. The healing step uses [EntityHealthComponent.resetToMaxValue](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entityhealthcomponent?view=minecraft-bedrock-stable).

Before the full-healing revision on 2026-12-19, pack validation, syntax checks for both changed scripts, nine food/drop regression tests, the existing 23 sword regression tests, and `git diff --check` passed. That initial source verification did not deploy development packs or build a package. These results are historical and do not verify the full-healing revision. Consumption uses the official [custom item onConsume API](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/itemcustomcomponent?view=minecraft-bedrock-stable), the [food component](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/itemreference/examples/itemcomponents/minecraft_food?view=minecraft-bedrock-stable), and [Entity.addEffect](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entity?view=minecraft-bedrock-stable).

## Device Verification

Initial development deployment on 2026-12-19, before the full-healing revision: `install-dev.ps1 -Update` updated both installed packs. `tools/verify-dev.ps1` confirmed all 50 Behavior Pack files and 53 Resource Pack files matched the source by count and SHA-256 at that time. No `.mcaddon` was built. Deployment and source checks do not establish runtime behavior.

Pending: pack loading and Content Log; names and supplied icon; eating at full hunger; one-item consumption; maximum-health increase and full healing after each food, including at the cap; no resurrection after death before the healing callback; damage and recovery with additional hearts; multiplayer isolation; repeated eating; milk, death, saving/reloading, and reconnecting; leaf species and approximate drop frequency across a large sample; normal leaf drops preserved; tools and Creative behavior. Source checks do not establish these runtime behaviors.
