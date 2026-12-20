# Otsukimi

[Common Specifications](README.md) / Item ID: `bellity:otsukimi`

## Identity and Use

- Japanese display name: `お月見`; English display name: `Otsukimi`.
- Category: use-activated item, Creative Items tab. Maximum stack size: 1.
- Using the item drops 1, 2, or 3 [Moon](moon.md) items, each count with equal probability, independently on every use.
- Otsukimi is retained after use and can be used repeatedly, as explicitly requested. No durability, consumption, crafting recipe, or additional cooldown is defined.
- Drops are actual `bellity:moon` item entities in the user's current dimension, rather than direct inventory additions. One item stack contains the entire rolled count.
- The drop position is the player's head location plus their unit view direction, one block in front along the current viewing angle. Nearby solid blocks and world limits require device verification.
- The item uses the normal use/interact action, with a mobile interact button and a 0.1-second use modifier matching the existing Pallet convention. It has no attack or block-placement component.
- The supplied `model_data/picture_otsukimi.png` is copied unchanged to the runtime item icon. The similarly named `.bbmodel` is not used as a runtime model; no custom held geometry is specified.

## Acquisition and Recipes

Available in Creative and through `/give @s bellity:otsukimi`. No recipe or other acquisition method has been requested. This item produces Moon; Moon's eventual recipe use is undefined.

## Implementation Files

- `behavior_pack/items/otsukimi.json`: item definition and `bellity:otsukimi` use component.
- `behavior_pack/scripts/otsukimi.js`: component registration and randomized Moon drops; registered by `scripts/main.js`.
- `resource_pack/textures/items/otsukimi.png`: unchanged copy of `model_data/picture_otsukimi.png`.
- `resource_pack/textures/item_texture.json` and `resource_pack/texts/{ja_JP,en_US}.lang`: icon and names.
- `tools/validate-otsukimi.mjs` and `tests/otsukimi.test.mjs`: source checks and mocked behavior checks.

## Verification

Source verification on 2026-12-20: full pack validation, changed-script and validator syntax checks, whitespace checks, and all 55 regression tests passed, including six Otsukimi tests covering random-count boundaries, repeated use, retained item, independent player locations/dimensions, invalid sources, and spawn failures. Runtime PNGs match the supplied files byte for byte. Pack versions are BP 1.0.21 and RP 1.0.14.

Device verification remains pending. Check pack loading and Content Log, Japanese/English names, supplied icon, Creative and `/give` availability, handheld use and mobile interaction, actual Moon drops in counts 1 through 3 across repeated uses, correct dimension and pickup, Otsukimi retention, repeated and multiplayer use, saving/reloading, and use near blocks or world limits. Source checks and mocks do not establish Minecraft runtime behavior.

Development deployment on 2026-12-20: source validation and syntax checks passed again. `install-dev.ps1 -Update` deployed BP 1.0.21 and RP 1.0.14, including the Pallet color expansion. `tools/verify-dev.ps1` confirmed all 59 BP files and 59 RP files match source by file count and SHA-256. No `.mcaddon` was built. World reload and runtime verification remain pending.
