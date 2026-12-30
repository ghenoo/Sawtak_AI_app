import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, Video } from 'lucide-react';
import { CameraStage } from './components/CameraStage';
import { Header } from './components/Header';
import { LiveTranslateTab } from './components/LiveTranslateTab';
import { QuickTrainTab } from './components/QuickTrainTab';
import { STARTER_SIGNS, TEXT, type Lang } from './lib/i18n';
import {
  classifyKNN,
  exportDatasetJson,
  parseDatasetJson,
  type PredictionResult,
  type TrainingSample,
} from './lib/knn';

const LS_THEME = 'sawtak_theme';
const LS_LANG = 'sawtak_lang';
const LS_SAMPLES = 'sawtak_knn_samples_v1';
const CONFIDENCE_THRESHOLD = 0.55;
const COOLDOWN_MS = 1200;
const BURST_TARGET = 15;

type ActiveTab = 'translate' | 'train';

function getInitialDark(): boolean {
  try {
    const stored = localStorage.getItem(LS_THEME);
    if (stored === 'dark') return true;
    if (stored === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return false;
  }
}

function getInitialLang(): Lang {
  try {
    return localStorage.getItem(LS_LANG) === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export default function App() {
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [isDark, setIsDark] = useState<boolean>(getInitialDark);
  const [activeTab, setActiveTab] = useState<ActiveTab>('translate');
  const [cameraActive, setCameraActive] = useState(false);
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [delegate, setDelegate] = useState<'GPU' | 'CPU' | null>(null);

  const [samples, setSamples] = useState<TrainingSample[]>([]);
  const [selectedLabel, setSelectedLabel] = useState<string>(STARTER_SIGNS[0].label);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [sentence, setSentence] = useState<string[]>([]);
  const [holdDurationMs, setHoldDurationMs] = useState<number>(1000);
  const [holdProgress, setHoldProgress] = useState<number>(0);

  const [isRecording, setIsRecording] = useState(false);
  const [burstCaptured, setBurstCaptured] = useState(0);
  const [burstCountdown, setBurstCountdown] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);

  const latestFeaturesRef = useRef<number[] | null>(null);
  const samplesRef = useRef<TrainingSample[]>([]);
  const holdRef = useRef<{ label: string | null; startedAt: number; cooldownUntil: number }>({
    label: null,
    startedAt: 0,
    cooldownUntil: 0,
  });
  const burstTimerRef = useRef<number | null>(null);
  const tabTranslateRef = useRef<HTMLButtonElement | null>(null);
  const tabTrainRef = useRef<HTMLButtonElement | null>(null);

  const t = TEXT[lang];

  useEffect(() => {
    samplesRef.current = samples;
  }, [samples]);

  // Sync theme to <html> + <meta name="color-scheme">
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) meta.content = isDark ? 'dark' : 'light';
  }, [isDark]);

  // Sync lang/dir to <html>
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  }, [lang]);

  // Stay in sync across tabs / embedded iframes on same origin
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LS_THEME) {
        if (e.newValue === 'dark') setIsDark(true);
        else if (e.newValue === 'light') setIsDark(false);
      } else if (e.key === LS_LANG && (e.newValue === 'ar' || e.newValue === 'en')) {
        setLang(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const showNotice = useCallback((text: string, tone: 'ok' | 'warn' = 'ok') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const persistSamples = useCallback((next: TrainingSample[]) => {
    setSamples(next);
    try {
      localStorage.setItem(LS_SAMPLES, JSON.stringify(next));
    } catch {
      // Storage full or disabled
    }
  }, []);

  const loadPretrained = useCallback(
    async (announce: boolean) => {
      try {
        const res = await fetch('/pretrained-signs.json', { cache: 'no-store' });
        if (!res.ok) return;
        const text = await res.text();
        const loaded = parseDatasetJson(text);
        persistSamples(loaded);
        if (announce) showNotice(TEXT[lang].pretrainedLoaded, 'ok');
      } catch {
        // Optional file; ignore if absent
      }
    },
    [lang, persistSamples, showNotice],
  );

  // Initial dataset boot: prefer localStorage user dataset, otherwise auto-load /pretrained-signs.json
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LS_SAMPLES);
      if (saved) {
        const parsed = parseDatasetJson(saved);
        if (parsed.length > 0) {
          setSamples(parsed);
          return;
        }
      }
    } catch {
      // Fall through to pretrained
    }
    void loadPretrained(false);
  }, [loadPretrained]);

  // Clean up burst timer on unmount
  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) window.clearInterval(burstTimerRef.current);
    };
  }, []);

  const handleToggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    try {
      const sysDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
      if (next === sysDark) localStorage.removeItem(LS_THEME);
      else localStorage.setItem(LS_THEME, next ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  };

  const handleToggleLang = () => {
    const next: Lang = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    try {
      localStorage.setItem(LS_LANG, next);
    } catch {
      // Ignore storage errors
    }
  };

  const handleModelStatus = useCallback((status: 'loading' | 'ready' | 'error', del: 'GPU' | 'CPU' | null) => {
    setModelStatus(status);
    setDelegate(del);
  }, []);

  const handleAddToken = useCallback((token: string) => {
    setSentence((prev) => [...prev, token]);
  }, []);

  const handleFeatures = useCallback(
    (features: number[] | null) => {
      latestFeaturesRef.current = features;
      if (!features) {
        setPrediction(null);
        holdRef.current.label = null;
        holdRef.current.startedAt = 0;
        setHoldProgress(0);
        return;
      }

      if (activeTab !== 'translate') return;

      const pred = classifyKNN(features, samplesRef.current, 5);
      setPrediction(pred);

      const now = performance.now();
      if (now < holdRef.current.cooldownUntil) {
        setHoldProgress(0);
        return;
      }

      if (pred && pred.confidence >= CONFIDENCE_THRESHOLD) {
        if (holdRef.current.label !== pred.label) {
          holdRef.current.label = pred.label;
          holdRef.current.startedAt = now;
          setHoldProgress(0);
        } else {
          const elapsed = now - holdRef.current.startedAt;
          const pct = Math.min(100, (elapsed / holdDurationMs) * 100);
          setHoldProgress(pct);
          if (elapsed >= holdDurationMs) {
            setSentence((prev) => [...prev, pred.label]);
            holdRef.current.label = null;
            holdRef.current.startedAt = 0;
            holdRef.current.cooldownUntil = now + COOLDOWN_MS;
            setHoldProgress(0);
          }
        }
      } else {
        holdRef.current.label = null;
        holdRef.current.startedAt = 0;
        setHoldProgress(0);
      }
    },
    [activeTab, holdDurationMs],
  );

  // Burst Record 15 samples with brief 2s countdown
  const handleBurstRecord = () => {
    if (isRecording) return;
    if (!cameraActive) {
      showNotice(t.burstNeedCam, 'warn');
      return;
    }

    setIsRecording(true);
    setBurstCaptured(0);
    setBurstCountdown(2);

    const collected: TrainingSample[] = [];
    let countdownLeft = 2;

    const countdownInterval = window.setInterval(() => {
      countdownLeft -= 1;
      if (countdownLeft > 0) {
        setBurstCountdown(countdownLeft);
        return;
      }
      window.clearInterval(countdownInterval);
      setBurstCountdown(null);

      let attempts = 0;
      const maxAttempts = 90; // ~10s safety cap
      burstTimerRef.current = window.setInterval(() => {
        attempts += 1;
        const feat = latestFeaturesRef.current;
        if (feat && feat.length === 63) {
          collected.push({
            id: `u-${Date.now()}-${collected.length}`,
            label: selectedLabel,
            features: feat,
            source: 'user',
          });
          setBurstCaptured(collected.length);
        }
        if (collected.length >= BURST_TARGET || attempts >= maxAttempts) {
          if (burstTimerRef.current !== null) {
            window.clearInterval(burstTimerRef.current);
            burstTimerRef.current = null;
          }
          setIsRecording(false);
          setBurstCountdown(null);
          if (collected.length > 0) {
            persistSamples([...samplesRef.current, ...collected]);
            showNotice(
              lang === 'ar'
                ? `تم تسجيل ${collected.length} عينة لإشارة «${selectedLabel}»!`
                : `Recorded ${collected.length} samples for “${selectedLabel}”!`,
              'ok',
            );
          } else {
            showNotice(t.burstNeedCam, 'warn');
          }
        }
      }, 110);
    }, 1000);
  };

  const handleDeleteSign = (label: string) => {
    persistSamples(samples.filter((s) => s.label !== label));
  };

  const handleExportJson = () => {
    const json = exportDatasetJson(samples);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pretrained-signs.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const raw = await file.text();
      const imported = parseDatasetJson(raw);
      persistSamples(imported);
      showNotice(`${t.importOk} (${imported.length})`, 'ok');
    } catch {
      showNotice(t.importErr, 'warn');
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next: ActiveTab = activeTab === 'translate' ? 'train' : 'translate';
      setActiveTab(next);
      window.setTimeout(() => {
        (next === 'translate' ? tabTranslateRef.current : tabTrainRef.current)?.focus();
      }, 0);
    }
  };

  const classCount = new Set(samples.map((s) => s.label)).size;

  const overlayProgress = isRecording
    ? burstCountdown !== null
      ? { label: `${t.burstCountdown} (${burstCountdown})`, percent: ((2 - burstCountdown) / 2) * 100, tone: 'amber' as const }
      : {
          label: `${t.burstRecording} (${burstCaptured}/${BURST_TARGET})`,
          percent: (burstCaptured / BURST_TARGET) * 100,
          tone: 'teal' as const,
        }
    : activeTab === 'translate' && holdProgress > 3 && prediction
      ? { label: `${t.holdToConfirm}: ${prediction.label}`, percent: holdProgress, tone: 'teal' as const }
      : null;

  return (
    <div className="min-h-screen bg-[var(--stk-bg)] text-[var(--stk-text)] transition-colors duration-200">
      <Header
        lang={lang}
        isDark={isDark}
        modelStatus={modelStatus}
        delegate={delegate}
        onToggleLang={handleToggleLang}
        onToggleTheme={handleToggleTheme}
      />

      <main className="mx-auto max-w-6xl px-3 py-4 sm:px-4 sm:py-5">
        {/* Accessible Tablist */}
        <div
          role="tablist"
          aria-label={t.tabsLabel}
          onKeyDown={handleTabKeyDown}
          className="mb-4 flex gap-1 border-b border-[var(--stk-border)]"
        >
          <button
            ref={tabTranslateRef}
            id="tab-translate"
            type="button"
            role="tab"
            aria-selected={activeTab === 'translate'}
            tabIndex={activeTab === 'translate' ? 0 : -1}
            onClick={() => setActiveTab('translate')}
            className="stk-tab inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold text-[var(--stk-text-sec)] transition hover:text-[var(--stk-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--stk-primary)]"
          >
            <Video className="h-4 w-4" aria-hidden="true" />
            {t.tabTranslate}
          </button>

          <button
            ref={tabTrainRef}
            id="tab-train"
            type="button"
            role="tab"
            aria-selected={activeTab === 'train'}
            tabIndex={activeTab === 'train' ? 0 : -1}
            onClick={() => setActiveTab('train')}
            className="stk-tab inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold text-[var(--stk-text-sec)] transition hover:text-[var(--stk-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--stk-primary)]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {t.tabTrain}
          </button>
        </div>

        {/* Main 2-column responsive workspace (compact for iframe) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CameraStage
              lang={lang}
              isDark={isDark}
              cameraActive={cameraActive}
              onCameraActiveChange={setCameraActive}
              onFeatures={handleFeatures}
              onModelStatus={handleModelStatus}
              overlayProgress={overlayProgress}
            />
          </div>

          <div className="lg:col-span-5">
            <div
              role="tabpanel"
              aria-labelledby="tab-translate"
              hidden={activeTab !== 'translate'}
              tabIndex={activeTab === 'translate' ? 0 : undefined}
            >
              <LiveTranslateTab
                lang={lang}
                prediction={prediction}
                holdProgress={holdProgress}
                holdDurationMs={holdDurationMs}
                onHoldDurationChange={setHoldDurationMs}
                sentence={sentence}
                onAddToken={handleAddToken}
                onAddSpace={() => setSentence((p) => [...p, ' '])}
                onBackspace={() => setSentence((p) => p.slice(0, -1))}
                onClear={() => setSentence([])}
                sampleCount={samples.length}
                classCount={classCount}
              />
            </div>

            <div
              role="tabpanel"
              aria-labelledby="tab-train"
              hidden={activeTab !== 'train'}
              tabIndex={activeTab === 'train' ? 0 : undefined}
            >
              <QuickTrainTab
                lang={lang}
                samples={samples}
                selectedLabel={selectedLabel}
                onSelectLabel={setSelectedLabel}
                cameraActive={cameraActive}
                isRecording={isRecording}
                recordStatus={
                  burstCountdown !== null
                    ? `${t.burstCountdown} (${burstCountdown})`
                    : `${t.burstRecording} (${burstCaptured}/${BURST_TARGET})`
                }
                onBurstRecord={handleBurstRecord}
                onDeleteSign={handleDeleteSign}
                onExportJson={handleExportJson}
                onImportJson={handleImportJson}
                onReloadPretrained={() => void loadPretrained(true)}
                onClearAll={() => persistSamples([])}
                notice={notice}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
