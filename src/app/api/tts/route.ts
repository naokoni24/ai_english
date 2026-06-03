import { NextResponse } from "next/server";
import { prepareSpeechText } from "@/lib/speechText";
import { synthesizeSpeech } from "@/lib/tts";

export async function POST(request: Request) {
  const { text } = (await request.json()) as { text?: string };

  if (!text || typeof text !== "string") {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }

  const englishOnly = prepareSpeechText(text);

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
