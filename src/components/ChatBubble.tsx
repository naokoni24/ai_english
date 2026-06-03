"use client";

import { useState } from "react";
import Image from "next/image";
import { Volume2 } from "lucide-react";
import type { ChatMessage } from "@/types";

interface ChatBubbleProps {
  message: ChatMessage;
  onReplay?: (text: string) => void;
}

export function ChatBubble({ message, onReplay }: ChatBubbleProps) {
  const [isHintOpen, setIsHintOpen] = useState(false);
  const [isTextVisible, setIsTextVisible] = useState(false);
  const isAssistant = message.role === "assistant";

  if (isAssistant) {
    return (
      <div className="flex items-start gap-3">
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-white ring-2 ring-rose-100">
          <Image
            src="/avatar/harinezumi-icon.png"
            alt="はりねずみくん"
            width={48}
            height={48}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="max-w-[82%] rounded-2xl rounded-tl-sm bg-white px-4 py-3 shadow-sm ring-1 ring-rose-100">
          {isTextVisible ? (
            <p className="mb-3 text-xl font-bold leading-relaxed text-slate-900">
              {message.content}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onReplay?.(message.content)}
              className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-700 transition hover:bg-sky-100"
            >
              <Volume2 className="h-4 w-4" aria-hidden />
              もう一度聞く
            </button>
            <button
              type="button"
              onClick={() => setIsTextVisible((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
            >
              {isTextVisible ? "文字を隠す" : "文字を見る"}
            </button>
            {message.hint_ja ? (
              <button
                type="button"
                onClick={() => setIsHintOpen((value) => !value)}
                className="rounded-full bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-700 transition hover:bg-amber-100"
              >
                ヒントを見る
              </button>
            ) : null}
          </div>
          {isHintOpen && message.hint_ja ? (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
              {message.hint_ja}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-end">
      <div className="max-w-[78%] rounded-2xl rounded-tr-sm bg-rose-500 px-4 py-3 text-right text-base font-semibold text-white shadow-sm">
        {message.content}
      </div>
    </div>
  );
}
