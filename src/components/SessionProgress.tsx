import {
  BookOpen,
  Home,
  MessageCircle,
  Pause,
  Play,
  Sparkles,
  SpellCheck,
  Waves,
} from "lucide-react";
import { PHASE_CONFIG } from "@/lib/constants";
import { PHASE_ORDER } from "@/lib/sessionTimeline";
import type { Phase } from "@/types";

interface SessionProgressProps {
  phase: Phase;
  progress: number;
  elapsedSeconds: number;
  totalDurationSeconds: number;
  isPaused: boolean;
  pauseDisabled?: boolean;
  onTogglePause: () => void;
  onExit: () => void;
}

const phaseIcons = {
  greeting: Waves,
  smalltalk: MessageCircle,
  word_practice: SpellCheck,
  lesson: BookOpen,
  goodbye: Sparkles,
};

export function SessionProgress({
  phase,
  progress,
  elapsedSeconds,
  totalDurationSeconds,
  isPaused,
  pauseDisabled = false,
  onTogglePause,
  onExit,
}: SessionProgressProps) {
  const elapsedLabel = formatTime(elapsedSeconds);

  return (
    <div className="fixed inset-x-0 top-0 z-30 border-b border-white/70 bg-white/86 px-3 py-2 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 sm:gap-3">
        <div className="flex min-w-20 flex-col items-center leading-none">
          <span className="text-sm font-black text-rose-500">{elapsedLabel}</span>
          <span className="text-xs font-bold text-slate-500">{Math.round(totalDurationSeconds / 60)}分コース</span>
        </div>
        <button
          type="button"
          onClick={onTogglePause}
          disabled={pauseDisabled}
          className={[
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-black shadow-sm transition sm:px-4",
            isPaused
              ? "bg-emerald-500 text-white hover:bg-emerald-600"
              : "bg-white/90 text-[#8b5f7c] ring-1 ring-rose-100 hover:bg-rose-50",
            pauseDisabled ? "opacity-50" : "",
          ].join(" ")}
          aria-pressed={isPaused}
        >
          {isPaused ? (
            <Play className="h-4 w-4" aria-hidden />
          ) : (
            <Pause className="h-4 w-4" aria-hidden />
          )}
          <span className="hidden sm:inline">
            {isPaused ? "再開" : "一時停止"}
          </span>
        </button>
        <div className="h-3 w-24 shrink-0 overflow-hidden rounded-full bg-[#eaddea] sm:w-40 md:w-56">
          <div
            className="h-full rounded-full bg-gradient-to-r from-rose-400 via-violet-300 to-sky-400 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/90 px-3 text-xs font-black text-slate-600 shadow-sm ring-1 ring-slate-100 transition hover:bg-slate-50 sm:px-4"
          aria-label="トップページに戻る"
        >
          <Home className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">終了</span>
        </button>
        <div className="hidden items-center gap-1.5 sm:flex sm:gap-2">
          {PHASE_ORDER.map((item) => {
            const Icon = phaseIcons[item];
            const config = PHASE_CONFIG.find((phaseConfig) => phaseConfig.id === item);
            const isActive = item === phase;

            return (
              <div
                key={item}
                className={[
                  "flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-black transition sm:px-3",
                  isActive
                    ? "border-rose-300 bg-rose-500 text-white shadow"
                    : "border-white bg-white/74 text-[#9b7c9a]",
                ].join(" ")}
                title={config?.label}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">{config?.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function formatTime(seconds: number) {
  const safeSeconds = Math.max(Math.floor(seconds), 0);
  const minutes = Math.floor(safeSeconds / 60);
  const restSeconds = safeSeconds % 60;

  return `${minutes}:${restSeconds.toString().padStart(2, "0")}`;
}
