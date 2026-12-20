# San-Shoku Dnago

## Identity and Use

- Initial ID: `bellity:sanshoku_dango`.
- Display name: Japanese `三色団子`; English `San-Shoku Dnago` (spelling supplied by the user).
- Category: food. Each skewer occupies one inventory slot (maximum stack size 1).
- One completed bite takes 1.6 seconds and heals 2 health points (one heart), capped at the player's effective maximum health, including Health Boost. It does not increase maximum health or resurrect dead players.
- Edible at full hunger and full health. Nutrition and saturation are zero; a bite at full health still removes one dumpling.
- After each completed consumption, the script returns the next state to the same hotbar slot on the next script tick, after native consumption finishes removing the original. No food-conversion remainder is configured, and eating does not spawn a dropped item. Interrupted eating does not advance the state or heal.

| Bites completed | ID | Remaining dumplings | Supplied image |
|---|---|---|---|
| 0 | `bellity:sanshoku_dango` | 3 | `model_data/3shoku_dango_0.png` |
| 1 | `bellity:sanshoku_dango_1` | 2 | `model_data/3shoku_dango_1.png` |
| 2 | `bellity:sanshoku_dango_2` | 1 | `model_data/3shoku_dango_2.png` |
| 3 | `bellity:sanshoku_dango_3` | 0 (empty skewer) | `model_data/3shoku_dango_3.png` |

The empty skewer has no eating or special use ability, food component, fuel component, or crafting recipe. It retains its supplied appearance in inventory. When it becomes a dropped item entity, the script replaces it with `minecraft:stick` at the same location. This also covers container/death drops and loaded empty-skewer item entities; edible states do not convert when dropped. State is stored in item IDs, so inventory moves and world saves do not reset it. Completed bites advance the held state in Survival, Adventure, and Creative; Creative replaces the original item that native consumption retains.

The return callback captures the inventory and consumed slot before deferring, so changing the selected hotbar slot does not redirect the result. A full inventory is supported because consumption frees the original slot. If another action fills that original slot before the callback, the script preserves the unrelated item and tries another inventory slot; if none is free it logs an error instead of spawning a remainder. Invalid or dead players are skipped.

## Acquisition and Recipe

Crafting table, always unlocked. Two Wheat and one Stick produce one initial three-dumpling skewer:

```text
- - C
- C -
S - -
```

`C` = `minecraft:wheat`; `S` = `minecraft:stick`; `-` = empty slot. There are no recipes for intermediate or empty states. The initial item appears in Creative and is available through `/give @s bellity:sanshoku_dango`; intermediate states are available through `/give` for testing.

## Implementation Files

- `behavior_pack/items/sanshoku_dango{,_1,_2,_3}.json`: four states.
- `behavior_pack/recipes/sanshoku_dango.json`: shaped recipe.
- `behavior_pack/scripts/sanshoku_dango.js`: healing and dropped-skewer conversion; registered from `scripts/main.js`.
- `resource_pack/textures/items/sanshoku_dango_{0,1,2,3}.png`: unchanged copies of the four supplied images.
- `resource_pack/textures/item_texture.json` and `resource_pack/texts/{ja_JP,en_US}.lang`: icons and names.
- `tools/validate-sanshoku-dango.mjs` and `tests/sanshoku_dango.test.mjs`: source validation and mocked behavior checks.

Food transitions use the consumed item from [ItemComponentConsumeEvent](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/itemcomponentconsumeevent?view=minecraft-bedrock-stable) and [Container.setItem](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/container?view=minecraft-bedrock-stable) to update the consumed slot directly. Source and mock checks do not establish actual Minecraft event ordering or item appearance.

## Device Verification

User report on 2026-12-20: eating the initial implementation dropped the next-state skewer instead of keeping it in hand. The `using_converts_to` remainder has been removed from all three foods; the script now returns the next state to the consumed hotbar slot. Runtime verification of this correction is pending.

Correction verification and deployment on 2026-12-20: full pack validation, script syntax, whitespace checks, and all 49 regression tests (15 dango tests) passed. Mock coverage includes all three held-state transitions, full inventory, Creative retention, selected-slot changes, and preserving unrelated inventory items. `install-dev.ps1 -Update` deployed Behavior Pack 1.0.19 and Resource Pack 1.0.13; `tools/verify-dev.ps1` confirmed all 56 BP and 57 RP files match source by file count and SHA-256. No `.mcaddon` was built. These results do not verify corrected runtime event ordering.

Source verification on 2026-12-20: full pack validation, changed-script syntax checks, all 42 regression tests (including eight dango tests), and tracked-file whitespace checks passed. Supplied PNGs match runtime textures byte for byte.

Development deployment on 2026-12-20: source validation and changed-script syntax checks passed again. `install-dev.ps1 -Update` deployed Behavior Pack 1.0.18 and Resource Pack 1.0.13. `tools/verify-dev.ps1` confirmed that all 56 Behavior Pack files and 57 Resource Pack files match the source by file count and SHA-256. No `.mcaddon` was built. Minecraft reload and runtime behavior remain unverified.

Pending: pack loading and Content Log; Japanese/English names; all four supplied icons; exact recipe and output; three completed bites with one-heart healing each and the next state retained in the consumed slot without a dropped item, including a full inventory; changing the selected slot during deferred return; full-health and full-hunger use; interrupted eating; Health Boost cap; inert empty skewer; dropping and picking up exactly one vanilla Stick; throwing edible states without conversion; rapid drops, containers, death drops, and chunk reloads; inventory persistence, saving/reloading, multiplayer isolation, and Creative behavior.
