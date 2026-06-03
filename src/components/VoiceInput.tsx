"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Send } from "lucide-react";

interface VoiceInputProps {
  onSend: (text: string) => Promise<void>;
  onListeningChange?: (isListening: boolean) => void;
  disabled?: boolean;
  micDisabled?: boolean;
  sendDisabled?: boolean;
}

type SpeechRecognitionConstructor = new () => SpeechRecognition;

interface SpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
}

interface SpeechRecognitionErrorEvent {
  error: string;
}

interface SpeechRecognitionEvent {
  results: {
    length: number;
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

export function VoiceInput({
  onSend,
  onListeningChange,
  disabled = false,
  micDisabled,
  sendDisabled,
}: VoiceInputProps) {
  const [text, setText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeechActive, setIsSpeechActive] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [volume, setVolume] = useState(0);
  const [forceTextMode, setForceTextMode] = useState(false);
  const [permissionMessage, setPermissionMessage] = useState<string | null>(
    null,
  );
  const [speechRecognitionApi, setSpeechRecognitionApi] = useState<{
    Constructor: SpeechRecognitionConstructor;
  } | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const visualFrameRef = useRef<number | null>(null);
  const transcriptRef = useRef("");
  const stopResolveRef = useRef<(() => void) | null>(null);
  const supportsSpeech = Boolean(speechRecognitionApi) && !forceTextMode;
  const isMicDisabled = micDisabled ?? disabled;
  const isSendDisabled = sendDisabled ?? disabled;
  const canSend = Boolean(text.trim()) || isRecording;

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const recognitionApi =
        (window as WindowWithSpeech).SpeechRecognition ??
        (window as WindowWithSpeech).webkitSpeechRecognition ??
        null;

      setSpeechRecognitionApi(
        recognitionApi === null ? null : { Constructor: recognitionApi },
      );
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const stopVoiceVisualizerFrame = useCallback(() => {
    if (visualFrameRef.current !== null) {
      window.cancelAnimationFrame(visualFrameRef.current);
      visualFrameRef.current = null;
    }
  }, []);

  const resetVoiceVisualizer = useCallback(() => {
    stopVoiceVisualizerFrame();
    setIsSpeechActive(false);
    setVolume(0);
  }, [stopVoiceVisualizerFrame]);

  const resolveRecognitionStop = useCallback(() => {
    stopResolveRef.current?.();
    stopResolveRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopVoiceVisualizerFrame();
    };
  }, [stopVoiceVisualizerFrame]);

  useEffect(() => {
    if (!isRecording) {
      stopVoiceVisualizerFrame();
      return;
    }

    const startedAt = performance.now();

    const tick = () => {
      const elapsed = performance.now() - startedAt;
      const idlePulse = 0.16 + Math.abs(Math.sin(elapsed / 260)) * 0.12;
      const speechPulse = 0.54 + Math.abs(Math.sin(elapsed / 80)) * 0.42;

      setVolume(isSpeechActive ? speechPulse : idlePulse);
      visualFrameRef.current = window.requestAnimationFrame(tick);
    };

    tick();

    return () => {
      stopVoiceVisualizerFrame();
    };
  }, [isRecording, isSpeechActive, stopVoiceVisualizerFrame]);

  const startRecording = async () => {
    if (!speechRecognitionApi || isMicDisabled) {
      return;
    }

    try {
      const recognition = new speechRecognitionApi.Constructor();
      recognition.lang = "en-US";
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onaudiostart = () => {
        setVolume(0.25);
      };
      recognition.onspeechstart = () => {
        setIsSpeechActive(true);
      };
      recognition.onspeechend = () => {
        setIsSpeechActive(false);
      };
      recognition.onresult = (event) => {
        const results = event.results;
        let transcript = "";
        for (let i = 0; i < results.length; i++) {
          transcript += results[i]?.[0]?.transcript ?? "";
        }
        transcriptRef.current = transcript;
        setText(transcript);
      };
      recognition.onend = () => {
        recognitionRef.current = null;
        setIsRecording(false);
        resetVoiceVisualizer();
        onListeningChange?.(false);
        resolveRecognitionStop();
      };
      recognition.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setForceTextMode(true);
          setPermissionMessage("マイク権限が拒否されました。");
        }
        recognitionRef.current = null;
        setIsRecording(false);
        resetVoiceVisualizer();
        onListeningChange?.(false);
        resolveRecognitionStop();
      };
      recognitionRef.current = recognition;
      setIsRecording(true);
      setPermissionMessage(null);
      onListeningChange?.(true);
      recognition.start();
    } catch {
      setForceTextMode(true);
      setPermissionMessage("マイクを開始できませんでした。");
      setIsRecording(false);
      resetVoiceVisualizer();
      onListeningChange?.(false);
    }
  };

  const stopRecording = useCallback((abort = false) => {
    const recognition = recognitionRef.current;

    if (recognition) {
      if (abort) {
        recognition.abort();
      } else {
        recognition.stop();
      }
    } else {
      resolveRecognitionStop();
    }

    setIsRecording(false);
    resetVoiceVisualizer();
    onListeningChange?.(false);
  }, [onListeningChange, resetVoiceVisualizer, resolveRecognitionStop]);

  const stopRecordingAndWaitForResult = useCallback(async () => {
    if (!isRecording) {
      return;
    }

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) {
          return;
        }

        settled = true;
        resolve();
      };

      stopResolveRef.current = finish;
      stopRecording(false);
      window.setTimeout(finish, 1200);
    });
  }, [isRecording, stopRecording]);

  useEffect(() => {
    if (isMicDisabled && isRecording) {
      const timeoutId = window.setTimeout(() => stopRecording(true), 0);

      return () => window.clearTimeout(timeoutId);
    }
  }, [isMicDisabled, isRecording, stopRecording]);

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
      return;
    }

    void startRecording();
  };

  const handleSend = async () => {
    if (isSending || isSendDisabled) {
      return;
    }

    await stopRecordingAndWaitForResult();

    const nextText = (transcriptRef.current || text).trim();

    if (!nextText) {
      setPermissionMessage("もう一度、短く話してから送ってね。");
      return;
    }

    stopRecording(true);
    transcriptRef.current = "";
    setText("");
    setIsSending(true);

    try {
      await onSend(nextText);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 border-t border-rose-100 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(244,114,182,0.12)] backdrop-blur"
    >
      <div className="mx-auto flex w-fit max-w-full items-center justify-center gap-3">
        {supportsSpeech ? (
          <button
            type="button"
            disabled={isMicDisabled}
            onClick={toggleRecording}
            className={[
              "relative grid h-16 w-16 shrink-0 place-items-center rounded-full text-white shadow-lg transition",
              isRecording
                ? "animate-pulse bg-red-500 ring-8 ring-red-200 after:absolute after:-right-0.5 after:-top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-emerald-400 after:ring-2 after:ring-white"
                : "bg-rose-500 hover:bg-rose-600",
              isMicDisabled ? "opacity-60" : "",
            ].join(" ")}
            aria-pressed={isRecording}
            aria-label={isRecording ? "録音を停止" : "録音を開始"}
          >
            <Mic className="h-8 w-8" aria-hidden />
          </button>
        ) : null}
        <VoiceVisualizer isActive={isRecording} volume={volume} />
        <button
          type="button"
          onClick={handleSend}
          disabled={isSendDisabled || isSending || !canSend}
          className={[
            "grid h-12 w-12 shrink-0 place-items-center rounded-full text-white transition disabled:opacity-50",
            canSend ? "bg-sky-500 hover:bg-sky-600" : "bg-slate-300",
          ].join(" ")}
          aria-label="送信"
        >
          <Send className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {permissionMessage ? (
        <p className="mx-auto mt-2 max-w-5xl text-sm font-semibold text-rose-700">
          {permissionMessage}
        </p>
      ) : null}
    </div>
  );
}

function VoiceVisualizer({
  isActive,
  volume,
}: {
  isActive: boolean;
  volume: number;
}) {
  const bars = [0.35, 0.62, 0.9, 0.52, 0.78, 0.42, 0.68];

  return (
    <div
      className={[
        "flex h-14 w-44 shrink-0 items-center justify-center gap-2 rounded-2xl border px-4 shadow-sm transition sm:w-56",
        isActive
          ? "border-red-200 bg-red-50 ring-2 ring-red-100"
          : "border-slate-100 bg-slate-50",
      ].join(" ")}
      aria-label={isActive ? "音声を検知中" : "音声ビジュアル"}
    >
      <span
        className={[
          "h-2.5 w-2.5 shrink-0 rounded-full",
          isActive ? "animate-pulse bg-red-500" : "bg-slate-300",
        ].join(" ")}
        aria-hidden
      />
      <span className="mr-1 shrink-0 text-xs font-black text-slate-500">
        {isActive ? "ON" : "OFF"}
      </span>
      <div className="flex flex-1 items-center justify-center gap-1.5">
        {bars.map((base, index) => {
          const reactiveHeight = 10 + Math.round((base + volume * 1.4) * 28);
          const idleHeight = 8 + Math.round(base * 10);

          return (
            <span
              key={index}
              className={[
                "w-2 rounded-full transition-all duration-100",
                isActive ? "bg-red-500" : "bg-slate-300",
              ].join(" ")}
              style={{
                height: `${isActive ? reactiveHeight : idleHeight}px`,
                opacity: isActive ? 0.65 + volume * 0.35 : 0.55,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}
