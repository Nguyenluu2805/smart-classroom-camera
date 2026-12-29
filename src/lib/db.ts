import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ShiftCode } from '@/types/classroom';
import { CLASS_SHIFTS, getDefaultShiftForNow, getTodayDateISO } from '@/types/classroom';

export type DbUserRole = 'admin' | 'lecturer';

export interface DbUser {
  id: number;
  username: string;
  display_name: string;
  role: DbUserRole;
  password_hash: string;
  created_at: string;
}

export interface DbClassShift {
  code: ShiftCode;
  name: string;
  start_time: string;
  end_time: string;
  sort_order: number;
}

export interface DbClassRoom {
  id: string;
  class_code: string;
  class_name: string;
  subject_name: string;
  room_name: string;
  lecturer_id: number;
  created_at: string;
}

export interface DbSession {
  id: string;
  class_id: string | null;
  user_id: number;
  shift_code: ShiftCode;
  session_date: string; // YYYY-MM-DD
  class_name: string;
  subject_name: string;
  room_name: string;
  mode: 'near' | 'wide';
  source: string;
  started_at: string;
  ended_at: string | null;
  status: 'active' | 'ended';
  avg_focus_percent: number;
  avg_facing_board_percent: number;
  max_present_count: number;
  total_violations: number;
  sample_count: number;
}

export interface DbMetricPoint {
  id: string;
  session_id: string;
  timestamp: string;
  present_count: number;
  focus_percent: number;
  facing_board_percent: number;
  head_down_count: number;
  hand_raise_count: number;
  phone_count: number;
  sleeping_count: number;
  talking_count: number;
  leaving_seat_count: number;
  summary: string;
  suggestion: string;
}

export interface DbManualCheck {
  id: string;
  session_id: string;
  timestamp: string;
  manual_json: string;
  ai_json: string;
  abs_error_present: number;
  abs_error_focus: number;
  abs_error_violations: number;
  note: string;
}

interface StoreData {
  nextUserId: number;
  users: DbUser[];
  class_shifts: DbClassShift[];
  classes: DbClassRoom[];
  sessions: DbSession[];
  metric_points: DbMetricPoint[];
  manual_checks: DbManualCheck[];
}

// Privacy-by-design store: ONLY accounts, shifts, classes, sessions, aggregate metrics, and manual checks.
// Never stores videos, face images, audio, or user Gemini API keys.
const DATA_DIR =
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? path.join(os.tmpdir(), 'smart-classroom-data')
    : path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'classroom-store.json');

let memoryStore: StoreData | null = null;

function defaultShifts(): DbClassShift[] {
  return CLASS_SHIFTS.map((s) => ({
    code: s.code,
    name: s.name,
    start_time: s.startTime,
    end_time: s.endTime,
    sort_order: s.sortOrder,
  }));
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function createSeedStore(): StoreData {
  const now = new Date().toISOString();
  const adminUser = process.env.ADMIN_USERNAME || 'admin';
  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
  const lecturerUser = process.env.LECTURER_USERNAME || 'giangvien';
  const lecturerPass = process.env.LECTURER_PASSWORD || 'giangvien123';

  return {
    nextUserId: 3,
    users: [
      {
        id: 1,
        username: adminUser,
        display_name: 'Quản trị hệ thống',
        role: 'admin',
        password_hash: hashPassword(adminPass),
        created_at: now,
      },
      {
        id: 2,
        username: lecturerUser,
        display_name: 'Giảng viên',
        role: 'lecturer',
        password_hash: hashPassword(lecturerPass),
        created_at: now,
      },
    ],
    class_shifts: defaultShifts(),
    classes: [],
    sessions: [],
    metric_points: [],
    manual_checks: [],
  };
}

function persistStore(store: StoreData) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Fallback to in-memory store on strictly read-only environments
  }
}

function normalizeSession(raw: Partial<DbSession>): DbSession {
  const startedAt = raw.started_at || new Date().toISOString();
  return {
    id: raw.id || `sess_${Date.now()}`,
    class_id: raw.class_id ?? null,
    user_id: Number(raw.user_id) || 0,
    shift_code: (raw.shift_code as ShiftCode) || getDefaultShiftForNow(new Date(startedAt)),
    session_date: raw.session_date || startedAt.slice(0, 10) || getTodayDateISO(),
    class_name: raw.class_name || '',
    subject_name: raw.subject_name || '',
    room_name: raw.room_name || '',
    mode: raw.mode === 'wide' ? 'wide' : 'near',
    source: raw.source || 'camera',
    started_at: startedAt,
    ended_at: raw.ended_at ?? null,
    status: raw.status === 'ended' ? 'ended' : 'active',
    avg_focus_percent: Number(raw.avg_focus_percent) || 0,
    avg_facing_board_percent: Number(raw.avg_facing_board_percent) || 0,
    max_present_count: Number(raw.max_present_count) || 0,
    total_violations: Number(raw.total_violations) || 0,
    sample_count: Number(raw.sample_count) || 0,
  };
}

function recalcSessionRollups(store: StoreData, sessionId: string) {
  const session = store.sessions.find((s) => s.id === sessionId);
  if (!session) return;
  const pts = store.metric_points.filter((m) => m.session_id === sessionId);
  session.sample_count = pts.length;
  if (pts.length === 0) {
    session.avg_focus_percent = 0;
    session.avg_facing_board_percent = 0;
    session.max_present_count = 0;
    session.total_violations = 0;
    return;
  }
  session.avg_focus_percent = Math.round(
    pts.reduce((a, p) => a + p.focus_percent, 0) / pts.length
  );
  session.avg_facing_board_percent = Math.round(
    pts.reduce((a, p) => a + p.facing_board_percent, 0) / pts.length
  );
  session.max_present_count = Math.max(...pts.map((p) => p.present_count));
  session.total_violations = pts.reduce(
    (a, p) => a + p.phone_count + p.sleeping_count + p.talking_count + p.leaving_seat_count,
    0
  );
}

function loadStore(): StoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
        const store: StoreData = {
          nextUserId: Number(parsed.nextUserId) || parsed.users.length + 1,
          users: parsed.users,
          class_shifts:
            Array.isArray(parsed.class_shifts) && parsed.class_shifts.length > 0
              ? parsed.class_shifts
              : defaultShifts(),
          classes: Array.isArray(parsed.classes) ? parsed.classes : [],
          sessions: Array.isArray(parsed.sessions)
            ? parsed.sessions.map((s) => normalizeSession(s))
            : [],
          metric_points: Array.isArray(parsed.metric_points) ? parsed.metric_points : [],
          manual_checks: Array.isArray(parsed.manual_checks) ? parsed.manual_checks : [],
        };
        memoryStore = store;
        return store;
      }
    }
  } catch {
    // Fall through to seed
  }
  const seeded = createSeedStore();
  memoryStore = seeded;
  persistStore(seeded);
  return seeded;
}

export function listShifts(): DbClassShift[] {
  const store = loadStore();
  return [...store.class_shifts].sort((a, b) => a.sort_order - b.sort_order);
}

export function listClasses(lecturerId?: number): DbClassRoom[] {
  const store = loadStore();
  const list =
    typeof lecturerId === 'number'
      ? store.classes.filter((c) => c.lecturer_id === lecturerId)
      : store.classes;
  return [...list].sort((a, b) => a.class_name.localeCompare(b.class_name));
}

export function findUserById(id: number): Omit<DbUser, 'password_hash'> | null {
  const store = loadStore();
  const user = store.users.find((u) => u.id === id);
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    role: user.role,
    created_at: user.created_at,
  };
}

export function findUserByUsername(username: string): DbUser | null {
  const store = loadStore();
  return store.users.find((u) => u.username === username) ?? null;
}

export function listUsers(): Array<Omit<DbUser, 'password_hash'>> {
  const store = loadStore();
  return [...store.users]
    .sort((a, b) => a.id - b.id)
    .map(({ password_hash: _pw, ...rest }) => rest);
}

export function createUser(input: {
  username: string;
  displayName: string;
  role: DbUserRole;
  password: string;
}): Omit<DbUser, 'password_hash'> {
  const store = loadStore();
  const user: DbUser = {
    id: store.nextUserId++,
    username: input.username,
    display_name: input.displayName,
    role: input.role,
    password_hash: hashPassword(input.password),
    created_at: new Date().toISOString(),
  };
  store.users.push(user);
  persistStore(store);
  const { password_hash: _pw, ...safe } = user;
  return safe;
}

function ensureClassRecord(
  store: StoreData,
  lecturerId: number,
  className: string,
  subjectName: string,
  roomName: string
): string | null {
  const cleanName = className.trim();
  if (!cleanName) return null;
  const code = cleanName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const existing = store.classes.find(
    (c) => c.class_code === (code || cleanName.toUpperCase())
  );
  if (existing) {
    if (subjectName.trim()) existing.subject_name = subjectName.trim();
    if (roomName.trim()) existing.room_name = roomName.trim();
    return existing.id;
  }
  const id = `cls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  store.classes.push({
    id,
    class_code: code || `LOP-${store.classes.length + 1}`,
    class_name: cleanName,
    subject_name: subjectName.trim(),
    room_name: roomName.trim(),
    lecturer_id: lecturerId,
    created_at: new Date().toISOString(),
  });
  return id;
}

export function createSession(input: {
  id: string;
  userId: number;
  mode: 'near' | 'wide';
  source: string;
  startedAt: string;
  shiftCode?: ShiftCode;
  sessionDate?: string;
  className?: string;
  subjectName?: string;
  roomName?: string;
}): DbSession {
  const store = loadStore();
  const validShift = store.class_shifts.some((s) => s.code === input.shiftCode)
    ? (input.shiftCode as ShiftCode)
    : getDefaultShiftForNow(new Date(input.startedAt));
  const sessionDate =
    input.sessionDate && /^\d{4}-\d{2}-\d{2}$/.test(input.sessionDate)
      ? input.sessionDate
      : getTodayDateISO();
  const className = (input.className || '').trim().slice(0, 120);
  const subjectName = (input.subjectName || '').trim().slice(0, 160);
  const roomName = (input.roomName || '').trim().slice(0, 64);

  const classId = ensureClassRecord(store, input.userId, className, subjectName, roomName);

  const session: DbSession = {
    id: input.id,
    class_id: classId,
    user_id: input.userId,
    shift_code: validShift,
    session_date: sessionDate,
    class_name: className,
    subject_name: subjectName,
    room_name: roomName,
    mode: input.mode,
    source: input.source,
    started_at: input.startedAt,
    ended_at: null,
    status: 'active',
    avg_focus_percent: 0,
    avg_facing_board_percent: 0,
    max_present_count: 0,
    total_violations: 0,
    sample_count: 0,
  };
  store.sessions.push(session);
  persistStore(store);
  return session;
}

export function getSessionById(id: string): DbSession | null {
  const store = loadStore();
  return store.sessions.find((s) => s.id === id) ?? null;
}

export function listSessionsForUser(
  user: { id: number; role: DbUserRole },
  filter?: { date?: string; shift?: string }
) {
  const store = loadStore();
  const userMap = new Map(store.users.map((u) => [u.id, u]));
  const shiftMap = new Map(store.class_shifts.map((s) => [s.code, s]));

  let filtered =
    user.role === 'admin'
      ? store.sessions
      : store.sessions.filter((s) => s.user_id === user.id);

  if (filter?.date && /^\d{4}-\d{2}-\d{2}$/.test(filter.date)) {
    filtered = filtered.filter((s) => s.session_date === filter.date);
  }
  if (filter?.shift && ['CA1', 'CA2', 'CA3', 'CA4', 'CA5'].includes(filter.shift)) {
    filtered = filtered.filter((s) => s.shift_code === filter.shift);
  }

  return [...filtered]
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
    .slice(0, 100)
    .map((s) => {
      const owner = userMap.get(s.user_id);
      const shift = shiftMap.get(s.shift_code);
      return {
        ...s,
        username: owner?.username ?? '',
        display_name: owner?.display_name ?? '',
        shift_name: shift ? `${shift.name} (${shift.start_time}–${shift.end_time})` : s.shift_code,
        point_count: store.metric_points.filter((m) => m.session_id === s.id).length,
        check_count: store.manual_checks.filter((c) => c.session_id === s.id).length,
      };
    });
}

export function updateSession(
  id: string,
  patch: {
    status: 'active' | 'ended';
    endedAt: string;
    shiftCode?: ShiftCode;
    sessionDate?: string;
    className?: string;
    subjectName?: string;
    roomName?: string;
  }
): boolean {
  const store = loadStore();
  const session = store.sessions.find((s) => s.id === id);
  if (!session) return false;
  session.status = patch.status;
  session.ended_at = patch.endedAt;
  if (patch.shiftCode) session.shift_code = patch.shiftCode;
  if (patch.sessionDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.sessionDate)) {
    session.session_date = patch.sessionDate;
  }
  if (typeof patch.className === 'string') session.class_name = patch.className.trim().slice(0, 120);
  if (typeof patch.subjectName === 'string') session.subject_name = patch.subjectName.trim().slice(0, 160);
  if (typeof patch.roomName === 'string') session.room_name = patch.roomName.trim().slice(0, 64);
  recalcSessionRollups(store, id);
  persistStore(store);
  return true;
}

export function addMetricPoint(point: DbMetricPoint) {
  const store = loadStore();
  store.metric_points.push(point);
  recalcSessionRollups(store, point.session_id);
  persistStore(store);
}

export function getMetricPoints(sessionId: string): DbMetricPoint[] {
  const store = loadStore();
  return store.metric_points
    .filter((m) => m.session_id === sessionId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export function addManualCheck(check: DbManualCheck) {
  const store = loadStore();
  store.manual_checks.push(check);
  persistStore(store);
}

export function getManualChecks(sessionId: string): DbManualCheck[] {
  const store = loadStore();
  return store.manual_checks
    .filter((c) => c.session_id === sessionId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}
