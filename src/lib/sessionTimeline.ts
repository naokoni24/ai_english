import { PHASE_CONFIG, PHASE_DURATION_MAP } from "@/lib/constants";
import type { LessonStep, Level, Phase, SessionState } from "@/types";

export const PHASE_ORDER: Phase[] = [
  "greeting",
  "smalltalk",
  "word_practice",
  "lesson",
  "goodbye",
];

export function getNextPhase(current: Phase): Phase | null {
  const currentIndex = PHASE_ORDER.indexOf(current);

  if (currentIndex === -1 || currentIndex === PHASE_ORDER.length - 1) {
    return null;
  }

  return PHASE_ORDER[currentIndex + 1];
}

export function shouldAdvancePhase(
  state: SessionState,
  phaseComplete: boolean,
): boolean {
  const durationSeconds = getScaledPhaseDurationSeconds(
    state.phase,
    state.sessionDurationSeconds,
  );
  const phaseEndSeconds =
    getPhaseStartSeconds(state.phase, state.sessionDurationSeconds) +
    durationSeconds;

  return phaseComplete || state.elapsedSeconds >= phaseEndSeconds;
}

export function getActiveLessonSteps(level: Level): LessonStep[] {
  return level === "elementary" ? [1, 2, 3] : [1, 2, 3, 4, 5];
}

export function getScaledPhaseDurationSeconds(
  phase: Phase,
  totalDurationSeconds: number,
): number {
  // 定義済みのマップがあれば使用
  const map = PHASE_DURATION_MAP[totalDurationSeconds];
  if (map) return map[phase] ?? 0;

  // 定義外の時間は比率で計算（フォールバック）
  const totalBaseMinutes = PHASE_CONFIG.reduce((t, c) => t + c.duration, 0);
  const phaseConfig = PHASE_CONFIG.find((c) => c.id === phase);
  if (!phaseConfig || totalBaseMinutes <= 0) return 0;
  return Math.max(
    Math.round((phaseConfig.duration / totalBaseMinutes) * totalDurationSeconds),
    1,
  );
}

export function getPhaseStartSeconds(phase: Phase, totalDurationSeconds: number) {
  const phaseIndex = PHASE_ORDER.indexOf(phase);
  if (phaseIndex <= 0) return 0;
  return PHASE_ORDER.slice(0, phaseIndex).reduce(
    (total, item) => total + getScaledPhaseDurationSeconds(item, totalDurationSeconds),
    0,
  );
}
