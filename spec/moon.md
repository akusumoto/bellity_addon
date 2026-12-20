# Moon

[Common Specifications](README.md) / Item ID: `bellity:moon`

## Identity

- Japanese display name: `月`; English display name: `Moon`.
- Category: material item, Creative Items tab. Maximum stack size: 64.
- Moon is intended as an ingredient for another item's future recipe. That recipe and target item are undefined; no recipe using or creating Moon is added now.
- No eating, active use, placement, durability, or special attack behavior is defined.
- The supplied `model_data/moon.png` is copied unchanged to the runtime item icon. The source `.bbmodel` is retained but no custom held geometry is specified.

## Acquisition

Using [Otsukimi](otsukimi.md) drops 1 through 3 Moon items with equal probability. Moon can also be obtained in Creative or with `/give @s bellity:moon`. Drops use ordinary item pickup and inventory storage.

## Implementation Files

- `behavior_pack/items/moon.json`: material definition.
- `behavior_pack/scripts/otsukimi.js`: production through Otsukimi use.
- `resource_pack/textures/items/moon.png`: unchanged copy of `model_data/moon.png`.
- `resource_pack/textures/item_texture.json` and `resource_pack/texts/{ja_JP,en_US}.lang`: icon and names.
- `tools/validate-otsukimi.mjs` and `tests/otsukimi.test.mjs`: source checks and mocked drop checks.

## Verification

Source verification on 2026-12-20: full pack validation, changed-script and validator syntax checks, whitespace checks, and all 55 regression tests passed. Validation checks the exact item ID, names, maximum stack size, unchanged supplied PNG, inert components, Otsukimi registration, and absence of recipes involving Moon. Pack versions are BP 1.0.21 and RP 1.0.14.

Device verification remains pending: pack loading and Content Log, exact names and supplied image, Creative and `/give`, pickup of Otsukimi drops, stacking to 64, ordinary inventory/container transfer and throwing, no special action on use, multiplayer visibility, and persistence after saving/reloading.

Development deployment on 2026-12-20: source validation and syntax checks passed again. `install-dev.ps1 -Update` deployed BP 1.0.21 and RP 1.0.14. `tools/verify-dev.ps1` confirmed all 59 BP files and 59 RP files match source by file count and SHA-256. No `.mcaddon` was built. World reload and runtime verification remain pending.
