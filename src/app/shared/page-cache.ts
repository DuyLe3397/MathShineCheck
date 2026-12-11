// Dữ liệu lần tải trước của trang (học sinh và giáo viên), lưu trên máy (localStorage) để mở trang là hiện ngay, rồi mới
// cập nhật từ máy chủ. Mạng yếu (nhất là điện thoại, trình duyệt trong Zalo) vẫn có cái để xem.

const PREFIX = 'mathshine.cache.';
/** Không lưu bản quá lớn (localStorage chỉ vài MB). */
const MAX_CHARS = 400_000;

export function loadSnapshot<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveSnapshot(key: string, data: unknown): void {
  try {
    const raw = JSON.stringify(data);
    if (raw.length > MAX_CHARS) return;
    localStorage.setItem(PREFIX + key, raw);
    localStorage.setItem(SAVED_AT_PREFIX + key, String(Date.now()));
  } catch {}
}

const SAVED_AT_PREFIX = 'mathshine.cacheAt.';

/** Lúc đọc máy chủ của bản lưu (ms), null nếu chưa có hoặc bản lưu cũ không ghi giờ. */
export function snapshotSavedAt(key: string): number | null {
  try {
    const t = Number(localStorage.getItem(SAVED_AT_PREFIX + key));
    return t > 0 && localStorage.getItem(PREFIX + key) !== null ? t : null;
  } catch {
    return null;
  }
}

/**
 * Bản lưu đọc trong hôm nay (theo lịch máy): trang giáo viên dùng luôn, không đọc máy chủ cho tới khi
 * bấm Làm mới (ADR 0012).
 */
export function isSavedToday(key: string, now = new Date()): boolean {
  const t = snapshotSavedAt(key);
  return t !== null && new Date(t).toDateString() === now.toDateString();
}

/** Sửa bản lưu sẵn có mà không đổi giờ đọc (vd. chấm xong một bài thì sửa dòng đó). Chưa có bản lưu thì thôi. */
export function patchSnapshot<T>(key: string, patch: (data: T) => T): void {
  const data = loadSnapshot<T>(key);
  if (data === null) return;
  try {
    const raw = JSON.stringify(patch(data));
    if (raw.length <= MAX_CHARS) localStorage.setItem(PREFIX + key, raw);
  } catch {}
}

/** Bỏ bản lưu (vd. vừa thêm/xoá lớp, nhóm: lần sau phải đọc lại). */
export function dropSnapshot(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
    localStorage.removeItem(SAVED_AT_PREFIX + key);
  } catch {}
}

/** Học sinh không kèm ảnh đại diện: trang giáo viên không hiện ảnh này, mà ảnh nặng làm bản lưu vượt cỡ. */
export function withoutAvatars<T extends { avatarUrl?: string }>(students: T[]): T[] {
  return students.map(({ avatarUrl, ...rest }) => rest as T);
}

/** Thời gian chờ máy chủ tối đa trước khi báo lỗi tải (vẫn có nút Thử lại). */
export const LOAD_TIMEOUT_MS = 15000;

export class LoadTimeoutError extends Error {
  constructor() {
    super('timeout');
  }
}

/**
 * Giờ (theo đồng hồ máy) Firestore cấp lại lượt đọc miễn phí trong ngày: 0h giờ Thái Bình Dương,
 * tức 15h giờ Việt Nam (14h khi Mỹ theo giờ mùa hè). Trả dạng "15h" hoặc "14h30".
 */
export function quotaResetLabel(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const elapsedMs = ((part('hour') % 24) * 3600 + part('minute') * 60 + part('second')) * 1000;
  const reset = new Date(Math.round((now.getTime() + 86_400_000 - elapsedMs) / 60_000) * 60_000);
  const mm = reset.getMinutes();
  return `${reset.getHours()}h${mm ? String(mm).padStart(2, '0') : ''}`;
}

/**
 * Lỗi tải là Hết lượt đọc (CONTEXT.md): Firestore trả mã resource-exhausted. Chỉ tin mã lỗi, không gửi truy vấn thử:
 * khi hết lượt, truy vấn đếm/tổng hợp bị chặn nhưng getDoc/getDocs của SDK vẫn đọc được (đo 2026-12-10).
 */
export function isQuotaError(err: unknown): boolean {
  return (err as { code?: string } | null | undefined)?.code === 'resource-exhausted';
}

/** Thông báo Hết lượt đọc (CONTEXT.md) thay cho "Mạng yếu": giáo viên nói rõ nguyên nhân, học sinh nói nhẹ. */
export const quotaMessage = {
  teacher: () => `Hôm nay hệ thống đã dùng hết lượt đọc dữ liệu miễn phí, sẽ có lại lúc ${quotaResetLabel()}.`,
  student: () => `Hệ thống đang tạm nghỉ, dữ liệu sẽ cập nhật lại lúc ${quotaResetLabel()}.`,
};

/** Chờ promise tối đa ms; quá giờ thì ném LoadTimeoutError (promise gốc vẫn chạy tiếp, bỏ qua kết quả). */
export function withTimeout<T>(promise: Promise<T>, ms = LOAD_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new LoadTimeoutError()), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}
