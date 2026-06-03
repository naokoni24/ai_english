import {
  GoogleGenerativeAI,
  HarmBlockThreshold,
  HarmCategory,
} from "@google/generative-ai";
import { getSystemPrompt } from "@/lib/systemPrompts";
import type {
  ChatMessage,
  Emotion,
  GeminiResponse,
  LessonStep,
  Level,
  Phase,
} from "@/types";

interface GenerateReplyParams {
  messages: ChatMessage[];
  phase: Phase;
  lessonStep: LessonStep;
  level: Level;
  topicWords?: string[];
  userName?: string;
}

const VALID_EMOTIONS: Emotion[] = [
  "happy",
  "thinking",
  "encouraging",
  "celebrating",
  "neutral",
];

const SAFETY_SETTINGS = [
  HarmCategory.HARM_CATEGORY_HATE_SPEECH,
  HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
  HarmCategory.HARM_CATEGORY_HARASSMENT,
  HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
  HarmCategory.HARM_CATEGORY_CIVIC_INTEGRITY,
].map((category) => ({
  category,
  threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
}));

export async function generateReply({
  messages,
  phase,
  lessonStep,
  level,
  topicWords = [],
  userName,
}: GenerateReplyParams): Promise<GeminiResponse> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash-lite",
    safetySettings: SAFETY_SETTINGS,
    generationConfig: {
      maxOutputTokens: 400,
      responseMimeType: "application/json",
      // @ts-expect-error thinking config
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  const recentMessages = messages.slice(-8);
  const prompt = buildPrompt({
    systemPrompt: getSystemPrompt(phase, level, topicWords),
    messages: recentMessages,
    phase,
    lessonStep,
    level,
    topicWords,
    userName,
  });

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  return parseGeminiResponse(text, phase);
}

function buildPrompt({
  systemPrompt,
  messages,
  phase,
  lessonStep,
  level,
  topicWords,
  userName,
}: {
  systemPrompt: string;
  messages: ChatMessage[];
  phase: Phase;
  lessonStep: LessonStep;
  level: Level;
  topicWords: string[];
  userName?: string;
}) {
  const history = messages
    .map((message) => `${message.role}: ${message.content}`)
    .join("\n");

  return `${systemPrompt}

現在の状態:
- phase: ${phase}
- lesson_step: ${lessonStep}
- level: ${level}
- user_name: ${userName ?? "Student"}
- topic_words: ${topicWords.join(", ") || "none"}

直近の会話（最大8ターン）:
${history || "まだ会話はありません。"}

JSONのみで返答してください。`;
}

function parseGeminiResponse(text: string, phase: Phase): GeminiResponse {
  try {
    const parsed = JSON.parse(stripCodeFence(text)) as Partial<GeminiResponse>;

    if (
      typeof parsed.reply !== "string" ||
      !("hint_ja" in parsed) ||
      (parsed.hint_ja !== null && typeof parsed.hint_ja !== "string") ||
      !isEmotion(parsed.emotion) ||
      typeof parsed.phase_complete !== "boolean"
    ) {
      console.error("[Gemini] parse validation failed:", JSON.stringify(parsed));
      return getFallbackResponse(phase);
    }

    // 聞き返し表現を検出したら前向きな返答に置き換える
    const bannedPhrases = ["can you say that again", "please speak slowly", "speak more slowly"];
    const replyLower = parsed.reply.toLowerCase();
    if (bannedPhrases.some(phrase => replyLower.includes(phrase))) {
      return getFallbackResponse(phase);
    }

    const response: GeminiResponse = {
      reply: makeReplyAnswerable(parsed.reply, phase, parsed.phase_complete),
      hint_ja: parsed.hint_ja,
      emotion: parsed.emotion,
      phase_complete: parsed.phase_complete,
    };

    if (phase === "lesson" && isLessonStep(parsed.lesson_step)) {
      response.lesson_step = parsed.lesson_step;
    }

    return response;
  } catch {
    return getFallbackResponse(phase);
  }
}

function getFallbackResponse(phase: Phase): GeminiResponse {
  const responses: Record<Phase, GeminiResponse> = {
    greeting: {
      reply: "Nice! How are you today? Say: I'm happy.",
      hint_ja: "今日はどんな気分かな？ happy / good / sleepy などで答えてみよう。",
      emotion: "happy",
      phase_complete: false,
    },
    smalltalk: {
      reply: "Nice! What food do you like? Say: I like pizza.",
      hint_ja: "好きな食べ物を英語で言ってみよう。例: I like pizza.",
      emotion: "happy",
      phase_complete: false,
    },
    word_practice: {
      reply: "Let's practice one word. Repeat: cat.",
      hint_ja: "cat は「ねこ」だよ。まねして言ってみよう。",
      emotion: "encouraging",
      phase_complete: false,
    },
    lesson: {
      reply: "Let's make a sentence. Say: I like cats.",
      hint_ja: "I like cats. は「ねこが好きです。」だよ。",
      emotion: "encouraging",
      phase_complete: false,
    },
    goodbye: {
      reply: "Great job today! Say one word: cat.",
      hint_ja: "今日覚えた英単語をひとつ言ってみよう。",
      emotion: "celebrating",
      phase_complete: false,
    },
  };

  return responses[phase];
}

function makeReplyAnswerable(
  reply: string,
  phase: Phase,
  phaseComplete: boolean,
) {
  if (phase === "goodbye" && phaseComplete) {
    return reply;
  }

  if (hasAnswerCue(reply)) {
    return reply;
  }

  const prompts: Record<Phase, string> = {
    greeting: " Say: I'm happy.",
    smalltalk: " Say: I like pizza.",
    word_practice: " Repeat: cat.",
    lesson: " Say: I like cats.",
    goodbye: " Say one word: cat.",
  };

  return `${reply.trim()}${prompts[phase]}`;
}

function hasAnswerCue(reply: string) {
  const lower = reply.toLowerCase();

  return (
    reply.includes("?") ||
    lower.includes("say:") ||
    lower.includes("repeat:") ||
    lower.includes("repeat after me") ||
    lower.includes("choose:") ||
    lower.includes("a or b") ||
    lower.includes("one word")
  );
}

function stripCodeFence(text: string) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
}

function isEmotion(value: unknown): value is Emotion {
  return typeof value === "string" && VALID_EMOTIONS.includes(value as Emotion);
}

function isLessonStep(value: unknown): value is LessonStep {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}
