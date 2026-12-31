import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { createSession, listSessionsForUser } from '@/lib/db';
import type { ShiftCode } from '@/types/classroom';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const date = req.nextUrl.searchParams.get('date') || undefined;
  const shift = req.nextUrl.searchParams.get('shift') || undefined;

  const rows = await listSessionsForUser(user, { date, shift });
  return NextResponse.json({ sessions: rows });
}

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  try {
    const body = await req.json();
    const mode = body?.mode === 'wide' ? 'wide' : 'near';
    const source = typeof body?.source === 'string' ? body.source.slice(0, 32) : 'camera';
    const shiftCode =
      typeof body?.shiftCode === 'string' && ['CA1', 'CA2', 'CA3', 'CA4', 'CA5'].includes(body.shiftCode)
        ? (body.shiftCode as ShiftCode)
        : undefined;
    const sessionDate = typeof body?.sessionDate === 'string' ? body.sessionDate : undefined;
    const className = typeof body?.className === 'string' ? body.className : '';
    const subjectName = typeof body?.subjectName === 'string' ? body.subjectName : '';
    const roomName = typeof body?.roomName === 'string' ? body.roomName : '';

    const id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const startedAt = new Date().toISOString();

    const created = await createSession({
      id,
      userId: user.id,
      mode,
      source,
      startedAt,
      shiftCode,
      sessionDate,
      className,
      subjectName,
      roomName,
    });

    return NextResponse.json(
      {
        session: {
          id: created.id,
          userId: created.user_id,
          mode: created.mode,
          source: created.source,
          shiftCode: created.shift_code,
          sessionDate: created.session_date,
          className: created.class_name,
          subjectName: created.subject_name,
          roomName: created.room_name,
          startedAt: created.started_at,
          status: created.status,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Không thể tạo phiên học.' }, { status: 500 });
  }
}
