import { NextResponse } from "next/server";
import {
  createAdminClient,
  getOrCreateDailyUsage,
  getTodayKey,
} from "@/lib/dailyUsage";
import { prepareSpeechText } from "@/lib/speechText";
import { synthesizeSpeech } from "@/lib/tts";

export async function POST(request: Request) {
  const { text } = (await request.json()) as { text?: string };

  if (!text || typeof text !== "string") {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }

  const englishOnly = prepareSpeechText(text);

  try {
    const supabase = createAdminClient();
    const today = getTodayKey();
    const usage = await getOrCreateDailyUsage(supabase, today);
    const dailyLimit = Number(process.env.DAILY_AZURE_TTS_LIMIT ?? 50);

    if (usage.azure_calls >= dailyLimit) {
      return NextResponse.json(
        { error: "Daily Azure TTS API limit exceeded." },
        { status: 429 },
      );
    }

    const audioBuffer = await synthesizeSpeech(englishOnly || text);
    const { error: usageUpdateError } = await supabase
      .from("daily_usage")
      .update({ azure_calls: usage.azure_calls + 1 })
      .eq("date", today);

    if (usageUpdateError) {
      console.error("Azure usage update failed:", usageUpdateError);
    }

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
