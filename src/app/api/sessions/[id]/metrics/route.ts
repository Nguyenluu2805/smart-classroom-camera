import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { addMetricPoint, getSessionById } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const { id } = await context.params;
  const session = await getSessionById(id);

  if (!session) return NextResponse.json({ error: 'Không tìm thấy phiên.' }, { status: 404 });
  if (session.user_id !== user.id && user.role !== 'admin') {
    return NextResponse.json({ error: 'Không có quyền ghi dữ liệu phiên này.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const ptId = typeof body?.id === 'string' ? body.id : `pt_${Date.now()}`;
    const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);

    await addMetricPoint({
      id: ptId,
      session_id: id,
      timestamp: typeof body?.timestamp === 'string' ? body.timestamp : new Date().toISOString(),
      present_count: num(body?.present_count),
      focus_percent: Math.min(100, num(body?.focus_percent)),
      facing_board_percent: Math.min(100, num(body?.facing_board_percent)),
      head_down_count: num(body?.head_down_count),
      hand_raise_count: num(body?.hand_raise_count),
      phone_count: num(body?.phone_count),
      sleeping_count: num(body?.sleeping_count),
      talking_count: num(body?.talking_count),
      leaving_seat_count: num(body?.leaving_seat_count),
      summary: typeof body?.summary === 'string' ? body.summary.slice(0, 250) : '',
      suggestion: typeof body?.suggestion === 'string' ? body.suggestion.slice(0, 250) : '',
    });
    return NextResponse.json({ ok: true, id: ptId }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Không thể lưu chỉ số.' }, { status: 400 });
  }
}
