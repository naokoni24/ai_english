"use client";

import type { CSSProperties } from "react";

interface StarCelebrationProps {
  show: boolean;
}

const confetti = Array.from({ length: 18 }, (_, index) => index);

export function StarCelebration({ show }: StarCelebrationProps) {
  if (!show) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
      <style>
        {`
          @keyframes star-pop {
            0% { transform: scale(0.4) rotate(-20deg); opacity: 0; }
            20% { transform: scale(1.2) rotate(8deg); opacity: 1; }
            100% { transform: scale(1) rotate(0deg); opacity: 0; }
          }

          @keyframes confetti-fly {
            0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
            100% { transform: translate(var(--x), var(--y)) rotate(260deg); opacity: 0; }
          }
        `}
      </style>
      <div className="relative grid place-items-center">
        {confetti.map((item) => (
          <span
            key={item}
            className="absolute h-3 w-2 rounded-sm"
            style={{
              backgroundColor: ["#fb7185", "#fbbf24", "#38bdf8", "#34d399"][
                item % 4
              ],
              "--x": `${Math.cos(item) * 150}px`,
              "--y": `${Math.sin(item) * 130}px`,
              animation: "confetti-fly 1.3s ease-out forwards",
            } as CSSProperties}
          />
        ))}
        <div
          className="rounded-3xl bg-white/95 px-8 py-6 text-center shadow-2xl ring-1 ring-amber-100"
          style={{ animation: "star-pop 2s ease-in-out forwards" }}
        >
          <div className="text-7xl">★</div>
          <div className="mt-2 text-2xl font-black text-rose-600">
            すごい！ Great job!
          </div>
        </div>
      </div>
    </div>
  );
}
