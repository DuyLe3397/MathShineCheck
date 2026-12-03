// Theo dõi các tab đang mở trang Chi tiết bài tập (/teacher/assignments/<bài>) trong cùng trình duyệt,
// để popup "Bài tập chờ chấm" ở trang Tổng quan khoanh viền xanh những bài đang có tab mở.
//
// Trang Tổng quan hỏi ("ping") vài giây một lần; mỗi tab Chi tiết bài tập trả lời ngay khi nhận tin nhắn
// (không dựa vào đồng hồ hẹn giờ của tab, vì tab nằm nền bị trình duyệt làm chậm hẹn giờ).
// Tab đóng hoặc rời trang thì báo "close"; không trả lời quá TTL thì coi như đã đóng.

type Msg =
  | { type: 'ping' }
  | { type: 'open'; tabId: string; assignmentId: string }
  | { type: 'close'; tabId: string };

const CHANNEL = 'mathshine-open-assignments';
const PING_MS = 3000;
const TTL_MS = 10000;

const newChannel = (): BroadcastChannel | null =>
  typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;

/** Gọi ở trang Chi tiết bài tập; trả về hàm dọn dẹp (gọi khi rời trang). */
export function announceOpenAssignment(assignmentId: string): () => void {
  const ch = newChannel();
  if (!ch) return () => {};
  const tabId = Math.random().toString(36).slice(2);
  const open = () => ch.postMessage({ type: 'open', tabId, assignmentId } satisfies Msg);
  ch.onmessage = (e: MessageEvent<Msg>) => {
    if (e.data?.type === 'ping') open();
  };
  const close = () => ch.postMessage({ type: 'close', tabId } satisfies Msg);
  window.addEventListener('pagehide', close);
  open();
  return () => {
    window.removeEventListener('pagehide', close);
    close();
    ch.close();
  };
}

/** Gọi ở trang Tổng quan; onChange nhận tập mã bài đang có tab mở. Trả về hàm dọn dẹp. */
export function watchOpenAssignments(onChange: (ids: Set<string>) => void): () => void {
  const ch = newChannel();
  if (!ch) return () => {};
  const tabs = new Map<string, { assignmentId: string; at: number }>();
  let last = '';
  const emit = () => {
    const now = Date.now();
    for (const [k, v] of tabs) if (now - v.at > TTL_MS) tabs.delete(k);
    const ids = new Set([...tabs.values()].map((v) => v.assignmentId));
    const key = [...ids].sort().join(',');
    if (key !== last) {
      last = key;
      onChange(ids);
    }
  };
  ch.onmessage = (e: MessageEvent<Msg>) => {
    const m = e.data;
    if (m?.type === 'open') tabs.set(m.tabId, { assignmentId: m.assignmentId, at: Date.now() });
    else if (m?.type === 'close') tabs.delete(m.tabId);
    else return;
    emit();
  };
  const ping = () => {
    ch.postMessage({ type: 'ping' } satisfies Msg);
    emit();
  };
  ping();
  const timer = setInterval(ping, PING_MS);
  return () => {
    clearInterval(timer);
    ch.close();
  };
}
