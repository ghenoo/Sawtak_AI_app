import { useState } from 'react';
import {
  Check,
  Copy,
  Delete,
  Plus,
  Space,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { PredictionResult } from '../lib/knn';
import { SIGN_GLOSS_MAP, TEXT, type Lang } from '../lib/i18n';
import { isSpeechSupported, speakArabic, stopSpeech } from '../lib/speech';

interface LiveTranslateTabProps {
  lang: Lang;
  prediction: PredictionResult | null;
  holdProgress: number; // 0..100
  holdDurationMs: number;
  onHoldDurationChange: (ms: number) => void;
  sentence: string[];
  onAddToken: (token: string) => void;
  onAddSpace: () => void;
  onBackspace: () => void;
  onClear: () => void;
  sampleCount: number;
  classCount: number;
}

export function LiveTranslateTab({
  lang,
  prediction,
  holdProgress,
  holdDurationMs,
  onHoldDurationChange,
  sentence,
  onAddToken,
  onAddSpace,
  onBackspace,
  onClear,
  sampleCount,
  classCount,
}: LiveTranslateTabProps) {
  const t = TEXT[lang];
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);

  const sentenceText = sentence
    .reduce((acc, token) => {
      if (token === ' ') return acc + ' ';
      if (!acc || acc.endsWith(' ')) return acc + token;
      // Join consecutive single Arabic letters cleanly without spaces when desired
      return acc + ' ' + token;
    }, '')
    .trim();

  const confidencePct = prediction ? Math.round(prediction.confidence * 100) : 0;
  const topGloss = prediction ? SIGN_GLOSS_MAP[prediction.label] : undefined;

  const handleSpeak = () => {
    setTtsNotice(null);
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      return;
    }
    const target = sentenceText || prediction?.label || '';
    if (!target) return;
    if (!isSpeechSupported()) {
      setTtsNotice(t.ttsUnsupported);
      return;
    }
    const started = speakArabic(target, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!started) setTtsNotice(t.ttsUnsupported);
  };

  const handleCopy = async () => {
    if (!sentenceText) return;
    try {
      await navigator.clipboard.writeText(sentenceText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Top Prediction Card */}
      <div className="rounded-2xl border border-[var(--stk-border)] bg-[var(--stk-surface)] p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-[var(--stk-text-muted)]">
            {t.topPrediction}
          </span>
          <span className="rounded-full bg-[var(--stk-surface-alt)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--stk-text-sec)]">
            KNN k=5 • {classCount} {t.classes} • {sampleCount} {t.samples}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-2xl font-extrabold text-[var(--stk-primary)] sm:text-3xl">
              {prediction ? prediction.label : '—'}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-[var(--stk-text-muted)]">
              {prediction ? topGloss ?? '' : t.noPrediction}
            </div>
          </div>
          {prediction && (
            <button
              type="button"
              onClick={() => onAddToken(prediction.label)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--stk-primary)]/35 bg-[var(--stk-primary-soft)] px-3 py-2 text-xs font-bold text-[var(--stk-primary)] transition hover:bg-[var(--stk-primary)] hover:text-[var(--stk-btn-text)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t.addNow}
            </button>
          )}
        </div>

        {/* Confidence bar */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-[var(--stk-text-sec)]">{t.confidence}</span>
            <span className="text-[var(--stk-primary)]">{confidencePct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--stk-surface-alt)]">
            <div
              className="h-full rounded-full bg-[var(--stk-primary)] transition-all duration-100"
              style={{ width: `${confidencePct}%` }}
            />
          </div>
        </div>

        {/* Hold-to-confirm timer */}
        <div className="mt-3.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] p-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[var(--stk-text-sec)]">{t.holdToConfirm}</span>
            <label className="inline-flex items-center gap-2 font-bold text-[var(--stk-text-muted)]">
              <span>{t.holdDuration}:</span>
              <input
                type="range"
                min={600}
                max={2000}
                step={100}
                value={holdDurationMs}
                onChange={(e) => onHoldDurationChange(Number(e.target.value))}
                className="stk-range w-20"
              />
              <span className="w-10 text-end text-[var(--stk-text)]">
                {(holdDurationMs / 1000).toFixed(1)}
                {t.secondsShort}
              </span>
            </label>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--stk-border)]">
            <div
              className="h-full rounded-full bg-[#0d9488] transition-all duration-75 dark:bg-[#2dd4bf]"
              style={{ width: `${holdProgress}%` }}
            />
          </div>
        </div>

        {/* Top 3 candidates */}
        {prediction && prediction.candidates.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[var(--stk-text-muted)]">{t.candidates}:</span>
            {prediction.candidates.map((c) => (
              <span
                key={c.label}
                className="rounded-lg border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-2 py-0.5 text-[11px] font-bold text-[var(--stk-text-sec)]"
              >
                {c.label} ({Math.round(c.score * 100)}%)
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Sentence Builder Card */}
      <div className="rounded-2xl border border-[var(--stk-border)] bg-[var(--stk-surface)] p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-[var(--stk-text-muted)]">
            {t.sentenceBuilder}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            disabled={!sentenceText}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-[var(--stk-text-sec)] transition hover:bg-[var(--stk-primary-soft)] hover:text-[var(--stk-primary)] disabled:opacity-40"
          >
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? t.copied : t.copy}
          </button>
        </div>

        <div
          dir="rtl"
          className="min-h-[84px] rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] p-3 text-right text-lg font-bold leading-relaxed text-[var(--stk-text)]"
        >
          {sentenceText ? (
            sentenceText
          ) : (
            <span className="text-sm font-normal text-[var(--stk-text-muted)]">{t.sentencePlaceholder}</span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onAddSpace}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)]"
          >
            <Space className="h-4 w-4" aria-hidden="true" />
            {t.space}
          </button>

          <button
            type="button"
            onClick={onBackspace}
            disabled={sentence.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)] disabled:opacity-40"
          >
            <Delete className="h-4 w-4" aria-hidden="true" />
            {t.backspace}
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={sentence.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text)] transition hover:border-red-400 hover:text-red-600 disabled:opacity-40 dark:hover:text-red-400"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t.clear}
          </button>

          <button
            type="button"
            onClick={handleSpeak}
            disabled={!sentenceText && !prediction?.label}
            className="ms-auto inline-flex items-center gap-1.5 rounded-xl bg-[var(--stk-primary)] px-4 py-2 text-xs font-bold text-[var(--stk-btn-text)] transition hover:bg-[var(--stk-primary-hover)] disabled:opacity-40"
          >
            {speaking ? <Square className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            {speaking ? t.stopSpeak : t.speak}
          </button>
        </div>

        {ttsNotice && <p className="mt-2 text-xs font-semibold text-amber-600 dark:text-amber-400">{ttsNotice}</p>}
      </div>
    </div>
  );
}
