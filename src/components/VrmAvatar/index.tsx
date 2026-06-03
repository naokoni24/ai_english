"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type {
  GLTF,
  GLTFParser,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import { AvatarPlaceholder } from "@/components/AvatarPlaceholder";
import { useBlink } from "@/hooks/useBlink";
import type { Emotion, MouthShape } from "@/types";

interface VrmAvatarProps {
  emotion: Emotion;
  mouthShape: MouthShape;
  isSpeaking: boolean;
  isListening: boolean;
  isBowing?: boolean;
  isWaving?: boolean;
  size?: number;
}

const AVATAR_HEIGHT = 500;
const HEAD_TARGET_Y = 0.85;
const VRM_MODEL_PATH = "/avatar/hedgehog.vrm";
const FRONT_ROTATION_Y = Math.PI;
const EMOTION_MAP: Record<Emotion, Record<string, number>> = {
  happy: { happy: 1.0 },
  thinking: { relaxed: 0.45 },
  encouraging: { happy: 0.55 },
  celebrating: { happy: 1.0, surprised: 0.25 },
  neutral: {},
};
const MOUTH_MAP: Record<MouthShape, Record<string, number>> = {
  a: { aa: 1.0 },
  i: { ih: 0.8 },
  u: { ou: 0.7 },
  close: {},
};
const MOUTH_EXPRESSIONS = ["aa", "ih", "ou", "ee", "oh"];
const RESET_EXPRESSIONS = [
  "happy",
  "angry",
  "sad",
  "relaxed",
  "surprised",
  "aa",
  "ih",
  "ou",
  "ee",
  "oh",
  "blink",
  "blinkLeft",
  "blinkRight",
  "lookUp",
  "lookDown",
  "lookLeft",
  "lookRight",
  "neutral",
];
const BLINK_VALUES = {
  open: 0,
  half: 0.5,
  close: 1,
};

export function VrmAvatar({
  emotion,
  mouthShape,
  isSpeaking,
  isListening,
  isBowing = false,
  isWaving = false,
  size,
}: VrmAvatarProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const vrmRef = useRef<VRM | null>(null);
  const frameRef = useRef<number | null>(null);
  const blinkLogCountRef = useRef(0);
  // 各ボーンの現在値（lerp用）
  const boneState = useRef({
    headX: 0, headY: 0, headZ: 0,
    spineX: 0, spineY: 0, spineZ: 0,
    hipsY: 0, hipsZ: 0, hipsRotY: 0,
    lArmZ: Math.PI * 0.32, lArmX: 0,
    rArmZ: -Math.PI * 0.32, rArmX: 0,
    lElbowZ: Math.PI * 0.08, lElbowX: 0,
    rElbowZ: -Math.PI * 0.08, rElbowX: 0,
    lHandX: 0, lHandZ: 0,
    rHandX: 0, rHandZ: 0,
    chestZ: 0, chestY: 0,
    lLegX: 0, rLegX: 0,
    lKneeX: 0, rKneeX: 0,
    spinY: 0, // 全体回転（スピン）
  });
  const spinStartRef = useRef<number | null>(null); // スピン開始時刻
  const bowStartRef = useRef<number | null>(null);
  const { eyeState } = useBlink(isSpeaking);
  const latestState = useRef({
    emotion,
    mouthShape,
    eyeState,
    isListening,
    isSpeaking,
    isBowing,
    isWaving,
  });
  const [hasLoadError, setHasLoadError] = useState(false);

  useEffect(() => {
    latestState.current = {
      emotion,
      mouthShape,
      eyeState,
      isListening,
      isSpeaking,
      isBowing,
      isWaving,
    };
  }, [emotion, eyeState, isBowing, isListening, isSpeaking, isWaving, mouthShape]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;

    if (!canvas || !container) {
      return;
    }

    let isDisposed = false;
    let previousFrameTime = performance.now();
    const startedAt = previousFrameTime;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 20);
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    });
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.1);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.3);
    const fillLight = new THREE.DirectionalLight(0xfff4e0, 0.6);
    const loader = new GLTFLoader();

    rendererRef.current = renderer;
    renderer.setClearAlpha(0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    camera.position.set(0, 0.7, 2.8);
    camera.lookAt(0, 0.5, 0);
    directionalLight.position.set(1, 2, 1);
    fillLight.position.set(-1, 1, 2);
    scene.add(ambientLight, directionalLight, fillLight);
    loader.register((parser: GLTFParser) => new VRMLoaderPlugin(parser));

    const resizeObserver = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;

      renderer.setSize(width, AVATAR_HEIGHT, false);
      camera.aspect = width / AVATAR_HEIGHT;
      camera.updateProjectionMatrix();
    });

    resizeObserver.observe(container);

    loader.load(
      VRM_MODEL_PATH,
      (gltf: GLTF) => {
        if (isDisposed) {
          return;
        }

        const vrm = gltf.userData.vrm as VRM | undefined;

        if (!vrm) {
          console.warn("VRM load failed: missing vrm userData");
          setHasLoadError(true);
          return;
        }

        VRMUtils.removeUnnecessaryJoints(vrm.scene);
        VRMUtils.removeUnnecessaryVertices(vrm.scene);
        VRMUtils.rotateVRM0(vrm);

        vrm.scene.rotation.y = FRONT_ROTATION_Y;
        vrm.update(0);
        fitVrmToCamera(vrm);
        prepareVrmForRendering(vrm.scene);
        scene.add(vrm.scene);
        vrmRef.current = vrm;
        applyCurrentExpressions(vrm, latestState.current);
        console.warn(`VRM loaded successfully: ${VRM_MODEL_PATH}`);
        console.warn("VRM available expressions", listExpressionNames(vrm));
        console.warn("VRM expression changed", EMOTION_MAP[latestState.current.emotion]);
        console.warn(
          "VRM mouth BlendShape changed",
          MOUTH_MAP[latestState.current.mouthShape],
        );
        console.warn("VRM blink changed", {
          blink: BLINK_VALUES[latestState.current.eyeState],
        });
      },
      undefined,
      (error: unknown) => {
        console.info(
          "VRMを public/avatar/ai.vrm に配置してください",
        );
        console.warn("VRM load failed, falling back to SVG placeholder.", error);
        setHasLoadError(true);
      },
    );

    const render = () => {
      const currentFrameTime = performance.now();
      const delta = (currentFrameTime - previousFrameTime) / 1000;
      const t = (currentFrameTime - startedAt) / 1000;
      const vrm = vrmRef.current;

      previousFrameTime = currentFrameTime;

      if (vrm) {
        const hips = vrm.humanoid.getNormalizedBoneNode("hips");
        const head = vrm.humanoid.getNormalizedBoneNode("head");
        const spine = vrm.humanoid.getNormalizedBoneNode("spine");
        const leftUpperArm = vrm.humanoid.getNormalizedBoneNode("leftUpperArm");
        const rightUpperArm = vrm.humanoid.getNormalizedBoneNode("rightUpperArm");
        const leftLowerArm = vrm.humanoid.getNormalizedBoneNode("leftLowerArm");
        const rightLowerArm = vrm.humanoid.getNormalizedBoneNode("rightLowerArm");
        const leftHand = vrm.humanoid.getNormalizedBoneNode("leftHand");
        const rightHand = vrm.humanoid.getNormalizedBoneNode("rightHand");
        const chest = vrm.humanoid.getNormalizedBoneNode("chest");
        const leftUpperLeg = vrm.humanoid.getNormalizedBoneNode("leftUpperLeg");
        const rightUpperLeg = vrm.humanoid.getNormalizedBoneNode("rightUpperLeg");
        const leftLowerLeg = vrm.humanoid.getNormalizedBoneNode("leftLowerLeg");
        const rightLowerLeg = vrm.humanoid.getNormalizedBoneNode("rightLowerLeg");

        applyRelaxedPose(vrm);

        const { emotion, isSpeaking, isListening, isBowing, isWaving } =
          latestState.current;
        const isCelebrating = emotion === "celebrating";

        if (isBowing && bowStartRef.current === null) {
          bowStartRef.current = currentFrameTime;
        } else if (!isBowing) {
          bowStartRef.current = null;
        }

        // celebrating 開始時にスピン開始
        if (isCelebrating && !isBowing && spinStartRef.current === null) {
          spinStartRef.current = currentFrameTime;
        } else if (!isCelebrating || isBowing) {
          spinStartRef.current = null;
        }

        // スピン：1秒かけて360度回転
        const spinElapsed = spinStartRef.current !== null
          ? (currentFrameTime - spinStartRef.current) / 1000
          : 0;
        const spinAngle = spinElapsed < 1.0
          ? Math.PI * 2 * Math.sin((spinElapsed / 1.0) * Math.PI * 0.5) // ease-out
          : 0;
        if (vrm.scene) {
          vrm.scene.rotation.y = FRONT_ROTATION_Y + spinAngle;
        }
        const s = boneState.current;
        const sp = 4 * delta;

        // ダンスのビート（2拍子・1.4Hz）
        const beat = t * 1.4 * Math.PI * 2;
        const bounce = Math.abs(Math.sin(beat * 0.5)); // 上下バウンス
        const sway = Math.sin(beat * 0.5);             // 左右スウェイ
        const naturalBreath = Math.sin(t * 1.25) * 0.005;
        const naturalSway = Math.sin(t * 0.72) * 0.006;
        const naturalNod = Math.sin(t * 0.95 + 0.4) * 0.004;

        const breathDepth = isSpeaking ? 0.022 : 0.018;
        const tgtHipsY    = isSpeaking
          ? Math.sin(t * 2.5) * breathDepth
          : bounce * 0.018 + 0.004;                   // idleの軽い呼吸
        const tgtHipsZ    = isSpeaking ? Math.sin(t * 0.8) * 0.05 : sway * 0.035;
        const tgtHipsRotY = isSpeaking ? Math.sin(t * 0.4) * 0.09 : sway * 0.055;
        const tgtSpineZ   = isSpeaking ? Math.sin(t * 0.9 + 0.5) * 0.05 : sway * -0.025;
        const tgtSpineY   = isSpeaking ? Math.sin(t * 0.4 + 0.3) * 0.07 : Math.sin(beat * 0.5 + 0.3) * 0.025;
        const tgtSpineX   = isSpeaking ? Math.sin(t * 0.65) * 0.025 : bounce * 0.012;

        let tgtHeadX = 0, tgtHeadY = 0, tgtHeadZ = 0;
        if (isListening) {
          tgtHeadZ = 0.20; tgtHeadX = 0.10; tgtHeadY = Math.sin(t * 0.6) * 0.12;
        } else if (isSpeaking) {
          tgtHeadX = Math.sin(t * 2.8) * 0.10;
          tgtHeadY = Math.sin(t * 0.8) * 0.22 + Math.sin(t * 1.6 + 1.0) * 0.08;
          tgtHeadZ = Math.sin(t * 1.2) * 0.09;
        } else if (isCelebrating) {
          tgtHeadZ = Math.sin(t * 5.0) * 0.18; tgtHeadY = Math.sin(t * 4.0) * 0.20;
        } else {
          // idle：通常時は左右の揺れを控えめに
          tgtHeadY = sway * 0.035 + Math.sin(beat * 0.25) * 0.02;
          tgtHeadX = bounce * 0.024;
          tgtHeadZ = sway * -0.018;
        }

        let tgtLArmZ = Math.PI * 0.32, tgtLArmX = 0;
        let tgtRArmZ = -Math.PI * 0.32, tgtRArmX = 0;
        let tgtLElbowZ = Math.PI * 0.08, tgtLElbowX = 0;
        let tgtRElbowZ = -Math.PI * 0.08, tgtRElbowX = 0;
        let tgtLHandX = 0, tgtLHandZ = 0, tgtRHandX = 0, tgtRHandZ = 0;
        let tgtChestZ = 0, tgtChestY = 0;
        let tgtLLegX = 0, tgtRLegX = 0, tgtLKneeX = 0, tgtRKneeX = 0;

        if (isCelebrating) {
          tgtLArmZ = Math.PI * 0.10 + Math.sin(t * 5.0) * 0.25; tgtLArmX = -0.35 + Math.sin(t * 4.0) * 0.15;
          tgtRArmZ = -(Math.PI * 0.10 + Math.sin(t * 5.0 + 0.5) * 0.25); tgtRArmX = -0.35 + Math.sin(t * 4.0 + 0.3) * 0.15;
          tgtLElbowZ = Math.PI * 0.04 + Math.sin(t * 5.0) * 0.15;
          tgtRElbowZ = -(Math.PI * 0.04 + Math.sin(t * 5.0 + 0.5) * 0.15);
          tgtLHandX = Math.sin(t * 6.0) * 0.3; tgtRHandX = Math.sin(t * 6.0 + 0.5) * 0.3;
        } else if (isSpeaking) {
          const g = Math.floor(t / 3) % 4;
          if (g === 0) {
            // 右手を前に大きく伸ばして強調
            tgtRArmZ = -Math.PI * 0.10;
            tgtRArmX = -0.75 + Math.sin(t * 2.2) * 0.18;
            tgtRElbowZ = -Math.PI * 0.04;
            tgtRElbowX = 0.65 + Math.sin(t * 2.2) * 0.15;
            tgtRHandX = Math.sin(t * 3.5) * 0.30;
            tgtLArmZ = Math.PI * 0.28 + Math.sin(t * 0.9) * 0.10;
            tgtLArmX = Math.sin(t * 0.8) * 0.12;
            tgtLElbowZ = Math.PI * 0.14;
          } else if (g === 1) {
            // 両手を大きく広げる
            tgtLArmZ = Math.PI * 0.14 + Math.sin(t * 1.3) * 0.12;
            tgtLArmX = -0.38 + Math.sin(t * 1.0) * 0.15;
            tgtRArmZ = -(Math.PI * 0.14 + Math.sin(t * 1.3 + 0.5) * 0.12);
            tgtRArmX = -0.38 + Math.sin(t * 1.0 + 0.5) * 0.15;
            tgtLElbowZ = Math.PI * 0.06 + Math.sin(t * 1.6) * 0.12;
            tgtRElbowZ = -(Math.PI * 0.06 + Math.sin(t * 1.6 + 0.5) * 0.12);
            tgtLHandZ = Math.sin(t * 2.2) * 0.28; tgtRHandZ = -Math.sin(t * 2.2 + 0.5) * 0.28;
          } else if (g === 2) {
            // 左手を大きく上げてアピール
            tgtLArmZ = Math.PI * 0.08;
            tgtLArmX = -0.80 + Math.sin(t * 2.0) * 0.18;
            tgtLElbowZ = Math.PI * 0.03;
            tgtLElbowX = 0.60 + Math.sin(t * 2.0) * 0.15;
            tgtLHandX = Math.sin(t * 3.5) * 0.32;
            tgtRArmZ = -(Math.PI * 0.28 + Math.sin(t * 0.9) * 0.10);
            tgtRArmX = Math.sin(t * 0.8) * 0.12;
            tgtRElbowZ = -Math.PI * 0.14;
          } else {
            // 胸の前で両手を活発に動かす
            tgtLArmZ = Math.PI * 0.20;
            tgtLArmX = -0.22 + Math.sin(t * 1.7) * 0.16;
            tgtRArmZ = -Math.PI * 0.20;
            tgtRArmX = -0.22 + Math.sin(t * 1.7 + 0.7) * 0.16;
            tgtLElbowZ = Math.PI * 0.20 + Math.sin(t * 2.2) * 0.15;
            tgtRElbowZ = -(Math.PI * 0.20 + Math.sin(t * 2.2 + 0.5) * 0.15);
            tgtLHandX = Math.sin(t * 2.8) * 0.28; tgtRHandX = Math.sin(t * 2.8 + 1.0) * 0.28;
          }
          tgtChestZ = Math.sin(t * 1.0) * 0.05; tgtChestY = Math.sin(t * 0.5) * 0.06;
        } else {
          // idle：腕は小さくゆらす
          const armPhase = Math.floor(t / 4) % 3; // 4秒ごとに3パターン切替
          if (armPhase === 0) {
            tgtLArmZ = Math.PI * 0.10 + Math.sin(beat * 0.5) * 0.08;
            tgtLArmX = -0.08 + Math.sin(beat * 0.5) * 0.08;
            tgtRArmZ = -(Math.PI * 0.10 + Math.sin(beat * 0.5 + Math.PI) * 0.08);
            tgtRArmX = -0.08 + Math.sin(beat * 0.5 + Math.PI) * 0.08;
          } else if (armPhase === 1) {
            tgtLArmZ = Math.PI * 0.12 + Math.sin(beat * 1.0) * 0.07;
            tgtLArmX = -0.06 + Math.sin(beat * 0.5 + 0.5) * 0.08;
            tgtRArmZ = -(Math.PI * 0.12 + Math.sin(beat * 1.0 + Math.PI) * 0.07);
            tgtRArmX = -0.06 + Math.sin(beat * 0.5 + Math.PI + 0.5) * 0.08;
          } else {
            tgtLArmZ = Math.PI * 0.08 + Math.max(0, Math.sin(beat * 0.5)) * 0.10;
            tgtLArmX = Math.max(0, Math.sin(beat * 0.5)) * -0.12;
            tgtRArmZ = -(Math.PI * 0.08 + Math.max(0, Math.sin(beat * 0.5 + Math.PI)) * 0.10);
            tgtRArmX = Math.max(0, Math.sin(beat * 0.5 + Math.PI)) * -0.12;
          }
          tgtLElbowZ = Math.PI * 0.06 + Math.sin(beat * 1.0 + 0.5) * 0.06;
          tgtRElbowZ = -(Math.PI * 0.06 + Math.sin(beat * 1.0 + 1.5) * 0.06);
          tgtLHandZ = Math.sin(beat * 1.0) * 0.12;
          tgtRHandZ = Math.sin(beat * 1.0 + Math.PI) * 0.12;
          tgtLHandX = Math.sin(beat * 0.5 + 0.3) * 0.10 + Math.sin(beat * 2.0) * 0.04;
          tgtRHandX = Math.sin(beat * 0.5 + Math.PI + 0.3) * 0.10 + Math.sin(beat * 2.0 + 1.0) * 0.04;
          tgtChestZ = sway * -0.02;
          tgtChestY = sway * 0.018;
          // 足：交互にステップ
          tgtLLegX = Math.max(0, Math.sin(beat * 0.5)) * 0.06;
          tgtRLegX = Math.max(0, Math.sin(beat * 0.5 + Math.PI)) * 0.06;
          tgtLKneeX = tgtLLegX * 0.8;
          tgtRKneeX = tgtRLegX * 0.8;
        }

        tgtHeadX += naturalNod;
        tgtHeadY += naturalSway;
        tgtHeadZ += naturalSway * 0.8;
        tgtChestZ += naturalSway * 0.8;
        tgtChestY += naturalSway * 0.5;
        tgtLHandX += naturalBreath * 2.4;
        tgtRHandX += naturalBreath * 2.4;
        tgtLHandZ += naturalSway * 1.4;
        tgtRHandZ -= naturalSway * 1.4;

        s.hipsY    = THREE.MathUtils.lerp(s.hipsY,    tgtHipsY,    sp * 2);
        s.hipsZ    = THREE.MathUtils.lerp(s.hipsZ,    tgtHipsZ,    sp);
        s.hipsRotY = THREE.MathUtils.lerp(s.hipsRotY, tgtHipsRotY, sp);
        s.spineZ   = THREE.MathUtils.lerp(s.spineZ,   tgtSpineZ,   sp);
        s.spineY   = THREE.MathUtils.lerp(s.spineY,   tgtSpineY,   sp);
        s.spineX   = THREE.MathUtils.lerp(s.spineX,   tgtSpineX,   sp);
        s.headX    = THREE.MathUtils.lerp(s.headX,    tgtHeadX,    sp * 1.5);
        s.headY    = THREE.MathUtils.lerp(s.headY,    tgtHeadY,    sp * 1.2);
        s.headZ    = THREE.MathUtils.lerp(s.headZ,    tgtHeadZ,    sp * 1.5);
        s.lArmZ    = THREE.MathUtils.lerp(s.lArmZ,    tgtLArmZ,    sp * 1.2);
        s.lArmX    = THREE.MathUtils.lerp(s.lArmX,    tgtLArmX,    sp * 1.2);
        s.rArmZ    = THREE.MathUtils.lerp(s.rArmZ,    tgtRArmZ,    sp * 1.2);
        s.rArmX    = THREE.MathUtils.lerp(s.rArmX,    tgtRArmX,    sp * 1.2);
        s.lElbowZ  = THREE.MathUtils.lerp(s.lElbowZ,  tgtLElbowZ,  sp * 1.5);
        s.lElbowX  = THREE.MathUtils.lerp(s.lElbowX,  tgtLElbowX,  sp * 1.5);
        s.rElbowZ  = THREE.MathUtils.lerp(s.rElbowZ,  tgtRElbowZ,  sp * 1.5);
        s.rElbowX  = THREE.MathUtils.lerp(s.rElbowX,  tgtRElbowX,  sp * 1.5);
        s.lHandX   = THREE.MathUtils.lerp(s.lHandX,   tgtLHandX,   sp * 2);
        s.lHandZ   = THREE.MathUtils.lerp(s.lHandZ,   tgtLHandZ,   sp * 2);
        s.rHandX   = THREE.MathUtils.lerp(s.rHandX,   tgtRHandX,   sp * 2);
        s.rHandZ   = THREE.MathUtils.lerp(s.rHandZ,   tgtRHandZ,   sp * 2);
        s.chestZ   = THREE.MathUtils.lerp(s.chestZ,   tgtChestZ,   sp);
        s.chestY   = THREE.MathUtils.lerp(s.chestY,   tgtChestY,   sp);
        s.lLegX    = THREE.MathUtils.lerp(s.lLegX,    tgtLLegX,    sp * 3);
        s.rLegX    = THREE.MathUtils.lerp(s.rLegX,    tgtRLegX,    sp * 3);
        s.lKneeX   = THREE.MathUtils.lerp(s.lKneeX,   tgtLKneeX,   sp * 3);
        s.rKneeX   = THREE.MathUtils.lerp(s.rKneeX,   tgtRKneeX,   sp * 3);

        // お辞儀：胴体を先に、頭を少し遅らせて浅く倒す。
        if (isBowing) {
          const elapsed = bowStartRef.current !== null
            ? (currentFrameTime - bowStartRef.current) / 1000
            : 0;
          const bodyBowProgress = THREE.MathUtils.smoothstep(
            Math.min(elapsed / 1.05, 1),
            0,
            1,
          );
          const headBowProgress = THREE.MathUtils.smoothstep(
            Math.min(Math.max((elapsed - 0.16) / 0.86, 0), 1),
            0,
            1,
          );
          const settle = Math.sin(Math.min(elapsed, 1.2) * Math.PI) * 0.012;
          const holdProgress = Math.min(elapsed / 1.2, 1);
          const breath = Math.sin(t * 1.4) * 0.006 * holdProgress;
          const microSway = Math.sin(t * 0.9) * 0.006 * holdProgress;
          const armSway = Math.sin(t * 1.1 + 0.4) * 0.008 * holdProgress;
          const handSway = Math.sin(t * 1.35 + 0.2) * 0.018 * holdProgress;
          const wave = isWaving ? Math.sin(t * 7.5) : 0;

          if (vrm.scene) {
            vrm.scene.rotation.y = FRONT_ROTATION_Y;
          }

          if (spine) {
            spine.rotation.x = -0.22 * bodyBowProgress - settle;
            spine.rotation.y = 0;
            spine.rotation.z = microSway;
          }

          if (head) {
            head.rotation.x = -0.18 * headBowProgress + breath * 0.8;
            head.rotation.y = microSway * 0.8;
            head.rotation.z = microSway * 0.7;
          }

          if (chest) {
            chest.rotation.x = -0.14 * bodyBowProgress + breath;
            chest.rotation.y = 0;
            chest.rotation.z = microSway * 0.6;
          }

          if (hips) {
            hips.position.y = -0.012 * bodyBowProgress + breath * 0.4;
            hips.rotation.y = 0;
            hips.rotation.z = 0;
          }

          if (leftUpperArm) {
            leftUpperArm.rotation.x = 0.04 * bodyBowProgress;
            leftUpperArm.rotation.z = Math.PI * 0.05 * bodyBowProgress + armSway;
          }

          if (rightUpperArm) {
            rightUpperArm.rotation.x = isWaving
              ? -0.42 + wave * 0.035
              : 0.04 * bodyBowProgress;
            rightUpperArm.rotation.z = isWaving
              ? -Math.PI * 0.17 + wave * 0.11
              : -Math.PI * 0.05 * bodyBowProgress - armSway;
          }

          if (leftLowerArm) {
            leftLowerArm.rotation.x = 0.03 * bodyBowProgress;
            leftLowerArm.rotation.z = Math.PI * 0.025 * bodyBowProgress;
          }

          if (rightLowerArm) {
            rightLowerArm.rotation.x = isWaving
              ? 0.52 + Math.abs(wave) * 0.08
              : 0.03 * bodyBowProgress;
            rightLowerArm.rotation.z = isWaving
              ? -Math.PI * 0.18 + wave * 0.24
              : -Math.PI * 0.025 * bodyBowProgress;
          }

          if (leftHand) {
            leftHand.rotation.x = handSway * 0.5;
            leftHand.rotation.z = handSway;
          }

          if (rightHand) {
            rightHand.rotation.x = isWaving ? wave * 0.35 : handSway * 0.5;
            rightHand.rotation.z = isWaving ? wave * 0.42 : -handSway;
          }

          vrm.update(delta);
          renderer.render(scene, camera);
          frameRef.current = window.requestAnimationFrame(render);
          return;
        }

        // スピン中でなければ向きをリセット
        if (spinElapsed >= 1.0 && vrm.scene) {
          vrm.scene.rotation.y = FRONT_ROTATION_Y;
        }

        if (hips)          { hips.position.y = s.hipsY; hips.rotation.z = s.hipsZ; hips.rotation.y = s.hipsRotY; }
        if (spine)         { spine.rotation.z = s.spineZ; spine.rotation.y = s.spineY; spine.rotation.x = s.spineX; }
        if (head)          { head.rotation.x = s.headX; head.rotation.y = s.headY; head.rotation.z = s.headZ; }
        if (chest)         { chest.rotation.z = s.chestZ; chest.rotation.y = s.chestY; }
        if (leftUpperArm)  { leftUpperArm.rotation.z = s.lArmZ; leftUpperArm.rotation.x = s.lArmX; }
        if (rightUpperArm) { rightUpperArm.rotation.z = s.rArmZ; rightUpperArm.rotation.x = s.rArmX; }
        if (leftLowerArm)  { leftLowerArm.rotation.z = s.lElbowZ; leftLowerArm.rotation.x = s.lElbowX; }
        if (rightLowerArm) { rightLowerArm.rotation.z = s.rElbowZ; rightLowerArm.rotation.x = s.rElbowX; }
        if (leftHand)      { leftHand.rotation.x = s.lHandX; leftHand.rotation.z = s.lHandZ; }
        if (rightHand)     { rightHand.rotation.x = s.rHandX; rightHand.rotation.z = s.rHandZ; }
        if (leftUpperLeg)  { leftUpperLeg.rotation.x = s.lLegX; }
        if (rightUpperLeg) { rightUpperLeg.rotation.x = s.rLegX; }
        if (leftLowerLeg)  { leftLowerLeg.rotation.x = -s.lKneeX; }
        if (rightLowerLeg) { rightLowerLeg.rotation.x = -s.rKneeX; }

        vrm.update(delta);


        alignVrmToCamera(vrm);
      }

      renderer.render(scene, camera);
      frameRef.current = window.requestAnimationFrame(render);
    };

    render();

    return () => {
      isDisposed = true;
      resizeObserver.disconnect();

      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }

      if (vrmRef.current) {
        scene.remove(vrmRef.current.scene);
        VRMUtils.deepDispose(vrmRef.current.scene);
        vrmRef.current = null;
      }

      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    const vrm = vrmRef.current;

    if (!vrm) {
      return;
    }

    applyCurrentExpressions(vrm, latestState.current);
    console.warn("VRM expression changed", EMOTION_MAP[emotion]);
  }, [emotion]);

  useEffect(() => {
    const vrm = vrmRef.current;

    if (!vrm) {
      return;
    }

    applyCurrentExpressions(vrm, latestState.current);
    console.warn("VRM mouth BlendShape changed", MOUTH_MAP[mouthShape]);
  }, [mouthShape]);

  useEffect(() => {
    const vrm = vrmRef.current;

    if (!vrm) {
      return;
    }

    applyCurrentExpressions(vrm, latestState.current);
    if (blinkLogCountRef.current < 6) {
      console.warn("VRM blink changed", {
        blink: BLINK_VALUES[eyeState],
      });
      blinkLogCountRef.current += 1;
    }
  }, [eyeState]);

  if (hasLoadError) {
    return (
      <div
        aria-label="Harinezumi avatar fallback"
        style={{ height: AVATAR_HEIGHT, width: size ?? "100%" }}
      >
        <AvatarPlaceholder
          emotion={emotion}
          mouthShape={mouthShape}
          size={Math.min(size ?? 300, 300)}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-label="Harinezumi VRM avatar"
      style={{ height: AVATAR_HEIGHT, width: size ?? "100%" }}
    >
      <canvas ref={canvasRef} className="w-full" style={{ height: AVATAR_HEIGHT }} />
    </div>
  );
}

function applyExpressions(
  vrm: VRM,
  emotion: Emotion,
  mouthShape: MouthShape,
  eyeState: "open" | "half" | "close",
) {
  const expressionManager = vrm.expressionManager;

  if (!expressionManager) {
    return;
  }

  expressionManager.resetValues();
  RESET_EXPRESSIONS.forEach((name) => expressionManager.setValue(name, 0));
  Object.entries(EMOTION_MAP[emotion]).forEach(([name, value]) => {
    expressionManager.setValue(name, value);
  });
  MOUTH_EXPRESSIONS.forEach((name) => expressionManager.setValue(name, 0));
  Object.entries(MOUTH_MAP[mouthShape]).forEach(([name, value]) => {
    expressionManager.setValue(name, value);
  });
  expressionManager.setValue("blink", BLINK_VALUES[eyeState]);
}

function listExpressionNames(vrm: VRM) {
  const expressionManager = vrm.expressionManager as
    | {
        expressions?: Array<{ expressionName?: string; presetName?: string }>;
      }
    | undefined;

  return (
    expressionManager?.expressions?.map(
      (expression) => expression.expressionName ?? expression.presetName,
    ) ?? []
  ).filter(Boolean);
}

function applyCurrentExpressions(
  vrm: VRM,
  state: {
    emotion: Emotion;
    mouthShape: MouthShape;
    eyeState: "open" | "half" | "close";
  },
) {
  applyExpressions(vrm, state.emotion, state.mouthShape, state.eyeState);
}

function fitVrmToCamera(vrm: VRM) {
  const model = vrm.scene;

  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const targetHeight = 1.8;
  const scale = size.y > 0 ? targetHeight / size.y : 1;

  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  const head = vrm.humanoid.getNormalizedBoneNode("head");

  model.position.x -= scaledCenter.x;
  model.position.y -= scaledBox.min.y;
  model.position.z -= scaledCenter.z;

  if (head) {
    model.updateMatrixWorld(true);
    const headPosition = head.getWorldPosition(new THREE.Vector3());

    model.position.x += -headPosition.x;
    model.position.y += HEAD_TARGET_Y - headPosition.y;
    model.position.z += -headPosition.z;
  }

  console.warn("VRM camera fit", {
    height: size.y,
    scale,
    hasHead: Boolean(head),
  });
}

function alignVrmToCamera(vrm: VRM) {
  const head = vrm.humanoid.getNormalizedBoneNode("head");

  if (!head) {
    return;
  }

  vrm.scene.updateMatrixWorld(true);

  const headPosition = head.getWorldPosition(new THREE.Vector3());

  vrm.scene.position.x += -headPosition.x;
  vrm.scene.position.y += HEAD_TARGET_Y - headPosition.y;
  vrm.scene.position.z += -headPosition.z;
}

function applyRelaxedPose(vrm: VRM) {
  const leftUpperArm = vrm.humanoid.getNormalizedBoneNode("leftUpperArm");
  const rightUpperArm = vrm.humanoid.getNormalizedBoneNode("rightUpperArm");
  const leftLowerArm = vrm.humanoid.getNormalizedBoneNode("leftLowerArm");
  const rightLowerArm = vrm.humanoid.getNormalizedBoneNode("rightLowerArm");

  if (leftUpperArm) {
    leftUpperArm.rotation.z = 0;
  }

  if (rightUpperArm) {
    rightUpperArm.rotation.z = 0;
  }

  if (leftLowerArm) {
    leftLowerArm.rotation.z = 0;
  }

  if (rightLowerArm) {
    rightLowerArm.rotation.z = 0;
  }
}

function prepareVrmForRendering(model: THREE.Object3D) {
  model.traverse((object) => {
    object.frustumCulled = false;

    if (!("material" in object)) {
      return;
    }

    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];

    materials.forEach((material: unknown) => {
      if (material instanceof THREE.Material) {
        material.needsUpdate = true;
      }
    });
  });
}

export type { VrmAvatarProps };
