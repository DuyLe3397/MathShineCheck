// Sửa bản lưu trên máy của các trang giáo viên sau khi giáo viên tự thay đổi dữ liệu, để quay về trang đó
// thấy đúng ngay mà không phải đọc lại máy chủ (ADR 0012).
import { Assignment, Grade, Student, Submission } from '../models';
import { patchSnapshot } from './page-cache';

/** Bản lưu của Chi tiết bài tập. */
export interface AssignmentDetailSnap {
  assignment: Assignment;
  students: Student[];
  submissions: Submission[];
  grades: (Grade | null)[];
}

export const assignmentDetailKey = (assignmentId: string) => `asg-detail:${assignmentId}`;

interface DashboardStatsSnap {
  totalStudents: number;
  pendingSubmissions: number;
  gradedToday: number;
  averageScore: string;
}

interface PendingItem {
  id: string;
  title: string;
  pendingCount: number;
}

const PENDING_STATUSES = ['submitted', 'grading'];

/**
 * Chấm xong một Lần nộp: Chi tiết bài tập hiện điểm và trạng thái Đã chấm của dòng đó (kể cả bản ghi trùng
 * cùng lần nộp); Tổng quan bớt một bài chờ chấm nếu bài này đang chờ. Điểm trung bình để Làm mới tính lại.
 */
export function applyGradedToSnapshots(sub: Submission, grade: Grade): void {
  const attempt = sub.attemptNumber || 1;
  patchSnapshot<AssignmentDetailSnap>(assignmentDetailKey(sub.assignmentId), (d) => ({
    ...d,
    submissions: d.submissions.map((s) =>
      s.id === sub.id || (s.studentId === sub.studentId && (s.attemptNumber || 1) === attempt)
        ? { ...s, status: 'graded' as const }
        : s,
    ),
    grades: [...d.grades.filter((g) => g?.submissionId !== sub.id), grade],
  }));
  if (!PENDING_STATUSES.includes(sub.status)) return;
  patchSnapshot<DashboardStatsSnap>('dashboard:stats', (d) => ({
    ...d,
    pendingSubmissions: Math.max(0, d.pendingSubmissions - 1),
    gradedToday: d.gradedToday + 1,
  }));
  patchSnapshot<PendingItem[]>('dashboard:pending', (list) =>
    list
      .map((a) => (a.id === sub.assignmentId ? { ...a, pendingCount: a.pendingCount - 1 } : a))
      .filter((a) => a.pendingCount > 0),
  );
}
