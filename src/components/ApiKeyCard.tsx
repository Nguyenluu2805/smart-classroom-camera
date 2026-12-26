'use client';

import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, AlertCircle } from 'lucide-react';
import type { GeminiModelId } from '@/types/classroom';
import { testGeminiApiKey } from '@/lib/geminiClient';

interface ApiKeyCardProps {
  model: GeminiModelId;
  onSaveKey: (key: string) => void;
}

export function ApiKeyCard({ model, onSaveKey }: ApiKeyCardProps) {
  const [inputKey, setInputKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleTest = async () => {
    setFeedback(null);
    setTesting(true);
    try {
      const result = await testGeminiApiKey(inputKey, model);
      setFeedback({ ok: result.ok, message: result.message });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    const trimmed = inputKey.trim();
    if (!trimmed) {
      setFeedback({ ok: false, message: 'Vui lòng nhập API key.' });
      return;
    }
    onSaveKey(trimmed);
  };

  return (
    <section
      data-testid="api-key-card"
      className="no-print studio-card rounded-2xl p-4 sm:px-5 sm:py-4"
    >
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-[#334155]">
              <KeyRound className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-slate-900">
              Bắt đầu nhanh trong 3 bước
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">1</span>
              Nhập API key
            </span>
            <span className="text-slate-300">→</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">2</span>
              Bật camera
            </span>
            <span className="text-slate-300">→</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">3</span>
              Xem chỉ số tự cập nhật
            </span>
            <span className="text-slate-400">· Key chỉ lưu trên trình duyệt của bạn</span>
          </div>
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
          <div className="relative flex-1 sm:w-72">
            <input
              type={showKey ? 'text' : 'password'}
              value={inputKey}
              onChange={(e) => {
                setInputKey(e.target.value);
                setFeedback(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
              placeholder="Dán API key..."
              data-testid="api-key-input"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-3.5 pr-9 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-[#334155] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#334155]/15"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
              aria-label={showKey ? 'Ẩn API key' : 'Hiện API key'}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || !inputKey.trim()}
              data-testid="api-key-test-btn"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Kiểm tra</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!inputKey.trim()}
              data-testid="api-key-save-btn"
              className="inline-flex items-center justify-center rounded-xl bg-[#334155] px-4 py-2 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)] transition hover:bg-[#1e293b] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Lưu key
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          data-testid="api-key-feedback"
          className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${
            feedback.ok
              ? 'border border-emerald-200/80 bg-emerald-50/80 text-emerald-800'
              : 'border border-red-200/80 bg-red-50/80 text-red-700'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}
    </section>
  );
}
