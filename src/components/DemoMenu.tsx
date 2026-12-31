'use client';

import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Hand,
  User,
  Users,
  X,
} from 'lucide-react';
import type { DemoScenarioId, DemoScenarioMeta } from '@/types/classroom';
import { DEMO_SCENARIOS } from '@/types/classroom';

interface DemoMenuProps {
  activeDemo: DemoScenarioId | null;
  onSelect: (scenario: DemoScenarioId) => void;
  onClose: () => void;
}

function ScenarioIcon({ tone }: { tone: DemoScenarioMeta['tone'] }) {
  if (tone === 'good') {
    return (
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
        <CheckCircle2 className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (tone === 'info') {
    return (
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
        <Hand className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (tone === 'warn') {
    return (
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
        <Clock3 className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
      <AlertTriangle className="h-3.5 w-3.5" />
    </span>
  );
}

const TEST_ID_MAP: Partial<Record<DemoScenarioId, string>> = {
  demo_lesson_flow: 'demo-lesson-flow-btn',
  demo_focused: 'demo-focused-btn',
  demo_violation: 'demo-violation-btn',
  demo_discussion: 'demo-discussion-btn',
  demo_tired: 'demo-tired-btn',
  demo_near_focused: 'demo-near-focused-btn',
  demo_near_distracted: 'demo-near-distracted-btn',
};

export function DemoMenu({ activeDemo, onSelect, onClose }: DemoMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const wideScenarios = DEMO_SCENARIOS.filter((s) => s.group === 'wide');
  const nearScenarios = DEMO_SCENARIOS.filter((s) => s.group === 'near');

  const renderItem = (s: DemoScenarioMeta) => (
    <button
      key={s.id}
      type="button"
      data-testid={TEST_ID_MAP[s.id] || s.id}
      onClick={() => onSelect(s.id)}
      className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
        activeDemo === s.id
          ? 'border-[#334155] bg-slate-50 shadow-xs'
          : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/70'
      }`}
    >
      <ScenarioIcon tone={s.tone} />
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-900">{s.title}</div>
        <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{s.subtitle}</div>
      </div>
    </button>
  );

  return (
    <div
      ref={ref}
      data-testid="demo-menu"
      className="absolute right-0 top-11 z-40 max-h-[82vh] w-[320px] overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.18)] backdrop-blur-md"
    >
      <div className="mb-2.5 flex items-center justify-between px-0.5">
        <span className="text-xs font-semibold tracking-[-0.01em] text-slate-900">
          Video demo mẫu ({DEMO_SCENARIOS.length} kịch bản)
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          aria-label="Đóng"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Users className="h-3 w-3" />
            <span>Camera toàn lớp</span>
          </div>
          <div className="space-y-1.5">{wideScenarios.map(renderItem)}</div>
        </div>

        <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
          <div className="flex items-center gap-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <User className="h-3 w-3" />
            <span>Cam chính diện (Webcam gần)</span>
          </div>
          <div className="space-y-1.5">{nearScenarios.map(renderItem)}</div>
        </div>
      </div>

      <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] leading-relaxed text-slate-500">
        Khung hình cố định không rung. Demo chạy cùng luồng phân tích AI như camera thật, không dùng số liệu dựng sẵn.
      </p>
    </div>
  );
}
