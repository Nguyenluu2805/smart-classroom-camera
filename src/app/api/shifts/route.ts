import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { getStorageEngine, listClasses, listShifts } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  const shifts = await listShifts();
  const classes = user
    ? await listClasses(user.role === 'admin' ? undefined : user.id)
    : [];
  return NextResponse.json({ shifts, classes, storage: getStorageEngine() });
}
