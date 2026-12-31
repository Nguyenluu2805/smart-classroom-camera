import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { createUser, findUserByUsername, listUsers } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Chỉ quản trị viên mới có quyền truy cập.' }, { status: 403 });
  }

  return NextResponse.json({ users: await listUsers() });
}

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Chỉ quản trị viên mới có quyền tạo tài khoản.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : username;
    const password = typeof body?.password === 'string' ? body.password : '';
    const role = body?.role === 'admin' ? 'admin' : 'lecturer';

    if (username.length < 3 || password.length < 6) {
      return NextResponse.json(
        { error: 'Tên đăng nhập tối thiểu 3 ký tự và mật khẩu tối thiểu 6 ký tự.' },
        { status: 400 }
      );
    }

    if (await findUserByUsername(username)) {
      return NextResponse.json({ error: 'Tên đăng nhập đã tồn tại.' }, { status: 409 });
    }

    const created = await createUser({ username, displayName, role, password });
    return NextResponse.json(
      {
        user: {
          id: created.id,
          username: created.username,
          displayName: created.display_name,
          role: created.role,
          createdAt: created.created_at,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Không thể tạo người dùng mới.' }, { status: 500 });
  }
}
