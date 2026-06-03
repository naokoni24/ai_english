import { Buffer } from "node:buffer";

const VOICE_NAME = "en-US-SerenaMultilingualNeural";
const REGION = process.env.AZURE_SPEECH_REGION ?? "japaneast";
const TTS_URL = `https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;

export async function synthesizeSpeech(text: string) {
  const apiKey = process.env.AZURE_SPEECH_KEY;

  if (!apiKey) {
    throw new Error("AZURE_SPEECH_KEY is not configured.");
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

    throw new Error(`Azure TTS error: ${error}`);
  }

  return response.arrayBuffer();
}

export function arrayBufferToBase64(arrayBuffer: ArrayBuffer) {
  return Buffer.from(arrayBuffer).toString("base64");
}

function escapeXml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
