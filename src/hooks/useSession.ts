"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { getNextPhase } from "@/lib/sessionTimeline";
import { prepareSpeechText } from "@/lib/speechText";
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
  startConversation: () => Promise<void>;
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

interface PendingPhaseTransition {
  nextPhase: Phase;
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
  // iOS音声アンロック用：再利用するAudio要素（マウント時に作成）
  const unlockedAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // コンポーネントマウント時（ユーザー操作直後のページ遷移）にAudio要素を作成
    const audio = new Audio();
    audio.setAttribute("playsinline", "");
    audio.muted = true;
    // 無音を一瞬再生してiOSのブロックを解除
    void audio.play().then(() => {
      audio.pause();
      audio.muted = false;
      unlockedAudioRef.current = audio;
    }).catch(() => {
      audio.muted = false;
      unlockedAudioRef.current = audio;
    });
    return () => {
      audio.pause();
    };
  }, []);
  const messagesRef = useRef<ChatMessage[]>([]);
  const topicIdRef = useRef<string | null>(null);
  const pendingPhaseTransitionRef = useRef<PendingPhaseTransition | null>(null);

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
            topic_id: string | null;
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
            "id,user_id,topic_id,level,phase,lesson_step,messages,stars_earned,total_duration,started_at",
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
      topicIdRef.current = data.topic_id;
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
    async (text: string, audioBase64?: string | null) => {
      const speechText = prepareSpeechText(text) || text;

      if (isPaused) {
        return;
      }

      setIsSpeaking(true);
      let audioUrl: string | null = null;

      try {
        if (audioBase64) {
          await new Promise<void>((resolve) => {
            lipSync.startSpeakingFromBuffer(base64ToArrayBuffer(audioBase64), () => {
              setIsSpeaking(false);
              resolve();
            });
          });

          return;
        }

        const blob = await fetchTtsAudio(speechText);
        console.log("[TTS] blob result:", blob ? `OK (${blob.size} bytes)` : "null/failed");

        if (!blob) {
          throw new Error("TTS failed");
        }

        audioUrl = URL.createObjectURL(blob);

        // 毎回新規作成（createMediaElementSourceは1要素1回のみ）
        const audio = new Audio(audioUrl);
        audio.setAttribute("playsinline", "");

        currentAudioRef.current = audio;
        await playAudioWithLipSync(audio, audioUrl, lipSync, currentAudioRef, () => {
          audioUrl = null;
          setIsSpeaking(false);
        });
      } catch (ttsError) {
        console.error("[TTS] playback failed, falling back to speechSynthesis:", ttsError);
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
        }

        // フォールバック: ブラウザ標準音声
        if (!("speechSynthesis" in window)) {
          setIsSpeaking(false);
          return;
        }
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(speechText);
        utterance.lang = "en-US";
        utterance.rate = 0.75;
        utterance.pitch = 1.4; // 高めに設定して女性声に近づける
        // 女性声を優先して選択
        const voices = window.speechSynthesis.getVoices();
        const femaleVoice = voices.find(v =>
          v.lang.startsWith("en") && (
            v.name.toLowerCase().includes("female") ||
            v.name.toLowerCase().includes("samantha") ||
            v.name.toLowerCase().includes("victoria") ||
            v.name.toLowerCase().includes("karen") ||
            v.name.toLowerCase().includes("woman")
          )
        ) ?? voices.find(v => v.lang.startsWith("en"));
        if (femaleVoice) utterance.voice = femaleVoice;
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
    async (items: Array<{ text: string; audioBase64?: string | null }>) => {
      for (const item of items) {
        await speakText(item.text, item.audioBase64);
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
        const pendingTransition = pendingPhaseTransitionRef.current;

        if (pendingTransition) {
          pendingPhaseTransitionRef.current = null;
          const transitionMessage = createPhaseTransitionMessage(
            pendingTransition.nextPhase,
          );
          const nextMessages = [
            ...messagesRef.current,
            userMessage,
            transitionMessage,
          ];

          setMessages(nextMessages);
          setState((current) => {
            const nextStars = current.starsEarned + 1;
            setShowCelebration(true);

            return {
              ...current,
              phase: pendingTransition.nextPhase,
              turnCount: current.turnCount + 1,
              starsEarned: nextStars,
            };
          });
          void persistClientPhaseTransition({
            sessionId,
            messages: nextMessages,
            nextPhase: pendingTransition.nextPhase,
          });
          window.setTimeout(() => {
            void replaySequence([{ text: transitionMessage.content }]);
          }, 0);
          return;
        }

        const chatParams = {
          sessionId,
          message: trimmed,
          phase: state.phase,
          lessonStep: state.lessonStep,
          level: state.level,
          topicId: topicIdRef.current ?? undefined,
          elapsedSeconds: getCurrentElapsedSeconds?.() ?? state.elapsedSeconds,
          sessionDurationSeconds: state.sessionDurationSeconds,
          clientMessages: [...messagesRef.current, userMessage].slice(-8),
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
        const shouldTransitionPhase = nextPhase !== state.phase;
        const transitionMessage = shouldTransitionPhase
          ? createPhaseTransitionMessage(nextPhase)
          : null;
        const shouldCompleteGoodbye =
          geminiResponse.phase_complete &&
          !shouldTransitionPhase &&
          state.phase === "goodbye";

        setMessages((current) => [...current, assistantMessage]);
        setEmotion(geminiResponse.emotion);
        setState((current) => {
          return {
            ...current,
            lessonStep: geminiResponse.lesson_step ?? current.lessonStep,
            turnCount: current.turnCount + 1,
            elapsedSeconds: geminiResponse.elapsed_seconds ?? current.elapsedSeconds,
          };
        });

        window.setTimeout(() => {
          void (async () => {
            await replaySequence([{ text: geminiResponse.reply }]);

            if (transitionMessage) {
              pendingPhaseTransitionRef.current = { nextPhase };
            }

            if (shouldCompleteGoodbye) {
              setIsCompleted(true);
            }
          })();
        }, 0);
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
      state.sessionDurationSeconds,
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
          topicId: topicIdRef.current ?? undefined,
          elapsedSeconds: getCurrentElapsedSeconds?.() ?? state.elapsedSeconds,
          sessionDurationSeconds: state.sessionDurationSeconds,
          clientMessages: messagesRef.current.slice(-8),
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
            topicId: topicIdRef.current ?? undefined,
            elapsedSeconds: getCurrentElapsedSeconds?.() ?? state.elapsedSeconds,
            sessionDurationSeconds: state.sessionDurationSeconds,
            clientMessages: messagesRef.current.slice(-8),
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
        const shouldTransitionPhase = nextPhase !== state.phase;
        const transitionMessage = shouldTransitionPhase
          ? createPhaseTransitionMessage(nextPhase)
          : null;
        const shouldCompleteGoodbye =
          geminiResponse.phase_complete &&
          !shouldTransitionPhase &&
          state.phase === "goodbye";

        setMessages((current) => [...current, assistantMessage]);
        setEmotion(geminiResponse.emotion);
        setState((current) => {
          return {
            ...current,
            lessonStep: geminiResponse.lesson_step ?? current.lessonStep,
            // [START]レスポンス時（最初のメッセージ）にタイマーをリセット
            ...(reason === "[START]" ? { startedAt: new Date(), elapsedSeconds: 0 } : {}),
          };
        });
        window.setTimeout(() => {
          void (async () => {
            await replaySequence([{ text: geminiResponse.reply }]);

            if (transitionMessage) {
              pendingPhaseTransitionRef.current = { nextPhase };
            }

            if (shouldCompleteGoodbye) {
              setIsCompleted(true);
            }
          })();
        }, 0);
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
      state.sessionDurationSeconds,
    ],
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (isPaused || isLoading || isSpeaking || isListening || isCompleted) {
        return;
      }

      const currentMessages = messagesRef.current;
      if (pendingPhaseTransitionRef.current) {
        return;
      }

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

  const startConversation = useCallback(async () => {
    if (
      isPaused ||
      isLoading ||
      isSpeaking ||
      isListening ||
      isCompleted ||
      messagesRef.current.length > 0
    ) {
      return;
    }

    await continueConversation("[START]");
  }, [
    continueConversation,
    isCompleted,
    isListening,
    isLoading,
    isPaused,
    isSpeaking,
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
    startConversation,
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
      content: "First, let's say hello. Say: Hello!",
      hint_ja: "まずは、あいさつをして英語に慣れよう。",
      emotion: "happy",
    },
    smalltalk: {
      content: "Great! Now let's chat. Say: I like pizza.",
      hint_ja: "つぎはおしゃべり！好きなものは何かな？",
      emotion: "happy",
    },
    word_practice: {
      content: "Now let's practice words. Repeat: cat.",
      hint_ja: "ことば練習だよ！まねして言ってね！",
      emotion: "encouraging",
    },
    lesson: {
      content: "Lesson time! Say: Ready!",
      hint_ja: "レッスンスタート！準備できたら「Ready!」と言ってね！",
      emotion: "encouraging",
    },
    goodbye: {
      content: "Great job today! Say one word: cat.",
      hint_ja: "よくがんばったね！今日覚えたことばをひとつ言ってみよう！",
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
  topicId?: string;
  elapsedSeconds?: number;
  sessionDurationSeconds?: number;
  clientMessages?: ChatMessage[];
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

async function persistClientPhaseTransition({
  sessionId,
  messages,
  nextPhase,
}: {
  sessionId: string;
  messages: ChatMessage[];
  nextPhase: Phase;
}) {
  try {
    const { error } = await createClient()
      .from("sessions")
      .update({
        messages: serializeMessages(messages),
        phase: nextPhase,
      })
      .eq("id", sessionId);

    if (error) {
      console.error("Client phase transition update failed:", error);
    }
  } catch (error) {
    console.error("Client phase transition persistence failed:", error);
  }
}

function serializeMessages(messages: ChatMessage[]) {
  return messages.map((message) => ({
    ...message,
    timestamp: message.timestamp.toISOString(),
  }));
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function playAudioWithLipSync(
  audio: HTMLAudioElement,
  audioUrl: string,
  lipSync: ReturnType<typeof useLipSync>,
  currentAudioRef: MutableRefObject<HTMLAudioElement | null>,
  onDone: () => void,
) {
  return new Promise<void>((resolve) => {
    const cleanup = () => {
      if (currentAudioRef.current === audio) {
        currentAudioRef.current = null;
      }

      URL.revokeObjectURL(audioUrl);
      onDone();
      resolve();
    };

    lipSync.startSpeakingFromAudio(audio, cleanup);
    audio.play().catch(cleanup);
  });
}

function base64ToArrayBuffer(base64: string) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes.buffer;
}

function fetchTtsAudio(text: string): Promise<Blob | null> {
  return fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  }).then((r) => r.ok ? r.blob() : null).catch(() => null);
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
