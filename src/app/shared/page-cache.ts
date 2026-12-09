// Dữ liệu lần tải trước của trang học sinh, lưu trên máy (localStorage) để mở trang là hiện ngay, rồi mới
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
    if (raw.length <= MAX_CHARS) localStorage.setItem(PREFIX + key, raw);
  } catch {}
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
