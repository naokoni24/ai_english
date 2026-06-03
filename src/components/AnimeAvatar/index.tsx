"use client";

/* eslint-disable @next/next/no-img-element */
import { useMemo, useState } from "react";
import { AvatarPlaceholder } from "@/components/AvatarPlaceholder";
import { useBlink } from "@/hooks/useBlink";
import type { Emotion, MouthShape } from "@/types";
import styles from "./AnimeAvatar.module.css";

interface AvatarProps {
  emotion: Emotion;
  mouthShape: MouthShape;
  isSpeaking: boolean;
  isListening: boolean;
  size?: number;
}

type EyeState = "open" | "half" | "close";

const emotionToEyebrow: Record<Emotion, "normal" | "happy" | "sad" | "thinking"> =
  {
    happy: "happy",
    thinking: "thinking",
    encouraging: "happy",
    celebrating: "happy",
    neutral: "normal",
  };

export function AnimeAvatar({
  emotion,
  mouthShape,
  isSpeaking,
  isListening,
  size = 300,
}: AvatarProps) {
  const { eyeState } = useBlink(isSpeaking);
  const [hasMissingLayer, setHasMissingLayer] = useState(false);
  const layers = useMemo(
    () => getAvatarLayers(emotion, mouthShape, eyeState),
    [emotion, mouthShape, eyeState],
  );
  const className = [
    styles.avatar,
    isSpeaking ? styles.speaking : "",
    isListening ? styles.listening : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={className}
      style={{ width: size, height: size }}
      aria-label="はりねずみくん avatar"
    >
      <div className={hasMissingLayer ? styles.hidden : undefined}>
        {layers.map((layer) => (
          <img
            key={`${layer.src}-${layer.zIndex}`}
            src={layer.src}
            alt=""
            className={styles.layer}
            style={{ zIndex: layer.zIndex }}
            onError={() => setHasMissingLayer(true)}
            draggable={false}
          />
        ))}
      </div>
      {hasMissingLayer ? (
        <div className={styles.placeholder}>
          <AvatarPlaceholder
            emotion={emotion}
            mouthShape={mouthShape}
            size={size}
          />
        </div>
      ) : null}
    </div>
  );
}

function getAvatarLayers(
  emotion: Emotion,
  mouthShape: MouthShape,
  eyeState: EyeState,
) {
  return [
    { src: "/avatar/body.png", zIndex: 1 },
    { src: "/avatar/face.png", zIndex: 2 },
    { src: `/avatar/eye_${eyeState}.png`, zIndex: 3 },
    {
      src: `/avatar/eyebrow_${emotionToEyebrow[emotion]}.png`,
      zIndex: 4,
    },
    { src: `/avatar/mouth_${mouthShape}.png`, zIndex: 5 },
    { src: "/avatar/hair.png", zIndex: 6 },
  ];
}

export type { AvatarProps };
