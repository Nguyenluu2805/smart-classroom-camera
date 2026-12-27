import type {
  AnalysisResult,
  AnalysisStage,
  CameraMode,
  ClassifiedError,
  GeminiModelId,
} from '@/types/classroom';
import {
  buildClassroomPrompt,
  classifyGeminiError,
  extractTextFromGeminiPayload,
  parseGeminiResponse,
} from './geminiParser';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const QUICK_TIMEOUT_MS = 12000;
const DEEP_TIMEOUT_MS = 35000;

export class AnalysisRequestError extends Error {
  public readonly classified: ClassifiedError;

  constructor(classified: ClassifiedError) {
    super(classified.message);
    this.name = 'AnalysisRequestError';
    this.classified = classified;
  }
}

export async function testGeminiApiKey(
  apiKey: string,
  model: GeminiModelId
): Promise<{ ok: boolean; message: string; error?: ClassifiedError }> {
  const cleanedKey = apiKey.trim();
  if (!cleanedKey) {
    return {
      ok: false,
      message: 'Vui lòng nhập API key trước khi kiểm tra.',
      error: {
        code: 'INVALID_KEY',
        message: 'Chưa nhập API key.',
        shouldPause: true,
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}?key=${encodeURIComponent(cleanedKey)}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!res.ok) {
      let apiMsg = '';
      try {
        const body = await res.json();
        apiMsg = body?.error?.message || '';
      } catch {
        // ignore JSON parse failure
      }
      const classified = classifyGeminiError(res.status, apiMsg || `HTTP ${res.status}`);
      return { ok: false, message: classified.message, error: classified };
    }

    return {
      ok: true,
      message: 'Kết nối máy chủ AI thành công.',
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Quá thời gian kiểm tra kết nối (12 giây).'
          : err.message
        : 'Lỗi mạng không xác định.';
    const classified = classifyGeminiError(null, msg);
    return { ok: false, message: classified.message, error: classified };
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeFrameDirect(
  base64Jpeg: string,
  mode: CameraMode,
  apiKey: string,
  model: GeminiModelId,
  externalSignal?: AbortSignal,
  stage: AnalysisStage = 'deep'
): Promise<AnalysisResult> {
  const cleanedKey = apiKey.trim();
  if (!cleanedKey) {
    throw new AnalysisRequestError({
      code: 'INVALID_KEY',
      message: 'Chưa có API key. Vui lòng nhập key để bắt đầu phân tích.',
      shouldPause: true,
    });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = stage === 'quick' ? QUICK_TIMEOUT_MS : DEEP_TIMEOUT_MS;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cleanedKey)}`;
    const body = {
      contents: [
        {
          parts: [
            { text: buildClassroomPrompt(mode, stage) },
            {
              inline_data: {
                mime_type: 'image/jpeg',
                data: base64Jpeg,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: stage === 'quick' ? 0.1 : 0.2,
        responseMimeType: 'application/json',
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      let apiMsg = '';
      try {
        const errJson = await res.json();
        apiMsg = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      throw new AnalysisRequestError(classifyGeminiError(res.status, apiMsg || `HTTP ${res.status}`));
    }

    const payload = await res.json();
    const rawText = extractTextFromGeminiPayload(payload);
    return parseGeminiResponse(rawText);
  } catch (err) {
    if (err instanceof AnalysisRequestError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      if (timedOut) {
        throw new AnalysisRequestError(classifyGeminiError(null, 'timeout'));
      }
      throw err; // User manually stopped
    }
    const msg = err instanceof Error ? err.message : 'Lỗi không xác định.';
    throw new AnalysisRequestError(classifyGeminiError(null, msg));
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function analyzeFrameViaServer(
  base64Jpeg: string,
  mode: CameraMode,
  model: GeminiModelId,
  sessionId?: string | null,
  externalSignal?: AbortSignal,
  stage: AnalysisStage = 'deep'
): Promise<AnalysisResult> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = stage === 'quick' ? QUICK_TIMEOUT_MS + 3000 : DEEP_TIMEOUT_MS + 3000;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: base64Jpeg,
        mode,
        model,
        stage,
        sessionId: sessionId || undefined,
      }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401) {
        throw new AnalysisRequestError({
          code: 'AUTH_REQUIRED',
          message: 'Bạn cần đăng nhập tài khoản giảng viên/quản trị trong mục Thêm để dùng chế độ Máy chủ.',
          shouldPause: true,
        });
      }
      if (res.status === 429) {
        throw new AnalysisRequestError({
          code: 'RATE_LIMITED',
          message: data?.error || 'Bạn đang gửi yêu cầu quá nhanh. Hệ thống tạm chờ.',
          shouldPause: false,
        });
      }
      if (data?.code === 'MISSING_SERVER_KEY') {
        throw new AnalysisRequestError({
          code: 'MISSING_SERVER_KEY',
          message: 'Máy chủ chưa cấu hình API key. Hãy liên hệ quản trị viên.',
          shouldPause: true,
        });
      }
      const classified = classifyGeminiError(res.status, data?.error || `HTTP ${res.status}`);
      throw new AnalysisRequestError(classified);
    }

    if (!data?.result) {
      throw new AnalysisRequestError({
        code: 'PARSE_ERROR',
        message: 'Phản hồi từ máy chủ không có kết quả phân tích.',
        shouldPause: false,
      });
    }

    return data.result as AnalysisResult;
  } catch (err) {
    if (err instanceof AnalysisRequestError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      if (timedOut) {
        throw new AnalysisRequestError(classifyGeminiError(null, 'timeout'));
      }
      throw err;
    }
    const msg = err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.';
    throw new AnalysisRequestError(classifyGeminiError(null, msg));
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
