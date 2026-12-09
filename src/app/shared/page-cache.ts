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

/** Thời gian chờ máy chủ tối đa trước khi báo "Mạng yếu" (vẫn có nút Thử lại). */
export const LOAD_TIMEOUT_MS = 15000;

export class LoadTimeoutError extends Error {
  constructor() {
    super('timeout');
  }
}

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
