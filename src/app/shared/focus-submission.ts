// Lần nộp vừa mở chấm của từng Bài tập: trang Chi tiết bài tập cuộn tới và khoanh viền xanh dòng đó
// khi giáo viên quay về (kể cả bằng nút Back của trình duyệt). Lưu theo phiên trình duyệt.

const key = (assignmentId: string) => `mathshine.focusSubmission.${assignmentId}`;

export function rememberFocusSubmission(assignmentId: string, submissionId: string): void {
  try {
    sessionStorage.setItem(key(assignmentId), submissionId);
  } catch {}
}

export function recallFocusSubmission(assignmentId: string): string | null {
  try {
    return sessionStorage.getItem(key(assignmentId));
  } catch {
    return null;
  }
}
