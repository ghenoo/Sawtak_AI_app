let cachedVoices: SpeechSynthesisVoice[] = [];

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) cachedVoices = voices;
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakArabic(
  text: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void },
): boolean {
  const cleaned = text.trim();
  if (!cleaned || !isSpeechSupported()) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = 'ar-EG';
  utterance.rate = 0.94;
  utterance.pitch = 1.0;

  const voices = loadVoices();
  const preferred =
    voices.find((v) => v.lang.toLowerCase() === 'ar-eg') ??
    voices.find((v) => v.lang.toLowerCase() === 'ar-sa') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

  if (preferred) {
    utterance.voice = preferred;
    utterance.lang = preferred.lang;
  }

  utterance.onstart = () => callbacks?.onStart?.();
  utterance.onend = () => callbacks?.onEnd?.();
  utterance.onerror = () => callbacks?.onError?.();

  window.speechSynthesis.speak(utterance);
  return true;
}
