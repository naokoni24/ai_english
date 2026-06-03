"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronRight, Play, Volume2 } from "lucide-react";
import { ChatBubble } from "@/components/ChatBubble";
import { OfflineNotice } from "@/components/OfflineNotice";
import { PhaseIndicator } from "@/components/PhaseIndicator";
import { SessionProgress } from "@/components/SessionProgress";
import { StarCelebration } from "@/components/StarCelebration";
import { VrmAvatar } from "@/components/VrmAvatar";
import { VoiceInput } from "@/components/VoiceInput";
import { useSession } from "@/hooks/useSession";
import { useSessionTimer } from "@/hooks/useSessionTimer";
import { prepareSpeechText } from "@/lib/speechText";
import type { ChatMessage, Phase } from "@/types";

const coachPrompts: Record<Phase, string> = {
  greeting: "まずは元気にあいさつして、名前や気分を話してみよう。",
  smalltalk: "好きなものを短い英語で答えてみよう。",
  word_practice: "英語を聞いてまねしよう。できたら日本語の意味を聞こう。",
  lesson: "はりねずみくんの英語を聞いて、まねして言ってみよう。",
  goodbye: "今日覚えた言葉をひとつ言って、レッスンをしめよう。",
};

export default function SessionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [visibleMainTextMessageId, setVisibleMainTextMessageId] = useState<
    string | null
  >(null);
  const [isWaving, setIsWaving] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isExitDialogOpen, setIsExitDialogOpen] = useState(false);
  const [hasPressedStart, setHasPressedStart] = useState(false);
  const [finalGoodbyeMessage, setFinalGoodbyeMessage] =
    useState<ChatMessage | null>(null);
  const elapsedSecondsRef = useRef(0);
  const getElapsedSeconds = useCallback(() => elapsedSecondsRef.current, []);
  const session = useSession(params.id, {
    isPaused,
    getCurrentElapsedSeconds: getElapsedSeconds,
  });
  const {
    forceGoodbye,
    isListening: sessionIsListening,
    isLoading: sessionIsLoading,
    isSpeaking: sessionIsSpeaking,
  } = session;
  const handleSessionTimeout = useCallback(() => {
    if (sessionIsLoading || sessionIsSpeaking || sessionIsListening) {
      return;
    }

    forceGoodbye();
  }, [
    forceGoodbye,
    sessionIsListening,
    sessionIsLoading,
    sessionIsSpeaking,
  ]);
  const timer = useSessionTimer({
    startedAt: session.state.startedAt,
    phase: session.state.phase,
    level: session.state.level,
    totalDurationSeconds: session.state.sessionDurationSeconds,
    isPaused,
    onTimeout: handleSessionTimeout,
  });

  useEffect(() => {
    elapsedSecondsRef.current = timer.elapsedSeconds;
  }, [timer.elapsedSeconds]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [session.messages.length]);

  // isCompleted になったらさよなら再生→画面遷移（isSpeaking変化で中断しない）
  const sessionIsCompletedRef = useRef(false);
  useEffect(() => {
    if (!session.isCompleted) return;
    if (sessionIsCompletedRef.current) return;
    sessionIsCompletedRef.current = true;

    // 最後のメッセージ再生が終わるまで少し待つ
    const startGoodbye = async () => {
      // 再生中なら終わるまで待機（最大5秒）
      let waited = 0;
      while (session.isSpeaking && waited < 5000) {
        await wait(200);
        waited += 200;
      }

      const goodbyeText = "Great job today! See you next time! Bye bye!";
      const goodbyeMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: goodbyeText,
        hint_ja: "今日もよくがんばったね。また話そうね。",
        emotion: "celebrating",
        timestamp: new Date(),
      };

      setFinalGoodbyeMessage(goodbyeMessage);
      setVisibleMainTextMessageId(goodbyeMessage.id);
      setIsWaving(true);

      try {
        await playGoodbyeVoice(goodbyeText);
      } finally {
        await wait(1500);
        setIsWaving(false);
      }

      router.push(`/result/${params.id}`);
    };

    void startGoodbye();
  }, [session.isCompleted]); // eslint-disable-line react-hooks/exhaustive-deps

  const latestAssistantMessage = finalGoodbyeMessage ?? [...session.messages]
    .reverse()
    .find((message) => message.role === "assistant");
  const latestUserMessage = [...session.messages]
    .reverse()
    .find((message) => message.role === "user");
  const recentMessages = finalGoodbyeMessage
    ? [...session.messages, finalGoodbyeMessage].slice(-6)
    : session.messages.slice(-6);
  const isMainTextVisible =
    visibleMainTextMessageId !== null &&
    visibleMainTextMessageId === latestAssistantMessage?.id;
  const showStartButton =
    !hasPressedStart &&
    !session.isLoading &&
    session.messages.length === 0 &&
    !session.isCompleted;

  const handleStart = async () => {
    setHasPressedStart(true);
    await session.startConversation();
  };

  return (
    <main className="min-h-screen overflow-hidden bg-[#f8fafc] pt-16 text-slate-900">
      <SessionProgress
        phase={session.state.phase}
        progress={timer.progress}
        elapsedSeconds={timer.elapsedSeconds}
        totalDurationSeconds={session.state.sessionDurationSeconds}
        isPaused={isPaused}
        pauseDisabled={session.isCompleted}
        onTogglePause={() => setIsPaused((current) => !current)}
        onExit={() => setIsExitDialogOpen(true)}
      />
      <Dialog.Root open={isExitDialogOpen} onOpenChange={setIsExitDialogOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,380px)] -translate-x-1/2 -translate-y-1/2 rounded-[8px] bg-white p-6 text-center shadow-2xl ring-1 ring-rose-100">
            <Dialog.Title className="text-xl font-black text-slate-900">
              レッスンを終了しますか？
            </Dialog.Title>
            <Dialog.Description className="mt-3 text-sm font-bold leading-relaxed text-slate-500">
              途中で終了するとトップページに戻ります。
            </Dialog.Description>
            <div className="mt-6 flex justify-center gap-3">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="h-11 rounded-full bg-white px-5 text-sm font-black text-slate-600 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
                >
                  続ける
                </button>
              </Dialog.Close>
              <button
                type="button"
                onClick={() => router.push("/")}
                className="h-11 rounded-full bg-rose-500 px-5 text-sm font-black text-white shadow-md transition hover:bg-rose-600"
              >
                終了する
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <OfflineNotice />
      <StarCelebration show={session.showCelebration} />

      <section className="relative h-[calc(100vh-4rem)] min-h-[650px] overflow-hidden bg-gradient-to-b from-[#a8d8ea] via-[#c8e6c9] to-[#558b2f] pb-32">
        {isPaused ? (
          <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/20 px-4 pt-16 backdrop-blur-[2px]">
            <div className="rounded-[8px] bg-white/94 px-8 py-6 text-center shadow-2xl ring-2 ring-white/80">
              <p className="text-3xl font-black text-[#8b5f7c]">一時停止中</p>
              <p className="mt-2 text-sm font-bold text-slate-500">
                準備できたら「再開」を押してね。
              </p>
              <button
                type="button"
                onClick={() => setIsPaused(false)}
                className="mt-5 inline-flex h-12 items-center justify-center rounded-full bg-emerald-500 px-8 text-base font-black text-white shadow-lg transition hover:bg-emerald-600"
              >
                再開
              </button>
            </div>
          </div>
        ) : null}
        {/* 木漏れ日 */}
        <div className="pointer-events-none absolute right-20 top-6 h-14 w-14 rounded-full bg-gradient-to-br from-yellow-100 to-amber-200 shadow-[0_0_40px_14px_rgba(255,230,100,0.3)]" />
        {/* 雲（木の葉っぱ風） */}
        <div className="pointer-events-none absolute left-[5%] top-8">
          <div className="relative h-14 w-44">
            <div className="absolute bottom-0 left-0 h-10 w-44 rounded-full bg-white/70" />
            <div className="absolute bottom-5 left-6 h-14 w-22 rounded-full bg-white/70" />
            <div className="absolute bottom-5 left-20 h-12 w-18 rounded-full bg-white/70" />
          </div>
        </div>
        {/* 遠景の森 */}
        <div className="pointer-events-none absolute inset-x-0 bottom-24">
          <svg viewBox="0 0 800 220" preserveAspectRatio="none" className="h-[220px] w-full">
            {/* 遠くの木々 */}
            <ellipse cx="80"  cy="120" rx="50" ry="70" fill="#2e7d32" opacity="0.5"/>
            <ellipse cx="180" cy="100" rx="60" ry="80" fill="#388e3c" opacity="0.6"/>
            <ellipse cx="300" cy="115" rx="55" ry="75" fill="#2e7d32" opacity="0.5"/>
            <ellipse cx="440" cy="95"  rx="65" ry="85" fill="#388e3c" opacity="0.65"/>
            <ellipse cx="570" cy="110" rx="55" ry="75" fill="#2e7d32" opacity="0.55"/>
            <ellipse cx="690" cy="100" rx="60" ry="80" fill="#388e3c" opacity="0.6"/>
            <ellipse cx="770" cy="120" rx="45" ry="65" fill="#2e7d32" opacity="0.5"/>
            {/* 幹 */}
            <rect x="72"  y="160" width="16" height="60" fill="#4e342e" opacity="0.6"/>
            <rect x="172" y="150" width="16" height="70" fill="#4e342e" opacity="0.6"/>
            <rect x="292" y="158" width="16" height="62" fill="#4e342e" opacity="0.6"/>
            <rect x="432" y="145" width="16" height="75" fill="#4e342e" opacity="0.6"/>
            <rect x="562" y="155" width="16" height="65" fill="#4e342e" opacity="0.6"/>
            <rect x="682" y="150" width="16" height="70" fill="#4e342e" opacity="0.6"/>
          </svg>
        </div>
        {/* 地面・草 */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#33691e] via-[#558b2f] to-transparent" />
        {/* 落ち葉・どんぐり・キノコ */}
        {[
          [8, 88, '🍂'], [16, 92, '🍄'], [25, 87, '🌿'],
          [70, 89, '🍃'], [78, 91, '🍄'], [86, 86, '🌰'],
          [93, 90, '🍂'],
        ].map(([x, y, icon], i) => (
          <div key={i} className="pointer-events-none absolute text-xl" style={{left:`${x}%`, top:`${y}%`}}>
            {icon}
          </div>
        ))}
        <div className="absolute left-4 top-4 sm:left-8 sm:top-8">
          <PhaseIndicator phase={session.state.phase} />
        </div>
        <div className="absolute right-4 top-4 rounded-full bg-white/72 px-4 py-2 text-sm font-bold text-[#596078] shadow-sm backdrop-blur-sm sm:right-6 sm:top-8">
          Step {session.state.lessonStep}
        </div>
        <div className="absolute inset-x-0 top-12 flex justify-center sm:top-6">
          <VrmAvatar
            emotion={session.emotion}
            mouthShape={session.mouthShape}
            isSpeaking={session.isSpeaking}
            isListening={session.isListening}
            isWaving={isWaving}
            size={520}
          />
        </div>
        {showStartButton ? (
          <div className="absolute inset-x-0 bottom-[24vh] z-10 flex justify-center px-4 sm:bottom-[26vh]">
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex h-16 items-center justify-center gap-3 rounded-full bg-rose-500 px-8 text-xl font-black text-white shadow-2xl shadow-rose-300/50 ring-4 ring-white/80 transition hover:-translate-y-0.5 hover:bg-rose-600 active:translate-y-0"
            >
              <Play className="h-7 w-7 fill-white" aria-hidden />
              スタート
            </button>
          </div>
        ) : null}

        <div
          ref={scrollRef}
          className="absolute left-4 top-20 hidden max-h-[42vh] w-72 flex-col gap-3 overflow-y-auto rounded-[8px] bg-white/62 p-3 shadow-lg ring-1 ring-white/70 backdrop-blur-md lg:flex"
        >
          {session.isLoading && session.messages.length === 0 ? (
            <div className="rounded-[8px] bg-white/86 px-4 py-3 text-sm font-semibold text-slate-500 shadow-sm">
              セッションを読み込み中...
            </div>
          ) : null}
          {recentMessages.map((message) => (
            <ChatBubble
              key={message.id}
              message={message}
              onReplay={session.replay}
            />
          ))}
          {session.error ? (
            <div className="rounded-[8px] bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-100">
              {session.error}
            </div>
          ) : null}
          {session.retryMessage ? (
            <div className="rounded-[8px] bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700 ring-1 ring-sky-100">
              {session.retryMessage}
            </div>
          ) : null}
        </div>

        <div className="absolute inset-x-0 bottom-16 top-[65vh] mx-auto max-w-none overflow-y-auto px-3 pb-16 pt-2 sm:top-[62vh] sm:px-6 sm:pb-20 sm:pt-3">
          <div className="mx-auto max-w-3xl rounded-[8px] bg-[#fffaf7]/96 p-3 shadow-2xl ring-2 ring-white/80 backdrop-blur-md sm:p-5">
          <div className="mb-2 flex flex-wrap items-center gap-2 sm:mb-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-black text-rose-700 sm:px-3 sm:text-sm">
              <ChevronRight className="h-4 w-4" aria-hidden />
              つぎにやること
            </span>
            <span className="text-xs font-bold text-slate-600 sm:text-sm">
              {coachPrompts[session.state.phase]}
            </span>
          </div>

          <div className="grid gap-2 sm:gap-3 md:grid-cols-[1fr_auto] md:items-end">
            <div>
              <p className="mb-1 text-xs font-black text-[#8b5f7c] sm:text-sm">
                はりねずみくん
              </p>
              {isMainTextVisible && latestAssistantMessage ? (
                <p className="min-h-14 rounded-[8px] bg-white/60 px-3 py-2 text-xl font-black leading-relaxed text-slate-950 sm:min-h-[4.5rem] sm:px-4 sm:py-3 sm:text-3xl">
                  {latestAssistantMessage.content}
                </p>
              ) : null}
              {isMainTextVisible && latestAssistantMessage?.hint_ja ? (
                <p className="mt-2 rounded-[8px] bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">
                  {latestAssistantMessage.hint_ja}
                </p>
              ) : null}
              {latestUserMessage ? (
                <p className="mt-2 text-xs font-semibold text-slate-500 sm:mt-3 sm:text-sm">
                  あなた: {latestUserMessage.content}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2 md:w-40 md:flex-col">
              <button
                type="button"
                onClick={() =>
                  latestAssistantMessage
                    ? session.replay(latestAssistantMessage.content)
                    : undefined
                }
                disabled={!latestAssistantMessage}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-sky-500 px-4 text-xs font-black text-white shadow-md transition hover:bg-sky-600 disabled:opacity-50 sm:h-12 sm:px-5 sm:text-sm"
              >
                <Volume2 className="h-5 w-5" aria-hidden />
                もう一度聞く
              </button>
              <button
                type="button"
                onClick={() =>
                  setVisibleMainTextMessageId((currentId) =>
                    currentId === latestAssistantMessage?.id
                      ? null
                      : (latestAssistantMessage?.id ?? null),
                  )
                }
                disabled={!latestAssistantMessage}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-white px-4 text-xs font-black text-[#8b5f7c] shadow-sm ring-1 ring-rose-100 transition hover:bg-rose-50 sm:h-12 sm:px-5 sm:text-sm"
              >
                {isMainTextVisible ? "英語を閉じる" : "英語を見る"}
              </button>
            </div>
          </div>
          </div>
        </div>
      </section>

      <VoiceInput
        onSend={session.sendMessage}
        onListeningChange={session.setListening}
        micDisabled={showStartButton || session.isLoading || session.isSpeaking || isPaused}
        sendDisabled={showStartButton || session.isLoading || isPaused}
      />
    </main>
  );
}

async function playGoodbyeVoice(text: string) {
  let audioUrl: string | null = null;
  const speechText = prepareSpeechText(text) || text;

  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: speechText }),
    });

    if (!res.ok) {
      throw new Error("TTS failed");
    }

    const blob = await res.blob();
    audioUrl = URL.createObjectURL(blob);
    const audio = new Audio(audioUrl);
    audio.preload = "auto";

    const played = await new Promise<boolean>((resolve) => {
      const timeoutId = window.setTimeout(() => resolve(false), 7000);

      audio.onended = () => {
        window.clearTimeout(timeoutId);
        resolve(true);
      };
      audio.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(false);
      };
      audio.play().catch(() => {
        window.clearTimeout(timeoutId);
        resolve(false);
      });
    });

    if (!played) {
      await playBrowserGoodbyeVoice(speechText);
    }
  } catch {
    await playBrowserGoodbyeVoice(speechText);
  } finally {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
  }
}

async function playBrowserGoodbyeVoice(text: string) {
  if (!("speechSynthesis" in window)) {
    await wait(1200);
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.75;
      utterance.pitch = 1.1;
      const timeoutId = window.setTimeout(resolve, 7000);
      const finish = () => {
        window.clearTimeout(timeoutId);
        resolve();
      };

      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
