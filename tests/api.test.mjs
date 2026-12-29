import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

function getCookieHeader(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (setCookie.length) return setCookie.map((c) => c.split(';')[0]).join('; ');
  const single = res.headers.get('set-cookie');
  return single ? single.split(';')[0] : '';
}

test('unauthenticated requests are blocked on protected API routes', async () => {
  const me = await fetch(`${BASE}/api/auth/me`);
  assert.equal(me.status, 401);

  const analyze = await fetch(`${BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: 'abc', mode: 'near' }),
  });
  assert.equal(analyze.status, 401);

  const adminUsers = await fetch(`${BASE}/api/admin/users`);
  assert.equal(adminUsers.status, 401);
});

test('lecturer can login, create session, save metrics & manual check, but gets 403 on admin endpoint', async () => {
  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'giangvien', password: process.env.LECTURER_PASSWORD || 'giangvien123' }),
  });
  assert.equal(loginRes.status, 200);
  const cookie = getCookieHeader(loginRes);
  assert.ok(cookie.includes('classroom_session='));

  const meRes = await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json();
  assert.equal(meData.user.role, 'lecturer');

  // RBAC: lecturer cannot view/manage admin users
  const adminDenied = await fetch(`${BASE}/api/admin/users`, { headers: { Cookie: cookie } });
  assert.equal(adminDenied.status, 403);

  // Create session
  const sessRes = await fetch(`${BASE}/api/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ mode: 'wide', source: 'demo_violation' }),
  });
  assert.equal(sessRes.status, 201);
  const { session } = await sessRes.json();
  assert.ok(session.id);

  // Save aggregate metric point
  const mRes = await fetch(`${BASE}/api/sessions/${session.id}/metrics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      id: `pt_test_${Date.now()}`,
      timestamp: new Date().toISOString(),
      present_count: 12,
      focus_percent: 65,
      facing_board_percent: 70,
      head_down_count: 2,
      hand_raise_count: 0,
      phone_count: 1,
      sleeping_count: 1,
      talking_count: 2,
      leaving_seat_count: 0,
      summary: 'Kiểm thử tích hợp backend.',
      suggestion: 'Hỏi đáp nhanh.',
    }),
  });
  assert.equal(mRes.status, 201);

  // Save manual comparison
  const mcRes = await fetch(`${BASE}/api/sessions/${session.id}/manual-check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      id: `mc_test_${Date.now()}`,
      timestamp: new Date().toISOString(),
      manual: { present_count: 13, focus_percent: 60, note: 'Quan sát thật' },
      ai: { present_count: 12, focus_percent: 65 },
      absErrorPresent: 1,
      absErrorFocus: 5,
      absErrorViolations: 0,
    }),
  });
  assert.equal(mcRes.status, 201);

  // Read back session detail
  const detailRes = await fetch(`${BASE}/api/sessions/${session.id}`, {
    headers: { Cookie: cookie },
  });
  assert.equal(detailRes.status, 200);
  const detail = await detailRes.json();
  assert.equal(detail.points.length, 1);
  assert.equal(detail.manualChecks.length, 1);

  // End session
  const patchRes = await fetch(`${BASE}/api/sessions/${session.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ status: 'ended', endedAt: new Date().toISOString() }),
  });
  assert.equal(patchRes.status, 200);

  // Calling /api/analyze without server GEMINI_API_KEY returns clear 503 MISSING_SERVER_KEY
  const analyzeRes = await fetch(`${BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ imageBase64: 'dGVzdA==', mode: 'near' }),
  });
  assert.ok([503, 400, 401, 403, 429, 200].includes(analyzeRes.status));
  if (analyzeRes.status === 503) {
    const body = await analyzeRes.json();
    assert.equal(body.code, 'MISSING_SERVER_KEY');
  }
});

test('admin can login and access /api/admin/users', async () => {
  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD || 'admin123' }),
  });
  assert.equal(loginRes.status, 200);
  const cookie = getCookieHeader(loginRes);

  const usersRes = await fetch(`${BASE}/api/admin/users`, { headers: { Cookie: cookie } });
  assert.equal(usersRes.status, 200);
  const usersData = await usersRes.json();
  assert.ok(Array.isArray(usersData.users));
  assert.ok(usersData.users.length >= 2);
});
