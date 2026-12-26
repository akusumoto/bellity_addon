# Bellity Addon

This is a custom-content addon for Minecraft Bedrock Edition 1.21.110 or later. Common specifications and details for each feature are summarized in the [Design Document List](spec/README.md).

| Feature | Obtaining Method | Details |
|---|---|---|
| Otsukimi | Creative, `/give` | [Design Document](spec/otsukimi.md) |
| Moon | Otsukimi drops, Creative, `/give` | [Design Document](spec/moon.md) |
| San-Shoku Dnago | Crafting Table, Creative, `/give` | [Design Document](spec/sanshoku_dango.md) |
| Tairyoku Kaifuku | Leaf drops, Creative, `/give` | [Design Document](spec/tairyoku_kaifuku.md) |
| Bellity Sword | Crafting Table, Creative, `/give` | [Design Document](spec/bellity_sword.md) |
| Slightly Netherite Axe | Crafting Table, Creative, `/give` | [Design Document](spec/noboru_netherite_axe.md) |
| Sun Bigman Light | Crafting Table, Creative, `/give` | [Design Document](spec/sun_bigman_light.md) |
| Gizagiza Sword | Crafting Table, Creative, `/give` | [Design Document](spec/gizagiza_sword.md) |
| Creepy Horse Eye | Crafting Table, Creative, `/give` | [Design Document](spec/creepy_horse_eye.md) |
| Connectable Train Cart | Crafting Table, Creative, `/give`, `/summon` | [Design Document](spec/connectable_train_cart.md) |
| Air Block | Crafting Table, Creative, `/give` | [Design Document](spec/air_block.md) |
| Air Sword | Crafting Table, Creative, `/give` | [Design Document](spec/air_sword.md) |
| Wind Sword | Crafting Table, Creative, `/give` | [Design Document](spec/wind_sword.md) |
| Osu Sword | Crafting Table, Creative, `/give` | [Design Document](spec/osu_sword.md) |
| Fire Bow | Crafting Table, Creative, `/give` | [Design Document](spec/fire_bow.md) |
| Pallet | Crafting Table, Creative, `/give` | [Design Document](spec/pallet.md) |
| Gold Shield | Crafting Table, Creative, `/give` | [Design Document](spec/gold_shield.md) |
| Kakejiku Banner | Creative, `/give` | [Design Document](spec/kakejiku_banner.md) |
| Rainbow Helmet | Crafting Table, Creative, `/give` | [Design Document](spec/rainbow_helmet.md) |
| Rainbow Chestplate | Crafting Table, Creative, `/give` | [Design Document](spec/rainbow_chestplate.md) |
| Rainbow Leggings | Crafting Table, Creative, `/give` | [Design Document](spec/rainbow_leggings.md) |
| Rainbow Boots | Crafting Table, Creative, `/give` | [Design Document](spec/rainbow_boots.md) |

## Build and Installation

Run the following commands from the project root in PowerShell.

### Create an `.mcaddon` Package

```powershell
./build.ps1
```

This command checks all Behavior Pack scripts for JavaScript syntax, validates the pack files, and then creates `dist/bellity_addon.mcaddon`. It verifies forward-slash ZIP entry paths and SHA-256 equality with every source pack file using `tools/verify-package.ps1`. Node.js must be available on `PATH`. Any existing package at that path is replaced. Import the generated file into Minecraft so both packs are installed. In world settings, activate the Behavior Pack; its paired Resource Pack is intended to activate automatically through the manifests. Confirm that it appears under active Resource Packs before entering the world. This paired activation still requires in-game verification.

### Install Development Packs

Close the affected Minecraft world before installing or updating the development packs. For the initial installation, run:

```powershell
./install-dev.ps1
```

This copies the Behavior Pack and Resource Pack to the Minecraft Bedrock development-pack directories under `%APPDATA%\Minecraft Bedrock\Users\Shared\games\com.mojang`. The script stops if those directories cannot be found or if Bellity development packs are already installed.

After changing the source files, update the existing development packs with:

```powershell
./install-dev.ps1 -Update
```

Update mode requires both installed Bellity packs to exist and verifies that their UUIDs match the source packs before overwriting their contents. It does not remove stale files that exist only in the installed directories. After installation or an update, verify the copied files and reload the world:

```powershell
./tools/verify-dev.ps1
```

After a manifest update, restart Minecraft so it rescans both installed packs. To verify paired activation, create a new test world, activate only the Bellity Behavior Pack, and check that the Bellity Resource Pack is also active. Bellity's Resource Pack is scoped to worlds and is not a Global Resources pack. If automatic activation still fails, check for missing-dependency messages and other installed Bellity versions, and record the Minecraft version and activation screen used. Importing both packs is required; installing a Behavior Pack alone cannot install a missing Resource Pack.

Obtaining commands:

```text
/give @s bellity:otsukimi
/give @s bellity:moon
/give @s bellity:sanshoku_dango
/give @s bellity:tairyoku_kaifuku
/give @s bellity:bellity_sword
/give @s bellity:noboru_netherite_axe
/give @s bellity:sun_bigman_light
/give @s bellity:gizagiza_sword
/give @s bellity:creepy_horse_eye
/give @s bellity:connectable_train_cart
/give @s bellity:air_block
/give @s bellity:air_sword
/give @s bellity:wind_sword
/give @s bellity:osu_sword
/give @s bellity:fire_bow
/give @s bellity:pallet
/give @s bellity:gold_shield
/give @s bellity:kakejiku_banner
/give @s bellity:rainbow_helmet
/give @s bellity:rainbow_chestplate
/give @s bellity:rainbow_leggings
/give @s bellity:rainbow_boots
/summon bellity:connectable_train_cart ~ ~ ~
```

## Device Verification

Verify Japanese and English display names, images, all crafting recipes, block placement, custom-entity appearance, and each feature's behavior along the [Device Checklist](tests/test_checklist.md). Content logs are located at `%appdata%\Minecraft Bedrock\logs`. Operation checks on Minecraft for the current build are incomplete.

Craft or obtain the Connectable Train Cart placement item, then use it on normal, powered, detector, or activator rails. The entity can also be summoned with the command above. While holding a Chain, interact with a head/train cart and then with a standalone cart within 6 blocks of its tail. A successful connection does not consume the Chain and immediately places the new cart 1.5 blocks behind the train's tail. Existing trains cannot be merged. This behavior remains pending device verification.
