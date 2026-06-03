"use client";

import { useEffect, useRef, useState } from "react";

type EyeState = "open" | "half" | "close";

export function useBlink(isSpeaking = false): { eyeState: EyeState } {
  const [eyeState, setEyeState] = useState<EyeState>("open");
  const timeoutIds = useRef<number[]>([]);

  useEffect(() => {
    let isCancelled = false;

    const clearTimers = () => {
      timeoutIds.current.forEach((id) => window.clearTimeout(id));
      timeoutIds.current = [];
    };

    const schedule = () => {
      const interval = getBlinkInterval(isSpeaking);
      const startId = window.setTimeout(() => {
        if (isCancelled) {
          return;
        }

        setEyeState("half");
        timeoutIds.current.push(window.setTimeout(() => setEyeState("close"), 80));
        timeoutIds.current.push(window.setTimeout(() => setEyeState("half"), 160));
        timeoutIds.current.push(window.setTimeout(() => setEyeState("open"), 220));
        timeoutIds.current.push(window.setTimeout(schedule, 240));
      }, interval);

      timeoutIds.current.push(startId);
    };

    clearTimers();
    schedule();

    return () => {
      isCancelled = true;
      clearTimers();
    };
  }, [isSpeaking]);

  return { eyeState };
}

function getBlinkInterval(isSpeaking: boolean) {
  const baseInterval = 2500 + Math.random() * 1500;
  return isSpeaking ? baseInterval * 1.5 : baseInterval;
}
