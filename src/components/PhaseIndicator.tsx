import { BookOpen, MessageCircle, Sparkles, SpellCheck, Waves } from "lucide-react";
import { PHASE_CONFIG } from "@/lib/constants";
import type { Phase } from "@/types";

interface PhaseIndicatorProps {
  phase: Phase;
}

const phaseIcons = {
  greeting: Waves,
  smalltalk: MessageCircle,
  word_practice: SpellCheck,
  lesson: BookOpen,
  goodbye: Sparkles,
};

export function PhaseIndicator({ phase }: PhaseIndicatorProps) {
  const config = PHASE_CONFIG.find((item) => item.id === phase);
  const Icon = phaseIcons[phase];

  return (
    <div className="inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-lg font-bold text-rose-700 shadow-sm ring-1 ring-rose-100">
      <Icon className="h-5 w-5" aria-hidden />
      <span>{config?.label ?? phase}</span>
    </div>
  );
}
