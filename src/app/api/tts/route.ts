import { NextResponse } from "next/server";
import { synthesizeSpeech } from "@/lib/tts";

export async function POST(request: Request) {
  const { text } = (await request.json()) as { text?: string };

  if (!text || typeof text !== "string") {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }

  // マークダウン記号・日本語を除去してTTSに渡す
  const englishOnly = text
    .replace(/\*\*(.*?)\*\*/g, "$1")  // **bold** → bold
    .replace(/\*(.*?)\*/g, "$1")       // *italic* → italic
    .replace(/_(.*?)_/g, "$1")         // _underline_ → underline
    .replace(/_/g, " ")                // 残りのアンダースコア → スペース
    .replace(/[　-鿿＀-￯]/g, "")     // 日本語除去
    .trim();

  try {
    const audioBuffer = await synthesizeSpeech(englishOnly || text);

    return new NextResponse(audioBuffer, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to synthesize speech.",
      },
      { status: 500 },
    );
  }
}
