"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { RotateCcw, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface ResultState {
  stars: number;
  words: Array<{
    en: string;
    ja: string;
    emoji?: string;
  }>;
}

const fallbackWords = {
  elementary: [
    { en: "cat", ja: "ねこ", emoji: "🐱" },
    { en: "dog", ja: "いぬ", emoji: "🐶" },
    { en: "rabbit", ja: "うさぎ", emoji: "🐰" },
    { en: "fish", ja: "さかな", emoji: "🐟" },
    { en: "bird", ja: "とり", emoji: "🐦" },
  ],
  junior: [
    { en: "classroom", ja: "教室", emoji: "🏫" },
    { en: "teacher", ja: "先生", emoji: "🧑‍🏫" },
    { en: "homework", ja: "宿題", emoji: "📘" },
    { en: "test", ja: "テスト", emoji: "📝" },
    { en: "club", ja: "部活", emoji: "🎒" },
  ],
};

const knownWords = [
  ...fallbackWords.elementary,
  { en: "pizza", ja: "ピザ", emoji: "🍕" },
  { en: "sushi", ja: "すし", emoji: "🍣" },
  { en: "apple", ja: "りんご", emoji: "🍎" },
  { en: "cake", ja: "ケーキ", emoji: "🍰" },
  { en: "rice", ja: "ごはん", emoji: "🍚" },
  { en: "red", ja: "赤", emoji: "🔴" },
  { en: "blue", ja: "青", emoji: "🔵" },
  { en: "green", ja: "緑", emoji: "🟢" },
  { en: "yellow", ja: "黄色", emoji: "🟡" },
  { en: "pink", ja: "ピンク", emoji: "🌸" },
  { en: "one", ja: "1", emoji: "1️⃣" },
  { en: "two", ja: "2", emoji: "2️⃣" },
  { en: "three", ja: "3", emoji: "3️⃣" },
  { en: "four", ja: "4", emoji: "4️⃣" },
  { en: "five", ja: "5", emoji: "5️⃣" },
  { en: "six", ja: "6", emoji: "6️⃣" },
  { en: "seven", ja: "7", emoji: "7️⃣" },
  { en: "eight", ja: "8", emoji: "8️⃣" },
  { en: "nine", ja: "9", emoji: "9️⃣" },
  { en: "ten", ja: "10", emoji: "🔟" },
  { en: "mother", ja: "お母さん", emoji: "👩" },
  { en: "father", ja: "お父さん", emoji: "👨" },
  { en: "sister", ja: "姉妹", emoji: "👧" },
  { en: "brother", ja: "兄弟", emoji: "👦" },
  { en: "friend", ja: "友だち", emoji: "🧑" },
  ...fallbackWords.junior,
  { en: "reading", ja: "読書", emoji: "📖" },
  { en: "cooking", ja: "料理", emoji: "🍳" },
  { en: "drawing", ja: "絵を描くこと", emoji: "🎨" },
  { en: "gaming", ja: "ゲーム", emoji: "🎮" },
  { en: "sports", ja: "スポーツ", emoji: "⚽" },
  { en: "sunny", ja: "晴れ", emoji: "☀️" },
  { en: "cloudy", ja: "くもり", emoji: "☁️" },
  { en: "rainy", ja: "雨", emoji: "🌧️" },
  { en: "snowy", ja: "雪", emoji: "❄️" },
  { en: "windy", ja: "風が強い", emoji: "💨" },
  { en: "happy", ja: "うれしい", emoji: "😊" },
  { en: "sad", ja: "悲しい", emoji: "😢" },
  { en: "excited", ja: "わくわくした", emoji: "🤩" },
  { en: "tired", ja: "疲れた", emoji: "😴" },
  { en: "nervous", ja: "緊張した", emoji: "😳" },
  { en: "doctor", ja: "医者", emoji: "🧑‍⚕️" },
  { en: "artist", ja: "芸術家", emoji: "🎨" },
  { en: "chef", ja: "料理人", emoji: "🧑‍🍳" },
  { en: "engineer", ja: "エンジニア", emoji: "💻" },
];

export default function ResultPage() {
  const params = useParams<{ id: string }>();
  const [result, setResult] = useState<ResultState>({
    stars: 1,
    words: [],
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadResult() {
      try {
        const supabase = createClient();
        const { data: session, error: sessionError } = await supabase
          .from("sessions")
          .select("stars_earned,topic_id,level,messages")
          .eq("id", params.id)
          .maybeSingle();

        if (sessionError || !session) {
          throw new Error("result not found");
        }

        const { data: topic } = session.topic_id
          ? await supabase
              .from("lesson_topics")
              .select("words")
              .eq("id", session.topic_id)
              .maybeSingle()
          : { data: null };
        const topicWords = normalizeWords(topic?.words);
        const messageWords = extractWordsFromMessages(session.messages);
        const words =
          messageWords.length > 0
              ? messageWords
            : topicWords.length > 0 && hasLessonMessages(session.messages)
              ? topicWords.slice(0, 5)
              : [];

        if (!isMounted) {
          return;
        }

        setResult({
          stars: clampStars(session.stars_earned ?? 1),
          words,
        });
      } catch {
        if (isMounted) {
          setError("結果を読み込めませんでした。");
        }
      }
    }

    loadResult();

    return () => {
      isMounted = false;
    };
  }, [params.id]);

  return (
    <main className="min-h-screen bg-[#fff7ed] px-5 py-10 text-slate-900">
      <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-4xl flex-col justify-center">
        <div className="rounded-[8px] bg-white p-6 text-center shadow-xl ring-1 ring-rose-100 sm:p-10">
          <p className="text-sm font-black uppercase tracking-[0.2em] text-rose-500">
            Session Complete
          </p>
          <h1 className="mt-3 text-4xl font-black text-slate-950">
            また明日も話そう！
          </h1>

          <div className="mt-8 flex justify-center gap-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Star
                key={index}
                className={[
                  "h-16 w-16",
                  index < result.stars
                    ? "fill-amber-300 text-amber-400"
                    : "fill-slate-100 text-slate-200",
                ].join(" ")}
                aria-hidden
              />
            ))}
          </div>
          <p className="mt-3 text-lg font-bold text-slate-600">
            {result.stars} / 3 stars
          </p>

          <section className="mt-8 text-left">
            <h2 className="text-lg font-black text-slate-900">
              今日学んだ単語
            </h2>
            {result.words.length > 0 ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {result.words.map((word) => (
                  <div
                    key={`${word.en}-${word.ja}`}
                    className="flex items-center gap-3 rounded-[8px] bg-rose-50 px-4 py-3"
                  >
                    <span className="text-2xl">{word.emoji ?? "★"}</span>
                    <div>
                      <div className="text-lg font-black text-slate-950">
                        {word.en}
                      </div>
                      <div className="text-sm font-bold text-slate-500">
                        {word.ja}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-[8px] bg-rose-50 px-4 py-3 text-sm font-semibold text-slate-600">
                単語データはまだありません。
              </p>
            )}
          </section>

          {error ? (
            <p className="mt-6 rounded-[8px] bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {error}
            </p>
          ) : null}

          <Link
            href="/"
            className="mt-8 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-rose-500 px-6 text-base font-black text-white shadow-lg transition hover:bg-rose-600"
          >
            <RotateCcw className="h-5 w-5" aria-hidden />
            もう一度やる
          </Link>
        </div>
      </div>
    </main>
  );
}

function clampStars(value: number) {
  return Math.min(Math.max(value, 1), 3);
}

function normalizeWords(value: unknown): ResultState["words"] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((word) => {
      if (typeof word !== "object" || word === null || !("en" in word)) {
        return [];
      }

      return [{
        en: String(word.en),
        ja: "ja" in word ? String(word.ja) : "",
        emoji: "emoji" in word ? String(word.emoji) : undefined,
      }];
    });
}

function extractWordsFromMessages(value: unknown): ResultState["words"] {
  if (!Array.isArray(value)) {
    return [];
  }

  const learnedWordKeys = new Set<string>();

  value.forEach((message) => {
    if (
      typeof message !== "object" ||
      message === null ||
      !("role" in message) ||
      message.role !== "assistant" ||
      !("content" in message)
    ) {
      return;
    }

    const content = String(message.content).toLowerCase();

    knownWords.forEach((word) => {
      const key = word.en.toLowerCase();
      const escaped = escapeRegExp(key);
      const learnedPatterns = [
        new RegExp(`repeat after me:?\\s*${escaped}\\b`, "i"),
        new RegExp(`\\b${escaped}\\s+means\\b`, "i"),
        new RegExp(`next:?\\s*${escaped}\\b`, "i"),
        new RegExp(`word is\\s+${escaped}\\b`, "i"),
        new RegExp(`practice\\s+${escaped}\\b`, "i"),
      ];

      if (learnedPatterns.some((pattern) => pattern.test(content))) {
        learnedWordKeys.add(key);
      }
    });
  });

  const found = knownWords.filter((word) =>
    learnedWordKeys.has(word.en.toLowerCase()),
  );

  return Array.from(
    new Map(found.map((word) => [word.en, word])).values(),
  ).slice(0, 8);
}

function hasLessonMessages(value: unknown) {
  if (!Array.isArray(value)) {
    return false;
  }

  return value.some((message) => {
    if (
      typeof message !== "object" ||
      message === null ||
      !("role" in message) ||
      message.role !== "assistant" ||
      !("content" in message)
    ) {
      return false;
    }

    const content = String(message.content).toLowerCase();

    return (
      content.includes("repeat after me") ||
      content.includes("means") ||
      content.includes("next:")
    );
  });
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
