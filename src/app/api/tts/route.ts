import { NextResponse } from "next/server";

const VOICE_NAME = "en-US-AnaNeural";
const REGION = process.env.AZURE_SPEECH_REGION ?? "japaneast";
const TTS_URL = `https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;

export async function POST(request: Request) {
  const apiKey = process.env.AZURE_SPEECH_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "AZURE_SPEECH_KEY is not configured." },
      { status: 500 },
    );
  }

  const { text } = (await request.json()) as { text?: string };

  if (!text || typeof text !== "string") {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }

  const ssml = `<speak version='1.0' xml:lang='en-US'>
    <voice name='${VOICE_NAME}'>
      <prosody rate='0.9' pitch='+5%'>
        ${escapeXml(text)}
      </prosody>
    </voice>
  </speak>`;

  const response = await fetch(TTS_URL, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": apiKey,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "eikaiwa-kids",
    },
    body: ssml,
  });

  if (!response.ok) {
    const error = await response.text();
    return NextResponse.json(
      { error: `Azure TTS error: ${error}` },
      { status: response.status },
    );
  }

  const audioBuffer = await response.arrayBuffer();

  return new NextResponse(audioBuffer, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
    },
  });
}

function escapeXml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
