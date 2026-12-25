import { describe, expect, it } from "vitest";
import {
  BLUE_RETREAT_DURATION,
  BLUE_RUN_DURATION,
  BLUE_TAIL_UP_DURATION,
  beginCordPull,
  createInitialSceneState,
  endCordPull,
  PULL_TRIGGER_THRESHOLD,
  sampleBlueCatPose,
  sampleTabbyPose,
  setCordHovered,
  stepSceneState,
  TABBY_STRETCH_END,
  triggerQuickCordPull,
  updateCordDrag,
} from "../../src/lib/cat-scene/lamp-state";
import {
  computeLoungePlacement,
  resolveDropSpot,
} from "../../src/lib/cat-scene/lounge-state";

describe("lounge scene placement & drag-drop resolution", () => {
  it("places the corner orange cat bed on the left, vintage lamp and rug on the right, and blue cat trotting from right rug to mid-foreground", () => {
    const layout = computeLoungePlacement(16 / 10);

    expect(layout.sofa.x).toBeLessThan(0);
    expect(layout.sofaSeat.y).toBeGreaterThan(0.2);
    expect(layout.lamp.x).toBeGreaterThan(0);
    expect(layout.rug.x).toBeGreaterThan(0);
    expect(layout.bluePath.startX).toBeGreaterThan(0.5);
    expect(layout.bluePath.startZ).toBeLessThan(-1);
    expect(layout.bluePath.endZ).toBeGreaterThan(1);
  });

  it("drops the tabby onto the floor when dragged off the cat bed, and snaps her back onto the cushion when returned", () => {
    const layout = computeLoungePlacement(1.6);

    const belowSofa = resolveDropSpot(
      "tabby",
      layout.sofa.x,
      layout.sofa.z + 1.0,
      layout.sofaSeat,
      1.6,
    );
    expect(belowSofa.onSofa).toBe(false);
    expect(belowSofa.y).toBe(0);

    const backOnSofa = resolveDropSpot(
      "tabby",
      layout.sofaSeat.x + 0.1,
      layout.sofaSeat.z,
      layout.sofaSeat,
      1.6,
    );
    expect(backOnSofa.onSofa).toBe(true);
    expect(backOnSofa.y).toBe(layout.sofaSeat.y);
  });

  it("adapts camera distance and bounds cleanly on narrow portrait screens", () => {
    const desktop = computeLoungePlacement(1.6);
    const mobile = computeLoungePlacement(0.5);

    expect(mobile.cameraRadius).toBeGreaterThan(desktop.cameraRadius);
    expect(Math.abs(mobile.sofa.x)).toBeLessThan(Math.abs(desktop.sofa.x));
    expect(Math.abs(mobile.lamp.x)).toBeLessThan(Math.abs(desktop.lamp.x));
  });
});

describe("dusk-to-lamp pull-cord & dual-cat choreography state machine", () => {
  const layout = computeLoungePlacement(1.6);

  it("starts in dusk standby with lamp off, tabby curled up sleeping, and blue cat crouching in midground", () => {
    const state = createInitialSceneState();
    expect(state.lampOn).toBe(false);
    expect(state.lampGlow).toBe(0);
    expect(state.tabbyPhase).toBe("sleeping");
    expect(state.bluePhase).toBe("crouching");

    const tabbyPose = sampleTabbyPose(state);
    expect(tabbyPose.isSleeping).toBe(true);
    expect(tabbyPose.frameA).toBe(0);

    const bluePose = sampleBlueCatPose(state, layout.bluePath);
    expect(bluePose.z).toBeCloseTo(layout.bluePath.startZ, 3);
    expect(bluePose.frameIndex).toBe(0);
    expect(bluePose.useLookUpSprite).toBe(false);
    expect(bluePose.eyeGlint).toBeGreaterThan(0);
  });

  it("gives subtle sway and hover glow feedback when hovering the pull-cord", () => {
    const state = createInitialSceneState();
    setCordHovered(state, true);
    expect(state.cordSwayVelocity).toBeGreaterThan(0);
    for (let i = 0; i < 15; i += 1) {
      stepSceneState(state, 0.02, false);
    }
    expect(state.cordHoverGlow).toBeGreaterThan(0.8);
  });

  it("triggers synchronized tabby wake/stretch and blue cat tail-up foreground run when cord is pulled down", () => {
    const state = createInitialSceneState();
    beginCordPull(state);

    // Partial pull below threshold does not switch lamp
    updateCordDrag(state, PULL_TRIGGER_THRESHOLD - 0.12, 0.04, false);
    expect(state.lampOn).toBe(false);
    expect(state.tabbyPhase).toBe("sleeping");
    expect(state.bluePhase).toBe("crouching");

    // Pull past click threshold -> lamp turns ON, tabby ears twitch, blue cat pops tail straight up!
    updateCordDrag(state, PULL_TRIGGER_THRESHOLD + 0.16, 0.05, false);
    expect(state.lampOn).toBe(true);
    expect(state.tabbyPhase).toBe("ear_twitch");
    expect(state.bluePhase).toBe("tail_up");

    // Further pull in the same drag must not double-toggle
    updateCordDrag(state, 0.95, 0.06, false);
    expect(state.lampOn).toBe(true);
    endCordPull(state);

    const seenTabbyPhases = new Set<string>([state.tabbyPhase]);
    const seenBluePhases = new Set<string>([state.bluePhase]);
    const seenBlueRunFrames = new Set<number>();
    let sawEarTwitch = false;
    let sawStretch = false;
    let sawBlueArrived = false;
    let prevBlueZ = layout.bluePath.startZ;

    const totalSec =
      Math.max(TABBY_STRETCH_END, BLUE_TAIL_UP_DURATION + BLUE_RUN_DURATION) +
      0.4;
    const steps = Math.ceil(totalSec / 0.02);

    for (let i = 0; i < steps; i += 1) {
      stepSceneState(state, 0.02, false);
      seenTabbyPhases.add(state.tabbyPhase);
      seenBluePhases.add(state.bluePhase);
      if (state.blueJustArrived) sawBlueArrived = true;

      const tPose = sampleTabbyPose(state);
      if (Math.abs(tPose.earTwitch) > 0.2) sawEarTwitch = true;
      if (tPose.stretchFactor > 0.6) sawStretch = true;

      const bPose = sampleBlueCatPose(state, layout.bluePath);
      if (state.bluePhase === "running") {
        seenBlueRunFrames.add(bPose.frameIndex);
        expect(bPose.z).toBeGreaterThanOrEqual(prevBlueZ - 1e-6);
        prevBlueZ = bPose.z;
      }
    }

    expect(sawEarTwitch).toBe(true);
    expect(sawStretch).toBe(true);
    expect(seenTabbyPhases.has("ear_twitch")).toBe(true);
    expect(seenTabbyPhases.has("waking")).toBe(true);
    expect(seenTabbyPhases.has("stretching")).toBe(true);
    expect(seenTabbyPhases.has("awake")).toBe(true);

    expect(sawBlueArrived).toBe(true);
    expect(seenBluePhases.has("tail_up")).toBe(true);
    expect(seenBluePhases.has("running")).toBe(true);
    expect(seenBluePhases.has("looking_up")).toBe(true);
    // Light alternating trotting steps cycle through gather (1), left step (2), right step (4)
    expect(seenBlueRunFrames.has(1)).toBe(true);
    expect(seenBlueRunFrames.has(2)).toBe(true);
    expect(seenBlueRunFrames.has(4)).toBe(true);

    expect(state.lampGlow).toBeGreaterThan(0.95);
    expect(state.cordPull).toBeCloseTo(0, 2);

    const finalBlue = sampleBlueCatPose(state, layout.bluePath);
    expect(finalBlue.useLookUpSprite).toBe(true);
    expect(finalBlue.curiousTilt).toBeGreaterThan(0);
    expect(finalBlue.z).toBeCloseTo(layout.bluePath.endZ, 2);
  });

  it("supports quick click pull to toggle lamp on/off and resets both cats smoothly to dusk standby", () => {
    const state = createInitialSceneState();
    triggerQuickCordPull(state, false);

    for (let i = 0; i < 210; i += 1) {
      stepSceneState(state, 0.02, false);
    }
    expect(state.lampOn).toBe(true);
    expect(state.tabbyPhase).toBe("awake");
    expect(state.bluePhase).toBe("looking_up");

    // Quick-pull again to turn lamp OFF
    triggerQuickCordPull(state, false);
    const retreatSteps = Math.ceil((0.4 + BLUE_RETREAT_DURATION + 0.6) / 0.02);
    for (let i = 0; i < retreatSteps; i += 1) {
      stepSceneState(state, 0.02, false);
    }

    expect(state.lampOn).toBe(false);
    expect(state.lampGlow).toBeLessThan(0.08);
    expect(state.tabbyPhase).toBe("sleeping");
    expect(state.bluePhase).toBe("crouching");
    expect(state.blueProgress).toBe(0);
  });

  it("snaps both cats and lighting cleanly when reducedMotion is enabled", () => {
    const state = createInitialSceneState();
    triggerQuickCordPull(state, true);
    expect(state.lampOn).toBe(true);
    expect(state.lampGlow).toBe(1);
    expect(state.tabbyPhase).toBe("awake");
    expect(state.bluePhase).toBe("looking_up");

    triggerQuickCordPull(state, true);
    expect(state.lampOn).toBe(false);
    expect(state.lampGlow).toBe(0);
    expect(state.tabbyPhase).toBe("sleeping");
    expect(state.bluePhase).toBe("crouching");
  });
});
