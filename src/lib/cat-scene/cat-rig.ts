import * as THREE from "three";
import {
  createBicolorBodyTexture,
  createBicolorHeadTexture,
  createBlueBodyTexture,
  createBlueHeadTexture,
} from "./textures";
import type { CatId, CatMood, CatPose, StagePalette } from "./types";

/**
 * Averages vertex normals across coincident positions (e.g. UV seams on spheres)
 * so inverted-hull ink outlines extrude seamlessly with zero seam splits.
 */
function smoothCoincidentNormals(geometry: THREE.BufferGeometry): void {
  geometry.computeVertexNormals();
  const pos = geometry.getAttribute("position");
  const norm = geometry.getAttribute("normal");
  const buckets = new Map<string, number[]>();

  for (let i = 0; i < pos.count; i += 1) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const list = buckets.get(key);
    if (list) {
      list.push(i);
    } else {
      buckets.set(key, [i]);
    }
  }

  for (const indices of buckets.values()) {
    if (indices.length <= 1) continue;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const idx of indices) {
      sx += norm.getX(idx);
      sy += norm.getY(idx);
      sz += norm.getZ(idx);
    }
    const len = Math.hypot(sx, sy, sz) || 1;
    sx /= len;
    sy /= len;
    sz /= len;
    for (const idx of indices) {
      norm.setXYZ(idx, sx, sy, sz);
    }
  }
  norm.needsUpdate = true;
}

/**
 * Creates a clean inverted-hull ink outline mesh by extruding each vertex along
 * its smoothed normal.
 */
function createOutlineGeometry(
  source: THREE.BufferGeometry,
  thickness: number,
): THREE.BufferGeometry {
  const clone = source.clone();
  smoothCoincidentNormals(clone);
  const pos = clone.getAttribute("position");
  const norm = clone.getAttribute("normal");
  for (let i = 0; i < pos.count; i += 1) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * thickness,
      pos.getY(i) + norm.getY(i) * thickness,
      pos.getZ(i) + norm.getZ(i) * thickness,
    );
  }
  pos.needsUpdate = true;
  return clone;
}

/**
 * Sculpted single-mesh British Shorthair apple head with iconic puffy cheeks ("发腮")
 * and a softly rounded short muzzle.
 */
function createBshHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.285, 32, 24);
  const pos = geo.getAttribute("position");

  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;

    // Iconic round wide British Shorthair skull
    x *= 1.15;
    y *= 0.99;
    z *= 1.03;

    // Puffy lower cheeks ("发腮")
    const cheekBand = Math.exp(-((ny + 0.24) ** 2) / 0.13);
    const frontFactor = Math.max(0, (nz + 0.35) / 1.35);
    const cheekPuff = cheekBand * frontFactor;
    x *= 1 + 0.15 * cheekPuff;
    z += 0.018 * cheekPuff * Math.abs(nx);

    // Subtle short-muzzle puff right under nose
    const muzzlePuff =
      Math.exp(-((ny + 0.19) ** 2) / 0.045) *
      Math.exp(-(nx * nx) / 0.09) *
      Math.max(0, nz);
    z += 0.022 * muzzlePuff;

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  smoothCoincidentNormals(geo);
  return geo;
}

/**
 * Sculpted single-mesh chubby British Shorthair loaf body.
 */
function createBshBodyGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.31, 28, 22);
  const pos = geo.getAttribute("position");

  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const ny = y / len;
    const nz = z / len;

    // Plump oval torso elongated along Z (chest +Z, rump -Z)
    x *= 1.04;
    y *= 0.92;
    z *= 1.32;

    // Slightly fuller chest & rounded haunches
    const rumpPlump = Math.max(0, -nz) * 0.08;
    const chestPlump = Math.max(0, nz) * 0.05;
    x *= 1 + rumpPlump + chestPlump;

    // Softly flattened belly underside
    if (ny < -0.25) {
      y += (-ny - 0.25) * 0.032;
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  smoothCoincidentNormals(geo);
  return geo;
}

/**
 * Small rounded triangular British Shorthair ear geometry.
 */
function createBshEarGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.092, 0.165, 16, 6);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Softly round the tip so BSH ears aren't needle-sharp
    const normalizedY = (y + 0.0825) / 0.165;
    if (normalizedY > 0.72) {
      const t = (normalizedY - 0.72) / 0.28;
      y -= t * t * 0.022;
      x *= 1 + t * 0.35;
      z *= 1 + t * 0.35;
    }
    // Flatten ear slightly front-to-back
    z *= 0.68;
    // Shift base so pivot sits near ear root
    pos.setXYZ(i, x, y + 0.068, z);
  }
  pos.needsUpdate = true;
  smoothCoincidentNormals(geo);
  return geo;
}

function createTubeFromPoints(
  points: readonly [number, number, number][],
  radius: number,
  tubularSegments = 12,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, 6, false);
}

interface EyeParts {
  group: THREE.Group;
  pupil: THREE.Mesh;
  lid: THREE.Mesh;
  brow: THREE.Mesh;
}

export interface CatRig {
  readonly id: CatId;
  readonly root: THREE.Group;
  readonly hitTarget: THREE.Mesh;
  applyPose(pose: CatPose): void;
  applyTheme(palette: StagePalette): void;
  dispose(): void;
}

const OUTLINE_THICKNESS = 0.017;

export function createCatRig(
  id: CatId,
  palette: StagePalette,
  gradientMap: THREE.DataTexture,
): CatRig {
  const isBicolor = id === "bicolor";
  const bodyScaleFactor = isBicolor ? 0.985 : 1.035;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  let headTex: THREE.CanvasTexture = isBicolor
    ? createBicolorHeadTexture(palette)
    : createBlueHeadTexture(palette);
  let bodyTex: THREE.CanvasTexture = isBicolor
    ? createBicolorBodyTexture(palette)
    : createBlueBodyTexture(palette);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Materials
  const outlineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.inkOutline,
      side: THREE.BackSide,
    }),
  );
  const inkSolidMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.inkOutline,
    }),
  );
  const headMat = trackMat(
    new THREE.MeshToonMaterial({
      map: headTex,
      gradientMap,
    }),
  );
  const bodyMat = trackMat(
    new THREE.MeshToonMaterial({
      map: bodyTex,
      gradientMap,
    }),
  );
  const blueFurMat = trackMat(
    new THREE.MeshToonMaterial({
      color: isBicolor ? palette.bicolorBlue : palette.blueCoat,
      gradientMap,
    }),
  );
  const pawFurMat = trackMat(
    new THREE.MeshToonMaterial({
      color: isBicolor ? palette.bicolorWhite : palette.blueCoat,
      gradientMap,
    }),
  );
  const innerEarMat = trackMat(
    new THREE.MeshToonMaterial({
      color: isBicolor ? palette.bicolorNose : palette.blueNose,
      gradientMap,
    }),
  );
  const noseMat = trackMat(
    new THREE.MeshToonMaterial({
      color: isBicolor ? palette.bicolorNose : palette.blueNose,
      gradientMap,
    }),
  );
  const eyeIrisMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isBicolor ? palette.bicolorEye : palette.blueEye,
    }),
  );
  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.pupil,
    }),
  );
  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fffdf8",
    }),
  );
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: palette.shadowColor,
      transparent: true,
      opacity: palette.shadowOpacity,
      depthWrite: false,
    }),
  );
  const hitMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );

  const addOutlinedMesh = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    outlineThickness = OUTLINE_THICKNESS,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    const outlineGeo = trackGeo(
      createOutlineGeometry(geometry, outlineThickness),
    );
    const outlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
    outlineMesh.renderOrder = -1;
    mesh.add(outlineMesh);
    parent.add(mesh);
    return mesh;
  };

  // Root sits on floor (y = 0); ground shadow stays pinned on floor while cat jumps!
  const root = new THREE.Group();
  root.name = `cat-${id}`;

  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.46, 28));
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.008;
  root.add(shadowMesh);

  // Moving character container (hops in Y, scales slightly by breed size)
  const rigGroup = new THREE.Group();
  rigGroup.scale.setScalar(bodyScaleFactor);
  root.add(rigGroup);

  // Invisible generous raycast sphere for clicking/booping the cat
  const hitGeo = trackGeo(new THREE.SphereGeometry(0.56, 12, 10));
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.position.set(0, 0.45, 0.05);
  hitTarget.userData = { catId: id };
  rigGroup.add(hitTarget);

  // Body pivot centered near hind haunches so rearing up looks natural
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.365, -0.06);
  rigGroup.add(bodyPivot);

  const bodyGeo = trackGeo(createBshBodyGeometry());
  const bodyMesh = addOutlinedMesh(bodyPivot, bodyGeo, bodyMat, 0.018);
  bodyMesh.position.set(0, 0.02, 0.07);

  // Head pivot at front-top of torso
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.235, 0.34);
  bodyPivot.add(headPivot);

  const headGeo = trackGeo(createBshHeadGeometry());
  addOutlinedMesh(headPivot, headGeo, headMat, 0.018);

  // Ears (left +X, right -X) with recessed flat pink inner ear tucked cleanly on front face
  const earGeo = trackGeo(createBshEarGeometry());
  const innerEarShape = new THREE.Shape();
  innerEarShape.moveTo(-0.042, 0.01);
  innerEarShape.quadraticCurveTo(0, 0.115, 0.042, 0.01);
  innerEarShape.quadraticCurveTo(0, 0.0, -0.042, 0.01);
  const innerEarGeo = trackGeo(new THREE.ShapeGeometry(innerEarShape, 8));

  const buildEar = (side: 1 | -1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.2, 0.215, 0.015);
    pivot.rotation.set(0.11, side * 0.14, -side * 0.26);
    addOutlinedMesh(pivot, earGeo, blueFurMat, 0.014);

    const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
    inner.position.set(0, 0.016, 0.056);
    inner.rotation.x = -0.34;
    pivot.add(inner);

    headPivot.add(pivot);
    return pivot;
  };
  const leftEar = buildEar(1);
  const rightEar = buildEar(-1);

  // Eyes (round expressive BSH amber/honey eyes with ink rim, pupil, sparkle & blinking lid)
  const eyeRimGeo = trackGeo(new THREE.SphereGeometry(0.066, 16, 14));
  eyeRimGeo.scale(1, 1, 0.42);
  const eyeIrisGeo = trackGeo(new THREE.SphereGeometry(0.056, 16, 14));
  eyeIrisGeo.scale(1, 1, 0.46);
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.032, 12, 12));
  pupilGeo.scale(0.95, 1.08, 0.5);
  const sparkleBigGeo = trackGeo(new THREE.SphereGeometry(0.013, 8, 8));
  const sparkleSmallGeo = trackGeo(new THREE.SphereGeometry(0.007, 8, 8));
  const lidGeo = trackGeo(
    new THREE.SphereGeometry(0.072, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
  );
  lidGeo.scale(1.02, 1.0, 0.52);

  const buildEye = (side: 1 | -1): EyeParts => {
    const group = new THREE.Group();
    group.position.set(side * 0.122, 0.028, 0.262);
    group.rotation.y = side * 0.28;
    group.rotation.x = -0.05;

    const rim = new THREE.Mesh(eyeRimGeo, inkSolidMat);
    group.add(rim);

    const iris = new THREE.Mesh(eyeIrisGeo, eyeIrisMat);
    iris.position.z = 0.009;
    group.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.z = 0.022;
    group.add(pupil);

    const sparkle1 = new THREE.Mesh(sparkleBigGeo, catchlightMat);
    sparkle1.position.set(side * -0.016 + 0.014, 0.019, 0.036);
    group.add(sparkle1);

    const sparkle2 = new THREE.Mesh(sparkleSmallGeo, catchlightMat);
    sparkle2.position.set(-0.018, -0.018, 0.034);
    group.add(sparkle2);

    const lid = new THREE.Mesh(lidGeo, blueFurMat);
    lid.position.set(0, 0.004, 0.014);
    lid.scale.set(1, 0.06, 1);
    lid.visible = false;
    group.add(lid);

    // Expressive minimalist ink brow stroke (appears during playful duel!)
    const browGeo = trackGeo(
      createTubeFromPoints(
        [
          [-side * 0.048, 0.068, 0.025],
          [0, 0.082, 0.028],
          [side * 0.044, 0.088, 0.022],
        ],
        0.0062,
        6,
      ),
    );
    const brow = new THREE.Mesh(browGeo, inkSolidMat);
    brow.visible = false;
    group.add(brow);

    headPivot.add(group);
    return { group, pupil, lid, brow };
  };
  const leftEye = buildEye(1);
  const rightEye = buildEye(-1);

  // Cute tiny inverted-triangle nose
  const noseGeo = trackGeo(new THREE.SphereGeometry(0.028, 12, 10));
  noseGeo.scale(1.25, 0.85, 0.75);
  const noseMesh = addOutlinedMesh(headPivot, noseGeo, noseMat, 0.008);
  noseMesh.position.set(0, -0.032, 0.305);

  // Hand-drawn ink "ω" smile under the nose
  const mouthLeftGeo = trackGeo(
    createTubeFromPoints(
      [
        [0, -0.052, 0.304],
        [0.012, -0.076, 0.302],
        [0.032, -0.082, 0.296],
        [0.052, -0.068, 0.289],
      ],
      0.0058,
      10,
    ),
  );
  const mouthRightGeo = trackGeo(
    createTubeFromPoints(
      [
        [0, -0.052, 0.304],
        [-0.012, -0.076, 0.302],
        [-0.032, -0.082, 0.296],
        [-0.052, -0.068, 0.289],
      ],
      0.0058,
      10,
    ),
  );
  headPivot.add(new THREE.Mesh(mouthLeftGeo, inkSolidMat));
  headPivot.add(new THREE.Mesh(mouthRightGeo, inkSolidMat));

  // Crisp 3-per-side hand-drawn ink whiskers (thin TubeGeometry so line weight stays consistent)
  for (const side of [1, -1] as const) {
    const whiskerConfigs: readonly { y0: number; y1: number; z1: number }[] = [
      { y0: -0.035, y1: -0.015, z1: 0.23 },
      { y0: -0.055, y1: -0.055, z1: 0.21 },
      { y0: -0.074, y1: -0.095, z1: 0.22 },
    ];
    for (const w of whiskerConfigs) {
      const whiskerGeo = trackGeo(
        createTubeFromPoints(
          [
            [side * 0.165, w.y0, 0.255],
            [side * 0.255, (w.y0 + w.y1) * 0.5, 0.24],
            [side * 0.34, w.y1, w.z1],
          ],
          0.0046,
          8,
        ),
      );
      headPivot.add(new THREE.Mesh(whiskerGeo, inkSolidMat));
    }
  }

  // Articulated short plush BSH legs (white mittens on bicolor, blue-grey on blue)
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.14, 8, 14));
  const buildLeg = (x: number, y: number, z: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const mesh = addOutlinedMesh(pivot, legGeo, pawFurMat, 0.015);
    mesh.position.y = -0.11;
    bodyPivot.add(pivot);
    return pivot;
  };
  const frontLeftLeg = buildLeg(0.155, -0.1, 0.25);
  const frontRightLeg = buildLeg(-0.155, -0.1, 0.25);
  const hindLeftLeg = buildLeg(0.165, -0.1, -0.18);
  const hindRightLeg = buildLeg(-0.165, -0.1, -0.18);

  // 4-segment articulated thick British Shorthair tail
  const tailSegments: THREE.Group[] = [];
  const tailRadii = [0.064, 0.058, 0.053, 0.048];
  const segLen = 0.132;
  let parentTail: THREE.Object3D = bodyPivot;

  for (let i = 0; i < tailRadii.length; i += 1) {
    const segGroup = new THREE.Group();
    if (i === 0) {
      segGroup.position.set(0, 0.095, -0.33);
    } else {
      segGroup.position.set(0, 0, -segLen);
    }
    const r = tailRadii[i] ?? 0.05;
    const segGeo = trackGeo(new THREE.CapsuleGeometry(r, segLen * 0.72, 6, 12));
    segGeo.rotateX(Math.PI / 2);
    const segMesh = addOutlinedMesh(segGroup, segGeo, blueFurMat, 0.014);
    segMesh.position.z = -segLen * 0.48;
    parentTail.add(segGroup);
    tailSegments.push(segGroup);
    parentTail = segGroup;
  }

  let lastMood: CatMood | null = null;

  const updateMoodVisuals = (mood: CatMood, blink: number): void => {
    const blinkClamped = Math.max(0, Math.min(1, blink));
    const showLid = blinkClamped > 0.08;
    const showDuelBrow = mood === "duel";

    for (const [, eye] of [
      [1, leftEye],
      [-1, rightEye],
    ] as const) {
      if (mood !== lastMood) {
        if (mood === "startled") {
          eye.pupil.scale.set(1.24, 1.24, 1);
        } else if (mood === "duel") {
          eye.pupil.scale.set(1.12, 1.15, 1);
        } else if (mood === "focused") {
          eye.pupil.scale.set(1.16, 1.16, 1);
        } else {
          eye.pupil.scale.set(1.02, 1.02, 1);
        }
      }

      eye.brow.visible = showDuelBrow;
      eye.lid.visible = showLid;
      if (showLid) {
        eye.lid.scale.set(1.02, 0.08 + blinkClamped * 1.18, 1.02);
        eye.lid.rotation.z = 0;
      }
    }
    lastMood = mood;
  };

  const applyPose = (pose: CatPose): void => {
    root.position.set(pose.x, 0, pose.z);
    root.rotation.y = pose.yaw;

    // Ground shadow shrinks & softens as cat leaps into the air
    const airFactor = Math.max(0.45, 1 - pose.y * 0.42);
    shadowMesh.scale.set(airFactor * 1.05, airFactor * 1.25, 1);
    shadowMat.opacity = palette.shadowOpacity * airFactor;

    rigGroup.position.y = pose.y;

    // Gentle elastic squash & stretch
    const sy = 1 + pose.squash;
    const sxz = 1 - pose.squash * 0.48;
    bodyPivot.scale.set(sxz, sy, 1 - pose.squash * 0.25);

    // Body orientation (rearUp > 0 lifts +Z chest/head upward => rotation.x < 0)
    bodyPivot.rotation.set(-pose.rearUp, pose.hipWiggle * 0.22, pose.bodyRoll);
    bodyPivot.position.x = pose.hipWiggle * 0.045;

    // Head look, bounce & compensation when rearing up
    headPivot.rotation.set(
      pose.headPitch + pose.rearUp * 0.58,
      pose.headYaw - pose.hipWiggle * 0.16,
      pose.headRoll,
    );

    // Expressive ears: perked vs airplane ears ("飞机耳")
    const flat = Math.max(0, Math.min(1, pose.earFlatten));
    leftEar.rotation.set(
      0.11 - flat * 0.28,
      0.14 - flat * 0.25,
      -0.26 - flat * 0.62,
    );
    rightEar.rotation.set(
      0.11 - flat * 0.28,
      -0.14 + flat * 0.25,
      0.26 + flat * 0.62,
    );

    // Quadruped bounding gallop stride + cat-boxing front paw swats ("猫猫拳")
    const frontSwing = Math.sin(pose.stridePhase) * pose.strideAmp * 0.72;
    const frontOffset =
      Math.sin(pose.stridePhase + 0.45) * pose.strideAmp * 0.72;
    const hindSwing =
      Math.sin(pose.stridePhase + Math.PI) * pose.strideAmp * 0.72;
    const hindOffset =
      Math.sin(pose.stridePhase + Math.PI + 0.45) * pose.strideAmp * 0.72;

    // Front legs: blend locomotion swing with expressive boxing swats ("猫猫拳"!)
    const baseBoxLift = pose.rearUp * 0.96;
    frontLeftLeg.rotation.set(
      frontSwing - baseBoxLift - pose.swatLeft * 1.35,
      -pose.swatLeft * 0.24,
      -pose.swatLeft * 0.16,
    );
    frontRightLeg.rotation.set(
      frontOffset - baseBoxLift - pose.swatRight * 1.35,
      pose.swatRight * 0.24,
      pose.swatRight * 0.16,
    );

    // Hind legs: counter-rotate smoothly when rearing up so paws remain planted
    hindLeftLeg.rotation.set(hindSwing + pose.rearUp * 0.72, 0, 0);
    hindRightLeg.rotation.set(hindOffset + pose.rearUp * 0.72, 0, 0);

    // 4-segment waving BSH tail
    for (let i = 0; i < tailSegments.length; i += 1) {
      const seg = tailSegments[i];
      if (!seg) continue;
      const sway =
        Math.sin(pose.tailWagPhase - i * 0.78) *
        pose.tailWagAmp *
        (0.24 + i * 0.11);
      if (i === 0) {
        seg.rotation.set(pose.tailLift, sway, 0);
      } else {
        seg.rotation.set(0.12 + (i === 3 ? 0.08 : 0), sway, 0);
      }
    }

    updateMoodVisuals(pose.mood, pose.blink);
  };

  let activePalette = palette;

  const applyTheme = (nextPalette: StagePalette): void => {
    activePalette = nextPalette;
    outlineMat.color.set(nextPalette.inkOutline);
    inkSolidMat.color.set(nextPalette.inkOutline);
    blueFurMat.color.set(
      isBicolor ? nextPalette.bicolorBlue : nextPalette.blueCoat,
    );
    pawFurMat.color.set(
      isBicolor ? nextPalette.bicolorWhite : nextPalette.blueCoat,
    );
    innerEarMat.color.set(
      isBicolor ? nextPalette.bicolorNose : nextPalette.blueNose,
    );
    noseMat.color.set(
      isBicolor ? nextPalette.bicolorNose : nextPalette.blueNose,
    );
    eyeIrisMat.color.set(
      isBicolor ? nextPalette.bicolorEye : nextPalette.blueEye,
    );
    pupilMat.color.set(nextPalette.pupil);
    shadowMat.color.set(nextPalette.shadowColor);
    shadowMat.opacity = nextPalette.shadowOpacity;

    const prevHeadTex = headTex;
    const prevBodyTex = bodyTex;
    headTex = isBicolor
      ? createBicolorHeadTexture(nextPalette)
      : createBlueHeadTexture(nextPalette);
    bodyTex = isBicolor
      ? createBicolorBodyTexture(nextPalette)
      : createBlueBodyTexture(nextPalette);
    headMat.map = headTex;
    headMat.needsUpdate = true;
    bodyMat.map = bodyTex;
    bodyMat.needsUpdate = true;
    prevHeadTex.dispose();
    prevBodyTex.dispose();
  };

  // Ensure shadowOpacity tracks active palette smoothly
  const applyPoseWithTheme = (pose: CatPose): void => {
    applyPose(pose);
    const airFactor = Math.max(0.45, 1 - pose.y * 0.42);
    shadowMat.opacity = activePalette.shadowOpacity * airFactor;
  };

  const dispose = (): void => {
    headTex.dispose();
    bodyTex.dispose();
    for (const g of geometries) {
      g.dispose();
    }
    for (const m of materials) {
      m.dispose();
    }
  };

  return {
    id,
    root,
    hitTarget,
    applyPose: applyPoseWithTheme,
    applyTheme,
    dispose,
  };
}
