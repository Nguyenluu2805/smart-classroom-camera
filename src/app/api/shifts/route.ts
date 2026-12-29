import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { listClasses, listShifts } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = getAuthUserFromRequest(req);
  const shifts = listShifts();
  const classes = user
    ? listClasses(user.role === 'admin' ? undefined : user.id)
    : [];
  return NextResponse.json({ shifts, classes });
}
