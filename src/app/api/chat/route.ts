import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { generateReply } from "@/lib/gemini";
import { getNextPhase, shouldAdvancePhase } from "@/lib/sessionTimeline";
import type {
  ChatMessage,
  GeminiResponse,
  LessonStep,
  Level,
  Phase,
  SessionState,
} from "@/types";

interface ChatRequest {
  sessionId: string;
  message: string;
  phase: Phase;
  lessonStep: LessonStep;
  level: Level;
  topicId?: string;
  userName?: string;
  mode?: "user" | "proactive";
  elapsedSeconds?: number;
  sessionDurationSeconds?: number;
  clientMessages?: unknown[];
}

const GENERIC_FALLBACK: GeminiResponse = {
  reply: "Let's try an easy one. What food do you like?",
  hint_ja: "答えやすい質問にするね。好きな食べ物を英語で言ってみよう。",
  emotion: "encouraging",
  phase_complete: false,
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<ChatRequest>;
    const validationError = validateRequest(body);

    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const params = body as ChatRequest;

    // [START] はセッション開始コマンド - Gemini不要で固定挨拶を返す
    const isStartCommand = params.message === "[START]";

    if (isStartCommand) {
      const greetings = [
        "Hello! I'm Harinezumi kun! What's your name?",
        "Hi there! I'm Harinezumi kun! Nice to meet you! What's your name?",
        "Hello! I'm Harinezumi kun! Are you ready to speak English? What's your name?",
      ];
      const greeting = greetings[Math.floor(Math.random() * greetings.length)];
      const greetingResponse = {
        reply: greeting,
        hint_ja: null,
        emotion: "happy" as const,
        phase_complete: false,
        next_phase: params.phase,
      };

      // 挨拶をSupabaseに保存して次回の会話履歴に残す
      const supabaseStart = createAdminClient();
      const greetingMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: greeting,
        hint_ja: null,
        emotion: "happy",
        timestamp: new Date(),
      };
      const startPersistPromise = supabaseStart
        .from("sessions")
        .update({
          messages: serializeMessages([greetingMessage]),
          started_at: new Date().toISOString(), // 挨拶時点をスタートとする
        })
        .eq("id", params.sessionId)
        .then(({ error }) => {
          if (error) {
            console.error("Start session update failed:", error);
          }
        });
      void startPersistPromise;

      return NextResponse.json(greetingResponse);
    }

    if (
      (params.mode ?? "user") === "user" &&
      shouldUseFallbackForInput(params.message)
    ) {
      return NextResponse.json(getFallbackResponse(params.phase));
    }

    const clientMessages = normalizeMessages(params.clientMessages);

    if (clientMessages.length > 0) {
      return createFastChatResponse(params, clientMessages);
    }

    const supabase = createAdminClient();
    const today = new Date().toISOString().slice(0, 10);
    const dailyLimit = Number(process.env.DAILY_GEMINI_LIMIT ?? 500);

    const { data: session, error: sessionError } = await supabase
      .from("sessions")
      .select("id,user_id,topic_id,messages,stars_earned,total_duration,started_at")
      .eq("id", params.sessionId)
      .single();

    if (sessionError || !session) {
      console.error("Session load failed; continuing without history:", sessionError);
      return createStatelessChatResponse(params);
    }

    const existingMessages = normalizeMessages(session.messages);
    const usage = await getOrCreateDailyUsage(supabase, today);

    if (usage.gemini_calls >= dailyLimit) {
      return NextResponse.json(
        { error: "Daily Gemini API limit exceeded." },
        { status: 429 },
      );
    }

    const topicWords = getOrderedTopicWords(
      await getTopicWords(supabase, params.topicId ?? session.topic_id),
      existingMessages,
      params.phase,
    );
    const isProactive = params.mode === "proactive";

    // [START] はセッション開始コマンド - ユーザーメッセージとしてGeminiに渡さない
    const userMessage: ChatMessage | null = isStartCommand ? null : {
      id: crypto.randomUUID(),
      role: "user",
      content: isProactive
        ? buildProactiveInstruction(params.message)
        : params.message,
      timestamp: new Date(),
    };
    const messagesForGemini = userMessage
      ? [...existingMessages, userMessage]
      : existingMessages;

    let geminiResponse: GeminiResponse;

    try {
      geminiResponse = await generateReply({
        messages: messagesForGemini,
        phase: params.phase,
        lessonStep: params.lessonStep,
        level: params.level,
        topicWords,
        userName: params.userName,
      });
    } catch {
      return NextResponse.json(getFallbackResponse(params.phase));
    }

    const assistantMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: geminiResponse.reply,
      hint_ja: geminiResponse.hint_ja,
      emotion: geminiResponse.emotion,
      timestamp: new Date(),
    };
    const nextMessages = (isProactive || isStartCommand)
      ? [...existingMessages, assistantMessage]
      : [...messagesForGemini, assistantMessage];
    const elapsedSeconds = getRequestElapsedSeconds(
      params.elapsedSeconds,
      session.started_at,
    );
    const state: SessionState = {
      sessionId: session.id,
      userId: session.user_id,
      phase: params.phase,
      lessonStep: params.lessonStep,
      turnCount: nextMessages.filter((message) => message.role === "user")
        .length,
      startedAt: new Date(session.started_at),
      elapsedSeconds,
      sessionDurationSeconds: session.total_duration ?? 25 * 60,
      starsEarned: session.stars_earned ?? 0,
      level: params.level,
    };
    const shouldAdvance = shouldAdvancePhase(
      state,
      geminiResponse.phase_complete,
    );
    const nextPhase = shouldAdvance
      ? (getNextPhase(params.phase) ?? params.phase)
      : params.phase;
    const nextLessonStep = geminiResponse.lesson_step ?? params.lessonStep;
    const isCompleted =
      params.phase === "goodbye" && geminiResponse.phase_complete;

    const persistPromise = Promise.all([
      supabase.from("sessions").update({
        messages: serializeMessages(nextMessages),
        phase: nextPhase,
        lesson_step: nextLessonStep,
        status: isCompleted ? "completed" : "active",
        completed_at: isCompleted ? new Date().toISOString() : null,
      }).eq("id", params.sessionId),
      supabase.from("daily_usage")
        .update({ gemini_calls: usage.gemini_calls + 1 })
        .eq("date", today),
    ]).then(([sessionUpdate, usageUpdate]) => {
      if (sessionUpdate.error) {
        console.error("Session update failed:", sessionUpdate.error);
      }

      if (usageUpdate.error) {
        console.error("Daily usage update failed:", usageUpdate.error);
      }
    });

    void persistPromise;

    // サーバーが判断したフェーズ・フェーズ進行をすぐ返す。TTSはクライアント側で後追い再生する。
    return NextResponse.json({
      ...geminiResponse,
      phase_complete: shouldAdvance || geminiResponse.phase_complete,
      next_phase: nextPhase,
      elapsed_seconds: elapsedSeconds,
    });
  } catch (err) {
    console.error("Chat API error:", err);
    // 予期しないエラーでもフォールバック返答を返す（エラー画面を出さない）
    return NextResponse.json(GENERIC_FALLBACK);
  }
}

function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase admin environment variables are not configured.");
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function getOrCreateDailyUsage(
  supabase: ReturnType<typeof createAdminClient>,
  date: string,
) {
  await supabase
    .from("daily_usage")
    .upsert({ date }, { onConflict: "date", ignoreDuplicates: true });

  const { data, error } = await supabase
    .from("daily_usage")
    .select("gemini_calls")
    .eq("date", date)
    .single();

  if (error || !data) {
    throw new Error("Failed to load daily usage.");
  }

  return data;
}

async function getTopicWords(
  supabase: ReturnType<typeof createAdminClient>,
  topicId?: string | null,
) {
  if (!topicId) {
    return [];
  }

  const { data } = await supabase
    .from("lesson_topics")
    .select("words")
    .eq("id", topicId)
    .maybeSingle();

  if (!Array.isArray(data?.words)) {
    return [];
  }

  return data.words
    .map((word) =>
      typeof word === "object" && word !== null && "en" in word
        ? "ja" in word
          ? `${String(word.en)}=${String(word.ja)}`
          : String(word.en)
        : null,
    )
    .filter((word): word is string => Boolean(word));
}

function normalizeMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((message): ChatMessage | null => {
      if (
        typeof message !== "object" ||
        message === null ||
        !("role" in message) ||
        !("content" in message) ||
        (message.role !== "user" && message.role !== "assistant") ||
        typeof message.content !== "string"
      ) {
        return null;
      }

      return {
        id:
          "id" in message && typeof message.id === "string"
            ? message.id
            : crypto.randomUUID(),
        role: message.role,
        content: message.content,
        hint_ja:
          "hint_ja" in message &&
          (typeof message.hint_ja === "string" || message.hint_ja === null)
            ? message.hint_ja
            : null,
        emotion:
          "emotion" in message && typeof message.emotion === "string"
            ? message.emotion
            : undefined,
        timestamp:
          "timestamp" in message &&
          (typeof message.timestamp === "string" ||
            message.timestamp instanceof Date)
            ? new Date(message.timestamp)
            : new Date(),
      } as ChatMessage;
    })
    .filter((message): message is ChatMessage => message !== null);
}

function getOrderedTopicWords(
  topicWords: string[],
  messages: ChatMessage[],
  phase: Phase,
) {
  if (phase !== "word_practice" || topicWords.length <= 1) {
    return topicWords;
  }

  const practicedWords = messages
    .filter((message) => message.role === "assistant")
    .flatMap((message) => extractMentionedTopicWords(message.content, topicWords));
  const lastPracticedWord = practicedWords.at(-1);
  const practicedCounts = new Map<string, number>();

  practicedWords.forEach((word) => {
    practicedCounts.set(word, (practicedCounts.get(word) ?? 0) + 1);
  });

  return [...topicWords].sort((a, b) => {
    const aWord = getEnglishWord(a);
    const bWord = getEnglishWord(b);

    if (aWord === lastPracticedWord) return 1;
    if (bWord === lastPracticedWord) return -1;

    return (practicedCounts.get(aWord) ?? 0) - (practicedCounts.get(bWord) ?? 0);
  });
}

function extractMentionedTopicWords(content: string, topicWords: string[]) {
  const normalizedContent = content.toLowerCase();

  return topicWords
    .map(getEnglishWord)
    .filter((word) => {
      const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      return new RegExp(`\\b${escapedWord}\\b`, "i").test(normalizedContent);
    });
}

function getEnglishWord(topicWord: string) {
  return topicWord.split("=")[0]?.trim().toLowerCase() ?? topicWord.toLowerCase();
}

function serializeMessages(messages: ChatMessage[]) {
  return messages.map((message) => ({
    ...message,
    timestamp: message.timestamp.toISOString(),
  }));
}

function validateRequest(body: Partial<ChatRequest>) {
  if (!body.sessionId || typeof body.sessionId !== "string") {
    return "sessionId is required.";
  }

  if (!body.message || typeof body.message !== "string") {
    return "message is required.";
  }

  if (!isPhase(body.phase)) {
    return "phase is invalid.";
  }

  if (!isLessonStep(body.lessonStep)) {
    return "lessonStep is invalid.";
  }

  if (!isLevel(body.level)) {
    return "level is invalid.";
  }

  if (
    body.mode !== undefined &&
    body.mode !== "user" &&
    body.mode !== "proactive"
  ) {
    return "mode is invalid.";
  }

  if (
    body.elapsedSeconds !== undefined &&
    (
      typeof body.elapsedSeconds !== "number" ||
      !Number.isFinite(body.elapsedSeconds) ||
      body.elapsedSeconds < 0
    )
  ) {
    return "elapsedSeconds is invalid.";
  }

  return null;
}

function getRequestElapsedSeconds(
  elapsedSeconds: number | undefined,
  startedAt: string,
) {
  if (typeof elapsedSeconds === "number" && Number.isFinite(elapsedSeconds)) {
    return Math.max(Math.floor(elapsedSeconds), 0);
  }

  return Math.max(
    Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000),
    0,
  );
}

function buildProactiveInstruction(reason: string) {
  return `The student is waiting or silent. Continue the English conversation as Hana. Reason: ${reason}. Always end with something the student can answer, such as "Say: ...", "Repeat: ...", or an easy "A or B?" choice. Do not mention that this is automatic.`;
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

async function createFastChatResponse(
  params: ChatRequest,
  clientMessages: ChatMessage[],
) {
  const supabase = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const topicWordsPromise = params.topicId
    ? getTopicWords(supabase, params.topicId)
    : Promise.resolve<string[]>([]);
  const isProactive = params.mode === "proactive";
  const geminiMessages = isProactive
    ? [
        ...clientMessages,
        {
          id: crypto.randomUUID(),
          role: "user" as const,
          content: buildProactiveInstruction(params.message),
          timestamp: new Date(),
        },
      ]
    : clientMessages;

  let geminiResponse: GeminiResponse;

  try {
    geminiResponse = await generateReply({
      messages: geminiMessages,
      phase: params.phase,
      lessonStep: params.lessonStep,
      level: params.level,
      topicWords: await topicWordsPromise,
      userName: params.userName,
    });
  } catch {
    geminiResponse = getFallbackResponse(params.phase);
  }

  const elapsedSeconds = getRequestElapsedSeconds(
    params.elapsedSeconds,
    new Date().toISOString(),
  );
  const totalDuration =
    params.sessionDurationSeconds ?? 25 * 60;
  const nextMessages = [
    ...clientMessages,
    {
      id: crypto.randomUUID(),
      role: "assistant" as const,
      content: geminiResponse.reply,
      hint_ja: geminiResponse.hint_ja,
      emotion: geminiResponse.emotion,
      timestamp: new Date(),
    },
  ];
  const state: SessionState = {
    sessionId: params.sessionId,
    userId: "",
    phase: params.phase,
    lessonStep: params.lessonStep,
    turnCount: nextMessages.filter((message) => message.role === "user").length,
    startedAt: new Date(),
    elapsedSeconds,
    sessionDurationSeconds: totalDuration,
    starsEarned: 0,
    level: params.level,
  };
  const shouldAdvance = shouldAdvancePhase(
    state,
    geminiResponse.phase_complete,
  );
  const nextPhase = shouldAdvance
    ? (getNextPhase(params.phase) ?? params.phase)
    : params.phase;
  const nextLessonStep = geminiResponse.lesson_step ?? params.lessonStep;
  const isCompleted =
    params.phase === "goodbye" && geminiResponse.phase_complete;

  void persistFastChatResponse({
    supabase,
    today,
    params,
    nextMessages,
    nextPhase,
    nextLessonStep,
    isCompleted,
  });

  return NextResponse.json({
    ...geminiResponse,
    phase_complete: shouldAdvance || geminiResponse.phase_complete,
    next_phase: nextPhase,
    elapsed_seconds: elapsedSeconds,
  });
}

async function persistFastChatResponse({
  supabase,
  today,
  params,
  nextMessages,
  nextPhase,
  nextLessonStep,
  isCompleted,
}: {
  supabase: ReturnType<typeof createAdminClient>;
  today: string;
  params: ChatRequest;
  nextMessages: ChatMessage[];
  nextPhase: Phase;
  nextLessonStep: LessonStep;
  isCompleted: boolean;
}) {
  try {
    const usage = await getOrCreateDailyUsage(supabase, today);
    const dailyLimit = Number(process.env.DAILY_GEMINI_LIMIT ?? 500);

    if (usage.gemini_calls >= dailyLimit) {
      console.error("Daily Gemini API limit exceeded after fast response.");
      return;
    }

    const [sessionUpdate, usageUpdate] = await Promise.all([
      supabase
        .from("sessions")
        .update({
          messages: serializeMessages(nextMessages),
          phase: nextPhase,
          lesson_step: nextLessonStep,
          status: isCompleted ? "completed" : "active",
          completed_at: isCompleted ? new Date().toISOString() : null,
        })
        .eq("id", params.sessionId),
      supabase
        .from("daily_usage")
        .update({ gemini_calls: usage.gemini_calls + 1 })
        .eq("date", today),
    ]);

    if (sessionUpdate.error) {
      console.error("Fast session update failed:", sessionUpdate.error);
    }

    if (usageUpdate.error) {
      console.error("Fast usage update failed:", usageUpdate.error);
    }
  } catch (error) {
    console.error("Fast persistence failed:", error);
  }
}

async function createStatelessChatResponse(params: ChatRequest) {
  try {
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content:
        params.mode === "proactive"
          ? buildProactiveInstruction(params.message)
          : params.message,
      timestamp: new Date(),
    };
    const geminiResponse = await generateReply({
      messages: [userMessage],
      phase: params.phase,
      lessonStep: params.lessonStep,
      level: params.level,
      topicWords: [],
      userName: params.userName,
    });

    return NextResponse.json({
      ...geminiResponse,
      next_phase: params.phase,
      elapsed_seconds: params.elapsedSeconds ?? 0,
    });
  } catch (error) {
    console.error("Stateless chat fallback failed:", error);

    return NextResponse.json({
      ...getFallbackResponse(params.phase),
      next_phase: params.phase,
      elapsed_seconds: params.elapsedSeconds ?? 0,
    });
  }
}

function isPhase(value: unknown): value is Phase {
  return (
    value === "greeting" ||
    value === "smalltalk" ||
    value === "word_practice" ||
    value === "lesson" ||
    value === "goodbye"
  );
}

function isLessonStep(value: unknown): value is LessonStep {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

function isLevel(value: unknown): value is Level {
  return value === "elementary" || value === "junior";
}

function shouldUseFallbackForInput(message: string) {
  const trimmed = message.trim();
  const hasEnglishLetter = /[A-Za-z]/.test(trimmed);
  const hasJapanese = /[\u3040-\u30ff\u3400-\u9fff]/.test(trimmed);
  const compact = trimmed.replace(/\s+/g, "");
  const looksRandom =
    compact.length >= 10 &&
    /^[A-Za-z0-9!-/:-@[-`{-~]+$/.test(compact) &&
    !/[aeiouAEIOU]/.test(compact);

  return looksRandom || (hasJapanese && !hasEnglishLetter);
}
