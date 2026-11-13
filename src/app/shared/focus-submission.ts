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

// Bài tập vừa xem và Nhóm vừa chọn trên trang Bài tập: quay về (phím ←, nút Quay lại, Back, menu) thì
// tự chọn lại Lớp → Nhóm và khoanh viền xanh bài đó.
const ASSIGNMENT_KEY = 'mathshine.focusAssignment';
const GROUP_KEY = 'mathshine.focusGroup';

function save(k: string, v: string): void {
  try {
    sessionStorage.setItem(k, v);
  } catch {}
}
function load(k: string): string | null {
  try {
    return sessionStorage.getItem(k);
  } catch {
    return null;
  }
}

export const rememberFocusAssignment = (assignmentId: string, groupId?: string): void => {
  save(ASSIGNMENT_KEY, assignmentId);
  if (groupId) save(GROUP_KEY, groupId);
};
export const recallFocusAssignment = (): string | null => load(ASSIGNMENT_KEY);
export const rememberFocusGroup = (groupId: string): void => save(GROUP_KEY, groupId);
export const recallFocusGroup = (): string | null => load(GROUP_KEY);
