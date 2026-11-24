/** Parse only a single unambiguous numeric quantity; free speech stays editable text. */
export function parseSpokenQuantity(text: string): string | null {
  const normalized = text.trim().replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c => String(c.charCodeAt(0)-0x6f0)).replace(/٫/g,'.');
  if (!/^\d+(\.\d+)?$/.test(normalized) || !Number.isFinite(Number(normalized))) return null;
  return normalized;
}
export interface SpeechSession {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
export function speechConstructor() {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechSession; webkitSpeechRecognition?: new () => SpeechSession };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
