import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { Camera, CameraOff, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { drawMirroredHandFrame } from '../lib/handDrawing';
import { normalizeLandmarks, type Landmark } from '../lib/knn';
import { TEXT, type Lang } from '../lib/i18n';

interface CameraStageProps {
  lang: Lang;
  isDark: boolean;
  cameraActive: boolean;
  onCameraActiveChange: (active: boolean) => void;
  onFeatures: (features: number[] | null) => void;
  onModelStatus: (status: 'loading' | 'ready' | 'error', delegate: 'GPU' | 'CPU' | null) => void;
  overlayProgress?: {
    label: string;
    percent: number;
    tone: 'teal' | 'amber';
  } | null;
}

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export function CameraStage({
  lang,
  isDark,
  cameraActive,
  onCameraActiveChange,
  onFeatures,
  onModelStatus,
  overlayProgress,
}: CameraStageProps) {
  const t = TEXT[lang];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const isDarkRef = useRef(isDark);
  const onFeaturesRef = useRef(onFeatures);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [modelReady, setModelReady] = useState(false);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    onFeaturesRef.current = onFeatures;
  }, [onFeatures]);

  // Initialize MediaPipe HandLandmarker once (GPU with automatic CPU fallback)
  useEffect(() => {
    let cancelled = false;

    async function initLandmarker() {
      onModelStatus('loading', null);
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        let landmarker: HandLandmarker;
        let usedDelegate: 'GPU' | 'CPU' = 'GPU';
        try {
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: HAND_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
        } catch {
          usedDelegate = 'CPU';
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: HAND_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
        }
        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;
        setModelReady(true);
        onModelStatus('ready', usedDelegate);
      } catch (err) {
        console.error('MediaPipe init failed:', err);
        if (!cancelled) onModelStatus('error', null);
      }
    }

    initLandmarker();
    return () => {
      cancelled = true;
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [onModelStatus]);

  const stopStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHandDetected(false);
    onFeaturesRef.current(null);
  }, []);

  const startLoop = useCallback(() => {
    const step = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 480;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          let hands: Landmark[][] = [];
          const landmarker = landmarkerRef.current;
          if (landmarker && video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            try {
              const result = landmarker.detectForVideo(video, performance.now());
              hands = (result.landmarks ?? []) as Landmark[][];
            } catch {
              hands = [];
            }
          }

          if (hands.length > 0 || !landmarkerRef.current) {
            drawMirroredHandFrame(ctx, video, hands, isDarkRef.current);
          } else {
            // Re-draw mirrored frame smoothly even when no hands detected
            drawMirroredHandFrame(ctx, video, [], isDarkRef.current);
          }

          if (hands.length > 0 && hands[0].length === 21) {
            setHandDetected(true);
            onFeaturesRef.current(normalizeLandmarks(hands[0]));
          } else if (lastVideoTimeRef.current === video.currentTime && landmarker) {
            setHandDetected(false);
            onFeaturesRef.current(null);
          }
        }
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      setCameraError(null);
      stopStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('getUserMedia unavailable');
        onCameraActiveChange(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        lastVideoTimeRef.current = -1;
        onCameraActiveChange(true);
        startLoop();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Camera permission denied';
        setCameraError(message);
        onCameraActiveChange(false);
      }
    },
    [onCameraActiveChange, startLoop, stopStream],
  );

  // Stop camera on unmount
  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const handleToggleCamera = () => {
    if (cameraActive) {
      stopStream();
      onCameraActiveChange(false);
    } else {
      void startCamera(facingMode);
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-[var(--stk-border)] bg-[var(--stk-surface)] p-3 shadow-sm sm:p-4">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)]">
        {/* Hidden source video element used by MediaPipe + canvas renderer */}
        <video ref={videoRef} playsInline muted className="hidden" />
        <canvas ref={canvasRef} className="block h-full w-full object-cover" />

        {/* Status badge overlay when camera is active */}
        {cameraActive && (
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold backdrop-blur-md ${
                handDetected
                  ? 'bg-[#0d9488]/90 text-white dark:bg-[#2dd4bf]/90 dark:text-[#042f2e]'
                  : 'bg-slate-900/65 text-white'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${handDetected ? 'bg-white dark:bg-[#042f2e]' : 'bg-slate-300'}`}
                aria-hidden="true"
              />
              {handDetected ? t.handDetected : t.noHand}
            </span>
            {!modelReady && (
              <span className="rounded-full bg-slate-900/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                {t.modelLoading}
              </span>
            )}
          </div>
        )}

        {/* Hold-to-confirm / Burst-record progress overlay */}
        {cameraActive && overlayProgress && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-xl bg-slate-950/75 p-2.5 text-white backdrop-blur-md">
            <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
              <span>{overlayProgress.label}</span>
              <span>{Math.round(overlayProgress.percent)}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  overlayProgress.tone === 'amber' ? 'bg-amber-400' : 'bg-[#2dd4bf]'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, overlayProgress.percent))}%` }}
              />
            </div>
          </div>
        )}

        {/* Camera off / Permission error empty state */}
        {!cameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--stk-primary)]/30 bg-[var(--stk-primary-soft)] text-[var(--stk-primary)]">
              {cameraError ? <CameraOff className="h-7 w-7" aria-hidden="true" /> : <Camera className="h-7 w-7" aria-hidden="true" />}
            </div>
            <h2 className="mb-1.5 text-base font-extrabold text-[var(--stk-text)]">
              {cameraError ? t.cameraBlockedTitle : t.cameraOffTitle}
            </h2>
            <p className="mb-4 max-w-sm text-xs leading-relaxed text-[var(--stk-text-sec)] sm:text-sm">
              {cameraError ? t.cameraBlockedSub : t.cameraOffSub}
            </p>
            {cameraError && (
              <p className="mb-3 rounded-lg bg-[var(--stk-surface)] px-3 py-1.5 font-mono text-[11px] text-[var(--stk-text-muted)]">
                {cameraError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleToggleCamera}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--stk-primary)] px-5 py-2.5 text-sm font-bold text-[var(--stk-btn-text)] shadow-sm transition hover:bg-[var(--stk-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--stk-primary)]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {t.startCamera}
              </button>
              {isInIframe && cameraError && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface)] px-4 py-2.5 text-sm font-bold text-[var(--stk-text)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)]"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  {t.openStandalone}
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Camera toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleCamera}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              cameraActive
                ? 'border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] text-[var(--stk-text)] hover:border-red-400 hover:text-red-600 dark:hover:text-red-400'
                : 'bg-[var(--stk-primary)] text-[var(--stk-btn-text)] hover:bg-[var(--stk-primary-hover)]'
            }`}
          >
            {cameraActive ? <CameraOff className="h-4 w-4" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
            {cameraActive ? t.stopCamera : t.startCamera}
          </button>

          <button
            type="button"
            onClick={handleFlipCamera}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--stk-border)] bg-[var(--stk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--stk-text-sec)] transition hover:border-[var(--stk-primary)] hover:text-[var(--stk-primary)] sm:text-sm"
            title={t.flipCamera}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t.flipCamera}</span>
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--stk-text-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--stk-primary)]" aria-hidden="true" />
          {t.privacyNote}
        </span>
      </div>
    </section>
  );
}
