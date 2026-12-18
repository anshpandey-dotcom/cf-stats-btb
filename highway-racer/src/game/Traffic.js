import { createCar, setCarShadows, TRAFFIC_TYPES, TRAFFIC_COLORS } from './CarFactory.js';
import { LANES, VIEW_AHEAD, VIEW_BEHIND, NEAR_MISS } from './constants.js';

const POOL_SIZE = 30;
const SPAWN_Z = -VIEW_AHEAD + 10;

export class Traffic {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.active = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const type = TRAFFIC_TYPES[i % TRAFFIC_TYPES.length];
      const color = TRAFFIC_COLORS[(i * 5) % TRAFFIC_COLORS.length];
      const mesh = createCar(type, color, 0x222222, false);
      mesh.visible = false;
      scene.add(mesh);
      const { width, length } = mesh.userData.size;
      this.pool.push({ mesh, type, width, length, lane: 0, targetLane: 0, x: 0, z: 0, speed: 0, baseSpeed: 0, minGap: Infinity, passed: false, overlapped: false });
    }
    this.spawnCooldown = 0;
  }

  applyQuality(q) {
    for (const car of this.pool) setCarShadows(car.mesh, q.shadows);
  }

  clear() {
    for (const car of this.active) car.mesh.visible = false;
    this.active.length = 0;
    this.spawnCooldown = 0;
  }

  desiredCount(distance) {
    return Math.min(POOL_SIZE - 4, 9 + Math.floor(distance / 450));
  }

  laneBusy(laneIndex, z, range) {
    const lx = LANES[laneIndex];
    for (const c of this.active) {
      if (Math.abs(c.x - lx) < 2.6 && Math.abs(c.z - z) < range + c.length / 2) return true;
    }
    return false;
  }

  trySpawn(distance, z = SPAWN_Z) {
    const free = this.pool.filter((c) => !c.mesh.visible);
    if (!free.length) return false;
    const blockedInWindow = LANES.filter((_, i) => this.laneBusy(i, z, 26)).length;
    if (blockedInWindow >= LANES.length - 1) return false;
    const options = LANES.map((_, i) => i).filter((i) => !this.laneBusy(i, z, 22));
    if (!options.length) return false;
    const lane = options[Math.floor(Math.random() * options.length)];
    const car = free[Math.floor(Math.random() * free.length)];
    const truck = car.type === 'truck';
    const laneBias = (LANES.length - 1 - lane) * 2.2;
    car.lane = lane;
    car.targetLane = lane;
    car.x = LANES[lane];
    car.z = z;
    car.baseSpeed = (truck ? 15 : 17) + laneBias + Math.random() * 4 + Math.min(10, distance / 700);
    car.speed = car.baseSpeed;
    car.minGap = Infinity;
    car.passed = false;
    car.overlapped = false;
    car.mesh.visible = true;
    car.mesh.position.set(car.x, 0, car.z);
    car.mesh.rotation.set(0, 0, 0);
    this.active.push(car);
    return true;
  }

  populate(distance) {
    for (let z = -60; z > SPAWN_Z; z -= 28 + Math.random() * 20) this.trySpawn(distance, z);
  }

  update(dt, playerSpeed, distance, player) {
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0 && this.active.length < this.desiredCount(distance)) {
      let farthest = 0;
      for (const c of this.active) farthest = Math.min(farthest, c.z);
      if (farthest > SPAWN_Z + 12 || this.active.length < 3) {
        if (this.trySpawn(distance)) this.spawnCooldown = 0.25 + Math.random() * 0.35;
      }
    }

    for (let i = this.active.length - 1; i >= 0; i--) {
      const car = this.active[i];
      let ahead = null;
      let aheadGap = Infinity;
      for (const other of this.active) {
        if (other === car || Math.abs(other.x - car.x) > 2.4) continue;
        const gap = car.z - other.z - (car.length + other.length) / 2;
        if (gap > -1 && gap < aheadGap) {
          aheadGap = gap;
          ahead = other;
        }
      }
      if (player && car.z > 0 && Math.abs(player.x - car.x) < 2.4) {
        const gap = car.z - (car.length + player.size.length) / 2;
        if (gap < aheadGap) {
          aheadGap = gap;
          ahead = player;
        }
      }
      let target = car.baseSpeed;
      if (ahead && aheadGap < 16) {
        target = Math.min(target, Math.max(0, ahead.speed - (aheadGap < 6 ? 2 : 0)));
        if (ahead !== player && car.lane === car.targetLane && Math.random() < dt * 0.4) this.tryLaneChange(car);
      }
      car.speed += Math.max(-(ahead === player ? 22 : 10) * dt, Math.min(4 * dt, target - car.speed));

      const tx = LANES[car.targetLane];
      if (car.x !== tx) {
        const step = 2.2 * dt;
        car.x = Math.abs(tx - car.x) <= step ? tx : car.x + Math.sign(tx - car.x) * step;
        if (car.x === tx) car.lane = car.targetLane;
        car.mesh.rotation.y = -Math.sign(tx - car.x) * 0.06;
      } else {
        car.mesh.rotation.y = 0;
      }

      car.z += (playerSpeed - car.speed) * dt;
      car.mesh.position.set(car.x, 0, car.z);

      if (car.z > VIEW_BEHIND + 12 || car.z < -VIEW_AHEAD - 60) {
        car.mesh.visible = false;
        this.active.splice(i, 1);
      }
    }
  }

  tryLaneChange(car) {
    const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
    for (const d of dirs) {
      const lane = car.lane + d;
      if (lane < 0 || lane >= LANES.length) continue;
      if (car.z > -40 && car.z < 10) continue;
      if (this.laneBusy(lane, car.z, 14)) continue;
      car.targetLane = lane;
      return;
    }
  }

  checkPlayer(player) {
    const pw = player.size.width;
    const pl = player.size.length;
    let hit = null;
    const misses = [];
    for (const car of this.active) {
      const dx = car.x - player.x;
      const dz = car.z;
      const reachZ = (car.length + pl) / 2;
      const reachX = (car.width + pw) / 2;
      if (Math.abs(dz) < reachZ - 0.25 && Math.abs(dx) < reachX - 0.18) {
        hit = { car, side: dx > 0 ? -1 : 1 };
        continue;
      }
      if (Math.abs(dz) < reachZ + 0.5) {
        car.overlapped = true;
        car.minGap = Math.min(car.minGap, Math.abs(dx) - reachX);
        car.lastSide = Math.sign(dx);
      }
      if (!car.passed && car.overlapped && dz > reachZ + 0.5) {
        car.passed = true;
        if (car.minGap < NEAR_MISS.gap) misses.push({ car, gap: car.minGap, side: car.lastSide });
      }
    }
    return { hit, misses };
  }
}
