/**
 * Thông tin trang chủ học sinh đưa sang trang kết quả (qua history.state) khi bấm "Xem bài ›",
 * để trang kết quả hiện ngay tên bài, lần nộp, điểm và bắt đầu tải ảnh trước khi đọc xong máy chủ.
 */
export interface ResultPreview {
  submissionId: string;
  assignmentId: string;
  title: string;
  attemptNumber: number;
  /** Có khi đã chấm; 0 là Chấm không điểm. */
  score?: number;
  imageIds: string[];
}

export function readResultPreview(submissionId: string): ResultPreview | null {
  const p = (history.state as { resultPreview?: ResultPreview } | null)?.resultPreview;
  return p && p.submissionId === submissionId ? p : null;
}
