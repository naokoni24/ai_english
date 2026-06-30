import type { Metadata } from "next";
import Image from "next/image";
import { Wrench } from "lucide-react";

export const metadata: Metadata = {
  title: "メンテナンス中 | Eikaiwa Kids",
  description: "ただいまメンテナンス中です。",
};

export default function MaintenancePage() {
  return (
    <main className="min-h-screen bg-[#fff7ed] px-5 py-10 text-slate-900">
      <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-xl flex-col items-center justify-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-rose-600 shadow-sm ring-1 ring-rose-100">
          <Wrench className="h-4 w-4" aria-hidden />
          メンテナンス中
        </div>

        <div className="relative mt-8 grid h-32 w-32 place-items-center rounded-full bg-white shadow-sm ring-1 ring-rose-100">
          <Image
            src="/avatar/harinezumi-icon.png"
            alt="はりねずみくん"
            width={96}
            height={96}
            className="h-24 w-24 object-contain"
            priority
          />
        </div>

        <h1 className="mt-7 text-3xl font-black leading-tight text-slate-950 sm:text-4xl">
          ただいま
          <br />
          おやすみ中だよ
        </h1>

        <p className="mt-8 rounded-[8px] bg-white px-5 py-3 text-sm font-semibold text-slate-500 shadow-sm ring-1 ring-rose-100">
          We are currently under maintenance. Please come back soon!
        </p>
      </div>
    </main>
  );
}
