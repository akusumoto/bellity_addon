import { EntityDamageCause, EquipmentSlot, MolangVariableMap, system, world } from "@minecraft/server";

const FIRE_BOW_ID = "bellity:fire_bow";
const ARROW_PROPERTY = "bellity:fire_bow_arrow";
const SPAWN_OWNERS_PROPERTY = "bellity:fire_bow_spawn_owners";
const BURN_PROPERTY = "bellity:fire_bow_burning_until";
const DAMAGE_PROPERTY = "bellity:fire_bow_next_damage";
const OWNER_PROPERTY = "bellity:fire_bow_burn_owner";
const BURN_SECONDS = 5;
const BURN_TICKS = BURN_SECONDS * 20;
const SHOT_WINDOW = 2;
const DAMAGE_INTERVAL = 20;
const PARTICLE_INTERVAL = 2;
const PARTICLE_ID = "bellity:fire_bow_soul_fire";
const TRACE_ENABLED = false;
const TRACE_LIMIT = 8;

// Release evidence takes priority. A spawn-time equipment snapshot also covers
// native shooters with missing release data. Both paths require the projectile's
// actual owner; equipment is never read at impact or during owner retries.
const releases = new Map();
const draws = new Map();
const lastReleaseTicks = new Map();
const pendingArrows = new Map();
const knownFireArrows = new Map();
const burningMobs = new Map();
const diagnostics = new Set();
const traceCounts = new Map();

function trace(stage, details) {
  if (!TRACE_ENABLED) return;
  const count = traceCounts.get(stage) ?? 0;
  if (count >= TRACE_LIMIT) return;
  traceCounts.set(stage, count + 1);
  console.warn(`[Fire Bow debug] ${stage} ${JSON.stringify(details)}`);
}

function heldItemId(player) {
  try {
    return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId;
  } catch {
    return undefined;
  }
}

function warnOnce(key, message) {
  if (diagnostics.has(key)) return;
  diagnostics.add(key);
  console.warn(message);
}

function arrowOwner(arrow) {
  try {
    return arrow.getComponent("minecraft:projectile")?.owner?.id;
  } catch {
    return undefined;
  }
}

function rememberFireArrow(arrow, ownerId = arrowOwner(arrow)) {
  const known = knownFireArrows.get(arrow.id);
  if (!known) knownFireArrows.set(arrow.id, { arrow, ownerId });
  else if (ownerId) known.ownerId = ownerId;
}

function restoreEntity(entity) {
  try {
    if (entity.typeId === "minecraft:arrow" && entity.getDynamicProperty(ARROW_PROPERTY) === true) {
      rememberFireArrow(entity);
    }
  } catch {
    // The next load event can restore an arrow that is already unloading.
  }
  restoreBurn(entity);
}

function pruneFireArrows() {
  for (const [id, known] of knownFireArrows) {
    let valid = false;
    try {
      valid = known.arrow.isValid;
    } catch {
      // Retain identity briefly after removal: native impact can invalidate the
      // projectile before delivering projectileHitEntity.
    }
    if (valid) known.invalidSince = undefined;
    else if (known.invalidSince === undefined) known.invalidSince = system.currentTick;
    else if (system.currentTick - known.invalidSince >= 20) knownFireArrows.delete(id);
  }
}

function emitSoulFlames(entity) {
  const base = entity.location;
  const head = entity.getHeadLocation();
  const height = Math.max(0.6, Math.min(6, head.y - base.y + 0.3));
  const width = Math.max(1.2, Math.min(4, height * 0.7));
  const variables = new MolangVariableMap();
  variables.setFloat("variable.flame_width", width);
  variables.setFloat("variable.flame_height", height);
  variables.setFloat("variable.flame_phase", world.getAbsoluteTime() % 32);
  entity.dimension.spawnParticle(PARTICLE_ID, {
    x: base.x, y: base.y + height / 2, z: base.z,
  }, variables);
}

function isSoulFireTarget(entity) {
  return entity?.isValid && entity.typeId !== "minecraft:player" &&
    entity.getComponent("minecraft:health")?.currentValue > 0 &&
    !entity.isInWater && !entity.getEffect("fire_resistance");
}

function clearSoulBurn(entity) {
  burningMobs.delete(entity.id);
  entity.setDynamicProperty(BURN_PROPERTY, undefined);
  entity.setDynamicProperty(DAMAGE_PROPERTY, undefined);
  entity.setDynamicProperty(OWNER_PROPERTY, undefined);
}

function igniteMob(entity, ownerId) {
  try {
    trace("target", { typeId: entity?.typeId, valid: entity?.isValid,
      health: entity?.getComponent("minecraft:health")?.currentValue });
    if (!isSoulFireTarget(entity)) return;
    // Native fire always renders orange on arbitrary mobs. Use a separate
    // timed damage effect and soul-fire sheet, and suppress native fire while
    // the effect is active (including Flame enchantment and sunlight burning).
    entity.extinguishFire(true);
    const now = world.getAbsoluteTime();
    const previous = burningMobs.get(entity.id);
    const until = now + BURN_TICKS;
    const nextDamage = previous?.until >= now ? previous.nextDamage : now + DAMAGE_INTERVAL;
    const burn = { entity, until, nextDamage, ownerId: ownerId ?? previous?.ownerId };
    entity.setDynamicProperty(BURN_PROPERTY, until);
    entity.setDynamicProperty(DAMAGE_PROPERTY, nextDamage);
    entity.setDynamicProperty(OWNER_PROPERTY, burn.ownerId);
    burningMobs.set(entity.id, burn);
    trace("ignition", { typeId: entity.typeId, mode: "soul_fire", until });
    try {
      emitSoulFlames(entity);
    } catch (error) {
      console.warn(`Fire Bow particles failed: ${error}`);
    }
  } catch (error) {
    console.warn(`Fire Bow ignition failed: ${error}`);
  }
}

function resolveArrow(candidate) {
  const ownerId = candidate.ownerId ?? arrowOwner(candidate.arrow);
  if (!ownerId) return false;
  candidate.ownerId = ownerId;
  const release = releases.get(ownerId);
  let isFireArrow;
  if (release && Math.abs(candidate.tick - release.tick) <= SHOT_WINDOW) {
    isFireArrow = release.typeId === FIRE_BOW_ID;
    releases.delete(ownerId);
  } else {
    if (system.currentTick - candidate.tick < SHOT_WINDOW) return false;
    if (!candidate.spawnOwners?.includes(ownerId)) return false;
    isFireArrow = true;
    warnOnce("spawn-fallback", "Fire Bow: using the arrow owner's spawn-time bow snapshot because release evidence was unavailable.");
  }
  pendingArrows.delete(candidate.id);
  trace("attribution", { arrowId: candidate.id, ownerId, isFireArrow,
    releaseType: release?.typeId, spawnOwners: candidate.spawnOwners });
  try {
    candidate.arrow.setDynamicProperty(SPAWN_OWNERS_PROPERTY, undefined);
  } catch {
    // A removed point-blank arrow can still have a cached target below.
  }
  if (!isFireArrow) return true;
  // Native entity-impact callbacks can expose the arrow's id/type while its
  // dynamic properties are already unreadable. Preserve resolved attribution
  // independently of the projectile's native lifetime.
  rememberFireArrow(candidate.arrow, ownerId);
  if (candidate.target) {
    igniteMob(candidate.target, ownerId);
  } else {
    try {
      candidate.arrow.setDynamicProperty(ARROW_PROPERTY, true);
    } catch {
      // A projectile removed before attribution cannot cause a later hit.
    }
  }
  return true;
}

function persistSpawnOwners(candidate) {
  try {
    candidate.arrow.setDynamicProperty(SPAWN_OWNERS_PROPERTY,
      candidate.spawnOwners.length ? JSON.stringify(candidate.spawnOwners) : undefined);
  } catch {
    // The in-memory candidate still supports a cached point-blank impact.
  }
}

function applyReleaseEvidence(candidate, ownerId, release) {
  if (Math.abs(candidate.tick - release.tick) > SHOT_WINDOW) return;
  candidate.spawnOwners = candidate.spawnOwners.filter((id) => id !== ownerId);
  if (release.typeId === FIRE_BOW_ID) candidate.spawnOwners.push(ownerId);
  // Preserve explicit evidence even if the projectile's owner only becomes
  // readable at impact, after the short release-correlation window expires.
  persistSpawnOwners(candidate);
}

function rememberArrow(arrow) {
  let candidate = pendingArrows.get(arrow.id);
  if (!candidate) {
    const spawnOwners = [];
    for (const player of world.getAllPlayers()) {
      try {
        const item = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
        if (item?.typeId === FIRE_BOW_ID) spawnOwners.push(player.id);
      } catch {
        // One disconnected player must not prevent attribution for others.
      }
    }
    candidate = { arrow, id: arrow.id, tick: system.currentTick, spawnOwners };
    trace("arrow-snapshot", { arrowId: arrow.id, ownerId: arrowOwner(arrow), spawnOwners });
    if (spawnOwners.length) persistSpawnOwners(candidate);
    for (const [ownerId, release] of releases) applyReleaseEvidence(candidate, ownerId, release);
    pendingArrows.set(arrow.id, candidate);
  }
  return candidate;
}

function recordRelease(event) {
  const ownerId = event.source.id;
  const draw = draws.get(ownerId);
  const typeId = event.itemStack?.typeId ?? draw?.typeId;
  trace("release", { sourceId: ownerId, eventItem: event.itemStack?.typeId,
    drawItem: draw?.typeId, recorded: draw?.recorded, gameMode: event.source.getGameMode?.() });
  if (!typeId || draw?.recorded || lastReleaseTicks.get(ownerId) === system.currentTick) return;
  if (draw) draw.recorded = true;
  lastReleaseTicks.set(ownerId, system.currentTick);
  const release = { typeId, tick: system.currentTick };
  releases.set(ownerId, release);
  for (const candidate of pendingArrows.values()) {
    applyReleaseEvidence(candidate, ownerId, release);
    resolveArrow(candidate);
  }
}

function restoreBurn(entity) {
  try {
    const until = entity.getDynamicProperty(BURN_PROPERTY);
    if (typeof until !== "number") return;
    const now = world.getAbsoluteTime();
    if (until <= now || !isSoulFireTarget(entity)) {
      clearSoulBurn(entity);
      return;
    }
    const savedNext = entity.getDynamicProperty(DAMAGE_PROPERTY);
    const nextDamage = typeof savedNext === "number" ? Math.max(now, savedNext) : now + DAMAGE_INTERVAL;
    const ownerId = entity.getDynamicProperty(OWNER_PROPERTY);
    entity.extinguishFire(true);
    burningMobs.set(entity.id, {
      entity, until, nextDamage, ownerId: typeof ownerId === "string" ? ownerId : undefined,
    });
  } catch {
    // Entities can unload between the load event and this callback.
  }
}

function updateFireBow() {
  if (system.currentTick % 20 === 0) pruneFireArrows();
  if (TRACE_ENABLED && system.currentTick % 20 === 0) {
    for (const player of world.getAllPlayers()) {
      if (heldItemId(player) !== FIRE_BOW_ID) continue;
      trace("holding", { sourceId: player.id, gameMode: player.getGameMode?.() });
      try {
        const arrows = player.dimension.getEntities({ location: player.location, maxDistance: 32 })
          .filter((entity) => entity.typeId.includes("arrow")).slice(0, 8);
        if (arrows.length) trace("nearby-arrows", { arrows: arrows.map((arrow) => ({
          id: arrow.id, typeId: arrow.typeId, ownerId: arrowOwner(arrow),
          marked: arrow.getDynamicProperty(ARROW_PROPERTY),
          spawnOwners: arrow.getDynamicProperty(SPAWN_OWNERS_PROPERTY),
        })) });
      } catch {
        // Diagnostic sampling must not affect arrow processing.
      }
    }
  }
  for (const candidate of pendingArrows.values()) {
    const resolved = resolveArrow(candidate);
    if (!resolved && system.currentTick - candidate.tick > SHOT_WINDOW) {
      if (candidate.target && candidate.spawnOwners.length) {
        warnOnce("unknown-owner", "Fire Bow: impact could not be matched to the recorded spawn-time shooter; no effect applied.");
      }
      pendingArrows.delete(candidate.id);
    }
  }
  for (const [ownerId, release] of releases) {
    if (system.currentTick - release.tick > SHOT_WINDOW) releases.delete(ownerId);
  }
  for (const [ownerId, tick] of lastReleaseTicks) {
    if (system.currentTick - tick > SHOT_WINDOW) lastReleaseTicks.delete(ownerId);
  }

  const now = world.getAbsoluteTime();
  for (const [id, burn] of burningMobs) {
    try {
      const entity = burn.entity;
      if (!entity.isValid) {
        burningMobs.delete(id);
        continue;
      }
      if (!isSoulFireTarget(entity) || now > burn.until) {
        clearSoulBurn(entity);
        continue;
      }
      entity.extinguishFire(true);
      if (now >= burn.nextDamage && burn.nextDamage <= burn.until) {
        // Advance before applying damage so immunity or an exception cannot
        // retry on every tick or interrupt effects on other targets.
        burn.nextDamage = now + DAMAGE_INTERVAL;
        entity.setDynamicProperty(DAMAGE_PROPERTY, burn.nextDamage);
        try {
          const options = { cause: EntityDamageCause.fireTick };
          const owner = burn.ownerId ? world.getEntity(burn.ownerId) : undefined;
          if (owner?.isValid) options.damagingEntity = owner;
          entity.applyDamage(1, options);
        } catch (error) {
          console.warn(`Fire Bow soul-fire damage failed: ${error}`);
        }
      }
      if (now >= burn.until || entity.getComponent("minecraft:health")?.currentValue <= 0) {
        clearSoulBurn(entity);
        continue;
      }
      if (system.currentTick % PARTICLE_INTERVAL === 0) {
        try {
          emitSoulFlames(entity);
        } catch (error) {
          console.warn(`Fire Bow particles failed: ${error}`);
        }
      }
    } catch {
      burningMobs.delete(id);
    }
  }
}

export function registerFireBow() {
  trace("registered", { build: "1.0.27-blue-only" });
  world.afterEvents.itemStartUse.subscribe((event) => {
    trace("start", { sourceId: event.source.id, item: event.itemStack?.typeId,
      gameMode: event.source.getGameMode?.() });
    draws.set(event.source.id, { typeId: event.itemStack?.typeId, recorded: false });
  });
  world.afterEvents.itemReleaseUse.subscribe(recordRelease);
  world.afterEvents.itemStopUse.subscribe((event) => {
    trace("stop", { sourceId: event.source.id, item: event.itemStack?.typeId });
    if (!draws.has(event.source.id) &&
        system.currentTick - (lastReleaseTicks.get(event.source.id) ?? -Infinity) <= SHOT_WINDOW) return;
    recordRelease(event);
    draws.delete(event.source.id);
  });
  world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    draws.delete(playerId);
    releases.delete(playerId);
    lastReleaseTicks.delete(playerId);
  });
  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    try {
      if (entity.typeId.includes("arrow") || entity.getComponent("minecraft:projectile")) {
        trace("raw-spawn", { typeId: entity.typeId, id: entity.id, ownerId: arrowOwner(entity) });
      }
    } catch {
      // Removed projectiles may no longer expose components.
    }
    if (entity.typeId === "minecraft:arrow") resolveArrow(rememberArrow(entity));
  });
  world.afterEvents.projectileHitEntity.subscribe((event) => {
    try {
      const arrow = event.projectile;
      trace("raw-impact", { typeId: arrow.typeId, id: arrow.id, sourceId: event.source?.id,
        targetType: event.getEntityHit()?.entity?.typeId });
      if (arrow.typeId !== "minecraft:arrow") return;
      const target = event.getEntityHit()?.entity;
      if (!target) return;
      let isFireArrow = knownFireArrows.has(arrow.id);
      trace("impact-cache", { arrowId: arrow.id, recognized: isFireArrow });
      if (!isFireArrow) {
        try {
          isFireArrow = arrow.getDynamicProperty(ARROW_PROPERTY) === true;
        } catch (error) {
          trace("marker-unreadable", { arrowId: arrow.id, error: String(error) });
          // Point-blank arrows can still have a pending spawn/hit below.
        }
      }
      if (isFireArrow) {
        igniteMob(target, event.source?.id ?? knownFireArrows.get(arrow.id)?.ownerId);
        return;
      }
      let candidate = pendingArrows.get(arrow.id);
      if (!candidate) {
        let spawnOwners;
        try {
          const saved = arrow.getDynamicProperty(SPAWN_OWNERS_PROPERTY);
          if (typeof saved === "string") spawnOwners = JSON.parse(saved);
        } catch {
          // A removed arrow may still be available in pendingArrows above.
        }
        if (!Array.isArray(spawnOwners) || !spawnOwners.every((id) => typeof id === "string")) return;
        candidate = { arrow, id: arrow.id, tick: -Infinity, spawnOwners };
      }
      candidate.target = target;
      candidate.ownerId = event.source?.id ?? candidate.ownerId;
      if (!resolveArrow(candidate) && candidate.tick === -Infinity && candidate.spawnOwners.length) {
        warnOnce("unknown-owner", "Fire Bow: impact could not be matched to the recorded spawn-time shooter; no effect applied.");
      }
    } catch (error) {
      console.warn(`Fire Bow impact failed: ${error}`);
    }
  });
  world.afterEvents.entityLoad.subscribe(({ entity }) => restoreEntity(entity));
  system.runInterval(updateFireBow, 1);
  // Also restore effects on already-loaded mobs after a script/world reload.
  system.run(() => {
    for (const id of ["overworld", "nether", "the_end"]) {
      try {
        for (const entity of world.getDimension(id).getEntities()) restoreEntity(entity);
      } catch {
        // An unavailable dimension must not prevent the other dimensions.
      }
    }
  });
}
