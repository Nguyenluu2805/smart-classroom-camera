'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type {
  AnalysisPhase,
  AnalysisResult,
  ApiUsageStats,
  AppSettings,
  AuthUser,
  CameraMode,
  ConfirmedViolations,
  DemoScenarioId,
  GeminiModelId,
  LessonActivity,
  ManualCheckInput,
  ManualCheckRecord,
  MetricPoint,
  SessionContextInfo,
  SessionRecord,
  SourceType,
  SystemStatus,
} from '@/types/classroom';
import {
  getCostProfileMeta,
  getDefaultShiftForNow,
  getDemoScenarioMeta,
  getTodayDateISO,
  isDemoSource,
} from '@/types/classroom';
import { useCamera } from '@/hooks/useCamera';
import {
  analyzeFrameDirect,
  analyzeFrameViaServer,
  AnalysisRequestError,
} from '@/lib/geminiClient';
import {
  captureFrameAsJpeg,
  clearOverlayCanvas,
  drawDetectionsOverlay,
} from '@/lib/canvasUtils';
import {
  assessFrameLighting,
  computeFrameDiffPercent,
  DEEP_SETTLE_MS,
  detectSceneChange,
  sampleFrameLuma,
  SCENE_COOLDOWN_MS,
  SCENE_DEBOUNCE_MS,
  SCENE_POLL_MS,
  shouldEscalateToDeepModel,
  UNCHANGED_FRAME_THRESHOLD,
} from '@/lib/sceneDetector';
import {
  applyTemporalPersistence,
  combineConfidence,
  createPersistenceTracker,
} from '@/lib/classroomAnalytics';
import { HeaderBar } from '@/components/HeaderBar';
import { CameraPanel } from '@/components/CameraPanel';
import { MetricsPanel } from '@/components/MetricsPanel';
import { MoreDrawer } from '@/components/MoreDrawer';
import { SessionReportModal } from '@/components/SessionReportModal';
import { GlanceModeModal } from '@/components/GlanceModeModal';

const STORAGE_KEY_API = 'smart_classroom_gemini_api_key_v1';
const STORAGE_KEY_SETTINGS = 'smart_classroom_settings_v1';
const STORAGE_KEY_SESSION_INFO = 'smart_classroom_session_info_v1';
const STORAGE_KEY_SESSIONS = 'smart_classroom_sessions_v1';
const MAX_SAVED_SESSIONS = 50;

const DEFAULT_SETTINGS: AppSettings = {
  runMode: 'personal',
  intervalSeconds: 10,
  model: 'gemini-4-neon',
  selectedDeviceId: '',
  twoStageAnalysis: true,
  sceneChangeFastTrack: true,
  costProfile: 'balanced',
  skipUnchangedFrames: true,
  persistenceCycles: 2,
};

const QUICK_MODEL_ID: GeminiModelId = 'gemini-3.5-flash-lite';

function shortModelName(id: GeminiModelId): string {
  if (id === 'gemini-4-neon') return 'Phân tích sâu';
  if (id === 'gemini-3.5-flash-lite') return 'Quét nhanh';
  if (id === 'gemini-3.5-flash') return 'Cân bằng';
  return 'Mô hình AI';
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function HomePage() {
  const {
    videoRef,
    isActive: isCameraStreamOpen,
    facingMode,
    devices,
    startCamera,
    stopCamera,
    switchFacingMode,
  } = useCamera();

  const demoVideoRef = useRef<HTMLVideoElement | null>(null);
  const uploadVideoRef = useRef<HTMLVideoElement | null>(null);
  const uploadImageRef = useRef<HTMLImageElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const analysisTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const scenePollTimerRef = useRef<number | null>(null);
  const sceneDebounceTimerRef = useRef<number | null>(null);
  const deepSettleTimerRef = useRef<number | null>(null);
  const sceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastAnalyzedLumaRef = useRef<Uint8Array | null>(null);
  const lastSceneTriggerAtRef = useRef<number>(0);
  const lastDeepCallAtRef = useRef<number>(0);
  const lastSyncedAtRef = useRef<number>(0);
  const prevFocusRef = useRef<number | null>(null);
  const persistenceTrackerRef = useRef(createPersistenceTracker());
  const frameTokenRef = useRef<number>(0);
  const quickAbortRef = useRef<AbortController | null>(null);
  const deepAbortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const isRunningRef = useRef<boolean>(false);
  const serverSessionIdRef = useRef<string | null>(null);
  const autoStartAttemptedRef = useRef<boolean>(false);
  const pendingAutoStartRef = useRef<boolean>(false);

  // Core UI state
  const [status, setStatus] = useState<SystemStatus>('ready');
  const [mode, setMode] = useState<CameraMode>('near');
  const [source, setSource] = useState<SourceType>('camera');
  const [isAnalyzingActive, setIsAnalyzingActive] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [glanceOpen, setGlanceOpen] = useState(false);
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const [moreDrawerTab, setMoreDrawerTab] = useState<
    'session' | 'device' | 'chart' | 'manual' | 'settings'
  >('session');

  // Shift / Class session metadata & persisted history
  const [sessionInfo, setSessionInfo] = useState<SessionContextInfo>(() => ({
    sessionDate: getTodayDateISO(),
    shiftCode: getDefaultShiftForNow(),
    className: '',
    subjectName: '',
    roomName: '',
  }));
  const [savedSessions, setSavedSessions] = useState<SessionRecord[]>([]);
  const [usageStats, setUsageStats] = useState<ApiUsageStats>({
    quickCalls: 0,
    deepCalls: 0,
    skippedStaticFrames: 0,
  });

  // Uploaded file state (local browser ObjectURL only, never sent to server storage)
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedIsImage, setUploadedIsImage] = useState(false);

  // Settings & credentials (Personal key stored ONLY in browser localStorage)
  const [hydrated, setHydrated] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  // Analysis data & session
  const [latestResult, setLatestResult] = useState<AnalysisResult | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [confirmedViolations, setConfirmedViolations] = useState<ConfirmedViolations | null>(null);
  const [monitoringViolations, setMonitoringViolations] = useState<ConfirmedViolations | null>(null);
  const [currentActivity, setCurrentActivity] = useState<LessonActivity>('lecture');
  const currentActivityRef = useRef<LessonActivity>('lecture');
  currentActivityRef.current = currentActivity;
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [isRequestInFlight, setIsRequestInFlight] = useState(false);
  const [analysisPhase, setAnalysisPhase] = useState<AnalysisPhase>('idle');
  const [latestStageLabel, setLatestStageLabel] = useState<string | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState<string | null>(null);
  const [points, setPoints] = useState<MetricPoint[]>([]);
  const [manualChecks, setManualChecks] = useState<ManualCheckRecord[]>([]);
  const [reportSession, setReportSession] = useState<SessionRecord | null>(null);

  // Keep refs fresh for interval callback
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const apiKeyRef = useRef(apiKey);
  apiKeyRef.current = apiKey;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const facingModeRef = useRef(facingMode);
  facingModeRef.current = facingMode;
  const uploadedIsImageRef = useRef(uploadedIsImage);
  uploadedIsImageRef.current = uploadedIsImage;
  const lastMediaDimsRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const latestDetectionsRef = useRef(latestResult?.detections ?? []);
  latestDetectionsRef.current = latestResult?.detections ?? [];

  // Hydrate settings and personal API key from browser storage + check server auth
  useEffect(() => {
    try {
      const savedKey = window.localStorage.getItem(STORAGE_KEY_API);
      if (savedKey) setApiKey(savedKey);

      const savedSettings = window.localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings) as Partial<AppSettings>;
        setSettings((prev) => ({
          ...prev,
          ...parsed,
          twoStageAnalysis: parsed.twoStageAnalysis ?? true,
          sceneChangeFastTrack: parsed.sceneChangeFastTrack ?? true,
          costProfile: parsed.costProfile ?? 'balanced',
          skipUnchangedFrames: parsed.skipUnchangedFrames ?? true,
          persistenceCycles: parsed.persistenceCycles ?? 2,
        }));
      }

      const savedInfo = window.localStorage.getItem(STORAGE_KEY_SESSION_INFO);
      if (savedInfo) {
        const parsedInfo = JSON.parse(savedInfo) as Partial<SessionContextInfo>;
        setSessionInfo((prev) => ({
          ...prev,
          ...parsedInfo,
          sessionDate: getTodayDateISO(),
          shiftCode: getDefaultShiftForNow(),
        }));
      }

      const savedHistory = window.localStorage.getItem(STORAGE_KEY_SESSIONS);
      if (savedHistory) {
        const parsedHistory = JSON.parse(savedHistory) as SessionRecord[];
        if (Array.isArray(parsedHistory)) {
          setSavedSessions(parsedHistory.slice(0, MAX_SAVED_SESSIONS));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }

    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setAuthUser(d.user as AuthUser);
      })
      .catch(() => {
        // ignore if server offline
      });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (analysisTimerRef.current) window.clearTimeout(analysisTimerRef.current);
      if (countdownTimerRef.current) window.clearInterval(countdownTimerRef.current);
      if (scenePollTimerRef.current) window.clearInterval(scenePollTimerRef.current);
      if (sceneDebounceTimerRef.current) window.clearTimeout(sceneDebounceTimerRef.current);
      if (deepSettleTimerRef.current) window.clearTimeout(deepSettleTimerRef.current);
      quickAbortRef.current?.abort();
      deepAbortRef.current?.abort();
      stopCamera();
    };
  }, [stopCamera]);

  // Revoke object URL on change/unmount
  useEffect(() => {
    return () => {
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    };
  }, [uploadedUrl]);

  // Redraw overlay on resize so bounding boxes stay aligned
  useEffect(() => {
    const onResize = () => {
      const { w, h } = lastMediaDimsRef.current;
      if (w && h && latestDetectionsRef.current.length > 0) {
        const mirrored = sourceRef.current === 'camera' && facingModeRef.current === 'user';
        drawDetectionsOverlay(
          overlayCanvasRef.current,
          latestDetectionsRef.current,
          w,
          h,
          mirrored
        );
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const clearTimers = useCallback(() => {
    if (analysisTimerRef.current) {
      window.clearTimeout(analysisTimerRef.current);
      analysisTimerRef.current = null;
    }
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSec(null);
  }, []);

  const stopSceneWatcher = useCallback(() => {
    if (scenePollTimerRef.current) {
      window.clearInterval(scenePollTimerRef.current);
      scenePollTimerRef.current = null;
    }
    if (sceneDebounceTimerRef.current) {
      window.clearTimeout(sceneDebounceTimerRef.current);
      sceneDebounceTimerRef.current = null;
    }
    if (deepSettleTimerRef.current) {
      window.clearTimeout(deepSettleTimerRef.current);
      deepSettleTimerRef.current = null;
    }
  }, []);

  const abortInFlight = useCallback(() => {
    frameTokenRef.current += 1;
    if (deepSettleTimerRef.current) {
      window.clearTimeout(deepSettleTimerRef.current);
      deepSettleTimerRef.current = null;
    }
    if (quickAbortRef.current) {
      quickAbortRef.current.abort();
      quickAbortRef.current = null;
    }
    if (deepAbortRef.current) {
      deepAbortRef.current.abort();
      deepAbortRef.current = null;
    }
    inFlightRef.current = false;
    setIsRequestInFlight(false);
  }, []);

  const stopAll = useCallback(
    (nextStatus: SystemStatus = 'stopped', message?: string) => {
      isRunningRef.current = false;
      setIsAnalyzingActive(false);
      clearTimers();
      stopSceneWatcher();
      abortInFlight();
      lastAnalyzedLumaRef.current = null;
      setAnalysisPhase('idle');
      stopCamera();

      if (demoVideoRef.current) demoVideoRef.current.pause();
      if (uploadVideoRef.current) uploadVideoRef.current.pause();

      setStatus(nextStatus);
      if (message) setErrorBanner(message);
    },
    [abortInFlight, clearTimers, stopCamera, stopSceneWatcher]
  );

  const getActiveMediaElement = useCallback((): HTMLVideoElement | HTMLImageElement | null => {
    const curSource = sourceRef.current;
    if (curSource === 'camera') return videoRef.current;
    if (isDemoSource(curSource)) {
      return demoVideoRef.current;
    }
    if (curSource === 'upload') {
      return uploadedIsImageRef.current ? uploadImageRef.current : uploadVideoRef.current;
    }
    return null;
  }, [videoRef]);

  const scheduleNextTick = useCallback(
    (runFn: () => void) => {
      clearTimers();
      if (!isRunningRef.current) return;
      const secs = Math.max(5, settingsRef.current.intervalSeconds);
      setCountdownSec(secs);
      let remaining = secs;
      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        setCountdownSec(remaining > 0 ? remaining : 0);
      }, 1000);
      analysisTimerRef.current = window.setTimeout(() => {
        clearTimers();
        if (isRunningRef.current) runFn();
      }, secs * 1000);
    },
    [clearTimers]
  );

  const runSingleAnalysis = useCallback(
    async (opts?: { triggeredBySceneChange?: boolean }) => {
      const triggeredByScene = Boolean(opts?.triggeredBySceneChange);
      if (!isRunningRef.current) return;
      if (inFlightRef.current && !triggeredByScene) return;

      const mediaEl = getActiveMediaElement();
      if (!mediaEl) {
        scheduleNextTick(() => void runSingleAnalysis());
        return;
      }

      if (mediaEl instanceof HTMLVideoElement && mediaEl.readyState < 2) {
        analysisTimerRef.current = window.setTimeout(() => {
          if (isRunningRef.current) void runSingleAnalysis(opts);
        }, 500);
        return;
      }

      const curSettings = settingsRef.current;
      const curMode = modeRef.current;
      const curSource = sourceRef.current;
      const profileMeta = getCostProfileMeta(curSettings.costProfile);
      const useTwoStage =
        curSettings.twoStageAnalysis && curSettings.model !== QUICK_MODEL_ID;
      const isStaticImage = curSource === 'upload' && uploadedIsImageRef.current;

      // Sample luma first for static-frame skipping (0 API quota)
      if (!sceneCanvasRef.current && typeof document !== 'undefined') {
        sceneCanvasRef.current = document.createElement('canvas');
      }
      const sampledLuma = sampleFrameLuma(mediaEl, sceneCanvasRef.current);

      if (
        !triggeredByScene &&
        !isStaticImage &&
        curSettings.skipUnchangedFrames &&
        sampledLuma &&
        lastAnalyzedLumaRef.current &&
        lastSyncedAtRef.current > 0
      ) {
        const diff = computeFrameDiffPercent(sampledLuma, lastAnalyzedLumaRef.current);
        const maxUnchangedMs = Math.max(30, profileMeta.maxUnchangedSec || 55) * 1000;
        if (diff < UNCHANGED_FRAME_THRESHOLD && Date.now() - lastSyncedAtRef.current < maxUnchangedMs) {
          setUsageStats((prev) => ({
            ...prev,
            skippedStaticFrames: prev.skippedStaticFrames + 1,
          }));
          setLatestStageLabel('Cảnh ổn định · Tiết kiệm quota');
          scheduleNextTick(() => void runSingleAnalysis());
          return;
        }
      }

      // Cost-optimized JPEG resolutions: 448px for Flash-Lite, 768px for Neon/Deep (~45% fewer pixels than 1024px)
      const deepFrame = captureFrameAsJpeg(
        mediaEl,
        useTwoStage ? 768 : 768,
        0.78
      );
      if (!deepFrame) {
        scheduleNextTick(() => void runSingleAnalysis());
        return;
      }
      const quickFrame = useTwoStage ? captureFrameAsJpeg(mediaEl, 448, 0.6) : null;

      if (sampledLuma) {
        lastAnalyzedLumaRef.current = sampledLuma;
      }

      // Cancel any superseded requests & stamp new frameToken
      if (triggeredByScene) {
        abortInFlight();
      }
      const scanStartedAt = Date.now();
      const lighting = assessFrameLighting(sampledLuma);
      const myToken = ++frameTokenRef.current;
      lastMediaDimsRef.current = { w: deepFrame.width, h: deepFrame.height };

      const quickController = new AbortController();
      const deepController = new AbortController();
      quickAbortRef.current = quickController;
      deepAbortRef.current = deepController;
      inFlightRef.current = true;
      setIsRequestInFlight(true);
      setAnalysisPhase(useTwoStage ? 'quick' : 'deep');

      const callStage = (
        base64: string,
        modelId: GeminiModelId,
        stage: 'quick' | 'deep',
        signal: AbortSignal
      ) =>
        curSettings.runMode === 'server'
          ? analyzeFrameViaServer(
              base64,
              curMode,
              modelId,
              stage === 'deep' ? serverSessionIdRef.current : null,
              signal,
              stage
            )
          : analyzeFrameDirect(
              base64,
              curMode,
              apiKeyRef.current,
              modelId,
              signal,
              stage
            );

      let deepFinished = false;
      const mirrored = curSource === 'camera' && facingModeRef.current === 'user';

      const applyFinalResult = (result: AnalysisResult, label: string, isDeep: boolean) => {
        if (!isRunningRef.current || myToken !== frameTokenRef.current) return;
        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const latencyMs = Math.max(0, now - scanStartedAt);
        lastSyncedAtRef.current = now;
        prevFocusRef.current = result.focus_percent;
        if (isDeep) lastDeepCallAtRef.current = now;

        // Combine AI confidence + Canvas lighting quality check (TC06)
        const conf = combineConfidence(
          result.confidence_level,
          result.confidence_reason,
          lighting
        );

        // Apply temporal persistence filter (Rule 2, TC04, TC05)
        const persist = applyTemporalPersistence(
          result,
          persistenceTrackerRef.current,
          curSettings.persistenceCycles
        );
        persistenceTrackerRef.current = persist.tracker;

        const enriched: AnalysisResult = {
          ...result,
          confidence_level: conf.level,
          confidence_reason: conf.reason,
        };

        const point: MetricPoint = {
          ...enriched,
          id: makeId('pt'),
          timestamp: nowIso,
          mode: curMode,
          source: curSource,
          activity: currentActivityRef.current,
          latencyMs,
          confirmedViolations: persist.confirmed,
        };

        setLatestResult(enriched);
        setLastUpdated(nowIso);
        setLastLatencyMs(latencyMs);
        setConfirmedViolations(persist.confirmed);
        setMonitoringViolations(persist.monitoring);
        setErrorBanner(null);
        setAnalysisPhase(isDeep ? 'done_deep' : 'done_quick');
        setLatestStageLabel(label);
        setPoints((prev) => [...prev, point]);
        drawDetectionsOverlay(
          overlayCanvasRef.current,
          enriched.detections,
          deepFrame.width,
          deepFrame.height,
          mirrored
        );
      };

      const finishCycle = () => {
        if (myToken !== frameTokenRef.current) return;
        inFlightRef.current = false;
        setIsRequestInFlight(false);
        quickAbortRef.current = null;
        deepAbortRef.current = null;

        if (!isRunningRef.current) return;
        if (sourceRef.current === 'upload' && uploadedIsImageRef.current) {
          isRunningRef.current = false;
          setIsAnalyzingActive(false);
          clearTimers();
          stopSceneWatcher();
          setStatus('stopped');
        } else {
          scheduleNextTick(() => void runSingleAnalysis());
        }
      };

      try {
        if (useTwoStage && quickFrame) {
          const isConditionalEscalation = curSettings.costProfile !== 'max_accuracy';

          if (isConditionalEscalation) {
            // ECONOMY / BALANCED: Always run cheap Flash-Lite FIRST, then escalate to Neon ONLY when needed!
            setUsageStats((prev) => ({ ...prev, quickCalls: prev.quickCalls + 1 }));
            const quickRes = await callStage(
              quickFrame.base64,
              QUICK_MODEL_ID,
              'quick',
              quickController.signal
            );

            if (!isRunningRef.current || myToken !== frameTokenRef.current) return;

            const msSinceLastDeep =
              lastDeepCallAtRef.current > 0
                ? Date.now() - lastDeepCallAtRef.current
                : Number.POSITIVE_INFINITY;
            const decision = shouldEscalateToDeepModel({
              costProfile: curSettings.costProfile,
              quickResult: quickRes,
              prevFocusPercent: prevFocusRef.current,
              msSinceLastDeep,
              deepIntervalMs: profileMeta.deepIntervalSeconds * 1000,
            });

            if (!decision.escalate) {
              // Saved an expensive deep call! Record quick result cleanly.
              applyFinalResult(quickRes, `Tiết kiệm · ${shortModelName(QUICK_MODEL_ID)}`, false);
              finishCycle();
              return;
            }

            // Show quick preview immediately while escalating to Gemini 4 Neon
            const reasonText =
              decision.reason === 'violation'
                ? 'Xác minh vi phạm'
                : decision.reason === 'focus_drop'
                  ? 'Kiểm tra giảm tập trung'
                  : 'Tổng kiểm tra định kỳ';

            setLatestResult(quickRes);
            setLastUpdated(new Date().toISOString());
            setAnalysisPhase('deep');
            setLatestStageLabel(`${reasonText} · ${shortModelName(curSettings.model)}...`);
            drawDetectionsOverlay(
              overlayCanvasRef.current,
              quickRes.detections,
              deepFrame.width,
              deepFrame.height,
              mirrored
            );

            if (triggeredByScene) {
              await new Promise<void>((resolve) => {
                deepSettleTimerRef.current = window.setTimeout(() => {
                  deepSettleTimerRef.current = null;
                  resolve();
                }, DEEP_SETTLE_MS);
              });
              if (!isRunningRef.current || myToken !== frameTokenRef.current) return;
            }

            const freshEl = getActiveMediaElement();
            const targetFrame =
              triggeredByScene && freshEl
                ? captureFrameAsJpeg(freshEl, 768, 0.78) ?? deepFrame
                : deepFrame;

            setUsageStats((prev) => ({ ...prev, deepCalls: prev.deepCalls + 1 }));
            const deepRes = await callStage(
              targetFrame.base64,
              curSettings.model,
              'deep',
              deepController.signal
            );
            deepFinished = true;
            applyFinalResult(
              deepRes,
              `${reasonText} · ${shortModelName(curSettings.model)}`,
              true
            );
            finishCycle();
          } else {
            // MAX ACCURACY: Run Flash-Lite + Neon in parallel every cycle
            setUsageStats((prev) => ({
              ...prev,
              quickCalls: prev.quickCalls + 1,
              deepCalls: prev.deepCalls + 1,
            }));

            const quickPromise = callStage(
              quickFrame.base64,
              QUICK_MODEL_ID,
              'quick',
              quickController.signal
            )
              .then((quickRes) => {
                if (!isRunningRef.current || deepFinished || myToken !== frameTokenRef.current) {
                  return quickRes;
                }
                setLatestResult(quickRes);
                setLastUpdated(new Date().toISOString());
                setAnalysisPhase('deep');
                setLatestStageLabel('Sơ bộ tức thì · Đang phân tích sâu...');
                drawDetectionsOverlay(
                  overlayCanvasRef.current,
                  quickRes.detections,
                  deepFrame.width,
                  deepFrame.height,
                  mirrored
                );
                return quickRes;
              })
              .catch(() => null);

            if (triggeredByScene) {
              await new Promise<void>((resolve) => {
                deepSettleTimerRef.current = window.setTimeout(() => {
                  deepSettleTimerRef.current = null;
                  resolve();
                }, DEEP_SETTLE_MS);
              });
              if (!isRunningRef.current || myToken !== frameTokenRef.current) {
                void quickPromise;
                return;
              }
            }

            const freshEl = getActiveMediaElement();
            const targetFrame =
              triggeredByScene && freshEl
                ? captureFrameAsJpeg(freshEl, 768, 0.78) ?? deepFrame
                : deepFrame;

            const result = await callStage(
              targetFrame.base64,
              curSettings.model,
              'deep',
              deepController.signal
            );
            deepFinished = true;
            void quickPromise;
            applyFinalResult(result, `Phân tích kỹ · ${shortModelName(curSettings.model)}`, true);
            finishCycle();
          }
        } else {
          // Single-model mode
          const isQuickOnly = curSettings.model === QUICK_MODEL_ID;
          setUsageStats((prev) => ({
            ...prev,
            quickCalls: isQuickOnly ? prev.quickCalls + 1 : prev.quickCalls,
            deepCalls: isQuickOnly ? prev.deepCalls : prev.deepCalls + 1,
          }));
          const result = await callStage(
            deepFrame.base64,
            curSettings.model,
            'deep',
            deepController.signal
          );
          deepFinished = true;
          applyFinalResult(result, shortModelName(curSettings.model), !isQuickOnly);
          finishCycle();
        }
      } catch (err) {
        deepFinished = true;
        if (myToken !== frameTokenRef.current) return;
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        if (err instanceof AnalysisRequestError) {
          if (err.classified.shouldPause) {
            setLatestStageLabel((prev) =>
              prev &&
              (prev.startsWith('Sơ bộ') ||
                prev.startsWith('Chuyển cảnh') ||
                prev.startsWith('Xác minh') ||
                prev.startsWith('Kiểm tra') ||
                prev.startsWith('Tổng kiểm tra'))
                ? 'Chỉ có kết quả sơ bộ (lỗi phân tích kỹ)'
                : prev
            );
            stopAll('error', err.classified.message);
            return;
          }
          setErrorBanner(err.classified.message);
          finishCycle();
          return;
        }
        stopAll('error', 'Đã xảy ra lỗi không xác định khi phân tích khung hình. Hệ thống đã tạm dừng.');
      }
    },
    [abortInFlight, clearTimers, getActiveMediaElement, scheduleNextTick, stopAll, stopSceneWatcher]
  );

  // Tier 0: Lightweight 64x36 canvas scene-change detector (0 API quota)
  const startSceneWatcher = useCallback(() => {
    stopSceneWatcher();
    if (!settingsRef.current.sceneChangeFastTrack) return;
    if (sourceRef.current === 'upload' && uploadedIsImageRef.current) return;

    if (!sceneCanvasRef.current && typeof document !== 'undefined') {
      sceneCanvasRef.current = document.createElement('canvas');
    }

    scenePollTimerRef.current = window.setInterval(() => {
      if (!isRunningRef.current || !settingsRef.current.sceneChangeFastTrack) return;
      if (sourceRef.current === 'upload' && uploadedIsImageRef.current) return;

      const mediaEl = getActiveMediaElement();
      if (!mediaEl) return;

      const luma = sampleFrameLuma(mediaEl, sceneCanvasRef.current);
      if (!luma) return;

      const baseline = lastAnalyzedLumaRef.current;
      if (!baseline) {
        lastAnalyzedLumaRef.current = luma;
        return;
      }

      const now = Date.now();
      const { isSceneChange } = detectSceneChange(luma, baseline);
      if (isSceneChange) {
        // ALWAYS clear stale bounding boxes immediately (0đ cost) so old boxes never linger on a new scene!
        clearOverlayCanvas(overlayCanvasRef.current);
        lastAnalyzedLumaRef.current = luma;

        const elapsed = now - lastSceneTriggerAtRef.current;
        const waitMs =
          elapsed >= SCENE_COOLDOWN_MS
            ? SCENE_DEBOUNCE_MS
            : Math.max(SCENE_DEBOUNCE_MS, SCENE_COOLDOWN_MS - elapsed);

        clearTimers();
        abortInFlight();
        setAnalysisPhase('scene_change');
        setLatestStageLabel('Chuyển cảnh · Đang quét nhanh...');

        if (sceneDebounceTimerRef.current) {
          window.clearTimeout(sceneDebounceTimerRef.current);
        }
        sceneDebounceTimerRef.current = window.setTimeout(() => {
          sceneDebounceTimerRef.current = null;
          lastSceneTriggerAtRef.current = Date.now();
          if (isRunningRef.current) {
            void runSingleAnalysis({ triggeredBySceneChange: true });
          }
        }, waitMs);
      }
    }, SCENE_POLL_MS);
  }, [abortInFlight, clearTimers, getActiveMediaElement, runSingleAnalysis, stopSceneWatcher]);

  const handleSaveApiKey = useCallback((key: string) => {
    setApiKey(key);
    try {
      window.localStorage.setItem(STORAGE_KEY_API, key);
    } catch {
      // ignore
    }
    setErrorBanner(null);
    if (!isRunningRef.current) {
      pendingAutoStartRef.current = true;
    }
  }, []);

  const handleDeleteApiKey = useCallback(() => {
    setApiKey('');
    try {
      window.localStorage.removeItem(STORAGE_KEY_API);
    } catch {
      // ignore
    }
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleModeChange = useCallback(
    (nextMode: CameraMode) => {
      setMode(nextMode);
      // Update default facingMode when camera is not actively open
      if (source === 'camera' && isCameraStreamOpen) {
        const desiredFacing = nextMode === 'near' ? 'user' : 'environment';
        if (desiredFacing !== facingMode) {
          startCamera({ facingMode: desiredFacing }).catch(() => {
            // Keep existing stream if switch fails on desktop single-cam
          });
        }
      }
    },
    [facingMode, isCameraStreamOpen, source, startCamera]
  );

  const handleUpdateSessionInfo = useCallback((patch: Partial<SessionContextInfo>) => {
    setSessionInfo((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(STORAGE_KEY_SESSION_INFO, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleDeleteSavedSession = useCallback((id: string) => {
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        window.localStorage.setItem(STORAGE_KEY_SESSIONS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const ensureServerSession = useCallback(async (curMode: CameraMode, curSource: SourceType) => {
    if (settingsRef.current.runMode !== 'server') return null;
    if (serverSessionIdRef.current) return serverSessionIdRef.current;
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: curMode,
          source: curSource,
          shiftCode: sessionInfo.shiftCode,
          sessionDate: sessionInfo.sessionDate,
          className: sessionInfo.className,
          subjectName: sessionInfo.subjectName,
          roomName: sessionInfo.roomName,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.session?.id) {
        serverSessionIdRef.current = data.session.id;
        return data.session.id as string;
      }
    } catch {
      // ignore
    }
    return null;
  }, [sessionInfo]);

  const handleStart = useCallback(async () => {
    setErrorBanner(null);

    if (settings.runMode === 'personal' && !apiKey.trim()) {
      setErrorBanner('Vui lòng nhập API key trong mục Thêm → Cài đặt để bắt đầu.');
      setMoreDrawerTab('settings');
      setMoreDrawerOpen(true);
      return;
    }

    if (settings.runMode === 'server' && !authUser) {
      setErrorBanner('Chế độ Máy chủ yêu cầu đăng nhập tài khoản trong mục "Thêm → Cài đặt".');
      setStatus('error');
      setMoreDrawerTab('settings');
      setMoreDrawerOpen(true);
      return;
    }

    if (source === 'camera') {
      try {
        const defaultFacing = mode === 'near' ? 'user' : 'environment';
        await startCamera(
          settings.selectedDeviceId
            ? { deviceId: settings.selectedDeviceId }
            : { facingMode: defaultFacing }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể bật camera.';
        setErrorBanner(msg);
        setStatus('error');
        return;
      }
    } else if (isDemoSource(source)) {
      if (demoVideoRef.current) {
        await demoVideoRef.current.play().catch(() => {});
      }
    } else if (source === 'upload' && !uploadedIsImage) {
      if (uploadVideoRef.current) {
        await uploadVideoRef.current.play().catch(() => {});
      }
    }

    if (!sessionStartedAt) {
      setSessionStartedAt(new Date().toISOString());
    }

    if (settings.runMode === 'server') {
      await ensureServerSession(mode, source);
    }

    isRunningRef.current = true;
    setIsAnalyzingActive(true);
    setStatus('analyzing');
    clearOverlayCanvas(overlayCanvasRef.current);
    lastAnalyzedLumaRef.current = null;
    startSceneWatcher();

    // Slight delay so first video frame is fully rendered
    analysisTimerRef.current = window.setTimeout(() => {
      if (isRunningRef.current) void runSingleAnalysis();
    }, 350);
  }, [
    apiKey,
    authUser,
    ensureServerSession,
    mode,
    runSingleAnalysis,
    sessionStartedAt,
    settings.runMode,
    settings.selectedDeviceId,
    source,
    startCamera,
    startSceneWatcher,
    uploadedIsImage,
  ]);

  // Auto-start once on initial load when credentials are ready
  useEffect(() => {
    if (!hydrated || autoStartAttemptedRef.current || isRunningRef.current) return;
    const hasCreds =
      (settings.runMode === 'personal' && Boolean(apiKey.trim())) ||
      (settings.runMode === 'server' && Boolean(authUser));
    if (!hasCreds) return;

    autoStartAttemptedRef.current = true;
    const timer = window.setTimeout(() => {
      if (!isRunningRef.current) {
        void handleStart();
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [hydrated, settings.runMode, apiKey, authUser, handleStart]);

  // Auto-start when switching to Demo, uploading a file, or saving a new API key
  useEffect(() => {
    if (!hydrated || !pendingAutoStartRef.current || isRunningRef.current) return;
    const hasCreds =
      (settings.runMode === 'personal' && Boolean(apiKey.trim())) ||
      (settings.runMode === 'server' && Boolean(authUser));
    if (!hasCreds) {
      pendingAutoStartRef.current = false;
      return;
    }
    pendingAutoStartRef.current = false;
    const timer = window.setTimeout(() => {
      if (!isRunningRef.current) {
        void handleStart();
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [hydrated, source, uploadedUrl, apiKey, authUser, settings.runMode, handleStart]);

  const handleSwitchCamera = useCallback(async () => {
    try {
      clearOverlayCanvas(overlayCanvasRef.current);
      lastAnalyzedLumaRef.current = null;
      await switchFacingMode();
      setErrorBanner(null);
      if (isRunningRef.current) {
        clearTimers();
        abortInFlight();
        setAnalysisPhase('scene_change');
        setLatestStageLabel('Đổi camera · Đang quét nhanh...');
        analysisTimerRef.current = window.setTimeout(() => {
          if (isRunningRef.current) {
            void runSingleAnalysis({ triggeredBySceneChange: true });
          }
        }, 350);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Thiết bị này không hỗ trợ đổi cam trước/sau.';
      setErrorBanner(msg);
    }
  }, [abortInFlight, clearTimers, runSingleAnalysis, switchFacingMode]);

  const handleSelectCameraDevice = useCallback(
    async (deviceId: string) => {
      handleUpdateSettings({ selectedDeviceId: deviceId });
      if (source === 'camera' && isCameraStreamOpen) {
        try {
          await startCamera(deviceId ? { deviceId } : { facingMode });
        } catch (err) {
          setErrorBanner(err instanceof Error ? err.message : 'Không thể chuyển camera.');
        }
      }
    },
    [facingMode, handleUpdateSettings, isCameraStreamOpen, source, startCamera]
  );

  const handleSelectDemo = useCallback(
    (scenario: DemoScenarioId) => {
      stopAll('ready');
      clearOverlayCanvas(overlayCanvasRef.current);
      const meta = getDemoScenarioMeta(scenario);
      setSource(scenario);
      setMode(meta?.group ?? 'wide');
      setLatestResult(null);
      setLastUpdated(null);
      setLatestStageLabel(null);
      setErrorBanner(null);
      setSessionStartedAt(null);
      setPoints([]);
      setManualChecks([]);
      serverSessionIdRef.current = null;
      pendingAutoStartRef.current = true;
    },
    [stopAll]
  );

  const handleResetToCamera = useCallback(() => {
    stopAll('ready');
    clearOverlayCanvas(overlayCanvasRef.current);
    setSource('camera');
    setErrorBanner(null);
  }, [stopAll]);

  const handleUploadFile = useCallback(
    (file: File) => {
      stopAll('ready');
      clearOverlayCanvas(overlayCanvasRef.current);
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
      const url = URL.createObjectURL(file);
      const isImg = file.type.startsWith('image/');
      setUploadedUrl(url);
      setUploadedIsImage(isImg);
      setSource('upload');
      setLatestResult(null);
      setLastUpdated(null);
      setLatestStageLabel(null);
      setErrorBanner(null);
      setSessionStartedAt(null);
      setPoints([]);
      setManualChecks([]);
      serverSessionIdRef.current = null;
      pendingAutoStartRef.current = true;
    },
    [stopAll, uploadedUrl]
  );

  const handleAddManualCheck = useCallback(
    (input: ManualCheckInput) => {
      if (!latestResult) return;
      const aiViolations =
        latestResult.phone_count +
        latestResult.sleeping_count +
        latestResult.talking_count +
        latestResult.leaving_seat_count;
      const manualViolations =
        input.phone_count +
        input.sleeping_count +
        input.talking_count +
        input.leaving_seat_count;

      const record: ManualCheckRecord = {
        id: makeId('mc'),
        timestamp: new Date().toISOString(),
        manual: { ...input },
        ai: {
          present_count: latestResult.present_count,
          focus_percent: latestResult.focus_percent,
          head_down_count: latestResult.head_down_count,
          hand_raise_count: latestResult.hand_raise_count,
          phone_count: latestResult.phone_count,
          sleeping_count: latestResult.sleeping_count,
          talking_count: latestResult.talking_count,
          leaving_seat_count: latestResult.leaving_seat_count,
        },
        absErrorPresent: Math.abs(input.present_count - latestResult.present_count),
        absErrorFocus: Math.abs(input.focus_percent - latestResult.focus_percent),
        absErrorViolations: Math.abs(manualViolations - aiViolations),
      };

      setManualChecks((prev) => [...prev, record]);

      // Persist to backend if in server mode with an active session
      if (settings.runMode === 'server' && serverSessionIdRef.current) {
        fetch(`/api/sessions/${serverSessionIdRef.current}/manual-check`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }).catch(() => {});
      }
    },
    [latestResult, settings.runMode]
  );

  const handleEndSession = useCallback(() => {
    stopAll('stopped');
    const endedAt = new Date().toISOString();
    const record: SessionRecord = {
      id: serverSessionIdRef.current || makeId('sess'),
      mode,
      source,
      sessionDate: sessionInfo.sessionDate,
      shiftCode: sessionInfo.shiftCode,
      className: sessionInfo.className,
      subjectName: sessionInfo.subjectName,
      roomName: sessionInfo.roomName,
      startedAt: sessionStartedAt || endedAt,
      endedAt,
      points,
      manualChecks,
    };
    setReportSession(record);

    // Save locally separated by date & shift (no images/videos)
    if (record.points.length > 0) {
      setSavedSessions((prev) => {
        const next = [record, ...prev.filter((s) => s.id !== record.id)].slice(
          0,
          MAX_SAVED_SESSIONS
        );
        try {
          window.localStorage.setItem(STORAGE_KEY_SESSIONS, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }

    if (settings.runMode === 'server' && serverSessionIdRef.current) {
      fetch(`/api/sessions/${serverSessionIdRef.current}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ended', endedAt }),
      }).catch(() => {});
    }
  }, [manualChecks, mode, points, sessionInfo, sessionStartedAt, settings.runMode, source, stopAll]);

  const handleToggleFalsePositive = useCallback((pointId: string) => {
    setPoints((prev) =>
      prev.map((p) => (p.id === pointId ? { ...p, falsePositive: !p.falsePositive } : p))
    );
  }, []);

  const handleUpdateTeacherNote = useCallback((sessionId: string, note: string) => {
    setReportSession((prev) => (prev && prev.id === sessionId ? { ...prev, teacherNote: note } : prev));
    setSavedSessions((prev) => {
      const next = prev.map((s) => (s.id === sessionId ? { ...s, teacherNote: note } : s));
      try {
        window.localStorage.setItem(STORAGE_KEY_SESSIONS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleStartNewSession = useCallback(() => {
    clearOverlayCanvas(overlayCanvasRef.current);
    setPoints([]);
    setManualChecks([]);
    setLatestResult(null);
    setLastUpdated(null);
    setLastLatencyMs(null);
    setConfirmedViolations(null);
    setMonitoringViolations(null);
    persistenceTrackerRef.current = createPersistenceTracker();
    setLatestStageLabel(null);
    setAnalysisPhase('idle');
    setSessionStartedAt(null);
    setUsageStats({ quickCalls: 0, deepCalls: 0, skippedStaticFrames: 0 });
    lastDeepCallAtRef.current = 0;
    lastSyncedAtRef.current = 0;
    prevFocusRef.current = null;
    serverSessionIdRef.current = null;
    setStatus('ready');
    setErrorBanner(null);
  }, []);

  const activeDemo = isDemoSource(source) ? source : null;

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900">
      <HeaderBar
        status={status}
        demoMenuOpen={demoMenuOpen}
        onToggleDemoMenu={() => setDemoMenuOpen((v) => !v)}
        onCloseDemoMenu={() => setDemoMenuOpen(false)}
        onSelectDemo={handleSelectDemo}
        onOpenMore={() => {
          setMoreDrawerTab('session');
          setMoreDrawerOpen(true);
        }}
        onOpenGlance={() => setGlanceOpen(true)}
        activeDemo={activeDemo}
      />

      <main className="no-print mx-auto max-w-[1380px] space-y-5 px-4 py-4 sm:px-6 sm:py-6">
        {errorBanner && (
          <div
            data-testid="error-banner"
            role="alert"
            className="flex items-start justify-between gap-2 rounded-2xl border border-red-200/90 bg-red-50/90 px-4 py-3 text-xs text-red-800 shadow-[0_1px_2px_rgba(220,38,38,0.06)]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded-lg p-0.5 text-red-500 transition hover:bg-red-100"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Studio 65/35 desktop layout (Camera left, Bento Metrics right), stacked vertically on mobile */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-8">
            <CameraPanel
              mode={mode}
              onModeChange={handleModeChange}
              source={source}
              isActive={isAnalyzingActive}
              isCameraStreamOpen={isCameraStreamOpen}
              facingMode={facingMode}
              onStart={handleStart}
              onStop={() => stopAll('stopped')}
              onSwitchCamera={handleSwitchCamera}
              onResetToCamera={handleResetToCamera}
              onEndSession={handleEndSession}
              hasSessionData={points.length > 0}
              sessionInfo={sessionInfo}
              onOpenSessionTab={() => {
                setMoreDrawerTab('session');
                setMoreDrawerOpen(true);
              }}
              currentActivity={currentActivity}
              onActivityChange={setCurrentActivity}
              videoRef={videoRef}
              demoVideoRef={demoVideoRef}
              uploadVideoRef={uploadVideoRef}
              uploadImageRef={uploadImageRef}
              overlayCanvasRef={overlayCanvasRef}
              uploadedUrl={uploadedUrl}
              uploadedIsImage={uploadedIsImage}
              countdownSec={countdownSec}
              isRequestInFlight={isRequestInFlight}
              analysisPhase={analysisPhase}
              intervalSeconds={settings.intervalSeconds}
            />
          </div>

          <div className="lg:col-span-4">
            <MetricsPanel
              latest={latestResult}
              lastUpdated={lastUpdated}
              sampleCount={points.length}
              stageLabel={latestStageLabel}
              lastLatencyMs={lastLatencyMs}
              confirmedViolations={confirmedViolations}
              monitoringViolations={monitoringViolations}
              persistenceCycles={settings.persistenceCycles}
              isRefining={
                analysisPhase === 'scene_change' ||
                (isRequestInFlight &&
                  Boolean(
                    latestStageLabel?.includes('Đang phân tích kỹ') ||
                      latestStageLabel?.includes('Đang quét nhanh') ||
                      latestStageLabel?.includes('chờ ổn định')
                  ))
              }
            />
          </div>
        </div>
      </main>

      <MoreDrawer
        open={moreDrawerOpen}
        initialTab={moreDrawerTab}
        onClose={() => setMoreDrawerOpen(false)}
        sessionInfo={sessionInfo}
        onUpdateSessionInfo={handleUpdateSessionInfo}
        savedSessions={savedSessions}
        onViewSavedSession={(s) => setReportSession(s)}
        onDeleteSavedSession={handleDeleteSavedSession}
        devices={devices}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onSelectCameraDevice={handleSelectCameraDevice}
        onUploadFile={handleUploadFile}
        points={points}
        onToggleFalsePositive={handleToggleFalsePositive}
        latest={latestResult}
        manualChecks={manualChecks}
        onAddManualCheck={handleAddManualCheck}
        hasSessionData={points.length > 0}
        onOpenReport={handleEndSession}
        apiKey={apiKey}
        onSaveApiKey={handleSaveApiKey}
        onDeleteApiKey={handleDeleteApiKey}
        authUser={authUser}
        onAuthChange={setAuthUser}
        usageStats={usageStats}
      />

      <SessionReportModal
        session={reportSession}
        savedSessions={savedSessions}
        onClose={() => setReportSession(null)}
        onStartNewSession={handleStartNewSession}
        onUpdateTeacherNote={handleUpdateTeacherNote}
      />

      <GlanceModeModal
        open={glanceOpen}
        onClose={() => setGlanceOpen(false)}
        latest={latestResult}
        points={points}
        confirmedViolations={confirmedViolations}
        status={status}
        sessionInfo={sessionInfo}
        lastUpdated={lastUpdated}
      />
    </div>
  );
}
