import type { LessonStepConfig, PhaseConfig, Phase } from "@/types";

// セッション時間ごとのフェーズ割り振り（秒）
export const PHASE_DURATION_MAP: Record<number, Record<Phase, number>> = {
  // 5分コース
  300: {
    greeting:       30,  // 0:30
    smalltalk:       0,  // なし
    word_practice:  60,  // 1:30
    lesson:        180,  // 4:30
    goodbye:        30,  // 5:00
  },
  // 10分コース
  600: {
    greeting:       60,  // 1:00
    smalltalk:     120,  // 3:00
    word_practice: 120,  // 5:00
    lesson:        240,  // 9:00
    goodbye:        60,  // 10:00
  },
  // 25分コース
  1500: {
    greeting:       60,  //  1:00
    smalltalk:     120,  //  3:00
    word_practice: 300,  //  8:00
    lesson:        960,  // 24:00
    goodbye:        60,  // 25:00
  },
};

export const PHASE_CONFIG: PhaseConfig[] = [
  {
    id: "greeting",
    label: "あいさつ",
    labelEn: "Greeting",
    duration: 2,
    maxTurns: 4,
  },
  {
    id: "smalltalk",
    label: "おしゃべり",
    labelEn: "Small Talk",
    duration: 3,
    maxTurns: 6,
  },
  {
    id: "word_practice",
    label: "ことば",
    labelEn: "Words",
    duration: 5,
    maxTurns: 10,
  },
  {
    id: "lesson",
    label: "レッスン",
    labelEn: "Lesson",
    duration: 12,
    maxTurns: 24,
  },
  {
    id: "goodbye",
    label: "またね",
    labelEn: "Goodbye",
    duration: 3,
    maxTurns: 6,
  },
];

// 小学生モードでは Step 1〜3 のみ使用する。
export const LESSON_STEP_CONFIG: LessonStepConfig[] = [
  {
    step: 1,
    label: "きいてみよう",
    duration: 5,
  },
  {
    step: 2,
    label: "まねしてみよう",
    duration: 5,
  },
  {
    step: 3,
    label: "はなしてみよう",
    duration: 5,
  },
  {
    step: 4,
    label: "ひろげてみよう",
    duration: 5,
  },
  {
    step: 5,
    label: "チャレンジ",
    duration: 5,
  },
];
