export type Level = "elementary" | "junior";
export type Phase =
  | "greeting"
  | "smalltalk"
  | "word_practice"
  | "lesson"
  | "goodbye";
export type LessonStep = 1 | 2 | 3 | 4 | 5;
export type Emotion =
  | "happy"
  | "thinking"
  | "encouraging"
  | "celebrating"
  | "neutral";
export type MouthShape = "close" | "u" | "i" | "a";

export interface PhaseConfig {
  id: Phase;
  label: string;
  labelEn: string;
  duration: number; // 分
  maxTurns: number;
}

export interface LessonStepConfig {
  step: LessonStep;
  label: string;
  duration: number; // 分
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  hint_ja?: string | null;
  emotion?: Emotion;
  timestamp: Date;
}

export interface SessionState {
  sessionId: string;
  userId: string;
  phase: Phase;
  lessonStep: LessonStep;
  turnCount: number;
  startedAt: Date;
  elapsedSeconds: number;
  sessionDurationSeconds: number;
  starsEarned: number;
  level: Level;
}

export interface GeminiResponse {
  reply: string;
  hint_ja: string | null;
  emotion: Emotion;
  phase_complete: boolean;
  lesson_step?: LessonStep;
  next_phase?: Phase;
  elapsed_seconds?: number;
}
