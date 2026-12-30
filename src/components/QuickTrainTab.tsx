import { useRef, useState } from 'react';
import {
  Download,
  Plus,
  Radio,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { STARTER_SIGNS, TEXT, type Lang } from '../lib/i18n';
import type { TrainingSample } from '../lib/knn';

interface QuickTrainTabProps {
  lang: Lang;
  samples: TrainingSample[];
  selectedLabel: string;
  onSelectLabel: (label: string) => void;
  cameraActive: boolean;
  isRecording: boolean;
  recordStatus: string | null;
  onBurstRecord: () => void;
  onDeleteSign: (label: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onReloadPretrained: () => void;
  onClearAll: () => void;
  notice: { text: string; tone: 'ok' | 'warn' } | null;
}

export function QuickTrainTab({
  lang,
  samples,
  selectedLabel,
  onSelectLabel,
  cameraActive,
  isRecording,
  recordStatus,
  onBurstRecord,
  onDeleteSign,
  onExportJson,
  onImportJson,
  onReloadPretrained,
  onClearAll,
  notice,
}: QuickTrainTabProps) {
  const t = TEXT[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [customInput, setCustomInput] = useState('');

  // Count samples per label
  const counts = new Map<string, number>();
  for (const s of samples) {
    counts.set(s.label, (counts.get(s.label) ?? 0) + 1);
  }

  const starterSet = new Set(STARTER_SIGNS.map((s) => s.label));
  const customLabels = Array.from(counts.keys()).filter((l) => !starterSet.has(l));
  if (selectedLabel && !starterSet.has(selectedLabel) && !customLabels.includes(selectedLabel)) {
    customLabels.push(selectedLabel);
  }

  const selectedCount = counts.get(selectedLabel) ?? 0;

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customInput.trim();
    if (!cleaned) return;
    onSelectLabel(cleaned);
    setCustomInput('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-[var(--stk-border)] bg-[var(--stk-surface)] p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-[var(--stk-text)]">{t.starterSigns}</h2>
            <p className="text-[11px] font-semibold text-[var(--stk-text-muted)]">{t.knnInfo}</p>
          </div>
          <span className="rounded-full bg-[var(--stk-surface-alt)] px-2.5 py-1 text-[11px] font-bold text-[var(--stk-text-sec)]">
            {counts.size} {t.classes} • {samples.length} {t.samples}
          </span>
        </div>

        {/* Starter Sign Pills */}
        <div className="flex flex-wrap gap-2">
          {STARTER_SIGNS.map((s) => {
            const active = selectedLabel === s.label;
            const cnt = counts.get(s.label) ?? 0;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => onSelectLabel(s.label)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-[var(--stk-primary)] bg-[var(--stk-primary)] text-[var(--stk-btn-text)] shadow-sm'
                    : 'border-[var(--stk-border)] bg-[var(--stk-surface-alt)] text-[var(--stk-text)] hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)]'
                }`}
              >
                <span>{s.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    active ? 'bg-white/25 text-current' : 'bg-[var(--stk-surface)] text-[var(--stk-text-muted)]'
                  }`}
                >
                  {cnt}
                </span>
              </button>
            );
          })}

          {customLabels.map((label) => {
            const active = selectedLabel === label;
            const cnt = counts.get(label) ?? 0;
            return (
              <button
                key={label}
                type="button"
                onClick={() => onSelectLabel(label)}
                className={`inline-flex items-center gap-1.5 rounded-full border border-dashed px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-[var(--stk-primary)] bg-[var(--stk-primary)] text-[var(--stk-btn-text)]'
                    : 'border-[var(--stk-primary)]/40 bg-[var(--stk-primary-soft)] text-[var(--stk-primary)]'
                }`}
              >
                <span>{label}</span>
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-extrabold">{cnt}</span>
              </button>
            );
          })}
        </div>

        {/* Custom sign input */}
        <form onSubmit={handleAddCustom} className="mt-3.5 flex gap-2">
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder={t.customPlaceholder}
            aria-label={t.customSign}
            className="min-w-0 flex-1 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-bg)] px-3 py-2 text-xs font-semibold text-[var(--stk-text)] placeholder:text-[var(--stk-text-muted)] focus:border-[var(--stk-primary)] focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3.5 py-2 text-xs font-bold text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t.addSign}
          </button>
        </form>
      </div>

      {/* Recording Action Card */}
      <div className="rounded-2xl border border-[var(--stk-border)] bg-[var(--stk-surface)] p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--stk-text-muted)]">
              {t.selectedSign}
            </div>
            <div className="text-xl font-extrabold text-[var(--stk-primary)]">
              {selectedLabel}{' '}
              <span className="text-xs font-bold text-[var(--stk-text-muted)]">
                ({selectedCount} {t.samples})
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (selectedCount > 0 && window.confirm(t.confirmDeleteSign)) {
                onDeleteSign(selectedLabel);
              }
            }}
            disabled={selectedCount === 0 || isRecording}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-1.5 text-xs font-bold text-[var(--stk-text-sec)] transition hover:border-red-400 hover:text-red-600 disabled:opacity-40 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t.deleteSign}
          </button>
        </div>

        <button
          type="button"
          onClick={onBurstRecord}
          disabled={isRecording}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--stk-primary)] px-4 py-3 text-sm font-extrabold text-[var(--stk-btn-text)] shadow-sm transition hover:bg-[var(--stk-primary-hover)] disabled:opacity-60"
        >
          <Radio className={`h-4 w-4 ${isRecording ? 'animate-pulse' : ''}`} aria-hidden="true" />
          {isRecording ? recordStatus ?? t.burstRecording : t.burstBtn}
        </button>

        {!cameraActive && !isRecording && (
          <p className="mt-2 text-center text-[11px] font-semibold text-[var(--stk-text-muted)]">{t.burstNeedCam}</p>
        )}

        {notice && (
          <p
            className={`mt-2.5 rounded-lg px-3 py-1.5 text-center text-xs font-bold ${
              notice.tone === 'ok'
                ? 'bg-[var(--stk-primary-soft)] text-[var(--stk-primary)]'
                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
            }`}
          >
            {notice.text}
          </p>
        )}

        {/* Export / Import / Reload / Clear */}
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--stk-border)] pt-3.5">
          <button
            type="button"
            onClick={onExportJson}
            disabled={samples.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t.exportJson}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {t.importJson}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={onReloadPretrained}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text-sec)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.reloadPretrained}
          </button>

          <button
            type="button"
            onClick={() => {
              if (samples.length > 0 && window.confirm(t.confirmClear)) {
                onClearAll();
              }
            }}
            disabled={samples.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text-sec)] transition hover:border-red-400 hover:text-red-600 disabled:opacity-40 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t.clearAll}
          </button>
        </div>
      </div>
    </div>
  );
}
