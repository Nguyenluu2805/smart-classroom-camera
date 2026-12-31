'use client';

import type { RefObject } from 'react';
import {
  CalendarClock,
  Camera,
  FileText,
  RefreshCw,
  Square,
  User,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import type {
  CameraMode,
  LessonActivity,
  SessionContextInfo,
  SourceType,
} from '@/types/classroom';
import {
  DEMO_SCENARIO_LABELS,
  getDemoScenarioMeta,
  getShiftMeta,
  isDemoSource,
  LESSON_ACTIVITIES,
  SOURCE_LABELS,
} from '@/types/classroom';

interface CameraPanelProps {
  mode: CameraMode;
  onModeChange: (mode: CameraMode) => void;
  source: SourceType;
  isActive: boolean;
  isCameraStreamOpen: boolean;
  facingMode: 'user' | 'environment';
  onStart: () => void;
  onStop: () => void;
  onSwitchCamera: () => void;
  onResetToCamera: () => void;
  onEndSession: () => void;
  hasSessionData: boolean;
  sessionInfo: SessionContextInfo;
  onOpenSessionTab: () => void;
  currentActivity: LessonActivity;
  onActivityChange: (activity: LessonActivity) => void;
  videoRef: RefObject<HTMLVideoElement | null>;
  demoVideoRef: RefObject<HTMLVideoElement | null>;
  uploadVideoRef: RefObject<HTMLVideoElement | null>;
  uploadImageRef: RefObject<HTMLImageElement | null>;
  overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  uploadedUrl: string | null;
  uploadedIsImage: boolean;
  countdownSec: number | null;
  isRequestInFlight: boolean;
  analysisPhase: 'idle' | 'scene_change' | 'quick' | 'deep' | 'done_quick' | 'done_deep';
  intervalSeconds: number;
}

export function CameraPanel({
  mode,
  onModeChange,
  source,
  isActive,
  isCameraStreamOpen,
  facingMode,
  onStart,
  onStop,
  onSwitchCamera,
  onResetToCamera,
  onEndSession,
  hasSessionData,
  sessionInfo,
  onOpenSessionTab,
  currentActivity,
  onActivityChange,
  videoRef,
  demoVideoRef,
  uploadVideoRef,
  uploadImageRef,
  overlayCanvasRef,
  uploadedUrl,
  uploadedIsImage,
  countdownSec,
  isRequestInFlight,
  analysisPhase,
  intervalSeconds,
}: CameraPanelProps) {
  const isDemo = isDemoSource(source);
  const sourceBadgeText = isDemo
    ? `${SOURCE_LABELS[source]} · ${DEMO_SCENARIO_LABELS[source]}`
    : SOURCE_LABELS[source];

  const demoSrc = isDemo ? getDemoScenarioMeta(source)?.videoSrc ?? '' : '';

  const showPlaceholder = source === 'camera' && !isCameraStreamOpen;
  const isMirrored = source === 'camera' && facingMode === 'user';

  return (
    <div className="studio-card flex flex-col gap-3.5 rounded-2xl p-3.5 sm:p-4">
      {/* Studio Top Bar: Segmented mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/85 p-1"
          role="tablist"
          aria-label="Chế độ camera"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'near'}
            data-testid="mode-near-btn"
            onClick={() => onModeChange('near')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'near'
                ? 'bg-[#334155] text-white shadow-[0_1px_2px_rgba(15,23,42,0.16)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Webcam gần</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'wide'}
            data-testid="mode-wide-btn"
            onClick={() => onModeChange('wide')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'wide'
                ? 'bg-[#334155] text-white shadow-[0_1px_2px_rgba(15,23,42,0.16)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Camera toàn lớp</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={currentActivity}
            onChange={(e) => onActivityChange(e.target.value as LessonActivity)}
            data-testid="activity-select"
            title="Hoạt động bài giảng hiện tại"
            className="rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-white focus:border-[#334155] focus:outline-none"
          >
            {LESSON_ACTIVITIES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenSessionTab}
            data-testid="shift-pill-btn"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-white"
            title="Chỉnh ca học, lớp học và xem lịch sử các buổi"
          >
            <CalendarClock className="h-3 w-3 text-[#334155]" />
            <span>
              {getShiftMeta(sessionInfo.shiftCode).name}
              {sessionInfo.className ? ` · ${sessionInfo.className}` : ''}
            </span>
          </button>

          {source !== 'camera' && (
            <button
              type="button"
              onClick={onResetToCamera}
              className="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Về camera thật
            </button>
          )}
        </div>
      </div>

      {/* Studio 16:9 Viewport */}
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#0f172a] ring-1 ring-slate-900/10">
        {/* Live Camera Video */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-contain ${
            source === 'camera' && isCameraStreamOpen ? 'block' : 'hidden'
          } ${isMirrored ? '-scale-x-100' : ''}`}
        />

        {/* Demo Video */}
        {isDemo && (
          <video
            key={demoSrc}
            ref={demoVideoRef}
            src={demoSrc}
            autoPlay
            loop
            playsInline
            muted
            className="h-full w-full object-contain"
          />
        )}

        {/* Uploaded File */}
        {source === 'upload' && uploadedUrl && !uploadedIsImage && (
          <video
            key={uploadedUrl}
            ref={uploadVideoRef}
            src={uploadedUrl}
            controls
            loop
            playsInline
            muted
            className="h-full w-full object-contain"
          />
        )}
        {source === 'upload' && uploadedUrl && uploadedIsImage && (
          <img
            ref={uploadImageRef}
            src={uploadedUrl}
            alt="Khung hình lớp học tải lên"
            className="h-full w-full object-contain"
          />
        )}

        {/* Calm dot-grid empty placeholder */}
        {showPlaceholder && (
          <div className="studio-dot-grid absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/90 bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)]">
              <VideoOff className="h-6 w-6 text-slate-400" strokeWidth={1.75} />
            </div>
            <div className="space-y-1 px-6 text-center">
              <p className="text-[13px] font-semibold text-slate-700">
                {mode === 'near'
                  ? 'Chế độ Webcam gần · mặc định cam trước'
                  : 'Chế độ Camera toàn lớp · mặc định cam sau'}
              </p>
              <p className="text-[11px] text-slate-400">
                Không lưu video gốc · Không ghi âm · Không nhận diện danh tính
              </p>
            </div>
          </div>
        )}

        {/* Calm 2px animated progress bar when AI is scanning */}
        {(isRequestInFlight || analysisPhase === 'scene_change') && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2.5px] overflow-hidden bg-white/15">
            <div
              className={`animate-scan-bar h-full w-1/2 rounded-full ${
                analysisPhase === 'quick' || analysisPhase === 'scene_change'
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
            />
          </div>
        )}

        {/* Bounding Box Overlay Canvas */}
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Top-left Frosted Source Badge */}
        <div
          data-testid="source-badge"
          className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-tight shadow-xs backdrop-blur-md ${
            isDemo
              ? 'bg-amber-600/92 text-white ring-1 ring-white/20'
              : source === 'upload'
                ? 'bg-[#334155]/90 text-white ring-1 ring-white/15'
                : 'bg-slate-900/65 text-white ring-1 ring-white/15'
          }`}
        >
          <Video className="h-3 w-3" />
          <span>{sourceBadgeText}</span>
        </div>

        {/* Top-right Frosted Live Analysis Indicator */}
        {isActive && (
          <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-white shadow-xs ring-1 ring-white/15 backdrop-blur-md tabular-nums">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isRequestInFlight || analysisPhase === 'scene_change'
                  ? analysisPhase === 'quick' || analysisPhase === 'scene_change'
                    ? 'animate-pulse bg-amber-400'
                    : 'animate-pulse bg-emerald-400'
                  : 'bg-emerald-400'
              }`}
            />
            <span>
              {analysisPhase === 'scene_change'
                ? 'Chuyển cảnh · Quét nhanh...'
                : isRequestInFlight
                  ? analysisPhase === 'quick'
                    ? 'Đang quét sơ bộ...'
                    : 'Đang phân tích kỹ...'
                  : countdownSec !== null
                    ? `Quét tiếp: ${countdownSec}s`
                    : `Chu kỳ ${intervalSeconds}s`}
            </span>
          </div>
        )}
      </div>

      {/* Floating-feel control bar directly beneath viewport */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/75 bg-slate-50/75 p-2.5">
        {!isActive ? (
          <button
            type="button"
            onClick={onStart}
            data-testid="start-btn"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#334155] px-5 py-3 text-[13px] font-semibold tracking-[-0.01em] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:bg-[#1e293b] active:scale-[0.99]"
          >
            <Camera className="h-4 w-4" />
            <span>
              {source === 'camera'
                ? 'Bật camera và phân tích'
                : source === 'upload'
                  ? 'Phân tích file đã tải lên'
                  : 'Bắt đầu phân tích demo'}
            </span>
          </button>
        ) : (
          <>
            {source === 'camera' && (
              <button
                type="button"
                onClick={onSwitchCamera}
                data-testid="switch-camera-btn"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-medium text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Đổi cam {facingMode === 'user' ? 'sau' : 'trước'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onStop}
              data-testid="stop-btn"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(220,38,38,0.25)] transition hover:bg-red-700 active:scale-[0.99]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Dừng</span>
            </button>
          </>
        )}

        {!isActive && hasSessionData && (
          <button
            type="button"
            onClick={onEndSession}
            data-testid="end-session-btn"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-slate-300 hover:bg-slate-50"
          >
            <FileText className="h-4 w-4" />
            <span>Kết thúc phiên</span>
          </button>
        )}
      </div>
    </div>
  );
}
