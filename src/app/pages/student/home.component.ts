import { Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { FirestoreService } from '../../services/firestore.service';
import { isQuotaError, loadSnapshot, quotaMessage, saveSnapshot, withTimeout } from '../../shared/page-cache';
import { StudentNotificationService } from '../../services/student-notification.service';
import { StudentNavbarComponent } from './student-navbar.component';
import { ZaloLinkCardComponent } from './zalo-link-card.component';
import { MathPlainPipe } from '../../shared/math/math-plain.pipe';
import { recallStudentViewed, rememberStudentViewed } from '../../shared/focus-submission';
import { ResultPreview } from './result-preview';
import {
  Assignment,
  Submission,
  Grade,
} from '../../models';

interface AttemptInfo {
  submissionId: string;
  attemptNumber: number;
  status: 'submitted' | 'graded';
  score?: number;
  gradedAt?: string;
  /** Ảnh của Lần nộp, đưa sang trang kết quả để tải ảnh ngay (bản lưu cũ có thể thiếu). */
  imageIds?: string[];
}

interface AssignmentWithAttempts extends Assignment {
  attempts: AttemptInfo[];
  bestScore: number | undefined;
  isCompleted: boolean;
  nextAttemptNumber: number;
}

interface PendingRequest {
  permissionId: string;
  requesterName: string;
  requesterId: string;
  assignmentTitle: string;
  attemptNumber: number;
}

@Component({
  selector: 'app-student-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, StudentNavbarComponent, MathPlainPipe, ZaloLinkCardComponent],
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        background: #f5f7fa;
        padding-bottom: 80px;
      }
      .header {
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #fff;
        padding: 1.5rem 1rem;
        border-radius: 0 0 24px 24px;
      }
      .header h1 {
        margin: 0;
        font-size: 1.5rem;
        font-weight: 700;
      }
      .header .subtitle {
        margin: 0.25rem 0 0;
        opacity: 0.85;
        font-size: 0.9rem;
      }
      .content {
        padding: 0.75rem 1rem 0;
      }

      .notif-card {
        background: #fef3c7;
        border-radius: 12px;
        padding: 0.85rem 1rem;
        margin-bottom: 0.75rem;
        border: 1.5px solid #f59e0b;
      }
      .notif-text {
        font-size: 0.85rem;
        color: #92400e;
        margin-bottom: 0.5rem;
        line-height: 1.4;
      }
      .notif-text strong {
        color: #1e293b;
      }
      .notif-actions {
        display: flex;
        gap: 8px;
      }
      .notif-btn {
        padding: 0.35rem 1rem;
        border: none;
        border-radius: 8px;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s;
      }
      .notif-btn-accept {
        background: #16a34a;
        color: #fff;
      }
      .notif-btn-accept:hover {
        background: #15803d;
      }
      .notif-btn-deny {
        background: #dc2626;
        color: #fff;
      }
      .notif-btn-deny:hover {
        background: #b91c1c;
      }

      .assignment-card {
        background: #fff;
        border-radius: 12px;
        padding: 1rem;
        margin-bottom: 0.75rem;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        cursor: pointer;
        transition: all 0.2s;
        border: 2px solid transparent;
      }
      .assignment-card:hover,
      .assignment-card:active {
        border-color: #2563eb;
        box-shadow: 0 3px 12px rgba(37, 99, 235, 0.2);
      }
      .assignment-card {
        -webkit-tap-highlight-color: transparent;
      }
      /* Bài vừa xem (CONTEXT.md): viền xanh giữ đến khi mở bài khác */
      .assignment-card.card-last {
        border-color: #2563eb;
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.25);
      }
      /* Vừa chạm thẻ: tô xanh nhạt ngay trong lúc sang trang xem bài bạn */
      .assignment-card.card-opening {
        border-color: #2563eb;
        background: #eff6ff;
      }
      .card-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 0.75rem;
      }
      .card-info {
        flex: 1;
        min-width: 0;
      }
      .assignment-title {
        font-weight: 700;
        font-size: 1.1rem;
        color: #1e293b;
        margin-bottom: 0.25rem;
      }
      .assignment-date {
        font-size: 0.78rem;
        color: #94a3b8;
      }
      .assignment-desc {
        font-size: 0.82rem;
        color: #64748b;
        margin-top: 0.35rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .status-badge {
        font-size: 0.72rem;
        padding: 0.2rem 0.55rem;
        border-radius: 20px;
        font-weight: 600;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .status-not-submitted {
        background: #fef3c7;
        color: #d97706;
      }
      .status-improving {
        background: #fce7f3;
        color: #db2777;
      }
      .status-completed {
        background: #dcfce7;
        color: #16a34a;
      }

      .attempt-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.4rem 0.4rem 0.4rem 0.75rem;
        margin-top: 0.5rem;
        background: #f8fafc;
        border-radius: 8px;
        border: 1px solid #e2e8f0;
      }
      .attempt-label {
        font-size: 0.95rem;
        font-weight: 600;
        color: #334155;
      }
      .attempt-score-red {
        font-weight: 800;
        color: #dc2626;
      }
      .attempt-score-green {
        font-weight: 800;
        color: #16a34a;
      }
      .attempt-score-none {
        font-weight: 800;
        color: #94a3b8;
      }
      .attempt-pending {
        font-weight: 800;
        color: #dc2626;
      }
      .badge-completed {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        background: #dcfce7;
        color: #16a34a;
        font-weight: 800;
        font-size: 0.75rem;
        padding: 0.25rem 0.6rem;
        border-radius: 20px;
        transform: rotate(0deg);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .badge-improving {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        background: #fef3c7;
        color: #d97706;
        font-weight: 800;
        font-size: 0.72rem;
        padding: 0.25rem 0.6rem;
        border-radius: 20px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      /* Nút "Xem bài ›": cao 40px dễ chạm; di chuột / chạm / đang mở thì tô xanh đậm */
      .btn-view-attempt {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        min-height: 40px;
        padding: 0 0.95rem;
        border: 1.5px solid #2563eb;
        border-radius: 10px;
        background: #fff;
        color: #2563eb;
        font-size: 0.9rem;
        font-weight: 700;
        cursor: pointer;
        transition:
          background 0.15s,
          color 0.15s;
        flex-shrink: 0;
        white-space: nowrap;
        -webkit-tap-highlight-color: transparent;
      }
      .btn-view-attempt:hover,
      .btn-view-attempt:active,
      .btn-view-attempt.is-opening {
        background: #2563eb;
        color: #fff;
      }
      .btn-spinner {
        width: 14px;
        height: 14px;
        border: 2px solid rgba(255, 255, 255, 0.45);
        border-top-color: #fff;
        border-radius: 50%;
        animation: btn-spin 0.7s linear infinite;
      }
      @keyframes btn-spin {
        to {
          transform: rotate(360deg);
        }
      }
      /* Dòng Lần nộp vừa xem */
      .attempt-row.attempt-last {
        background: #dbeafe;
        border-color: #93c5fd;
      }
      .comment-badge {
        display: inline-block;
        margin-left: 4px;
        background: #ef4444;
        color: #fff;
        font-weight: 800;
        font-size: 0.72rem;
        padding: 1px 5px;
        border-radius: 8px;
        line-height: 1.3;
      }
      .btn-new-attempt {
        display: block;
        width: 100%;
        margin-top: 0.6rem;
        padding: 0.55rem;
        border: 2px dashed #2563eb;
        border-radius: 8px;
        background: transparent;
        color: #2563eb;
        font-size: 0.85rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s;
      }
      .btn-new-attempt:hover {
        background: #eff6ff;
        border-style: solid;
      }

      .empty-state {
        text-align: center;
        padding: 3rem 1rem;
        color: #94a3b8;
      }
      .empty-state .icon {
        font-size: 3rem;
        margin-bottom: 0.5rem;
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
      .loading {
        text-align: center;
        padding: 2rem;
        color: #64748b;
      }
    `,
  ],
  template: `
    <div class="header">
      <h1>Xin chào, {{ profile?.fullName }}</h1>
      <p class="subtitle">{{ profile?.className }} | {{ groupName() }}</p>
    </div>

    <div class="content">
      <app-zalo-link-card />

      @if (loading()) {
        <div class="loading">Đang tải...</div>
      }
      <!-- Mạng yếu: báo và cho thử lại; đang hiện dữ liệu lần trước thì ghi "Đang cập nhật…" -->
      @if (loadError()) {
        <div class="net-banner net-error">
          @if (quotaMsg()) {
            {{ quotaMsg() }}{{ assignments().length ? ' Em vẫn xem được dữ liệu lần trước.' : '' }}
          } @else {
            Mạng yếu, chưa tải được{{ assignments().length ? ' dữ liệu mới' : '' }}.
          }
          <button (click)="loadData()">Thử lại</button>
        </div>
      } @else if (refreshing() && !loading()) {
        <div class="net-banner">Đang cập nhật…</div>
      }

      @for (req of pendingRequests(); track req.permissionId) {
        <div class="notif-card">
          <div class="notif-text">
            <strong>{{ req.requesterName }}</strong> muốn được xem bài làm
            <strong>{{ req.assignmentTitle }}</strong> (lần
            {{ req.attemptNumber }}). Bạn có chấp nhận cho xem không?
          </div>
          <div class="notif-actions">
            <button
              class="notif-btn notif-btn-accept"
              (click)="respondRequest(req.permissionId, 'granted')"
            >
              Có
            </button>
            <button
              class="notif-btn notif-btn-deny"
              (click)="respondRequest(req.permissionId, 'denied')"
            >
              Không
            </button>
          </div>
        </div>
      }

      @if (!loading()) {
        @if (assignments().length === 0 && !loadError()) {
          <div class="empty-state">
            <div class="icon">∅</div>
            <p>Chưa có bài tập nào</p>
          </div>
        }
        @for (item of assignments(); track item.id) {
          <!-- Bài vừa xem (CONTEXT.md): viền xanh cả thẻ; chạm thẻ thì đổi màu ngay rồi sang trang xem bài bạn -->
          <div
            class="assignment-card"
            [id]="'asg-' + item.id"
            [class.card-last]="lastViewed()?.assignmentId === item.id"
            [class.card-opening]="opening() === 'card:' + item.id"
            (click)="viewPeers(item.id)"
          >
            <div class="card-header">
              <div class="card-info">
                <div class="assignment-title">{{ item.title }}</div>
                <div class="assignment-date">
                  {{ item.sessionDate | date: 'dd/MM/yyyy' }}
                </div>
                @if (item.description) {
                  <div class="assignment-desc">{{ item.description | mathPlain }}</div>
                }
              </div>
              @if (item.isCompleted) {
                <span></span>
              } @else if (item.attempts.length > 0) {
                <span></span>
              } @else {
                <span class="status-badge status-not-submitted">
                  Chưa nộp
                </span>
              }
            </div>

            @for (attempt of item.attempts; track attempt.submissionId) {
              <div
                class="attempt-row"
                [class.attempt-last]="lastViewed()?.submissionId === attempt.submissionId"
              >
                <span class="attempt-label">
                  Kết quả chấm BTVN lần {{ attempt.attemptNumber }}:
                  @if (attempt.status === 'graded' && attempt.score != null) {
                    @if (attempt.score === 10) {
                      <span class="attempt-score-green">
                        {{ attempt.score }}/10</span
                      >
                    } @else if (attempt.score === 0) {
                      <span class="attempt-score-none"> -/10</span>
                    } @else {
                      <span class="attempt-score-red">
                        {{ attempt.score }}/10</span
                      >
                    }
                  } @else {
                    <span class="attempt-pending"> Chờ chấm</span>
                  }
                </span>
                <button
                  class="btn-view-attempt"
                  [class.is-opening]="opening() === attempt.submissionId"
                  (click)="viewAttempt($event, item, attempt)"
                >
                  @if (opening() === attempt.submissionId) {
                    <span class="btn-spinner"></span> Đang mở…
                  } @else {
                    Xem bài ›
                  }
                  @if (unreadCommentCounts()[attempt.submissionId]) {
                    <span class="comment-badge"
                      >+{{ unreadCommentCounts()[attempt.submissionId] }}</span
                    >
                  }
                </button>
              </div>
            }

            @if (!item.isCompleted) {
              <button
                class="btn-new-attempt"
                (click)="submitAttempt($event, item.id, item.nextAttemptNumber)"
              >
                Nộp bài lần {{ item.nextAttemptNumber }}
              </button>
            }
          </div>
        }
        @if (loadingMore()) {
          <div class="loading">Đang tải thêm...</div>
        }
        @if (hasMore()) {
          <div #sentinel style="height: 1px"></div>
        }
      }
    </div>

    <student-navbar />
  `,
})
export class StudentHomeComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private firestoreService = inject(FirestoreService);
  private notificationService = inject(StudentNotificationService);
  private router = inject(Router);

  profile = this.authService.currentProfile;

  loading = signal(true);
  unreadCommentCounts = signal<Record<string, number>>({});
  assignments = signal<AssignmentWithAttempts[]>([]);
  pendingRequests = signal<PendingRequest[]>([]);
  groupName = signal('');

  hasMore = signal(true);
  loadingMore = signal(false);
  /** Đang tải dữ liệu mới từ máy chủ (trong lúc vẫn hiện dữ liệu lần trước). */
  refreshing = signal(false);
  /** Mạng yếu: quá thời gian chờ hoặc lỗi, hiện nút Thử lại. */
  loadError = signal(false);
  /** Lỗi do Hết lượt đọc: câu báo thay cho "Mạng yếu". */
  quotaMsg = signal('');

  /** Bài vừa xem (CONTEXT.md): thẻ khoanh viền xanh, dòng Lần nộp tô xanh nhạt. */
  lastViewed = signal(recallStudentViewed());
  /** Vừa bấm mở (submissionId, hoặc 'card:' + assignmentId): đổi màu ngay trong lúc sang trang. */
  opening = signal<string | null>(null);
  /** Đã cuộn về Bài vừa xem chưa (chỉ một lần mỗi lần vào trang). */
  private restored = false;

  private readonly PAGE_SIZE = 8;
  /** Toàn bộ bài (đã bỏ Bài bị ẩn, đã ghép lần nộp/điểm); hiện dần PAGE_SIZE bài một đợt khi cuộn. */
  private allItems: AssignmentWithAttempts[] = [];
  private shown = 0;
  private loadSeq = 0;
  private readonly onOnline = () => {
    if (this.loadError()) this.loadData();
  };
  private observer?: IntersectionObserver;

  // Lướt tới cuối danh sách thì tải thêm một đợt bài tập
  @ViewChild('sentinel') set sentinel(el: ElementRef<HTMLElement> | undefined) {
    this.observer?.disconnect();
    if (!el) return;
    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) this.loadMore();
      },
      { rootMargin: '200px' },
    );
    this.observer.observe(el.nativeElement);
  }

  ngOnInit(): void {
    this.notificationService.markTabVisited('home');
    if (this.profile?.uid) {
      this.firestoreService.updateStudent(this.profile.uid, {
        lastHomeSeenAt: new Date().toISOString(),
      });
    }
    window.addEventListener('online', this.onOnline);
    this.loadData();
    this.preloadNextPages();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    window.removeEventListener('online', this.onOnline);
  }

  /**
   * Hiện ngay dữ liệu lần trước (lưu trên máy), rồi tải song song từ máy chủ: Bài bị ẩn, bài của nhóm, lần nộp
   * của em, tên nhóm; sau đó điểm. Quá LOAD_TIMEOUT_MS hoặc lỗi thì báo "Mạng yếu" kèm Thử lại.
   */
  async loadData(): Promise<void> {
    const groupId = this.profile?.groupId;
    const uid = this.profile?.uid;
    if (!groupId || !uid) {
      this.loading.set(false);
      return;
    }
    const seq = ++this.loadSeq;
    const cacheKey = `home:${uid}`;
    if (!this.allItems.length) {
      const snap = loadSnapshot<{ items: AssignmentWithAttempts[]; groupName: string }>(cacheKey);
      if (snap?.items) {
        this.allItems = snap.items;
        this.groupName.set(snap.groupName || '');
        this.showMore(true);
        this.loading.set(false);
      }
    }
    this.loadPendingRequests();
    this.loadError.set(false);
    this.refreshing.set(true);
    try {
      const [hidden, list, submissions, group] = await withTimeout(
        Promise.all([
          firstValueFrom(this.firestoreService.getHiddenAssignmentIds(uid)),
          firstValueFrom(this.firestoreService.getAssignmentsByGroup(groupId)),
          firstValueFrom(this.firestoreService.getSubmissionsByStudent(uid)),
          firstValueFrom(this.firestoreService.getGroup(groupId)),
        ]),
      );
      const grades = submissions.length
        ? await withTimeout(
            firstValueFrom(this.firestoreService.getGradesBySubmissionIds(submissions.map((s) => s.id))),
          )
        : [];
      if (seq !== this.loadSeq) return;
      const hiddenIds = new Set(hidden);
      const visible = list.filter((a) => !hiddenIds.has(a.id));
      this.allItems = this.buildItems(visible, submissions, grades);
      if (group) this.groupName.set(group.name);
      this.showMore(true);
      saveSnapshot(cacheKey, { items: this.allItems, groupName: this.groupName() });
      this.loadUnreadCommentCounts(submissions);
    } catch (e) {
      const quota = isQuotaError(e);
      if (seq === this.loadSeq) {
        this.quotaMsg.set(quota ? quotaMessage.student() : '');
        this.loadError.set(true);
      }
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
        this.refreshing.set(false);
      }
    }
  }

  /**
   * Quay về trang chủ: hiện đủ bài tới Bài vừa xem rồi cuộn thẻ đó ra giữa màn hình (một lần, ngay khi có danh sách).
   * Bài vừa xem không còn trong danh sách (bị ẩn, bị xoá) thì thôi.
   */
  private restoreLastViewed(): void {
    const viewed = this.lastViewed();
    if (this.restored || !viewed || !this.allItems.length) return;
    this.restored = true;
    const idx = this.allItems.findIndex((a) => a.id === viewed.assignmentId);
    if (idx < 0) return;
    if (idx >= this.shown) {
      this.shown = Math.ceil((idx + 1) / this.PAGE_SIZE) * this.PAGE_SIZE;
      this.assignments.set(this.allItems.slice(0, this.shown));
      this.hasMore.set(this.shown < this.allItems.length);
    }
    setTimeout(() => document.getElementById('asg-' + viewed.assignmentId)?.scrollIntoView({ block: 'center' }));
  }

  /** Tải sẵn mã trang kết quả và trang xem bài bạn lúc trang chủ rảnh, để bấm là sang trang ngay. */
  private preloadNextPages(): void {
    const run = () => {
      import('./results.component').catch(() => {});
      import('./peers.component').catch(() => {});
    };
    const idle = (window as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
    if (idle) idle(run);
    else setTimeout(run, 1500);
  }

  /** Hiện thêm một đợt bài (không cần mạng: dữ liệu đã tải đủ). reset: hiện lại từ đầu, giữ số bài đang hiện. */
  private showMore(reset = false): void {
    this.shown = reset ? Math.max(this.shown, this.PAGE_SIZE) : this.shown + this.PAGE_SIZE;
    this.assignments.set(this.allItems.slice(0, this.shown));
    this.hasMore.set(this.shown < this.allItems.length);
    if (reset) this.restoreLastViewed();
  }

  loadMore(): void {
    if (this.hasMore()) this.showMore();
  }

  private buildItems(
    assignments: Assignment[],
    submissions: Submission[],
    grades: Grade[],
  ): AssignmentWithAttempts[] {
    const submissionsByAssignment = new Map<string, Submission[]>();
    const gradeBySubmissionId = new Map<string, Grade>();

    submissions.forEach((sub) => {
      const assignmentSubs = submissionsByAssignment.get(sub.assignmentId) || [];
      assignmentSubs.push(sub);
      submissionsByAssignment.set(sub.assignmentId, assignmentSubs);
    });

    grades.forEach((grade) => {
      gradeBySubmissionId.set(grade.submissionId, grade);
    });

    return assignments.map((assignment) => {
      const rawSubs = submissionsByAssignment.get(assignment.id) || [];

      // Nhóm theo attemptNumber: nếu có nhiều bản ghi trùng lần nộp (do lag/concurrency cũ),
      // ưu tiên bản đã chấm, sau đó ưu tiên bản nộp mới nhất theo submittedAt.
      const subsByAttempt = new Map<number, Submission>();
      for (const sub of rawSubs) {
        const attempt = sub.attemptNumber || 1;
        const existing = subsByAttempt.get(attempt);
        if (!existing) {
          subsByAttempt.set(attempt, sub);
        } else {
          const existingGrade = gradeBySubmissionId.get(existing.id);
          const subGrade = gradeBySubmissionId.get(sub.id);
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

      const subs = Array.from(subsByAttempt.values()).sort((a, b) => {
        const aNum = a.attemptNumber ?? Number.MAX_SAFE_INTEGER;
        const bNum = b.attemptNumber ?? Number.MAX_SAFE_INTEGER;
        if (aNum !== bNum) return aNum - bNum;
        return (a.submittedAt || '').localeCompare(b.submittedAt || '');
      });

      const attempts: AttemptInfo[] = [];
      let bestScore: number | undefined;
      let isCompleted = false;

      for (let i = 0; i < subs.length; i++) {
        const sub = subs[i];
        let score: number | undefined;
        let gradedAt: string | undefined;

        if (sub.status === 'graded') {
          const grade = gradeBySubmissionId.get(sub.id);
          if (grade) {
            score = grade.scoreValue;
            gradedAt = grade.gradedAt;
            if (bestScore === undefined || score > bestScore) bestScore = score;
            if (score === 10) isCompleted = true;
          }
        }

        attempts.push({
          submissionId: sub.id,
          attemptNumber: sub.attemptNumber || i + 1,
          status: sub.status as 'submitted' | 'graded',
          score,
          gradedAt,
          imageIds: sub.imageIds || [],
        });
      }

      const maxAttempt =
        attempts.length > 0
          ? Math.max(...attempts.map((a) => a.attemptNumber))
          : 0;

      return {
        ...assignment,
        attempts,
        bestScore,
        isCompleted,
        nextAttemptNumber: maxAttempt + 1,
      };
    });
  }

  private loadPendingRequests(): void {
    const uid = this.profile?.uid;
    if (!uid) return;

    this.firestoreService.getPermissionsForOwner(uid).subscribe(async (perms) => {
      const pending = perms.filter((p) => p.status === 'pending');
      if (pending.length === 0) {
        this.pendingRequests.set([]);
        return;
      }

      // Chỉ tải tên người xin, tiêu đề bài và Lần nộp của người xin có trong các yêu cầu
      const [requesters, assignments, attemptNumbers] = await Promise.all([
        firstValueFrom(
          this.firestoreService.getUsersByIds(
            [...new Set(pending.map((p) => p.requesterId))],
            'students',
          ),
        ).catch(() => [] as any[]),
        this.firestoreService
          .getAssignmentsByIds([...new Set(pending.map((p) => p.assignmentId))])
          .catch(() => [] as Assignment[]),
        Promise.all(pending.map((p) => this.latestAttemptOf(p.requesterId, p.assignmentId))),
      ]);
      const nameById = new Map<string, string>(
        requesters.map((s) => [s.id, s.fullName]),
      );
      const titleById = new Map(assignments.map((a) => [a.id, a.title]));

      this.pendingRequests.set(
        pending.map((p, i) => ({
          permissionId: p.id,
          requesterName: nameById.get(p.requesterId) || p.requesterId,
          requesterId: p.requesterId,
          assignmentTitle: titleById.get(p.assignmentId) || p.assignmentId,
          attemptNumber: attemptNumbers[i],
        })),
      );
    });
  }

  /** Số của Lần nộp mới nhất mà học sinh đã nộp cho bài; chưa nộp thì là 1. */
  private async latestAttemptOf(studentId: string, assignmentId: string): Promise<number> {
    try {
      const subs = await firstValueFrom(
        this.firestoreService.getAllSubmissionsByStudentAndAssignment(studentId, assignmentId),
      );
      if (subs.length === 0) return 1;
      const attemptNumbers = subs.map((s) => s.attemptNumber || 1);
      return Math.max(...attemptNumbers);
    } catch {
      return 1;
    }
  }

  private async loadUnreadCommentCounts(submissions: Submission[]): Promise<void> {
    if (submissions.length === 0) return;

    try {
      const comments = await this.firestoreService.getCommentsBySubmissionIds(
        submissions.map((s) => s.id),
      );
      const counts: Record<string, number> = {};
      submissions.forEach((submission) => {
        const lastSeen = submission.lastCommentSeenAt
          ? new Date(submission.lastCommentSeenAt).getTime()
          : 0;
        const unread = comments.filter(
          (c) =>
            c.submissionId === submission.id &&
            new Date(c.createdAt).getTime() > lastSeen,
        ).length;
        if (unread > 0) counts[submission.id] = unread;
      });
      this.unreadCommentCounts.update((prev) => ({ ...prev, ...counts }));
    } catch (error) {
      console.error('Error loading comment counts:', error);
    }
  }

  async respondRequest(
    permissionId: string,
    status: 'granted' | 'denied',
  ): Promise<void> {
    await this.firestoreService.updatePermissionStatus(permissionId, status);
    this.pendingRequests.update((list) =>
      list.filter((r) => r.permissionId !== permissionId),
    );
  }

  /** Chạm thẻ bài: ghi nhận Bài vừa xem, tô màu ngay rồi sang trang xem bài bạn. */
  viewPeers(assignmentId: string): void {
    if (this.opening()) return;
    this.opening.set('card:' + assignmentId);
    rememberStudentViewed({ assignmentId });
    this.router.navigate(['/student/peers', assignmentId]).finally(() => this.opening.set(null));
  }

  /**
   * "Xem bài ›": ghi nhận Bài vừa xem kèm Lần nộp, nút đổi "Đang mở…" ngay, sang trang kết quả kèm sẵn tên bài,
   * lần nộp, điểm và ảnh để trang đó hiện ngay.
   */
  viewAttempt(event: Event, item: AssignmentWithAttempts, attempt: AttemptInfo): void {
    event.stopPropagation();
    if (this.opening()) return;
    this.opening.set(attempt.submissionId);
    rememberStudentViewed({ assignmentId: item.id, submissionId: attempt.submissionId });
    const resultPreview: ResultPreview = {
      submissionId: attempt.submissionId,
      assignmentId: item.id,
      title: item.title,
      attemptNumber: attempt.attemptNumber,
      score: attempt.status === 'graded' ? attempt.score : undefined,
      imageIds: attempt.imageIds || [],
    };
    this.router
      .navigate(['/student/results', attempt.submissionId], { state: { resultPreview } })
      .finally(() => this.opening.set(null));
  }

  submitAttempt(
    event: Event,
    assignmentId: string,
    attemptNumber: number,
  ): void {
    event.stopPropagation();
    this.router.navigate(['/student/submit', assignmentId], {
      queryParams: { attempt: attemptNumber },
    });
  }
}
