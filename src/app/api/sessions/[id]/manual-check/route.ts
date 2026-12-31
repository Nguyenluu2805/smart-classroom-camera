import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { addManualCheck, getSessionById } from '@/lib/db';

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
    return NextResponse.json({ error: 'Không có quyền ghi đối chiếu phiên này.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const mcId = typeof body?.id === 'string' ? body.id : `mc_${Date.now()}`;
    const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);

    await addManualCheck({
      id: mcId,
      session_id: id,
      timestamp: typeof body?.timestamp === 'string' ? body.timestamp : new Date().toISOString(),
      manual_json: JSON.stringify(body?.manual ?? {}),
      ai_json: JSON.stringify(body?.ai ?? {}),
      abs_error_present: num(body?.absErrorPresent),
      abs_error_focus: num(body?.absErrorFocus),
      abs_error_violations: num(body?.absErrorViolations),
      note: typeof body?.manual?.note === 'string' ? body.manual.note.slice(0, 300) : '',
    });
    return NextResponse.json({ ok: true, id: mcId }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Không thể lưu đối chiếu thủ công.' }, { status: 400 });
  }
}
