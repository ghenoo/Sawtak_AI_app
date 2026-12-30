import { Moon, Sun } from 'lucide-react';
import { TEXT, type Lang } from '../lib/i18n';

interface HeaderProps {
  lang: Lang;
  isDark: boolean;
  modelStatus: 'loading' | 'ready' | 'error';
  delegate: 'GPU' | 'CPU' | null;
  onToggleLang: () => void;
  onToggleTheme: () => void;
}

export function Header({
  lang,
  isDark,
  modelStatus,
  delegate,
  onToggleLang,
  onToggleTheme,
}: HeaderProps) {
  const t = TEXT[lang];

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--stk-border)] bg-[var(--stk-surface)]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          {/* Minimal Sawtak hand + sound-wave SVG logo */}
          <svg
            width="34"
            height="34"
            viewBox="0 0 40 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0 rounded-xl shadow-sm"
          >
            <defs>
              <linearGradient id="sawtakAppGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#0d9488" />
                <stop offset="100%" stopColor="#14b8a6" />
              </linearGradient>
            </defs>
            <rect width="40" height="40" rx="11" fill="url(#sawtakAppGrad)" />
            <path
              d="M14.5 24.5V16a1.4 1.4 0 0 1 2.8 0v4.2M17.3 18.8V13a1.4 1.4 0 0 1 2.8 0v6.2M20.1 19.2v-5a1.4 1.4 0 0 1 2.8 0v7.6M22.9 19.8v-2.2a1.3 1.3 0 0 1 2.6 0v5.8c0 4-2.8 6.8-6.4 6.8-3.1 0-5.4-1.8-6.3-4.6l-1.5-3.9a1.4 1.4 0 0 1 2.5-1.2l1.2 2.4"
              stroke="#ffffff"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M29.5 14.5c2 2.4 2 8.6 0 11" stroke="#ccfbf1" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M32.6 11.8c3.2 3.8 3.2 12.6 0 16.4" stroke="#99f6e4" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <div className="leading-tight">
            <div className="text-base font-extrabold text-[var(--stk-text)]">{t.brand}</div>
            <div className="text-[11px] font-semibold text-[var(--stk-text-muted)]">{t.brandSub}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold sm:inline-flex ${
              modelStatus === 'ready'
                ? 'border-[#0d9488]/30 bg-[#0d9488]/10 text-[#0d9488] dark:border-[#2dd4bf]/30 dark:bg-[#2dd4bf]/15 dark:text-[#2dd4bf]'
                : modelStatus === 'error'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-[var(--stk-border)] bg-[var(--stk-surface-alt)] text-[var(--stk-text-muted)]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                modelStatus === 'ready'
                  ? 'bg-[#0d9488] dark:bg-[#2dd4bf]'
                  : modelStatus === 'error'
                    ? 'bg-amber-500'
                    : 'animate-pulse bg-slate-400'
              }`}
              aria-hidden="true"
            />
            {modelStatus === 'ready'
              ? delegate === 'CPU'
                ? t.modelCpu
                : delegate === 'GPU'
                  ? t.modelGpu
                  : t.modelReady
              : modelStatus === 'error'
                ? t.modelError
                : t.modelLoading}
          </span>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 text-xs font-extrabold text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:bg-[var(--stk-primary-soft)] hover:text-[var(--stk-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--stk-primary)]"
          >
            {t.langSwitch}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? t.themeToLight : t.themeToDark}
            title={isDark ? t.themeToLight : t.themeToDark}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:bg-[var(--stk-primary-soft)] hover:text-[var(--stk-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--stk-primary)]"
          >
            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
