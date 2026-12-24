import { describe, expect, it } from "vitest";
import { CatChoreographyEngine } from "../../src/lib/cat-scene/choreography";
import type {
  ChoreographyPhase,
  SimEvent,
} from "../../src/lib/cat-scene/types";

describe("CatChoreographyEngine", () => {
  it("cycles through chase, stalk-pounce, bap-duel, and role-swap so both cats take turns chasing", () => {
    const engine = new CatChoreographyEngine();
    const seenPhases = new Set<ChoreographyPhase>();
    const seenChasers = new Set<string>();
    const eventTypes = new Set<SimEvent["type"]>();

    // Simulate ~16 seconds at 30fps
    for (let i = 0; i < 480; i += 1) {
      const out = engine.step(1 / 30);
      seenPhases.add(out.status.phase);
      seenChasers.add(out.status.chaser);
      for (const ev of out.events) {
        eventTypes.add(ev.type);
      }

      // Both cats stay comfortably within the circular paper mat
      for (const pose of [out.poses.blue, out.poses.bicolor]) {
        expect(Math.hypot(pose.x, pose.z)).toBeLessThanOrEqual(2.55);
        expect(Number.isFinite(pose.x)).toBe(true);
        expect(Number.isFinite(pose.y)).toBe(true);
        expect(Number.isFinite(pose.z)).toBe(true);
        expect(Number.isFinite(pose.yaw)).toBe(true);
      }
    }

    expect(seenPhases.has("chase")).toBe(true);
    expect(seenPhases.has("stalk-pounce")).toBe(true);
    expect(seenPhases.has("bap-duel")).toBe(true);
    expect(seenPhases.has("role-swap")).toBe(true);
    expect(seenChasers).toEqual(new Set(["blue", "bicolor"]));
    expect(eventTypes.has("dust")).toBe(true);
    expect(eventTypes.has("bap-spark")).toBe(true);
    expect(eventTypes.has("startle")).toBe(true);
  });

  it("tosses the yarn ball inside arena bounds and sends both cats scrambling into a duel", () => {
    const engine = new CatChoreographyEngine();
    engine.tossBallTo(9.0, -4.0);

    expect(engine.getStatus().phase).toBe("ball-scramble");
    expect(engine.getStatus().label).toContain("毛线球");

    let reachedDuel = false;
    for (let i = 0; i < 120; i += 1) {
      const out = engine.step(1 / 30);
      expect(Math.hypot(out.ball.x, out.ball.z)).toBeLessThanOrEqual(2.5);
      if (out.status.phase === "bap-duel") {
        reachedDuel = true;
        break;
      }
    }
    expect(reachedDuel).toBe(true);
  });

  it("triggers alternating front-paw boxing swats during bap-duel and startled hop on pokeCat", () => {
    const engine = new CatChoreographyEngine();
    engine.triggerDuel();
    expect(engine.getStatus().phase).toBe("bap-duel");

    let maxSwat = 0;
    for (let i = 0; i < 40; i += 1) {
      const out = engine.step(1 / 30);
      maxSwat = Math.max(
        maxSwat,
        out.poses.blue.swatLeft,
        out.poses.blue.swatRight,
        out.poses.bicolor.swatLeft,
        out.poses.bicolor.swatRight,
      );
    }
    expect(maxSwat).toBeGreaterThan(0.7);

    engine.pokeCat("bicolor");
    const poked = engine.step(0.05);
    expect(poked.status.phase).toBe("role-swap");
    expect(poked.status.chaser).toBe("bicolor");
    expect(poked.events.some((e) => e.type === "startle")).toBe(true);
  });
});
