'use client';

import { Monitor, MoreHorizontal, PlayCircle } from 'lucide-react';
import type { DemoScenarioId, SystemStatus } from '@/types/classroom';
import { STATUS_LABELS } from '@/types/classroom';
import { BrandLogo } from './BrandLogo';
import { DemoMenu } from './DemoMenu';

interface HeaderBarProps {
  status: SystemStatus;
  demoMenuOpen: boolean;
  onToggleDemoMenu: () => void;
  onCloseDemoMenu: () => void;
  onSelectDemo: (scenario: DemoScenarioId) => void;
  onOpenMore: () => void;
  onOpenGlance: () => void;
  activeDemo: DemoScenarioId | null;
}

const STATUS_DOT_CLASSES: Record<SystemStatus, string> = {
  ready: 'bg-emerald-500',
  analyzing: 'bg-emerald-500 animate-pulse',
  stopped: 'bg-slate-400',
  error: 'bg-red-500',
};

const STATUS_PILL_CLASSES: Record<SystemStatus, string> = {
  ready: 'border-slate-200/80 bg-slate-50 text-slate-600',
  analyzing: 'border-emerald-200/90 bg-emerald-50/90 text-emerald-800',
  stopped: 'border-slate-200/80 bg-slate-100/80 text-slate-500',
  error: 'border-red-200/90 bg-red-50/90 text-red-700',
};

export function HeaderBar({
  status,
  demoMenuOpen,
  onToggleDemoMenu,
  onCloseDemoMenu,
  onSelectDemo,
  onOpenMore,
  onOpenGlance,
  activeDemo,
}: HeaderBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/75 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo className="h-9 w-9 shrink-0 rounded-[9px] shadow-[0_2px_6px_rgba(15,23,42,0.14)]" />
          <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
            <h1 className="truncate text-[14px] font-semibold tracking-[-0.015em] text-slate-900 sm:text-[15px]">
              Camera thông minh quản lý lớp học
            </h1>
            <span
              data-testid="system-status"
              className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${STATUS_PILL_CLASSES[status]}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_CLASSES[status]}`} />
              {STATUS_LABELS[status]}
            </span>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenGlance}
            data-testid="glance-mode-btn"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-slate-300 hover:bg-slate-50"
            title="Chế độ theo dõi từ xa cho giảng viên"
          >
            <Monitor className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Từ xa</span>
          </button>

          <button
            type="button"
            onClick={onToggleDemoMenu}
            data-testid="demo-button"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
              activeDemo
                ? 'border-[#334155] bg-[#334155] text-white shadow-xs'
                : 'border-slate-200/90 bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <PlayCircle className="h-3.5 w-3.5" />
            <span>Demo</span>
          </button>

          {demoMenuOpen && (
            <DemoMenu
              activeDemo={activeDemo}
              onSelect={(scenario) => {
                onSelectDemo(scenario);
                onCloseDemoMenu();
              }}
              onClose={onCloseDemoMenu}
            />
          )}

          <button
            type="button"
            onClick={onOpenMore}
            data-testid="more-button"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-slate-300 hover:bg-slate-50"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
            <span>Thêm</span>
          </button>
        </div>
      </div>
    </header>
  );
}
