import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { checkAnalyzeRateLimit } from '@/lib/rateLimit';
import { addMetricPoint, getSessionById } from '@/lib/db';
import {
  buildClassroomPrompt,
  classifyGeminiError,
  extractTextFromGeminiPayload,
  parseGeminiResponse,
} from '@/lib/geminiParser';
import type { CameraMode, GeminiModelId } from '@/types/classroom';

export const runtime = 'nodejs';

const ALLOWED_MODELS: GeminiModelId[] = [
  'gemini-4-neon',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
];

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { error: 'Cần đăng nhập để sử dụng chế độ máy chủ.' },
      { status: 401 }
    );
  }

  let body: {
    imageBase64?: unknown;
    mode?: unknown;
    model?: unknown;
    stage?: unknown;
    sessionId?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu JSON gửi lên không hợp lệ.' }, { status: 400 });
  }

  const stage: 'quick' | 'deep' = body.stage === 'quick' ? 'quick' : 'deep';
  const rate = checkAnalyzeRateLimit(user.id, stage);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: rate.reason, retryAfterSec: rate.retryAfterSec },
      { status: 429 }
    );
  }

  const serverKey = process.env.GEMINI_API_KEY?.trim();
  if (!serverKey) {
    return NextResponse.json(
      {
        code: 'MISSING_SERVER_KEY',
        error: 'Máy chủ chưa cấu hình biến môi trường GEMINI_API_KEY.',
      },
      { status: 503 }
    );
  }

  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  if (!imageBase64 || imageBase64.length > 6_000_000) {
    return NextResponse.json({ error: 'Khung hình không hợp lệ hoặc quá lớn.' }, { status: 400 });
  }

  const mode: CameraMode = body.mode === 'wide' ? 'wide' : 'near';
  const model: GeminiModelId = ALLOWED_MODELS.includes(body.model as GeminiModelId)
    ? (body.model as GeminiModelId)
    : stage === 'quick'
      ? 'gemini-3.5-flash-lite'
      : 'gemini-4-neon';
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

  const controller = new AbortController();
  const timeoutMs = stage === 'quick' ? 12000 : 35000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(serverKey)}`;
    const upstreamRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: buildClassroomPrompt(mode, stage) },
              { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: stage === 'quick' ? 0.1 : 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!upstreamRes.ok) {
      let apiMsg = '';
      try {
        const errBody = await upstreamRes.json();
        apiMsg = errBody?.error?.message || '';
      } catch {
        // ignore
      }
      const classified = classifyGeminiError(upstreamRes.status, apiMsg || `HTTP ${upstreamRes.status}`);
      return NextResponse.json(
        { code: classified.code, error: classified.message },
        { status: upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502 }
      );
    }

    const payload = await upstreamRes.json();
    const rawText = extractTextFromGeminiPayload(payload);
    const result = parseGeminiResponse(rawText);

    // Save ONLY aggregate metrics from the verified deep/single pass (never the imageBase64 frame or quick draft!)
    if (sessionId && stage === 'deep') {
      const session = await getSessionById(sessionId);
      if (session && (session.user_id === user.id || user.role === 'admin')) {
        const ptId = `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await addMetricPoint({
          id: ptId,
          session_id: sessionId,
          timestamp: new Date().toISOString(),
          present_count: result.present_count,
          focus_percent: result.focus_percent,
          facing_board_percent: result.facing_board_percent,
          head_down_count: result.head_down_count,
          hand_raise_count: result.hand_raise_count,
          phone_count: result.phone_count,
          sleeping_count: result.sleeping_count,
          talking_count: result.talking_count,
          leaving_seat_count: result.leaving_seat_count,
          summary: result.summary,
          suggestion: result.suggestion,
        });
      }
    }

    return NextResponse.json({ result });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'timeout'
          : err.message
        : 'Lỗi kết nối Gemini từ máy chủ.';
    const classified = classifyGeminiError(null, msg);
    return NextResponse.json(
      { code: classified.code, error: classified.message },
      { status: classified.code === 'TIMEOUT' ? 504 : 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
