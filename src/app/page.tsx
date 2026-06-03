"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Clock, GraduationCap } from "lucide-react";
import { OfflineNotice } from "@/components/OfflineNotice";
import { createClient } from "@/lib/supabase/client";
import type { Level } from "@/types";

type LessonDurationMinutes = 5 | 10 | 25;

const levels: Array<{
  id: Level;
  title: string;
  subtitle: string;
}> = [
  {
    id: "elementary",
    title: "小学生",
    subtitle: "やさしい単語からはじめる",
  },
  {
    id: "junior",
    title: "中学生",
    subtitle: "学校や趣味の会話にチャレンジ",
  },
];

const lessonDurations: Array<{
  minutes: LessonDurationMinutes;
  label: string;
  subtitle: string;
}> = [
  {
    minutes: 5,
    label: "5分",
    subtitle: "まずは少しだけ",
  },
  {
    minutes: 10,
    label: "10分",
    subtitle: "しっかり練習",
  },
  {
    minutes: 25,
    label: "25分",
    subtitle: "フルレッスン",
  },
];

export default function Home() {
  const router = useRouter();
  const [isStarting, setIsStarting] = useState<Level | null>(null);
  const [selectedDuration, setSelectedDuration] =
    useState<LessonDurationMinutes>(5);
  const [error, setError] = useState<string | null>(null);

  // トップページに戻ったらセッション情報をクリア
  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.signOut();
  }, []);

  const startSession = async (level: Level) => {
    setIsStarting(level);
    setError(null);

    // モバイルの音声自動再生ブロック対策：ユーザー操作タイミングでAudioContextをアンロック
    try {
      const ctx = new AudioContext();
      await ctx.resume();
      // 無音を短く再生してaudioを「許可済み」にする
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      void ctx.close();
    } catch {
      // アンロック失敗は無視
    }

    try {
      const supabase = createClient();

      // 毎回サインアウトして新規セッションを保証
      await supabase.auth.signOut();

      const { data: { user: activeUser } } = await supabase.auth.signInAnonymously({
        options: {
          data: {
            display_name: "Guest",
            level,
            avatar_name: "hana",
          },
        },
      });

      if (!activeUser) {
        throw new Error("匿名ログインを開始できませんでした。");
      }

      await supabase.from("profiles").upsert({
        id: activeUser.id,
        display_name:
          activeUser.user_metadata?.display_name ??
          activeUser.email?.split("@")[0] ??
          "Guest",
        level,
        avatar_name: "hana",
      });

      const { data: topic } = await supabase
        .from("lesson_topics")
        .select("id")
        .eq("level", level)
        .order("order_index", { ascending: true })
        .limit(1)
        .maybeSingle();

      const { data: session, error: sessionError } = await supabase
        .from("sessions")
        .insert({
          user_id: activeUser.id,
          topic_id: topic?.id ?? null,
          level,
          phase: "greeting",
          lesson_step: 1,
          messages: [],
          stars_earned: 0,
          total_duration: selectedDuration * 60,
          status: "active",
        })
        .select("id")
        .single();

      if (sessionError || !session) {
        throw new Error("セッションを作成できませんでした。");
      }

      router.push(`/session/${session.id}`);
    } catch (startError) {
      setError(
        startError instanceof Error
          ? startError.message
          : "セッションを開始できませんでした。",
      );
      setIsStarting(null);
    }
  };

  return (
    <main className="min-h-screen bg-[#fff7ed] px-5 py-10 text-slate-900">
      <OfflineNotice />
      <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-4xl flex-col justify-center">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-rose-600 shadow-sm ring-1 ring-rose-100">
            <BookOpen className="h-4 w-4" aria-hidden />
            AI English with はりねずみくん
          </div>
          <h1 className="mt-5 text-4xl font-black leading-tight text-slate-950 sm:text-5xl">
            時間とレベルをえらんで
            <br />
            英会話をはじめよう
          </h1>
        </div>

        <div className="mb-5 rounded-[8px] bg-white p-4 shadow-sm ring-1 ring-rose-100">
          <div className="mb-3 inline-flex items-center gap-2 text-sm font-black text-slate-700">
            <Clock className="h-4 w-4 text-rose-500" aria-hidden />
            レッスン時間
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {lessonDurations.map((duration) => {
              const isSelected = selectedDuration === duration.minutes;

              return (
                <button
                  key={duration.minutes}
                  type="button"
                  onClick={() => setSelectedDuration(duration.minutes)}
                  disabled={isStarting !== null}
                  className={[
                    "rounded-[8px] border px-4 py-3 text-left transition disabled:opacity-70",
                    isSelected
                      ? "border-rose-300 bg-rose-50 shadow-sm"
                      : "border-slate-100 bg-white hover:border-rose-200 hover:bg-rose-50/50",
                  ].join(" ")}
                >
                  <div className="text-2xl font-black text-slate-950">
                    {duration.label}
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-500">
                    {duration.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {levels.map((level) => (
            <button
              key={level.id}
              type="button"
              onClick={() => startSession(level.id)}
              disabled={isStarting !== null}
              className="group min-h-44 rounded-[8px] border border-rose-100 bg-white p-6 text-left shadow-sm transition hover:-translate-y-1 hover:border-rose-300 hover:shadow-xl disabled:opacity-70"
            >
              <div className="mb-5 grid h-14 w-14 place-items-center rounded-full bg-rose-100 text-rose-600 group-hover:bg-rose-500 group-hover:text-white">
                <GraduationCap className="h-7 w-7" aria-hidden />
              </div>
              <div className="text-3xl font-black">{level.title}</div>
              <div className="mt-2 text-base font-semibold text-slate-500">
                {level.subtitle}
              </div>
              <div className="mt-5 text-sm font-bold text-rose-600">
                {isStarting === level.id ? "準備中..." : "このレベルではじめる"}
              </div>
            </button>
          ))}
        </div>

        {error ? (
          <p className="mt-5 rounded-[8px] bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-100">
            {error}
          </p>
        ) : null}
      </div>
    </main>
  );
}
