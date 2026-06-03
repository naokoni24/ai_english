export function prepareSpeechText(text: string) {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")  // **bold** → bold
    .replace(/\*(.*?)\*/g, "$1")       // *italic* → italic
    .replace(/_+/g, " blank ")         // 1個でも複数でも → blank 1回
    .replace(/[　-鿿＀-￯]/g, "")     // 日本語除去
    .replace(/\s+/g, " ")
    .trim();
}
