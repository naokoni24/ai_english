"use client";

import type { Emotion, MouthShape } from "@/types";

interface AvatarPlaceholderProps {
  emotion: Emotion;
  mouthShape: MouthShape;
  size?: number;
}

const mouthPaths: Record<MouthShape, string> = {
  close: "M112 152 Q150 162 188 152",
  u: "M134 150 Q150 166 166 150 Q150 182 134 150",
  i: "M122 152 Q150 156 178 152 Q150 164 122 152",
  a: "M128 146 Q150 180 172 146 Q150 194 128 146",
};

const eyebrowPaths: Record<Emotion, { left: string; right: string }> = {
  happy: {
    left: "M86 96 Q106 84 126 96",
    right: "M174 96 Q194 84 214 96",
  },
  thinking: {
    left: "M86 90 Q106 86 126 94",
    right: "M174 96 Q194 88 214 84",
  },
  encouraging: {
    left: "M86 94 Q106 86 126 92",
    right: "M174 92 Q194 86 214 94",
  },
  celebrating: {
    left: "M86 94 Q106 80 126 90",
    right: "M174 90 Q194 80 214 94",
  },
  neutral: {
    left: "M86 94 Q106 90 126 94",
    right: "M174 94 Q194 90 214 94",
  },
};

const cheekColor: Record<Emotion, string> = {
  happy: "#f9a8d4",
  thinking: "#fbcfe8",
  encouraging: "#f9a8d4",
  celebrating: "#fb7185",
  neutral: "#fecdd3",
};

export function AvatarPlaceholder({
  emotion,
  mouthShape,
  size = 300,
}: AvatarPlaceholderProps) {
  const brows = eyebrowPaths[emotion];

  return (
    <svg
      aria-label="はりねずみくん avatar"
      role="img"
      width={size}
      height={size}
      viewBox="0 0 300 300"
    >
      <style>
        {`
          .avatar-placeholder-eye {
            transform-box: fill-box;
            transform-origin: center;
            animation: avatar-placeholder-blink 4s infinite;
          }

          @keyframes avatar-placeholder-blink {
            0%, 92%, 100% { transform: scaleY(1); }
            94%, 96% { transform: scaleY(0.08); }
          }
        `}
      </style>
      <rect width="300" height="300" rx="32" fill="#fff7ed" />
      <path
        d="M72 98 C82 36 218 36 228 98 C248 120 242 196 214 232 C184 270 116 270 86 232 C58 196 52 120 72 98Z"
        fill="#7c2d12"
      />
      <ellipse cx="150" cy="150" rx="86" ry="94" fill="#fed7aa" />
      <path
        d="M70 112 C92 48 128 74 150 54 C174 76 212 48 230 112 C198 92 174 92 150 94 C126 92 102 92 70 112Z"
        fill="#92400e"
      />
      <path
        d={brows.left}
        fill="none"
        stroke="#78350f"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <path
        d={brows.right}
        fill="none"
        stroke="#78350f"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <g className="avatar-placeholder-eye">
        <ellipse cx="108" cy="122" rx="12" ry="17" fill="#1f2937" />
        <ellipse cx="192" cy="122" rx="12" ry="17" fill="#1f2937" />
        <circle cx="112" cy="116" r="4" fill="#ffffff" />
        <circle cx="196" cy="116" r="4" fill="#ffffff" />
      </g>
      <ellipse cx="96" cy="148" rx="15" ry="8" fill={cheekColor[emotion]} />
      <ellipse cx="204" cy="148" rx="15" ry="8" fill={cheekColor[emotion]} />
      <path
        d={mouthPaths[mouthShape]}
        fill={mouthShape === "close" ? "none" : "#be123c"}
        stroke="#9f1239"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="6"
      />
      <path
        d="M88 228 Q150 268 212 228 L224 300 H76Z"
        fill="#f472b6"
      />
      <path
        d="M104 224 Q150 250 196 224"
        fill="none"
        stroke="#be185d"
        strokeLinecap="round"
        strokeWidth="5"
      />
    </svg>
  );
}
