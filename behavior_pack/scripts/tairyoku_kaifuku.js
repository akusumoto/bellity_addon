import { GameMode, ItemStack, system, world } from "@minecraft/server";

const ITEM_ID = "bellity:tairyoku_kaifuku";
const DROP_CHANCE = 0.1;
const EFFECT_TICKS = 10 * 60 * 20;
const MAX_BONUS_HEALTH = 80;
const LEAVES = new Set([
  "minecraft:oak_leaves", "minecraft:spruce_leaves", "minecraft:birch_leaves",
  "minecraft:jungle_leaves", "minecraft:acacia_leaves", "minecraft:dark_oak_leaves",
  "minecraft:mangrove_leaves", "minecraft:cherry_leaves", "minecraft:pale_oak_leaves",
  "minecraft:azalea_leaves", "minecraft:azalea_leaves_flowered",
]);

function consume(event) {
  const player = event.source;
  if (player.typeId !== "minecraft:player") return;
  try {
    // Health Boost grants four health points per level; amplifier is zero-based.
    const existing = player.getEffect("health_boost");
    const previousBonus = existing ? (existing.amplifier + 1) * 4 : 0;
    const bonus = Math.min(MAX_BONUS_HEALTH, previousBonus + 20);
    player.addEffect("health_boost", EFFECT_TICKS, {
      amplifier: bonus / 4 - 1,
      showParticles: false,
    });
    // Let the increased maximum take effect before filling every heart.
    system.run(() => {
      try {
        if (!player.isValid) return;
        const health = player.getComponent("minecraft:health");
        if (health && health.currentValue > 0) health.resetToMaxValue();
      } catch (error) {
        console.warn(`Tairyoku Kaifuku healing failed: ${error}`);
      }
    });
  } catch (error) {
    console.warn(`Tairyoku Kaifuku consumption failed: ${error}`);
  }
}

export function registerTairyokuKaifuku(registry) {
  registry.registerCustomComponent(ITEM_ID, { onConsume: consume });
}

function dropFromLeaves(event) {
  if (!LEAVES.has(event.brokenBlockPermutation.type.id)) return;
  if (event.player.getGameMode() === GameMode.Creative) return;
  if (Math.random() >= DROP_CHANCE) return;
  try {
    const { x, y, z } = event.block.location;
    event.dimension.spawnItem(new ItemStack(ITEM_ID, 1), { x: x + 0.5, y: y + 0.5, z: z + 0.5 });
  } catch (error) {
    console.warn(`Tairyoku Kaifuku leaf drop failed: ${error}`);
  }
}

world.afterEvents.playerBreakBlock.subscribe(dropFromLeaves);
