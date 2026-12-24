import type {
  BallState,
  CatId,
  CatMood,
  CatPose,
  ChoreographyPhase,
  SceneStatus,
  SimEvent,
} from "./types";

const ARENA_RADIUS = 2.45;
const BALL_RADIUS = 0.16;
const GRAVITY = 13.5;

const CAT_LABELS: Record<CatId, string> = {
  blue: "蓝猫",
  bicolor: "蓝白英短",
};

function otherCat(id: CatId): CatId {
  return id === "blue" ? "bicolor" : "blue";
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * clamp(t, 0, 1);
}

function dampFactor(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

interface CatSim {
  id: CatId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  rearUp: number;
  bodyRoll: number;
  squash: number;
  stridePhase: number;
  strideAmp: number;
  swatLeft: number;
  swatRight: number;
  hipWiggle: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  earFlatten: number;
  tailLift: number;
  tailWagPhase: number;
  tailWagAmp: number;
  mood: CatMood;
  blinkTimer: number;
  blinkDuration: number;
  dustCooldown: number;
}

function createInitialCat(
  id: CatId,
  x: number,
  z: number,
  yaw: number,
): CatSim {
  return {
    id,
    x,
    y: 0,
    z,
    vx: 0,
    vz: 0,
    yaw,
    rearUp: 0,
    bodyRoll: 0,
    squash: 0,
    stridePhase: id === "blue" ? 0 : 1.7,
    strideAmp: 0,
    swatLeft: 0,
    swatRight: 0,
    hipWiggle: 0,
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    earFlatten: 0.15,
    tailLift: 0.45,
    tailWagPhase: id === "blue" ? 0 : 2.1,
    tailWagAmp: 0.6,
    mood: "playful",
    blinkTimer: id === "blue" ? 1.8 : 2.9,
    blinkDuration: 0,
    dustCooldown: 0,
  };
}

function toCatPose(sim: CatSim): CatPose {
  const blink =
    sim.blinkDuration > 0 ? Math.sin((sim.blinkDuration / 0.15) * Math.PI) : 0;
  return {
    x: sim.x,
    y: sim.y,
    z: sim.z,
    yaw: sim.yaw,
    rearUp: sim.rearUp,
    bodyRoll: sim.bodyRoll,
    squash: sim.squash,
    stridePhase: sim.stridePhase,
    strideAmp: sim.strideAmp,
    swatLeft: sim.swatLeft,
    swatRight: sim.swatRight,
    hipWiggle: sim.hipWiggle,
    headYaw: sim.headYaw,
    headPitch: sim.headPitch,
    headRoll: sim.headRoll,
    earFlatten: sim.earFlatten,
    tailLift: sim.tailLift,
    tailWagPhase: sim.tailWagPhase,
    tailWagAmp: sim.tailWagAmp,
    mood: sim.mood,
    blink,
  };
}

export interface StepOutput {
  poses: Record<CatId, CatPose>;
  ball: BallState;
  events: SimEvent[];
  status: SceneStatus;
}

/**
 * Pure simulation engine driving two British Shorthair cats chasing, pouncing,
 * cat-boxing ("猫猫拳"), tumbling, swapping roles, and playing with a yarn ball.
 */
export class CatChoreographyEngine {
  private cats: Record<CatId, CatSim>;
  private ball: BallState;
  private phase: ChoreographyPhase = "chase";
  private phaseTime = 0;
  private phaseDuration = 3.8;
  private chaser: CatId = "blue";
  private chaseOrbitAngle = 0.25;
  private chaseDir = 1;
  private pounceStartX = 0;
  private pounceStartZ = 0;
  private pounceTargetX = 0;
  private pounceTargetZ = 0;
  private pounceLaunched = false;
  private tumbleCenterX = 0;
  private tumbleCenterZ = 0;
  private tumbleAngle = 0;
  private duelSparkCooldown = 0;
  private cycleCounter = 0;
  private pendingEvents: SimEvent[] = [];

  constructor() {
    this.cats = {
      blue: createInitialCat("blue", -1.25, 0.35, Math.PI * 0.45),
      bicolor: createInitialCat("bicolor", 1.1, -0.25, -Math.PI * 0.55),
    };
    this.ball = {
      x: 0.25,
      y: 0,
      z: 1.35,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinZ: 0,
      radius: BALL_RADIUS,
    };
  }

  public getStatus(): SceneStatus {
    const chaserName = CAT_LABELS[this.chaser];
    const leaderName = CAT_LABELS[otherCat(this.chaser)];
    let label: string;
    switch (this.phase) {
      case "chase":
        label = `${chaserName}追击${leaderName}中`;
        break;
      case "stalk-pounce":
        label = `${chaserName}蓄力扑击！`;
        break;
      case "bap-duel":
        label = "双猫互拍 · 猫猫拳对决！";
        break;
      case "tumble-spin":
        label = "绕圈互追打闹中";
        break;
      case "role-swap":
        label = `${leaderName}受惊反击！`;
        break;
      case "catch-breath":
        label = "短暂对峙 · 蓄势待发";
        break;
      case "ball-scramble":
        label = "争抢毛线球！";
        break;
    }
    return {
      phase: this.phase,
      chaser: this.chaser,
      label,
    };
  }

  public getSnapshot(): StepOutput {
    return {
      poses: {
        blue: toCatPose(this.cats.blue),
        bicolor: toCatPose(this.cats.bicolor),
      },
      ball: { ...this.ball },
      events: [],
      status: this.getStatus(),
    };
  }

  /**
   * Tosses the terracotta yarn ball onto (targetX, targetZ) on the arena floor
   * and immediately excites both cats into a scramble + duel.
   */
  public tossBallTo(targetX: number, targetZ: number): void {
    const dist = Math.hypot(targetX, targetZ);
    const maxR = ARENA_RADIUS - 0.35;
    const clampedX = dist > maxR ? (targetX / dist) * maxR : targetX;
    const clampedZ = dist > maxR ? (targetZ / dist) * maxR : targetZ;

    // Launch in a playful parabolic arc from opposite edge or current spot
    const flightTime = 0.45;
    this.ball.vx = (clampedX - this.ball.x) / flightTime;
    this.ball.vz = (clampedZ - this.ball.z) / flightTime;
    this.ball.vy = 4.6;
    this.ball.y = Math.max(this.ball.y, 0.08);

    this.enterPhase("ball-scramble", 2.3);
    this.pendingEvents.push(
      {
        type: "startle",
        catId: "blue",
        x: this.cats.blue.x,
        y: this.cats.blue.y,
        z: this.cats.blue.z,
      },
      {
        type: "startle",
        catId: "bicolor",
        x: this.cats.bicolor.x,
        y: this.cats.bicolor.y,
        z: this.cats.bicolor.z,
      },
    );
  }

  /**
   * Booping a cat makes it do a startled hop, swap roles, and launch into a duel or counter-chase.
   */
  public pokeCat(catId: CatId): void {
    const target = this.cats[catId];
    this.chaser = catId;
    this.enterPhase("role-swap", 0.68);
    this.pendingEvents.push({
      type: "startle",
      catId,
      x: target.x,
      y: target.y,
      z: target.z,
    });
  }

  /**
   * Immediately triggers a lively swap & cat-boxing duel.
   */
  public triggerDuel(): void {
    this.chaser = otherCat(this.chaser);
    this.enterPhase("bap-duel", 2.8);
  }

  private enterPhase(next: ChoreographyPhase, duration: number): void {
    this.phase = next;
    this.phaseTime = 0;
    this.phaseDuration = duration;

    if (next === "stalk-pounce") {
      this.pounceLaunched = false;
      const ch = this.cats[this.chaser];
      const ld = this.cats[otherCat(this.chaser)];
      this.pounceStartX = ch.x;
      this.pounceStartZ = ch.z;
      this.pounceTargetX = ld.x;
      this.pounceTargetZ = ld.z;
    } else if (next === "tumble-spin") {
      this.tumbleCenterX = clamp(
        (this.cats.blue.x + this.cats.bicolor.x) * 0.5,
        -1.2,
        1.2,
      );
      this.tumbleCenterZ = clamp(
        (this.cats.blue.z + this.cats.bicolor.z) * 0.5,
        -1.2,
        1.2,
      );
      this.tumbleAngle = Math.atan2(
        this.cats.blue.z - this.tumbleCenterZ,
        this.cats.blue.x - this.tumbleCenterX,
      );
    } else if (next === "chase") {
      this.chaseDir = this.cycleCounter % 2 === 0 ? 1 : -1;
      this.chaseOrbitAngle = Math.atan2(
        this.cats[otherCat(this.chaser)].z,
        this.cats[otherCat(this.chaser)].x,
      );
    } else if (next === "bap-duel") {
      this.duelSparkCooldown = 0.12;
    }
  }

  private advancePhase(): void {
    this.cycleCounter += 1;
    switch (this.phase) {
      case "chase": {
        // Alternate between dramatic stalk-pounce and whirlwind tumble-spin
        if (this.cycleCounter % 2 === 1) {
          this.enterPhase("stalk-pounce", 1.85);
        } else {
          this.enterPhase("tumble-spin", 1.9);
        }
        break;
      }
      case "stalk-pounce": {
        this.enterPhase("bap-duel", 2.65);
        break;
      }
      case "tumble-spin": {
        this.enterPhase("bap-duel", 2.45);
        break;
      }
      case "bap-duel": {
        const defender = this.cats[otherCat(this.chaser)];
        this.chaser = otherCat(this.chaser);
        this.enterPhase("role-swap", 0.65);
        this.pendingEvents.push({
          type: "startle",
          catId: defender.id,
          x: defender.x,
          y: defender.y,
          z: defender.z,
        });
        break;
      }
      case "role-swap": {
        // Every 3rd swap, pause briefly for an adorable catch-breath stare-down
        if (this.cycleCounter % 5 === 0) {
          this.enterPhase("catch-breath", 1.75);
        } else {
          this.enterPhase("chase", 3.6 + (this.cycleCounter % 3) * 0.45);
        }
        break;
      }
      case "catch-breath": {
        this.enterPhase("chase", 3.9);
        break;
      }
      case "ball-scramble": {
        this.enterPhase("bap-duel", 2.5);
        break;
      }
    }
  }

  private steerToward(
    cat: CatSim,
    tx: number,
    tz: number,
    speed: number,
    dt: number,
    emitDust: boolean,
  ): number {
    const dx = tx - cat.x;
    const dz = tz - cat.z;
    const dist = Math.hypot(dx, dz);

    const desiredVx = dist > 0.04 ? (dx / dist) * speed : 0;
    const desiredVz = dist > 0.04 ? (dz / dist) * speed : 0;
    const blend = dampFactor(8.5, dt);
    cat.vx = lerp(cat.vx, desiredVx, blend);
    cat.vz = lerp(cat.vz, desiredVz, blend);

    cat.x += cat.vx * dt;
    cat.z += cat.vz * dt;

    // Keep smoothly inside circular paper mat
    const r = Math.hypot(cat.x, cat.z);
    if (r > ARENA_RADIUS) {
      cat.x = (cat.x / r) * ARENA_RADIUS;
      cat.z = (cat.z / r) * ARENA_RADIUS;
    }

    const actualSpeed = Math.hypot(cat.vx, cat.vz);
    if (actualSpeed > 0.12) {
      const targetYaw = Math.atan2(cat.vx, cat.vz);
      const prevYaw = cat.yaw;
      cat.yaw = lerpAngle(cat.yaw, targetYaw, dampFactor(11, dt));
      let turnRate = cat.yaw - prevYaw;
      while (turnRate > Math.PI) turnRate -= Math.PI * 2;
      while (turnRate < -Math.PI) turnRate += Math.PI * 2;
      cat.bodyRoll = lerp(
        cat.bodyRoll,
        clamp(turnRate * 8.5, -0.26, 0.26),
        dampFactor(10, dt),
      );
    } else {
      cat.bodyRoll = lerp(cat.bodyRoll, 0, dampFactor(8, dt));
    }

    const gallopNorm = clamp(actualSpeed / 2.8, 0, 1.15);
    cat.stridePhase += dt * (6.5 + actualSpeed * 4.4);
    cat.strideAmp = lerp(cat.strideAmp, gallopNorm, dampFactor(12, dt));

    // Bounding hop synchronized with gallop stride
    const bound = Math.max(0, Math.sin(cat.stridePhase)) * 0.14 * gallopNorm;
    cat.y = lerp(cat.y, bound, dampFactor(16, dt));
    cat.squash = lerp(
      cat.squash,
      Math.cos(cat.stridePhase) * 0.065 * gallopNorm,
      dampFactor(14, dt),
    );
    cat.rearUp = lerp(
      cat.rearUp,
      Math.sin(cat.stridePhase - 0.35) * 0.11 * gallopNorm,
      dampFactor(12, dt),
    );

    if (emitDust && actualSpeed > 1.75) {
      cat.dustCooldown -= dt;
      if (cat.dustCooldown <= 0) {
        cat.dustCooldown = 0.24;
        this.pendingEvents.push({
          type: "dust",
          x: cat.x - Math.sin(cat.yaw) * 0.28,
          z: cat.z - Math.cos(cat.yaw) * 0.28,
          scale: 0.78 + gallopNorm * 0.28,
        });
      }
    }

    return dist;
  }

  private updateBall(dt: number): void {
    const b = this.ball;
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    if (b.y <= 0) {
      b.y = 0;
      if (Math.abs(b.vy) > 0.7) {
        b.vy = -b.vy * 0.45;
        b.vx *= 0.86;
        b.vz *= 0.86;
      } else {
        b.vy = 0;
      }
    }

    // Ground rolling friction
    const friction = Math.exp(-1.75 * dt);
    if (b.y === 0) {
      b.vx *= friction;
      b.vz *= friction;
    }

    // Roll rotation matching linear velocity
    b.spinX += (b.vz * dt) / b.radius;
    b.spinZ -= (b.vx * dt) / b.radius;

    // Bounce gently off circular mat perimeter
    const r = Math.hypot(b.x, b.z);
    const limit = ARENA_RADIUS - 0.18;
    if (r > limit) {
      const nx = b.x / r;
      const nz = b.z / r;
      b.x = nx * limit;
      b.z = nz * limit;
      const dot = b.vx * nx + b.vz * nz;
      if (dot > 0) {
        b.vx -= 1.65 * dot * nx;
        b.vz -= 1.65 * dot * nz;
      }
    }

    // Cats naturally kick/bat the yarn ball when sprinting past it!
    for (const cat of [this.cats.blue, this.cats.bicolor]) {
      const dx = b.x - cat.x;
      const dz = b.z - cat.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.56 && b.y < 0.35) {
        const nx = dist > 0.01 ? dx / dist : Math.sin(cat.yaw);
        const nz = dist > 0.01 ? dz / dist : Math.cos(cat.yaw);
        const kickSpeed = Math.max(2.1, Math.hypot(cat.vx, cat.vz) * 1.25);
        b.vx = nx * kickSpeed + (cat.id === "blue" ? 0.35 : -0.35);
        b.vz = nz * kickSpeed;
        b.vy = 1.8;
        b.y = 0.04;
        this.pendingEvents.push({
          type: "ball-kick",
          x: b.x,
          y: b.y,
          z: b.z,
        });
      }
    }
  }

  private updateBlinksAndTails(dt: number): void {
    for (const cat of [this.cats.blue, this.cats.bicolor]) {
      // Natural asynchronous blinking
      if (cat.blinkDuration > 0) {
        cat.blinkDuration = Math.max(0, cat.blinkDuration - dt);
      } else {
        cat.blinkTimer -= dt;
        if (cat.blinkTimer <= 0) {
          cat.blinkDuration = 0.15;
          cat.blinkTimer =
            2.4 +
            ((cat.id === "blue" ? 1.1 : 1.7) + (this.cycleCounter % 3) * 0.5);
        }
      }

      // Tail wag progression
      const wagSpeed =
        cat.mood === "duel"
          ? 12.5
          : cat.mood === "focused"
            ? 10.0
            : cat.mood === "playful"
              ? 7.8
              : 4.2;
      cat.tailWagPhase += dt * wagSpeed;
    }
  }

  private keepMinimumSeparation(minDist: number): void {
    const a = this.cats.blue;
    const b = this.cats.bicolor;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist && dist > 0.001) {
      const push = (minDist - dist) * 0.5;
      const nx = dx / dist;
      const nz = dz / dist;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
      for (const cat of [a, b]) {
        const r = Math.hypot(cat.x, cat.z);
        if (r > ARENA_RADIUS) {
          cat.x = (cat.x / r) * ARENA_RADIUS;
          cat.z = (cat.z / r) * ARENA_RADIUS;
        }
      }
    }
  }

  public step(rawDt: number): StepOutput {
    const dt = clamp(rawDt, 0, 0.05);
    this.phaseTime += dt;

    const chaser = this.cats[this.chaser];
    const leader = this.cats[otherCat(this.chaser)];
    const smooth = dampFactor(10, dt);

    switch (this.phase) {
      case "chase": {
        // Leader runs lively figure-8 / curved evasion path inside the mat
        this.chaseOrbitAngle += dt * 1.48 * this.chaseDir;
        const r = 1.65 + Math.sin(this.chaseOrbitAngle * 2.1) * 0.45;
        const leaderTargetX = Math.cos(this.chaseOrbitAngle) * r;
        const leaderTargetZ =
          Math.sin(this.chaseOrbitAngle) * r * 0.85 +
          Math.sin(this.chaseOrbitAngle * 2) * 0.25;

        this.steerToward(leader, leaderTargetX, leaderTargetZ, 2.75, dt, true);

        // Chaser cuts corners slightly ahead of leader's tail
        const chaseTx = leader.x - Math.sin(leader.yaw) * 0.52;
        const chaseTz = leader.z - Math.cos(leader.yaw) * 0.52;
        this.steerToward(chaser, chaseTx, chaseTz, 2.95, dt, true);

        // Expressive chase posture
        leader.mood = "playful";
        chaser.mood = "focused";
        leader.earFlatten = lerp(leader.earFlatten, 0.42, smooth);
        chaser.earFlatten = lerp(chaser.earFlatten, 0.25, smooth);
        leader.tailLift = lerp(leader.tailLift, 0.72, smooth);
        chaser.tailLift = lerp(chaser.tailLift, 0.48, smooth);
        leader.tailWagAmp = lerp(leader.tailWagAmp, 0.85, smooth);
        chaser.tailWagAmp = lerp(chaser.tailWagAmp, 0.75, smooth);
        leader.swatLeft = lerp(leader.swatLeft, 0, smooth);
        leader.swatRight = lerp(leader.swatRight, 0, smooth);
        chaser.swatLeft = lerp(chaser.swatLeft, 0, smooth);
        chaser.swatRight = lerp(chaser.swatRight, 0, smooth);
        leader.hipWiggle = lerp(leader.hipWiggle, 0, smooth);
        chaser.hipWiggle = lerp(chaser.hipWiggle, 0, smooth);
        // Leader glances back playfully over shoulder
        leader.headYaw = lerp(leader.headYaw, 0.28 * this.chaseDir, smooth);
        leader.headPitch = lerp(leader.headPitch, 0.05, smooth);
        leader.headRoll = lerp(leader.headRoll, 0.08 * this.chaseDir, smooth);
        chaser.headYaw = lerp(chaser.headYaw, 0, smooth);
        chaser.headPitch = lerp(chaser.headPitch, -0.06, smooth);
        chaser.headRoll = lerp(chaser.headRoll, 0, smooth);

        this.keepMinimumSeparation(1.05);
        break;
      }

      case "stalk-pounce": {
        const crouchTime = 1.08;
        const dx = leader.x - chaser.x;
        const dz = leader.z - chaser.z;
        const faceLeader = Math.atan2(dx, dz);
        const faceChaser = Math.atan2(-dx, -dz);

        if (this.phaseTime < crouchTime) {
          // Chaser crouches low & wiggles rump adorably before springing!
          chaser.vx *= Math.exp(-8 * dt);
          chaser.vz *= Math.exp(-8 * dt);
          chaser.yaw = lerpAngle(chaser.yaw, faceLeader, dampFactor(12, dt));
          chaser.y = lerp(chaser.y, 0, smooth);
          chaser.rearUp = lerp(chaser.rearUp, -0.24, smooth);
          chaser.squash = lerp(chaser.squash, -0.11, smooth);
          chaser.strideAmp = lerp(chaser.strideAmp, 0.05, smooth);
          chaser.hipWiggle = Math.sin(this.phaseTime * 23) * 0.95;
          chaser.earFlatten = lerp(chaser.earFlatten, 0.12, smooth);
          chaser.tailLift = lerp(chaser.tailLift, 0.15, smooth);
          chaser.tailWagAmp = lerp(chaser.tailWagAmp, 1.05, smooth);
          chaser.mood = "focused";
          chaser.headPitch = lerp(chaser.headPitch, 0.18, smooth);
          chaser.headYaw = lerp(chaser.headYaw, 0, smooth);

          // Leader stops, turns to face chaser, ears perked & ready!
          leader.vx *= Math.exp(-6 * dt);
          leader.vz *= Math.exp(-6 * dt);
          leader.yaw = lerpAngle(leader.yaw, faceChaser, dampFactor(11, dt));
          leader.y = lerp(leader.y, 0, smooth);
          leader.rearUp = lerp(leader.rearUp, -0.06, smooth);
          leader.squash = lerp(leader.squash, -0.04, smooth);
          leader.strideAmp = lerp(leader.strideAmp, 0, smooth);
          leader.hipWiggle = lerp(leader.hipWiggle, 0, smooth);
          leader.earFlatten = lerp(leader.earFlatten, 0.3, smooth);
          leader.tailLift = lerp(leader.tailLift, 0.78, smooth);
          leader.mood = "playful";
          leader.headYaw = lerp(leader.headYaw, 0, smooth);
          leader.headRoll = lerp(leader.headRoll, 0.12, smooth);

          this.pounceStartX = chaser.x;
          this.pounceStartZ = chaser.z;
          const dist = Math.hypot(dx, dz) || 1;
          const stopShort = Math.max(0, dist - 1.28);
          this.pounceTargetX = chaser.x + (dx / dist) * stopShort;
          this.pounceTargetZ = chaser.z + (dz / dist) * stopShort;
        } else {
          // Parabolic pounce spring!
          if (!this.pounceLaunched) {
            this.pounceLaunched = true;
            this.pendingEvents.push(
              { type: "dust", x: chaser.x, z: chaser.z, scale: 1.25 },
              {
                type: "startle",
                catId: leader.id,
                x: leader.x,
                y: leader.y,
                z: leader.z,
              },
            );
          }
          const flightT = clamp(
            (this.phaseTime - crouchTime) / (this.phaseDuration - crouchTime),
            0,
            1,
          );
          chaser.x = lerp(this.pounceStartX, this.pounceTargetX, flightT);
          chaser.z = lerp(this.pounceStartZ, this.pounceTargetZ, flightT);
          chaser.y = Math.sin(flightT * Math.PI) * 0.78;
          chaser.hipWiggle = 0;
          chaser.rearUp = (0.5 - flightT) * 0.55;
          chaser.squash = Math.sin(flightT * Math.PI) * 0.14;
          chaser.strideAmp = 0.85;
          chaser.stridePhase = flightT * Math.PI * 1.4;
          chaser.swatLeft = Math.sin(flightT * Math.PI) * 0.65;
          chaser.swatRight = Math.sin(flightT * Math.PI) * 0.65;
          chaser.earFlatten = 0.55;
          chaser.mood = "duel";

          // Leader braces with a playful defensive hop!
          leader.yaw = lerpAngle(leader.yaw, faceChaser, dampFactor(14, dt));
          leader.y = Math.sin(clamp(flightT * 1.3, 0, 1) * Math.PI) * 0.24;
          leader.rearUp = lerp(leader.rearUp, 0.34, smooth);
          leader.earFlatten = lerp(leader.earFlatten, 0.75, smooth);
          leader.mood = "startled";
        }
        break;
      }

      case "bap-duel": {
        // Iconic "猫猫拳" face-off! Both cats plant ~0.92 units apart, rear up & swat rapidly!
        let midX = (chaser.x + leader.x) * 0.5;
        let midZ = (chaser.z + leader.z) * 0.5;
        const midR = Math.hypot(midX, midZ);
        if (midR > 1.45) {
          midX = (midX / midR) * 1.45;
          midZ = (midZ / midR) * 1.45;
        }
        let dx = leader.x - chaser.x;
        let dz = leader.z - chaser.z;
        let dist = Math.hypot(dx, dz);
        if (dist < 0.05) {
          dx = 1;
          dz = 0;
          dist = 1;
        }
        const nx = dx / dist;
        const nz = dz / dist;
        const duelHalfDist = 0.68;

        // Subtle rhythmic hop/shuffle around the duel center
        const swayAngle = this.phaseTime * 1.1;
        const rx =
          nx * Math.cos(swayAngle * 0.18) - nz * Math.sin(swayAngle * 0.18);
        const rz =
          nx * Math.sin(swayAngle * 0.18) + nz * Math.cos(swayAngle * 0.18);

        const chTargetX = midX - rx * duelHalfDist;
        const chTargetZ = midZ - rz * duelHalfDist;
        const ldTargetX = midX + rx * duelHalfDist;
        const ldTargetZ = midZ + rz * duelHalfDist;

        chaser.x = lerp(chaser.x, chTargetX, dampFactor(7, dt));
        chaser.z = lerp(chaser.z, chTargetZ, dampFactor(7, dt));
        leader.x = lerp(leader.x, ldTargetX, dampFactor(7, dt));
        leader.z = lerp(leader.z, ldTargetZ, dampFactor(7, dt));

        chaser.yaw = lerpAngle(
          chaser.yaw,
          Math.atan2(leader.x - chaser.x, leader.z - chaser.z),
          dampFactor(14, dt),
        );
        leader.yaw = lerpAngle(
          leader.yaw,
          Math.atan2(chaser.x - leader.x, chaser.z - leader.z),
          dampFactor(14, dt),
        );

        // Rapid alternating cat-boxing paw swats ("猫猫拳"!)
        const boxingFreq = 15.5;
        const chBeat = this.phaseTime * boxingFreq;
        const ldBeat = this.phaseTime * boxingFreq + 1.45;

        chaser.swatLeft = Math.max(0, Math.sin(chBeat)) ** 1.6;
        chaser.swatRight = Math.max(0, Math.sin(chBeat + Math.PI)) ** 1.6;
        leader.swatLeft = Math.max(0, Math.sin(ldBeat)) ** 1.6;
        leader.swatRight = Math.max(0, Math.sin(ldBeat + Math.PI)) ** 1.6;

        // Rear up playfully onto hind legs with bouncy rhythm
        chaser.rearUp = lerp(
          chaser.rearUp,
          0.46 + Math.sin(chBeat * 0.5) * 0.08,
          dampFactor(12, dt),
        );
        leader.rearUp = lerp(
          leader.rearUp,
          0.44 + Math.cos(ldBeat * 0.5) * 0.08,
          dampFactor(12, dt),
        );
        chaser.y = Math.abs(Math.sin(chBeat * 0.5)) * 0.09;
        leader.y = Math.abs(Math.cos(ldBeat * 0.5)) * 0.09;

        // Expressive weaving heads + airplane ears ("飞机耳") + whipping tails
        chaser.headYaw = Math.sin(chBeat * 0.5) * 0.16;
        leader.headYaw = -Math.sin(ldBeat * 0.5) * 0.16;
        chaser.headRoll = Math.cos(chBeat * 0.5) * 0.14;
        leader.headRoll = -Math.cos(ldBeat * 0.5) * 0.14;
        chaser.headPitch = -0.05;
        leader.headPitch = -0.05;
        chaser.bodyRoll = Math.sin(chBeat * 0.5) * 0.12;
        leader.bodyRoll = -Math.sin(ldBeat * 0.5) * 0.12;
        chaser.earFlatten = lerp(chaser.earFlatten, 0.88, smooth);
        leader.earFlatten = lerp(leader.earFlatten, 0.88, smooth);
        chaser.tailLift = lerp(chaser.tailLift, 0.75, smooth);
        leader.tailLift = lerp(leader.tailLift, 0.78, smooth);
        chaser.tailWagAmp = lerp(chaser.tailWagAmp, 1.15, smooth);
        leader.tailWagAmp = lerp(leader.tailWagAmp, 1.15, smooth);
        chaser.strideAmp = lerp(chaser.strideAmp, 0.05, smooth);
        leader.strideAmp = lerp(leader.strideAmp, 0.05, smooth);
        chaser.hipWiggle = 0;
        leader.hipWiggle = 0;
        chaser.squash = Math.sin(chBeat) * 0.04;
        leader.squash = Math.cos(ldBeat) * 0.04;
        chaser.mood = "duel";
        leader.mood = "duel";

        // Emit crisp comic impact sparks between their paws!
        this.duelSparkCooldown -= dt;
        if (this.duelSparkCooldown <= 0) {
          this.duelSparkCooldown = 0.22;
          this.pendingEvents.push({
            type: "bap-spark",
            x: (chaser.x + leader.x) * 0.5 + Math.sin(chBeat) * 0.08,
            y: 0.54 + Math.cos(chBeat) * 0.08,
            z: (chaser.z + leader.z) * 0.5 + Math.cos(chBeat) * 0.08,
            accent: Math.sin(chBeat) > 0,
          });
        }
        break;
      }

      case "tumble-spin": {
        // Tight whirlwind tail-chase around a shared pivot!
        this.tumbleAngle += dt * 4.15;
        const spinRadius = 0.68;
        const aX = this.tumbleCenterX + Math.cos(this.tumbleAngle) * spinRadius;
        const aZ = this.tumbleCenterZ + Math.sin(this.tumbleAngle) * spinRadius;
        const bX =
          this.tumbleCenterX +
          Math.cos(this.tumbleAngle + Math.PI) * spinRadius;
        const bZ =
          this.tumbleCenterZ +
          Math.sin(this.tumbleAngle + Math.PI) * spinRadius;

        this.steerToward(this.cats.blue, aX, aZ, 3.1, dt, true);
        this.steerToward(this.cats.bicolor, bX, bZ, 3.1, dt, true);

        for (const cat of [this.cats.blue, this.cats.bicolor]) {
          cat.mood = "playful";
          cat.earFlatten = lerp(cat.earFlatten, 0.62, smooth);
          cat.tailLift = lerp(cat.tailLift, 0.65, smooth);
          cat.tailWagAmp = lerp(cat.tailWagAmp, 1.0, smooth);
          cat.swatLeft = lerp(cat.swatLeft, 0.15, smooth);
          cat.swatRight = lerp(cat.swatRight, 0.15, smooth);
          cat.hipWiggle = 0;
          cat.headYaw = lerp(cat.headYaw, 0.22, smooth);
          cat.headRoll = lerp(cat.headRoll, 0.14, smooth);
        }
        break;
      }

      case "role-swap": {
        // Startled vertical "炸毛小跳" hop and agile counter-turn!
        const t = clamp(this.phaseTime / this.phaseDuration, 0, 1);
        const hop = Math.sin(t * Math.PI);

        // New chaser springs up with arched back & vertical tail, ready to counter-hunt!
        chaser.y = hop * 0.56;
        chaser.rearUp = hop * 0.28;
        chaser.squash = (hop - 0.35) * 0.14;
        chaser.tailLift = lerp(chaser.tailLift, 1.25, dampFactor(14, dt));
        chaser.earFlatten = lerp(chaser.earFlatten, 0.85, dampFactor(14, dt));
        chaser.swatLeft = hop * 0.4;
        chaser.swatRight = hop * 0.4;
        chaser.mood = "startled";
        chaser.yaw = lerpAngle(
          chaser.yaw,
          Math.atan2(leader.x - chaser.x, leader.z - chaser.z),
          dampFactor(12, dt),
        );

        // Former chaser (now fleeing leader) darts outward!
        const escapeAngle = Math.atan2(
          leader.z - chaser.z,
          leader.x - chaser.x,
        );
        const escapeX = leader.x + Math.cos(escapeAngle) * 1.4;
        const escapeZ = leader.z + Math.sin(escapeAngle) * 1.4;
        this.steerToward(leader, escapeX, escapeZ, 2.8, dt, true);
        leader.mood = "playful";
        leader.swatLeft = lerp(leader.swatLeft, 0, smooth);
        leader.swatRight = lerp(leader.swatRight, 0, smooth);
        leader.earFlatten = lerp(leader.earFlatten, 0.45, smooth);
        break;
      }

      case "catch-breath": {
        // Adorable momentary pause: both cats face each other, breathing & twitching tails
        const dx = leader.x - chaser.x;
        const dz = leader.z - chaser.z;
        const angleC = Math.atan2(dx, dz);
        const angleL = Math.atan2(-dx, -dz);

        for (const [cat, face] of [
          [chaser, angleC],
          [leader, angleL],
        ] as const) {
          cat.vx *= Math.exp(-8 * dt);
          cat.vz *= Math.exp(-8 * dt);
          cat.yaw = lerpAngle(cat.yaw, face, dampFactor(9, dt));
          cat.y = lerp(cat.y, 0, smooth);
          cat.rearUp = lerp(cat.rearUp, 0.08, smooth);
          cat.bodyRoll = lerp(cat.bodyRoll, 0, smooth);
          cat.squash =
            Math.sin(this.phaseTime * 5.2 + (cat.id === "blue" ? 0 : 1.2)) *
            0.032;
          cat.strideAmp = lerp(cat.strideAmp, 0, smooth);
          cat.swatLeft = lerp(cat.swatLeft, 0, smooth);
          cat.swatRight = lerp(cat.swatRight, 0, smooth);
          cat.hipWiggle = 0;
          cat.earFlatten = lerp(cat.earFlatten, 0.05, smooth);
          cat.tailLift = lerp(cat.tailLift, 0.62, smooth);
          cat.tailWagAmp = lerp(cat.tailWagAmp, 0.55, smooth);
          cat.headYaw = lerp(cat.headYaw, 0, smooth);
          cat.headPitch = lerp(cat.headPitch, 0.05, smooth);
          cat.headRoll =
            Math.sin(this.phaseTime * 2.4) *
            0.12 *
            (cat.id === "blue" ? 1 : -1);
          cat.mood = "rest";
        }
        break;
      }

      case "ball-scramble": {
        // Both cats sprint eagerly toward the tossed yarn ball from opposite flanks!
        const blueDist = this.steerToward(
          this.cats.blue,
          this.ball.x - 0.18,
          this.ball.z,
          3.2,
          dt,
          true,
        );
        const biDist = this.steerToward(
          this.cats.bicolor,
          this.ball.x + 0.18,
          this.ball.z,
          3.2,
          dt,
          true,
        );

        for (const cat of [this.cats.blue, this.cats.bicolor]) {
          cat.mood = "focused";
          cat.earFlatten = lerp(cat.earFlatten, 0.22, smooth);
          cat.tailLift = lerp(cat.tailLift, 0.82, smooth);
          cat.tailWagAmp = lerp(cat.tailWagAmp, 1.0, smooth);
          cat.swatLeft = lerp(cat.swatLeft, 0, smooth);
          cat.swatRight = lerp(cat.swatRight, 0, smooth);
          cat.hipWiggle = 0;
          cat.headYaw = lerp(cat.headYaw, 0, smooth);
          cat.headRoll = lerp(cat.headRoll, 0, smooth);
        }

        this.keepMinimumSeparation(1.05);

        // Once both cats converge near the ball, break into an instant cat-boxing duel over it!
        if (blueDist < 0.72 && biDist < 0.72 && this.phaseTime > 0.65) {
          this.enterPhase("bap-duel", 2.5);
        }
        break;
      }
    }

    this.updateBall(dt);
    this.updateBlinksAndTails(dt);

    if (this.phaseTime >= this.phaseDuration) {
      this.advancePhase();
    }

    const events = this.pendingEvents;
    this.pendingEvents = [];

    return {
      poses: {
        blue: toCatPose(this.cats.blue),
        bicolor: toCatPose(this.cats.bicolor),
      },
      ball: { ...this.ball },
      events,
      status: this.getStatus(),
    };
  }
}
