import { LANES, DRIVE_LIMIT } from './constants.js';

const LOOK_HORIZON = 9;

export class Autopilot {
  constructor() {
    this.targetLane = 1;
    this.commitTimer = 0;
    this.controls = { steer: 0, steerTarget: 0, throttle: 0, brake: 0, nitro: false };
  }

  reset(x = 0) {
    this.targetLane = this.nearestLane(x);
    this.commitTimer = 0;
  }

  nearestLane(x) {
    let best = 0;
    for (let i = 1; i < LANES.length; i++) if (Math.abs(LANES[i] - x) < Math.abs(LANES[best] - x)) best = i;
    return best;
  }

  laneInfo(laneIndex, player, cars) {
    const lx = LANES[laneIndex];
    const half = player.size.length / 2;
    let time = LOOK_HORIZON;
    let gap = Infinity;
    let blockedBeside = false;
    for (const c of cars) {
      if (Math.abs(c.x - lx) > c.width / 2 + player.size.width / 2 + 0.1) continue;
      const front = -c.z - c.length / 2 - half;
      const back = c.z - c.length / 2 - half;
      const closingFront = Math.max(0, player.speed - c.speed);
      const closingBack = Math.max(0, c.speed - player.speed);
      if (front < 6 + closingFront * 1.1 && back < 7 + closingBack * 1.2) blockedBeside = true;
      if (c.z < c.length / 2 + half) {
        if (front < gap) gap = front;
        const closing = Math.max(0.5, player.speed - c.speed);
        time = Math.min(time, Math.max(0, front) / closing);
      }
    }
    return { time, gap, blockedBeside };
  }

  update(dt, player, traffic, coins) {
    const cars = traffic.active;
    const current = this.nearestLane(player.x);
    const info = LANES.map((_, i) => this.laneInfo(i, player, cars));
    this.commitTimer -= dt;

    const reachable = (lane) => {
      const step = lane > current ? 1 : -1;
      for (let l = current + step; l !== lane + step; l += step) if (info[l].blockedBeside) return false;
      return true;
    };

    const coinBonus = (lane) => {
      if (!coins) return 0;
      let bonus = 0;
      for (const it of coins.items) if (it.active && it.z < 0 && it.z > -70 && Math.abs(it.x - LANES[lane]) < 1.2) bonus += 0.25;
      return Math.min(bonus, 1);
    };

    const score = (lane) => info[lane].time + coinBonus(lane) - Math.abs(lane - current) * 0.6 + (lane === this.targetLane ? 0.8 : 0);

    const midway = Math.abs(player.x - LANES[this.targetLane]) > 0.4;
    if (!midway || info[this.targetLane].time < 1.2) {
      let best = this.targetLane;
      let bestScore = reachable(best) ? score(best) : -Infinity;
      for (let i = 0; i < LANES.length; i++) {
        if (i === best || !reachable(i)) continue;
        const s = score(i);
        if (s > bestScore + (this.commitTimer > 0 ? 1.5 : 0.4)) {
          best = i;
          bestScore = s;
        }
      }
      if (best !== this.targetLane) {
        this.targetLane = best;
        this.commitTimer = 1.2;
      }
    }

    const c = this.controls;
    const target = LANES[this.targetLane];
    c.steerTarget = Math.max(-1, Math.min(1, target / DRIVE_LIMIT));
    c.steer = 0;
    c.nitro = false;

    let minTime = Math.min(info[current].time, info[this.targetLane].time);
    let minGap = Math.min(info[current].gap, info[this.targetLane].gap);
    if (Math.abs(player.x - LANES[current]) > 0.3) {
      const other = player.x > LANES[current] ? current + 1 : current - 1;
      if (other >= 0 && other < LANES.length) {
        minTime = Math.min(minTime, info[other].time);
        minGap = Math.min(minGap, info[other].gap);
      }
    }
    if (minTime < 1.6 || minGap < 12) {
      c.brake = Math.min(1, (1.6 - Math.min(minTime, 1.6)) / 1.0 + (minGap < 12 ? 0.6 : 0));
      c.throttle = 0;
    } else {
      c.brake = 0;
      c.throttle = minTime > 4 ? 0.6 : 0;
    }
    return c;
  }
}
