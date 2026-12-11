import { Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { announceOpenAssignment } from '../../shared/open-assignment-tabs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FirestoreService } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { TeacherNotificationBellComponent } from '../../shared/components/teacher-notification-bell.component';
import { RefreshButtonComponent } from '../../shared/components/refresh-button.component';
import { MathTextComponent } from '../../shared/math/math-text.component';
import { Assignment, Student, Submission, Grade } from '../../models';
import { firstValueFrom, forkJoin } from 'rxjs';
import { isQuotaError, isSavedToday, loadSnapshot, quotaMessage, saveSnapshot, snapshotSavedAt, withTimeout, withoutAvatars } from '../../shared/page-cache';
import { AssignmentDetailSnap, assignmentDetailKey } from '../../shared/teacher-snapshots';
import {
  recallFocusSubmission,
  rememberFocusAssignment,
  rememberFocusSubmission,
} from '../../shared/focus-submission';

interface StudentSubmissionRow {
  student: Student;
  submission: Submission | null;
  grade: Grade | null;
  status: 'Đã chấm' | 'Đã nộp' | 'Chưa nộp';
  attemptNumber: number;
}

@Component({
  selector: 'app-assignment-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NavbarComponent, TeacherNotificationBellComponent, RefreshButtonComponent, MathTextComponent],
  styles: [
    `
      :host {
        display: block;
        padding: 0;
        min-height: 100vh;
        background: #f1f5f9;
      }

      .layout {
        display: flex;
        min-height: 100vh;
      }

      .sidebar {
        width: 260px;
        background: #1e293b;
        color: #fff;
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
      }

      .sidebar-brand {
        padding: 24px 20px;
        font-size: 1.25rem;
        font-weight: 700;
        border-bottom: 1px solid #334155;
        letter-spacing: 1px;
      }

      .sidebar-nav {
        padding: 16px 0;
        flex: 1;
      }

      .nav-item {
        display: flex;
        align-items: center;
        padding: 12px 20px;
        color: #cbd5e1;
        text-decoration: none;
        font-size: 0.95rem;
        transition: all 0.2s;
        border-left: 3px solid transparent;

        &:hover {
          background: #334155;
          color: #fff;
        }

        &.active {
          background: rgba(37, 99, 235, 0.2);
          color: #60a5fa;
          border-left-color: #2563eb;
        }
      }

      .sidebar-footer {
        padding: 16px 20px;
        border-top: 1px solid #334155;
      }

      .user-info {
        font-size: 0.85rem;
        color: #94a3b8;
        margin-bottom: 8px;

        strong {
          color: #e2e8f0;
          display: block;
        }
      }

      .logout-btn {
        width: 100%;
        padding: 8px;
        background: transparent;
        border: 1px solid #475569;
        color: #94a3b8;
        border-radius: 6px;
        cursor: pointer;
        font-size: 0.85rem;
        transition: all 0.2s;

        &:hover {
          background: #334155;
          color: #fff;
        }
      }

      .main {
        flex: 1;
        overflow-y: auto;
      }

      .header {
        background: #fff;
        padding: 20px 32px;
        border-bottom: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        gap: 16px;

        h1 {
          margin: 0;
          font-size: 1.5rem;
          color: #1e293b;
          flex: 1;
        }
      }

      .content {
        padding: 24px 32px;
        max-width: 1100px;
      }

      .card {
        background: #fff;
        border-radius: 12px;
        padding: 24px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        margin-bottom: 20px;
      }

      .card-title {
        font-size: 1.1rem;
        font-weight: 600;
        color: #1e293b;
        margin: 0 0 16px;
      }

      .assignment-meta {
        display: flex;
        gap: 24px;
        color: #64748b;
        font-size: 0.9rem;
        margin-bottom: 8px;

        span {
          display: flex;
          align-items: center;
          gap: 6px;
        }
      }

      .btn {
        padding: 10px 20px;
        border: none;
        border-radius: 8px;
        font-size: 0.9rem;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
        white-space: nowrap;
        text-decoration: none;
        display: inline-block;
      }

      .btn-primary {
        background: #2563eb;
        color: #fff;

        &:hover {
          background: #1d4ed8;
        }

        &:disabled {
          background: #94a3b8;
          cursor: not-allowed;
        }
      }

      .btn-danger {
        background: #ef4444;
        color: #fff;

        &:hover {
          background: #dc2626;
        }
      }

      .btn-outline {
        background: transparent;
        border: 1px solid #cbd5e1;
        color: #475569;
        font-size: 0.8rem;
        padding: 6px 14px;

        &:hover {
          background: #f1f5f9;
        }
      }

      .btn-sm {
        padding: 6px 14px;
        font-size: 0.8rem;
      }

      .btn-success {
        background: #16a34a;
        color: #fff;

        &:hover {
          background: #15803d;
        }
      }

      /* Lần nộp đang chọn / vừa chấm: viền xanh (↑ ↓ dời, Enter hoặc → mở chấm) */
      tr.row-selected {
        outline: 2px solid #2563eb;
        outline-offset: -2px;
      }
      tr.row-selected td {
        background: #eff6ff;
      }
      .table {
        width: 100%;
        border-collapse: collapse;

        th,
        td {
          padding: 12px 16px;
          text-align: left;
          border-bottom: 1px solid #e2e8f0;
          font-size: 0.9rem;
        }

        th {
          color: #64748b;
          font-weight: 600;
          font-size: 0.8rem;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        td {
          color: #334155;
        }
      }

      .status-badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 20px;
        font-size: 0.8rem;
        font-weight: 500;
      }

      .status-graded {
        background: #d1fae5;
        color: #065f46;
      }

      .status-submitted {
        background: #fef3c7;
        color: #92400e;
      }

      .status-not-submitted {
        background: #f1f5f9;
        color: #64748b;
      }

      .grade-cell {
        font-weight: 700;
        color: #2563eb;
        font-size: 1rem;
      }

      .comment-cell {
        max-width: 280px;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        white-space: pre-line;
        color: #475569;
        font-size: 0.85rem;
      }

      .empty-state {
        text-align: center;
        padding: 40px 20px;
        color: #94a3b8;
        font-size: 0.95rem;
      }

      .net-banner {
        background: #eff6ff;
        color: #1d4ed8;
        border-radius: 10px;
        padding: 8px 12px;
        margin-bottom: 12px;
        font-size: 0.88rem;
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .net-banner.net-error {
        background: #fef2f2;
        color: #b91c1c;
      }
      .net-banner button {
        border: none;
        background: #2563eb;
        color: #fff;
        border-radius: 8px;
        padding: 4px 12px;
        font-weight: 600;
        cursor: pointer;
      }

      .loading-state {
        text-align: center;
        padding: 40px;
        color: #64748b;
      }

      .summary-bar {
        display: flex;
        gap: 20px;
        margin-bottom: 20px;
      }

      .summary-item {
        background: #fff;
        border-radius: 10px;
        padding: 16px 20px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        display: flex;
        align-items: center;
        gap: 12px;
        font-size: 0.9rem;
        color: #64748b;

        strong {
          font-size: 1.3rem;
          color: #1e293b;
        }
      }

      @media (max-width: 768px) {
        .layout {
          flex-direction: column;
        }
        .sidebar {
          width: 100%;
        }
        .content {
          padding: 16px;
        }
        .summary-bar {
          flex-wrap: wrap;
        }
      }
    `,
  ],
  template: `
    <div class="layout">
      <aside class="sidebar">
        <div class="sidebar-brand">MATHSHINE EDUCATION</div>
        <nav class="sidebar-nav">
          <a class="nav-item" routerLink="/teacher/dashboard">Tổng quan</a>
          <a class="nav-item" routerLink="/teacher/classes">Quản lý lớp</a>
          <a class="nav-item" routerLink="/teacher/groups">Quản lý nhóm</a>
          <a class="nav-item" routerLink="/teacher/students"
            >Quản lý học sinh</a
          >
          <a class="nav-item active" routerLink="/teacher/assignments"
            >Bài tập</a
          >
          <a class="nav-item" routerLink="/teacher/discussions">Thảo luận</a>
          <a class="nav-item" routerLink="/teacher/statistics">Thống kê</a>
          <a class="nav-item" routerLink="/teacher/hidden-assignments">Ẩn bài tập</a>
          <a class="nav-item" routerLink="/teacher/profile">Hồ sơ cá nhân</a>
          <teacher-notification-bell />
        </nav>
        <div class="sidebar-footer">
          <div class="user-info">
            <strong>{{ userFullName }}</strong>
            {{ userSubject }}
          </div>
          <button class="logout-btn" (click)="logout()">Đăng xuất</button>
        </div>
      </aside>

      <main class="main">
        <div class="header">
          <app-refresh-button [action]="refresh" [disabled]="loading" [dataAt]="detailAt" />
          <h1>{{ assignment?.title || 'Chi tiết bài tập' }}</h1>
          <button class="btn btn-outline" routerLink="/teacher/assignments">
            ← Quay lại
          </button>
        </div>

        <div class="content" *ngIf="!loading">
          <!-- Mạng yếu: báo và cho thử lại; đang hiện danh sách lần trước thì ghi "Đang cập nhật…" -->
          <div class="net-banner net-error" *ngIf="loadError">
            @if (quotaMsg) {
              {{ quotaMsg }}{{ rows.length ? ' Đang hiện danh sách lần trước.' : '' }}
            } @else {
              Mạng yếu, chưa tải được{{ rows.length ? ' dữ liệu mới' : '' }}.
            }
            <button (click)="loadAssignmentDetail(true)">Thử lại</button>
          </div>
          <div class="net-banner" *ngIf="!loadError && refreshing">Đang cập nhật…</div>
          <div class="card" *ngIf="assignment">
            <div class="assignment-meta">
              <span
                >Ngày: {{ assignment.sessionDate | date: 'dd/MM/yyyy' }}</span
              >
              <span style="white-space: pre-wrap;"><math-text [text]="assignment.description" /></span>
            </div>
          </div>

          <div class="summary-bar">
            <div class="summary-item">
              <strong>{{ totalStudents }}</strong> Học sinh
            </div>
            <div class="summary-item">
              <strong>{{ submittedCount }}</strong> Đã nộp
            </div>
            <div class="summary-item">
              <strong>{{ gradedCount }}</strong> Đã chấm
            </div>
            <div class="summary-item">
              <strong>{{ notSubmittedCount }}</strong> Chưa nộp
            </div>
          </div>

          <div class="card">
            <h3 class="card-title">Danh sách bài nộp</h3>

            <table class="table" *ngIf="rows.length > 0">
              <thead>
                <tr>
                  <th>Tên học sinh</th>
                  <th>Lần nộp</th>
                  <th>Trạng thái</th>
                  <th>Điểm</th>
                  <th>Nhận xét chung</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  *ngFor="let row of rows"
                  [attr.id]="row.submission ? 'row-' + row.submission.id : null"
                  [class.row-selected]="!!row.submission && row.submission.id === selectedId"
                  (click)="selectRow(row, $event)"
                >
                  <td>
                    <strong>{{ row.student.fullName }}</strong>
                  </td>
                  <td>
                    <span *ngIf="row.attemptNumber > 0">
                      Lần {{ row.attemptNumber }}
                    </span>
                    <span
                      *ngIf="row.attemptNumber === 0"
                      style="color: #94a3b8;"
                    >
                      -
                    </span>
                  </td>
                  <td>
                    <span
                      class="status-badge"
                      [class.status-graded]="row.status === 'Đã chấm'"
                      [class.status-submitted]="row.status === 'Đã nộp'"
                      [class.status-not-submitted]="row.status === 'Chưa nộp'"
                    >
                      {{ row.status }}
                    </span>
                  </td>
                  <td>
                    <span class="grade-cell" *ngIf="row.grade?.scoreValue">
                      {{ row.grade!.scoreValue }}
                    </span>
                    <span *ngIf="!row.grade?.scoreValue" style="color: #94a3b8;">-</span>
                  </td>
                  <td>
                    <div
                      class="comment-cell"
                      *ngIf="row.grade?.comment?.trim()"
                      [title]="row.grade!.comment"
                    >{{ row.grade!.comment.trim() }}</div>
                    <span
                      *ngIf="!row.grade?.comment?.trim()"
                      style="color: #94a3b8;"
                      >-</span
                    >
                  </td>
                  <td>
                    <button
                      class="btn btn-primary btn-sm"
                      *ngIf="row.submission"
                      (click)="gradeSubmission(row.submission.id)"
                    >
                      {{ row.status === 'Đã chấm' ? 'Sửa điểm' : 'Chấm bài' }}
                    </button>
                    <button
                      class="btn btn-outline btn-sm"
                      *ngIf="!row.submission"
                      (click)="gradeWithoutSubmission(row.student.uid)"
                    >
                      Chấm điểm
                    </button>
                    <button
                      class="btn btn-danger btn-sm"
                      *ngIf="row.submission"
                      (click)="deleteSubmission(row)"
                      style="margin-left:4px;"
                    >
                      Xóa
                    </button>
                    <span
                      *ngIf="!row.submission"
                      style="color: #94a3b8; font-size: 0.85rem;"
                      >Chưa nộp</span
                    >
                  </td>
                </tr>
              </tbody>
            </table>

            <div class="empty-state" *ngIf="rows.length === 0">
              Không có học sinh nào trong nhóm này.
            </div>
          </div>
        </div>

        <div class="loading-state" *ngIf="loading">Đang tải dữ liệu...</div>
      </main>
    </div>
  `,
})
export class AssignmentDetailComponent implements OnInit, OnDestroy {
  /** Báo cho popup chờ chấm ở trang Tổng quan rằng tab này đang mở bài này (khoanh viền xanh). */
  private stopAnnounce?: () => void;

  ngOnDestroy(): void {
    this.stopAnnounce?.();
  }

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);

  assignmentId = '';
  assignment: Assignment | null = null;
  rows: StudentSubmissionRow[] = [];
  loading = true;

  userFullName = '';
  userSubject = '';

  get totalStudents(): number {
    return this.rows.length;
  }

  get submittedCount(): number {
    return this.rows.filter(
      (r) => r.status === 'Đã nộp' || r.status === 'Đã chấm',
    ).length;
  }

  get gradedCount(): number {
    return this.rows.filter((r) => r.status === 'Đã chấm').length;
  }

  get notSubmittedCount(): number {
    return this.rows.filter((r) => r.status === 'Chưa nộp').length;
  }

  ngOnInit(): void {
    const profile = this.authService.currentProfile;
    if (profile) {
      this.userFullName = profile.fullName;
      this.userSubject = profile.subject || '';
    }

    this.assignmentId = this.route.snapshot.paramMap.get('id') || '';
    if (this.assignmentId) this.stopAnnounce = announceOpenAssignment(this.assignmentId);

    if (!this.assignmentId) {
      this.loading = false;
      return;
    }

    this.loadAssignmentDetail();
  }

  /** Đang tải dữ liệu mới từ máy chủ (trong lúc vẫn hiện danh sách lần trước). */
  refreshing = false;
  /** Mạng yếu: quá thời gian chờ hoặc lỗi, hiện nút Thử lại. */
  loadError = false;
  /** Lỗi do Hết lượt đọc: câu báo thay cho "Mạng yếu". */
  quotaMsg = '';

  /** Giờ đọc máy chủ của bảng đang hiện, cho nút Làm mới hiện "Cập nhật lúc …". */
  detailAt: number | null = null;

  /**
   * Hiện ngay bảng lần trước (lưu trên máy). Đã đọc trong hôm nay thì thôi, không tốn lượt đọc: chấm xong bài
   * thì trang chấm đã sửa dòng đó trong bản lưu (ADR 0012). Chưa thì tải mới; quá thời gian chờ hoặc lỗi thì báo
   * "Mạng yếu" + Thử lại (ADR 0011).
   */
  async loadAssignmentDetail(force = false): Promise<void> {
    const key = assignmentDetailKey(this.assignmentId);
    const snap = this.rows.length && !force ? null : loadSnapshot<AssignmentDetailSnap>(key);
    const hadData = !!this.rows.length || !!snap;
    if (snap?.assignment) {
      this.assignment = snap.assignment;
      this.buildRows(snap.students, snap.submissions, snap.grades);
      this.loading = false;
      this.detailAt = snapshotSavedAt(key);
      this.scrollToFocus();
      if (!force && isSavedToday(key)) return;
    } else if (!this.rows.length) {
      this.loading = true;
    }
    this.loadError = false;
    this.refreshing = true;
    try {
      await withTimeout(this.refresh());
    } catch (e) {
      this.quotaMsg = isQuotaError(e) ? quotaMessage.teacher() : '';
      this.loadError = true;
    } finally {
      this.loading = false;
      this.refreshing = false;
    }
    if (!hadData) this.scrollToFocus();
  }

  /** Lần nộp đang chọn (viền xanh): lần nộp vừa thoát ra từ trang chấm, hoặc chọn bằng ↑ ↓ / bấm chuột. */
  selectedId: string | null = null;

  /** Quay về từ trang chấm (?focus=… hoặc lần nộp vừa mở chấm, kể cả bấm Back): khoanh và cuộn dòng đó ra giữa. */
  private scrollToFocus(): void {
    const focus = this.route.snapshot.queryParamMap.get('focus') || recallFocusSubmission(this.assignmentId);
    if (!focus || !this.rows.some((r) => r.submission?.id === focus)) return;
    this.selectedId = focus;
    this.scrollToSelected();
  }

  /** center: quay về từ trang chấm; nearest: dời bằng ↑ ↓ (chỉ cuộn khi dòng sắp ra khỏi màn hình). */
  private scrollToSelected(block: ScrollLogicalPosition = 'center'): void {
    const id = this.selectedId;
    if (id) setTimeout(() => document.getElementById('row-' + id)?.scrollIntoView({ block }));
  }

  private select(id: string): void {
    this.selectedId = id;
    rememberFocusSubmission(this.assignmentId, id);
  }

  /** Bấm chuột vào dòng (ngoài các nút) chỉ chọn, không mở. Dòng Chưa nộp không chọn. */
  selectRow(row: StudentSubmissionRow, e: MouseEvent): void {
    if (!row.submission || (e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    this.select(row.submission.id);
  }

  /** ↑ ↓ dời viền xanh giữa các lần nộp (bỏ qua Chưa nộp, vòng đầu ↔ cuối); Enter hoặc → mở chấm lần nộp đang chọn. */
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (!['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Enter'].includes(e.key)) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || this.loading) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button, a, [contenteditable="true"], math-field')) return;
    // ← về trang Bài tập (trang đó tự chọn lại Lớp → Nhóm và khoanh bài này)
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.router.navigate(['/teacher/assignments']);
      return;
    }
    const ids = this.rows.filter((r) => r.submission).map((r) => r.submission!.id);
    if (!ids.length) return;
    const at = this.selectedId ? ids.indexOf(this.selectedId) : -1;
    if (e.key === 'Enter' || e.key === 'ArrowRight') {
      if (at < 0) return;
      e.preventDefault();
      this.gradeSubmission(ids[at]);
      return;
    }
    e.preventDefault();
    let next: string;
    if (at < 0) {
      // Chưa chọn: lấy bài vàng "Đã nộp" đầu tiên, không có thì dòng có bài đầu tiên
      next = this.rows.find((r) => r.submission && r.status === 'Đã nộp')?.submission!.id ?? ids[0];
    } else {
      // Vòng lại: ↑ ở lần nộp đầu xuống lần nộp cuối, ↓ ở lần nộp cuối lên lần nộp đầu
      next = ids[(at + (e.key === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length];
    }
    this.select(next);
    this.scrollToSelected('nearest');
  }

  /** Tải bài tập cùng học sinh, Lần nộp và điểm của bài (3 query song song); giữ bảng cũ trong lúc tải. */
  refresh = async (): Promise<void> => {
    const assignment = await this.firestoreService.getAssignment(this.assignmentId);
    if (!assignment) return;
    this.assignment = assignment;
    rememberFocusAssignment(this.assignmentId, assignment.groupId);

    const [students, submissions, grades] = await firstValueFrom(
      forkJoin([
        this.firestoreService.getStudentsByGroup(assignment.groupId),
        this.firestoreService.getSubmissionsByAssignment(this.assignmentId),
        this.firestoreService.getGradesByAssignment(this.assignmentId),
      ]),
    );
    this.buildRows(students, submissions, grades);
    // Ảnh đại diện học sinh không hiện ở trang này mà rất nặng, bỏ đi để bản lưu không vượt cỡ
    const key = assignmentDetailKey(this.assignmentId);
    saveSnapshot(key, { assignment, students: withoutAvatars(students), submissions, grades } satisfies AssignmentDetailSnap);
    this.detailAt = snapshotSavedAt(key);
  };

  private buildRows(
    students: Student[],
    submissions: Submission[],
    grades: (Grade | null)[],
  ): void {
    const rows: StudentSubmissionRow[] = [];
    for (const student of students) {
      const rawSubmissions = submissions.filter((s) => s.studentId === student.uid);

      if (rawSubmissions.length === 0) {
        rows.push({
          student,
          submission: null,
          grade: null,
          status: 'Chưa nộp',
          attemptNumber: 0,
        });
        continue;
      }

      // Nhóm theo attemptNumber: nếu có nhiều bản ghi trùng lần nộp (do lag/concurrency cũ),
      // ưu tiên bản đã chấm, sau đó ưu tiên bản nộp mới nhất theo submittedAt.
      const subsByAttempt = new Map<number, Submission>();
      for (const sub of rawSubmissions) {
        const attempt = sub.attemptNumber || 1;
        const existing = subsByAttempt.get(attempt);
        if (!existing) {
          subsByAttempt.set(attempt, sub);
        } else {
          const existingGrade = grades.find((g) => g && g.submissionId === existing.id);
          const subGrade = grades.find((g) => g && g.submissionId === sub.id);
          const hasExistingGrade =
            existingGrade &&
            existingGrade.scoreValue !== undefined &&
            existingGrade.scoreValue !== null;
          const hasSubGrade =
            subGrade &&
            subGrade.scoreValue !== undefined &&
            subGrade.scoreValue !== null;

          if (!hasExistingGrade && hasSubGrade) {
            subsByAttempt.set(attempt, sub);
          } else if (!hasExistingGrade && !hasSubGrade) {
            if ((sub.submittedAt || '') > (existing.submittedAt || '')) {
              subsByAttempt.set(attempt, sub);
            }
          }
        }
      }

      const studentSubmissions = Array.from(subsByAttempt.values()).sort(
        (a, b) => (b.attemptNumber || 0) - (a.attemptNumber || 0),
      );

      for (const sub of studentSubmissions) {
        const grade =
          grades.find((g) => g && g.submissionId === sub.id) || null;

        let status: StudentSubmissionRow['status'];
        if (
          grade &&
          grade.scoreValue !== undefined &&
          grade.scoreValue !== null
        ) {
          status = 'Đã chấm';
        } else if (sub.status !== 'graded') {
          status = 'Đã nộp';
        } else {
          status = 'Đã nộp';
        }

        rows.push({
          student,
          submission: sub,
          grade,
          status,
          attemptNumber: sub.attemptNumber || 0,
        });
      }
    }
    this.rows = rows;
  }

  async deleteSubmission(row: StudentSubmissionRow): Promise<void> {
    if (!row.submission) return;
    const sub = row.submission;
    const msg = `Xóa bài nộp lần ${sub.attemptNumber || '?'} của ${row.student.fullName}?\nẢnh, điểm, nhận xét, thông báo của lần này sẽ mất hết.`;
    if (!confirm(msg)) return;

    try {
      await this.firestoreService.deleteSubmissionFull(sub.id);
      await this.refresh();
    } catch (err: any) {
      alert('Lỗi khi xóa: ' + (err.message || ''));
    }
  }

  gradeSubmission(submissionId: string): void {
    this.router.navigate(['/teacher/grade', submissionId]);
  }

  gradeWithoutSubmission(studentId: string): void {
    this.router.navigate(['/teacher/grade', studentId]);
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/role-select']);
  }
}
