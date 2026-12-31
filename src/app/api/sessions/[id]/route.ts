import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import {
  getManualChecks,
  getMetricPoints,
  getSessionById,
  updateSession,
} from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const { id } = await context.params;
  const session = await getSessionById(id);

  if (!session) return NextResponse.json({ error: 'Không tìm thấy phiên.' }, { status: 404 });
  if (session.user_id !== user.id && user.role !== 'admin') {
    return NextResponse.json({ error: 'Không có quyền xem phiên này.' }, { status: 403 });
  }

  const points = await getMetricPoints(id);
  const manualChecks = await getManualChecks(id);

  return NextResponse.json({ session, points, manualChecks });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const { id } = await context.params;
  const session = await getSessionById(id);

  if (!session) return NextResponse.json({ error: 'Không tìm thấy phiên.' }, { status: 404 });
  if (session.user_id !== user.id && user.role !== 'admin') {
    return NextResponse.json({ error: 'Không có quyền cập nhật phiên này.' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const status = body?.status === 'ended' ? 'ended' : 'active';
  const endedAt = typeof body?.endedAt === 'string' ? body.endedAt : new Date().toISOString();

  await updateSession(id, { status, endedAt });
  return NextResponse.json({ ok: true, status, endedAt });
}
