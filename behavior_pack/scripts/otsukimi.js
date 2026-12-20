import { ItemStack } from "@minecraft/server";

function dropMoon({ source: player }) {
  try {
    if (player.typeId !== "minecraft:player" || !player.isValid) return;
    const head = player.getHeadLocation();
    const direction = player.getViewDirection();
    const amount = 1 + Math.floor(Math.random() * 3);
    player.dimension.spawnItem(new ItemStack("bellity:moon", amount), {
      x: head.x + direction.x,
      y: head.y + direction.y,
      z: head.z + direction.z,
    });
  } catch (error) {
    console.warn(`Otsukimi Moon drop failed: ${error}`);
  }
}

export function registerOtsukimi(registry) {
  registry.registerCustomComponent("bellity:otsukimi", { onUse: dropMoon });
}
