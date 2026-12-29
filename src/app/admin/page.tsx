'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, UserPlus, RefreshCw } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

interface AdminUserRow {
  id: number;
  username: string;
  display_name: string;
  role: 'admin' | 'lecturer';
  created_at: string;
}

interface AdminSessionRow {
  id: string;
  username: string;
  display_name: string;
  shift_code: string;
  shift_name?: string;
  session_date: string;
  class_name: string;
  subject_name: string;
  room_name: string;
  mode: string;
  source: string;
  started_at: string;
  ended_at: string | null;
  status: string;
  avg_focus_percent: number;
  max_present_count: number;
  total_violations: number;
  point_count: number;
  check_count: number;
}

export default function AdminPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [shiftFilter, setShiftFilter] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [newUsername, setNewUsername] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'lecturer' | 'admin'>('lecturer');
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, sRes] = await Promise.all([
        fetch('/api/admin/users'),
        fetch('/api/sessions'),
      ]);
      if (uRes.status === 401 || uRes.status === 403) {
        setError('Bạn cần đăng nhập bằng tài khoản Quản trị viên (admin) trong mục Thêm → Cài đặt.');
        setLoading(false);
        return;
      }
      const uData = await uRes.json();
      const sData = await sRes.json();
      setUsers(uData.users || []);
      setSessions(sData.sessions || []);
    } catch {
      setError('Không thể tải dữ liệu quản trị.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: newUsername,
        displayName: newDisplay || newUsername,
        password: newPassword,
        role: newRole,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFormMsg(data?.error || 'Không thể tạo tài khoản.');
      return;
    }
    setNewUsername('');
    setNewDisplay('');
    setNewPassword('');
    setFormMsg('Đã tạo tài khoản thành công.');
    await loadData();
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="h-8 w-8 shrink-0" />
            <h1 className="text-sm font-semibold sm:text-base">
              Quản trị hệ thống · Camera lớp học
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg bg-[#334155] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1e293b]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Màn hình chính
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {loading && <p className="text-xs text-slate-500">Đang tải dữ liệu...</p>}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        )}

        {!loading && !error && (
          <>
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <UserPlus className="h-4 w-4 text-[#334155]" />
                  Tạo tài khoản giảng viên / quản trị
                </h2>
                <form onSubmit={handleCreateUser} className="space-y-2.5">
                  <input
                    type="text"
                    placeholder="Tên đăng nhập (tối thiểu 3 ký tự)"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Tên hiển thị (ví dụ: TS. Nguyễn Văn A)"
                    value={newDisplay}
                    onChange={(e) => setNewDisplay(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as 'lecturer' | 'admin')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="lecturer">Giảng viên</option>
                    <option value="admin">Quản trị viên</option>
                  </select>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#334155] py-2 text-xs font-semibold text-white hover:bg-[#1e293b]"
                  >
                    Tạo tài khoản
                  </button>
                  {formMsg && <p className="text-xs text-slate-700">{formMsg}</p>}
                </form>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="mb-3 text-sm font-semibold text-slate-900">
                  Danh sách tài khoản ({users.length})
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1.5">Tài khoản</th>
                        <th className="py-1.5">Tên hiển thị</th>
                        <th className="py-1.5">Vai trò</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 font-medium">{u.username}</td>
                          <td className="py-2">{u.display_name}</td>
                          <td className="py-2">
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {u.role === 'admin' ? 'Quản trị' : 'Giảng viên'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Các buổi học theo ca đã lưu ({sessions.filter((s) => !shiftFilter || s.shift_code === shiftFilter).length})
                </h2>
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                >
                  <option value="">Tất cả ca học</option>
                  <option value="CA1">Ca 1 (07:00–09:30)</option>
                  <option value="CA2">Ca 2 (09:40–12:10)</option>
                  <option value="CA3">Ca 3 (13:00–15:30)</option>
                  <option value="CA4">Ca 4 (15:40–18:10)</option>
                  <option value="CA5">Ca 5 (18:15–20:45)</option>
                </select>
              </div>
              {sessions.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có buổi học nào được lưu trên máy chủ.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3">Ngày · Ca học</th>
                        <th className="py-2 pr-3">Lớp / Môn / Phòng</th>
                        <th className="py-2 pr-3">Giảng viên</th>
                        <th className="py-2 pr-3">Sĩ số max / TT TB</th>
                        <th className="py-2 pr-3">Vi phạm / Mẫu</th>
                        <th className="py-2">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions
                        .filter((s) => !shiftFilter || s.shift_code === shiftFilter)
                        .map((s) => (
                          <tr key={s.id} className="border-b border-slate-100 last:border-0">
                            <td className="py-2 pr-3 whitespace-nowrap">
                              <div className="font-semibold text-slate-800">{s.session_date}</div>
                              <div className="text-[11px] text-slate-500">
                                {s.shift_name || s.shift_code}
                              </div>
                            </td>
                            <td className="py-2 pr-3">
                              <div className="font-medium text-slate-800">
                                {s.class_name || 'Chưa đặt tên lớp'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {[s.subject_name, s.room_name].filter(Boolean).join(' · ') || '—'}
                              </div>
                            </td>
                            <td className="py-2 pr-3">{s.display_name}</td>
                            <td className="py-2 pr-3 tabular-nums">
                              {s.max_present_count} ng · {s.avg_focus_percent}%
                            </td>
                            <td className="py-2 pr-3 tabular-nums">
                              {s.total_violations} VP · {s.point_count} mẫu
                            </td>
                            <td className="py-2">
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {s.status === 'ended' ? 'Đã kết thúc' : 'Đang đo'}
                              </span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-[11px] text-slate-400">
                Cơ sở dữ liệu chỉ lưu ca học, lớp học, chỉ số tổng hợp và đối chiếu thủ công. Tuyệt đối không lưu video, ảnh sinh viên hay API key cá nhân.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
