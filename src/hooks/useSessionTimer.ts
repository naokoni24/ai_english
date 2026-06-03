"use client";

import { useEffect, useRef, useState } from "react";
import {
  getPhaseStartSeconds,
  getScaledPhaseDurationSeconds,
} from "@/lib/sessionTimeline";
import type { Level, Phase } from "@/types";

interface UseSessionTimerParams {
  startedAt: Date;
  phase: Phase;
  level: Level;
  totalDurationSeconds: number;
  isPaused?: boolean;
  onTimeout: () => void;
}

export function useSessionTimer({
  startedAt,
  phase,
  level,
  totalDurationSeconds,
  isPaused = false,
  onTimeout,
}: UseSessionTimerParams) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [phaseElapsedSeconds, setPhaseElapsedSeconds] = useState(0);
  const phaseStartedAt = useRef(startedAt);
  const pausedTotalMs = useRef(0);
  const phasePausedTotalMs = useRef(0);
  const pauseStartedAtMs = useRef<number | null>(null);
  const phasePauseStartedAtMs = useRef<number | null>(null);
  const isPausedRef = useRef(isPaused);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    phaseStartedAt.current = new Date();
    phasePausedTotalMs.current = 0;
    phasePauseStartedAtMs.current = isPausedRef.current ? Date.now() : null;

    const timeoutId = window.setTimeout(() => setPhaseElapsedSeconds(0), 0);

    return () => window.clearTimeout(timeoutId);
  }, [phase]);

  useEffect(() => {
    pausedTotalMs.current = 0;
    phasePausedTotalMs.current = 0;
    pauseStartedAtMs.current = isPausedRef.current ? Date.now() : null;
    phasePauseStartedAtMs.current = isPausedRef.current ? Date.now() : null;

    const timeoutId = window.setTimeout(() => {
      setElapsedSeconds(0);
      setPhaseElapsedSeconds(0);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [startedAt]);

  useEffect(() => {
    const now = Date.now();

    if (isPaused) {
      pauseStartedAtMs.current ??= now;
      phasePauseStartedAtMs.current ??= now;
      return;
    }

    if (pauseStartedAtMs.current !== null) {
      pausedTotalMs.current += now - pauseStartedAtMs.current;
      pauseStartedAtMs.current = null;
    }

    if (phasePauseStartedAtMs.current !== null) {
      phasePausedTotalMs.current += now - phasePauseStartedAtMs.current;
      phasePauseStartedAtMs.current = null;
    }
  }, [isPaused]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const now = Date.now();

      setElapsedSeconds(
        getElapsedSeconds(
          startedAt,
          pausedTotalMs.current,
          pauseStartedAtMs.current,
          now,
        ),
      );
      setPhaseElapsedSeconds(
        getElapsedSeconds(
          phaseStartedAt.current,
          phasePausedTotalMs.current,
          phasePauseStartedAtMs.current,
          now,
        ),
      );
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [startedAt]);

  useEffect(() => {
    if (isPaused) {
      return;
    }

    const goodbyeStartSeconds = getPhaseStartSeconds(
      "goodbye",
      totalDurationSeconds,
    );

    if (phase !== "goodbye" && elapsedSeconds >= goodbyeStartSeconds) {
      onTimeout();
    }
  }, [elapsedSeconds, isPaused, onTimeout, phase, totalDurationSeconds]);

  const safeTotalDurationSeconds = Math.max(totalDurationSeconds, 1);
  const remainingSeconds = Math.max(safeTotalDurationSeconds - elapsedSeconds, 0);
  const progress = Math.min(
    (elapsedSeconds / safeTotalDurationSeconds) * 100,
    100,
  );
  const phaseDurationSeconds = getScaledPhaseDurationSeconds(
    phase,
    safeTotalDurationSeconds,
  );
  const phaseProgress = Math.min(
    (phaseElapsedSeconds / phaseDurationSeconds) * 100,
    100,
  );

  return {
    elapsedSeconds,
    phaseElapsedSeconds,
    remainingSeconds,
    progress,
    phaseProgress,
    showRemainingTime: level !== "elementary",
  };
}

function getElapsedSeconds(
  startedAt: Date,
  pausedTotalMs: number,
  pauseStartedAtMs: number | null,
  now: number,
) {
  const currentPauseMs =
    pauseStartedAtMs === null ? 0 : Math.max(now - pauseStartedAtMs, 0);

  return Math.max(
    Math.floor(
      (now - startedAt.getTime() - pausedTotalMs - currentPauseMs) / 1000,
    ),
    0,
  );
}
