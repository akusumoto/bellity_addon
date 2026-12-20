import { GameMode, ItemStack, system, world } from "@minecraft/server";

const COMPONENT_ID = "bellity:sanshoku_dango";
const EMPTY_ID = "bellity:sanshoku_dango_3";
const NEXT_IDS = new Map([
  ["bellity:sanshoku_dango", "bellity:sanshoku_dango_1"],
  ["bellity:sanshoku_dango_1", "bellity:sanshoku_dango_2"],
  ["bellity:sanshoku_dango_2", EMPTY_ID],
]);

function consume({ source: player, itemStack }) {
  if (player.typeId !== "minecraft:player") return;
  const nextId = NEXT_IDS.get(itemStack?.typeId);
  if (!nextId) return;
  try {
    const inventory = player.getComponent("minecraft:inventory")?.container;
    if (!inventory) return;
    // Capture the consumed slot now, rather than whichever slot is selected later.
    const slot = player.selectedSlotIndex;
    const creative = player.getGameMode() === GameMode.Creative;
    const health = player.getComponent("minecraft:health");
    if (!health || health.currentValue <= 0) return;
    health.setCurrentValue(Math.min(health.effectiveMax, health.currentValue + 2));
    // Native consumption must finish removing the original before returning its
    // next state. using_converts_to can drop the result instead of holding it.
    system.run(() => {
      try {
        if (!player.isValid) return;
        const currentHealth = player.getComponent("minecraft:health");
        if (!currentHealth || currentHealth.currentValue <= 0) return;
        const current = inventory.getItem(slot);
        const next = new ItemStack(nextId, 1);
        if (!current || (creative && current.typeId === itemStack.typeId)) {
          inventory.setItem(slot, next);
        } else {
          // Preserve an unrelated item moved into this slot by another action.
          if (inventory.addItem(next)) throw new Error("No inventory space for remaining dango");
        }
      } catch (error) {
        console.warn(`San-Shoku Dnago slot update failed: ${error}`);
      }
    });
  } catch (error) {
    console.warn(`San-Shoku Dnago consumption failed: ${error}`);
  }
}

export function registerSanshokuDango(registry) {
  registry.registerCustomComponent(COMPONENT_ID, { onConsume: consume });
}

function convertDroppedSkewer({ entity }) {
  if (entity.typeId !== "minecraft:item") return;
  // Item components may not be ready during entitySpawn. Recheck after one tick,
  // also covering an empty skewer loaded from a previously saved chunk.
  system.run(() => {
    try {
      if (!entity.isValid) return;
      const item = entity.getComponent("minecraft:item")?.itemStack;
      if (item?.typeId !== EMPTY_ID) return;
      const velocity = entity.getVelocity();
      const replacement = entity.dimension.spawnItem(new ItemStack("minecraft:stick", item.amount), entity.location);
      try {
        entity.remove();
      } catch (error) {
        // Keep the original if removal failed; discard the uncommitted stick.
        replacement.remove();
        throw error;
      }
      try {
        replacement.clearVelocity();
        replacement.applyImpulse(velocity);
      } catch (error) {
        // Conversion succeeded even if the entity vanished before motion copied.
        console.warn(`San-Shoku Dnago stick motion failed: ${error}`);
      }
    } catch (error) {
      console.warn(`San-Shoku Dnago dropped skewer conversion failed: ${error}`);
    }
  });
}

world.afterEvents.entitySpawn.subscribe(convertDroppedSkewer);
world.afterEvents.entityLoad.subscribe(convertDroppedSkewer);
