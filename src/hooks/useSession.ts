"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getNextPhase } from "@/lib/sessionTimeline";
import { useLipSync } from "@/hooks/useLipSync";
import type {
  ChatMessage,
  Emotion,
  GeminiResponse,
  LessonStep,
  Level,
  MouthShape,
  Phase,
  SessionState,
} from "@/types";

interface UseSessionResult {
  state: SessionState;
  messages: ChatMessage[];
  emotion: Emotion;
  mouthShape: MouthShape;
  isSpeaking: boolean;
  isListening: boolean;
  isLoading: boolean;
  error: string | null;
  retryMessage: string | null;
  sendMessage: (text: string) => Promise<void>;
  requestHint: () => Promise<void>;
  forceGoodbye: () => void;
  setListening: (value: boolean) => void;
  replay: (text: string) => void;
  showCelebration: boolean;
  isCompleted: boolean;
}

interface UseSessionOptions {
  isPaused?: boolean;
  getCurrentElapsedSeconds?: () => number;
}

const initialState: SessionState = {
  sessionId: "",
  userId: "",
  phase: "greeting",
  lessonStep: 1,
  turnCount: 0,
  startedAt: new Date(),
  elapsedSeconds: 0,
  sessionDurationSeconds: 25 * 60,
  starsEarned: 0,
  level: "elementary",
};

export function useSession(
  sessionId: string,
  { isPaused = false, getCurrentElapsedSeconds }: UseSessionOptions = {},
): UseSessionResult {
  const lipSync = useLipSync();
  const [state, setState] = useState<SessionState>({
    ...initialState,
    sessionId,
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [emotion, setEmotion] = useState<Emotion>("happy");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const isRequestingRef = useRef(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    let isMounted = true;

    async function loadSession() {
      setIsLoading(true);
      let data:
        | {
            id: string;
            user_id: string;
            level: unknown;
            phase: unknown;
            lesson_step: unknown;
            messages: unknown;
            stars_earned: number | null;
            total_duration: number | null;
            started_at: string;
          }
        | null = null;
      let sessionError: unknown = null;

      try {
        const result = await createClient()
          .from("sessions")
          .select(
            "id,user_id,level,phase,lesson_step,messages,stars_earned,total_duration,started_at",
          )
          .eq("id", sessionId)
          .maybeSingle();

        data = result.data;
        sessionError = result.error;
      } catch (loadError) {
        sessionError = loadError;
      }

      if (!isMounted) {
        return;
      }

      if (sessionError || !data) {
        setError("セッションを読み込めませんでした。");
        setIsLoading(false);
        return;
      }

      const restoredMessages = normalizeMessages(data.messages);
      setState({
        sessionId: data.id,
        userId: data.user_id,
        phase: normalizePhase(data.phase),
        lessonStep: normalizeLessonStep(data.lesson_step),
        turnCount: restoredMessages.filter((message) => message.role === "user")
          .length,
        startedAt: new Date(data.started_at),
        elapsedSeconds: getElapsedSeconds(new Date(data.started_at)),
        sessionDurationSeconds: data.total_duration ?? 25 * 60,
        starsEarned: data.stars_earned ?? 0,
        level: normalizeLevel(data.level),
      });
      setMessages(restoredMessages);
      setIsLoading(false);
    }

    loadSession();

    return () => {
      isMounted = false;
    };
  }, [sessionId]);

  const speakText = useCallback(
    async (text: string) => {
      if (isPaused) {
        return;
      }

      setIsSpeaking(true);
      let audioUrl: string | null = null;

      try {
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        if (!response.ok) {
          throw new Error("TTS failed");
        }

        const blob = await response.blob();
        audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);
        currentAudioRef.current = audio;
        await new Promise<void>((resolve) => {
          lipSync.startSpeakingFromAudio(audio, () => {
            if (currentAudioRef.current === audio) {
              currentAudioRef.current = null;
            }

            if (audioUrl) {
              URL.revokeObjectURL(audioUrl);
              audioUrl = null;
            }

            setIsSpeaking(false);
            resolve();
          });
          audio.play().catch(() => {
            if (currentAudioRef.current === audio) {
              currentAudioRef.current = null;
            }

            if (audioUrl) {
              URL.revokeObjectURL(audioUrl);
              audioUrl = null;
            }

            setIsSpeaking(false);
            resolve();
          });
        });
      } catch {
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
        }

        // フォールバック: ブラウザ標準音声
        if (!("speechSynthesis" in window)) {
          setIsSpeaking(false);
          return;
        }
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.rate = 0.75;
        utterance.pitch = 1.1;
        await new Promise<void>((resolve) => {
          utterance.onend = () => {
            setIsSpeaking(false);
            resolve();
          };
          utterance.onerror = () => {
            setIsSpeaking(false);
            resolve();
          };
          lipSync.startSpeaking(utterance);
        });
      }
    },
    [isPaused, lipSync],
  );

  const replay = useCallback(
    (text: string) => {
      void speakText(text);
    },
    [speakText],
  );

  const replaySequence = useCallback(
    async (texts: string[]) => {
      for (const text of texts) {
        await speakText(text);
      }
    },
    [speakText],
  );

  useEffect(() => {
    if (!isPaused) {
      return;
    }

    currentAudioRef.current?.pause();
    currentAudioRef.current = null;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    lipSync.stop();
    const timeoutId = window.setTimeout(() => {
      setIsSpeaking(false);
      setIsListening(false);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [isPaused, lipSync]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();

      if (!trimmed || isPaused || isLoading || isRequestingRef.current) {
        return;
      }

      isRequestingRef.current = true;
      setError(null);
      setRetryMessage(null);
      setIsLoading(true);
      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        timestamp: new Date(),
      };

      setMessages((current) => [...current, userMessage]);

      try {
        const chatParams = {
          sessionId,
          message: trimmed,
          phase: state.phase,
          lessonStep: state.lessonStep,
          level: state.level,
          elapsedSeconds: getCurrentElapsedSeconds?.() ?? state.elapsedSeconds,
        };

        let response = await postChat(chatParams);

        // 503 またはネットワーク系エラーは自動リトライ
        if (!response.ok && response.status !== 429) {
          setRetryMessage("ちょっと待ってね...");
          await wait(1500);
          response = await postChat(chatParams);
        }

        if (!response.ok) {
          if (response.status === 429) {
            throw new Error("今日のAI利用上限に達しました。");
          }
          // それでも失敗なら再度リトライ
          setRetryMessage("もう一度試してみるね...");
          await wait(2000);
          response = await postChat(chatParams);
        }

        if (!response.ok) {
          throw new Error("メッセージ送信に失敗しました。しばらく待ってからもう一度お試しください。");
        }

        const geminiResponse = (await response.json()) as GeminiResponse;
        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: geminiResponse.reply,
          hint_ja: geminiResponse.hint_ja,
          emotion: geminiResponse.emotion,
          timestamp: new Date(),
        };
        const nextPhase = geminiResponse.next_phase
          ?? (geminiResponse.phase_complete
            ? (getNextPhase(state.phase) ?? state.phase)
            : state.phase);
        const transitionMessage =
          nextPhase !== state.phase ? createPhaseTransitionMessage(nextPhase) : null;

        setMessages((current) => [
          ...current,
          assistantMessage,
          ...(transitionMessage ? [transitionMessage] : []),
        ]);
        setEmotion(geminiResponse.emotion);
        setState((current) => {
          if (nextPhase === "goodbye" && current.phase !== "goodbye") {
            // goodbye フェーズに入ったら完了に近い
          }
          if (geminiResponse.phase_complete && nextPhase === current.phase && current.phase === "goodbye") {
            setIsCompleted(true);
          }

          const nextStars =
            nextPhase !== current.phase
              ? current.starsEarned + 1
              : current.starsEarned;

          if (nextStars > current.starsEarned) {
            setShowCelebration(true);
          }

          return {
            ...current,
            phase: nextPhase,
            lessonStep: geminiResponse.lesson_step ?? current.lessonStep,
            turnCount: current.turnCount + 1,
            starsEarned: nextStars,
            elapsedSeconds: geminiResponse.elapsed_seconds ?? current.elapsedSeconds,
          };
        });
        void replaySequence([
          geminiResponse.reply,
          ...(transitionMessage ? [transitionMessage.content] : []),
        ]);
      } catch (sendError) {
        const isTimeout = sendError instanceof Error && sendError.name === "AbortError";
        setError(
          isTimeout
            ? "通信がタイムアウトしました。もう一度送信してください。"
            : sendError instanceof Error
              ? sendError.message
              : "メッセージ送信に失敗しました。",
        );
      } finally {
        setRetryMessage(null);
        setIsLoading(false);
        isRequestingRef.current = false;
      }
    },
    [
      isLoading,
      isPaused,
      getCurrentElapsedSeconds,
      replaySequence,
      sessionId,
      state.elapsedSeconds,
      state.lessonStep,
      state.level,
      state.phase,
    ],
  );

  const requestHint = useCallback(async () => {
    await sendMessage("ヒントをください");
  }, [sendMessage]);

  const continueConversation = useCallback(
    async (reason: string) => {
      if (isLoading || isSpeaking || isListening || isCompleted || isRequestingRef.current) {
        return;
      }

      isRequestingRef.current = true;
      setError(null);
      setRetryMessage(null);
      setIsLoading(true);

      try {
        let response = await postChat({
          sessionId,
          message: reason,
          phase: state.phase,
          lessonStep: state.lessonStep,
          level: state.level,
          elapsedSeconds: getCurrentElapsedSeconds?.() ?? state.elapsedSeconds,
          mode: "proactive",
        });

        if (response.status === 503) {
          setRetryMessage("ちょっと待ってね...");
          await wait(1200);
          response = await postChat({
            sessionId,
            message: reason,
            phase: state.phase,
            lessonStep: state.lessonStep,
            level: state.level,
            elapsedSeconds: getCurrentElapsedSeconds?.() ?? state.elapsedSeconds,
            mode: "proactive",
          });
        }

        if (!response.ok) {
          throw new Error(
            response.status === 429
              ? "今日のAI利用上限に達しました。"
              : "会話の続きの準備に失敗しました。",
          );
        }

        const geminiResponse = (await response.json()) as GeminiResponse;
        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: geminiResponse.reply,
          hint_ja: geminiResponse.hint_ja,
          emotion: geminiResponse.emotion,
          timestamp: new Date(),
        };
        const nextPhase = geminiResponse.next_phase
          ?? (geminiResponse.phase_complete
            ? (getNextPhase(state.phase) ?? state.phase)
            : state.phase);
        const transitionMessage =
          nextPhase !== state.phase ? createPhaseTransitionMessage(nextPhase) : null;

        setMessages((current) => [
          ...current,
          assistantMessage,
          ...(transitionMessage ? [transitionMessage] : []),
        ]);
        setEmotion(geminiResponse.emotion);
        setState((current) => {
          if (geminiResponse.phase_complete && current.phase === "goodbye") {
            setIsCompleted(true);
          }

          const nextStars =
            geminiResponse.phase_complete && nextPhase !== current.phase
              ? current.starsEarned + 1
              : current.starsEarned;

          if (nextStars > current.starsEarned) {
            setShowCelebration(true);
          }

          return {
            ...current,
            phase: nextPhase,
            lessonStep: geminiResponse.lesson_step ?? current.lessonStep,
            starsEarned: nextStars,
          };
        });
        void replaySequence([
          geminiResponse.reply,
          ...(transitionMessage ? [transitionMessage.content] : []),
        ]);
      } catch (continueError) {
        setError(
          continueError instanceof Error
            ? continueError.message
            : "会話の続きの準備に失敗しました。",
        );
      } finally {
        setRetryMessage(null);
        setIsLoading(false);
        isRequestingRef.current = false;
      }
    },
    [
      isCompleted,
      isListening,
      isLoading,
      isSpeaking,
      getCurrentElapsedSeconds,
      replaySequence,
      sessionId,
      state.elapsedSeconds,
      state.lessonStep,
      state.level,
      state.phase,
    ],
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (isPaused || isLoading || isSpeaking || isListening || isCompleted) {
        return;
      }

      const currentMessages = messagesRef.current;
      const latestMessage = currentMessages.at(-1);
      const shouldNudge =
        latestMessage?.role === "assistant" &&
        Date.now() - latestMessage.timestamp.getTime() > 7000;

      if (!shouldNudge) {
        return;
      }

      void continueConversation(
        "Keep the conversation going. Ask the next short question or give the next practice instruction.",
      );
    }, 2500);

    return () => window.clearInterval(intervalId);
  }, [
    continueConversation,
    isCompleted,
    isListening,
    isLoading,
    isPaused,
    isSpeaking,
  ]);

  useEffect(() => {
    if (isPaused || isLoading || isSpeaking || isListening || isCompleted) {
      return;
    }

    if (messages.length > 0) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void continueConversation("Start the session warmly.");
    }, 800);

    return () => window.clearTimeout(timeoutId);
  }, [
    continueConversation,
    isCompleted,
    isListening,
    isLoading,
    isPaused,
    isSpeaking,
    messages.length,
  ]);

  const forceGoodbye = useCallback(() => {
    setState((current) =>
      current.phase === "goodbye" ? current : { ...current, phase: "goodbye" },
    );
  }, []);

  useEffect(() => {
    if (!showCelebration) {
      return;
    }

    const timeoutId = window.setTimeout(() => setShowCelebration(false), 2000);

    return () => window.clearTimeout(timeoutId);
  }, [showCelebration]);

  return {
    state,
    messages,
    emotion,
    mouthShape: lipSync.mouthShape,
    isSpeaking,
    isListening,
    isLoading,
    error,
    retryMessage,
    sendMessage,
    requestHint,
    forceGoodbye,
    setListening: setIsListening,
    replay,
    showCelebration,
    isCompleted,
  };
}

function createPhaseTransitionMessage(phase: Phase): ChatMessage {
  const transitions: Record<Phase, { content: string; hint_ja: string; emotion: Emotion }> = {
    greeting: {
      content: "First, let's say hello and warm up.",
      hint_ja: "まずは、あいさつをして英語に慣れよう。",
      emotion: "happy",
    },
    smalltalk: {
      content: "Next, let's have a short chat about things you like.",
      hint_ja: "つぎは、好きなものについて短くおしゃべりしよう。",
      emotion: "happy",
    },
    word_practice: {
      content: "Next, let's practice words. Listen and repeat.",
      hint_ja: "つぎは、ことばの練習だよ。聞いてまねしてね。",
      emotion: "encouraging",
    },
    lesson: {
      content: "Next, it's lesson time. Let's use the words together.",
      hint_ja: "つぎは、レッスンだよ。覚えたことばを使ってみよう。",
      emotion: "encouraging",
    },
    goodbye: {
      content: "Now, let's finish. Tell me one word you learned today.",
      hint_ja: "さいごに、今日覚えたことばをひとつ言ってみよう。",
      emotion: "celebrating",
    },
  };
  const transition = transitions[phase];

  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: transition.content,
    hint_ja: transition.hint_ja,
    emotion: transition.emotion,
    timestamp: new Date(),
  };
}

function postChat(body: {
  sessionId: string;
  message: string;
  phase: Phase;
  lessonStep: LessonStep;
  level: Level;
  elapsedSeconds?: number;
  mode?: "user" | "proactive";
}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 30000);
  return fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: controller.signal,
  }).finally(() => window.clearTimeout(timeoutId));
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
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
          "emotion" in message && isEmotion(message.emotion)
            ? message.emotion
            : undefined,
        timestamp:
          "timestamp" in message &&
          (typeof message.timestamp === "string" ||
            message.timestamp instanceof Date)
            ? new Date(message.timestamp)
            : new Date(),
      };
    })
    .filter((message): message is ChatMessage => message !== null);
}

function getElapsedSeconds(startedAt: Date) {
  return Math.max(Math.floor((Date.now() - startedAt.getTime()) / 1000), 0);
}

function normalizePhase(value: unknown): Phase {
  return value === "smalltalk" ||
    value === "word_practice" ||
    value === "lesson" ||
    value === "goodbye" ||
    value === "greeting"
    ? value
    : "greeting";
}

function normalizeLessonStep(value: unknown): LessonStep {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
    ? (value as LessonStep)
    : 1;
}

function normalizeLevel(value: unknown): Level {
  return value === "junior" ? "junior" : "elementary";
}

function isEmotion(value: unknown): value is Emotion {
  return (
    value === "happy" ||
    value === "thinking" ||
    value === "encouraging" ||
    value === "celebrating" ||
    value === "neutral"
  );
}
