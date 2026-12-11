import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { isQuotaError, loadSnapshot, quotaMessage, saveSnapshot, withTimeout } from '../../shared/page-cache';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { FirestoreService } from '../../services/firestore.service';
import { ImageService } from '../../services/image.service';
import { AttachmentLightboxComponent } from '../../shared/components/attachment-lightbox.component';
import {
  Assignment,
  Submission,
  Grade,
  Student,
  Permission,
} from '../../models';

interface PeerAttempt {
  attemptNumber: number;
  score?: number;
  submissionId: string;
  /** Ảnh được xem: mọi ảnh bài của em, ảnh đầu bài bạn đã cho phép; bài chưa được phép thì rỗng. */
  imageIds: string[];
}

interface PeerInfo {
  student: Student;
  attempts: PeerAttempt[];
  permissionStatus: 'none' | 'pending' | 'granted' | 'denied';
}

@Component({
  selector: 'app-peers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, AttachmentLightboxComponent],
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        background: #f5f7fa;
        padding-bottom: 80px;
      }
      .page-header {
        background: #2563eb;
        color: #fff;
        padding: 1rem;
        display: flex;
        align-items: center;
        gap: 0.75rem;
      }
      .back-btn {
        background: none;
        border: none;
        color: #fff;
        font-size: 1.3rem;
        cursor: pointer;
        line-height: 1;
      }
      .page-header h2 {
        margin: 0;
        font-size: 1.15rem;
        font-weight: 600;
      }
      .page-header .sub {
        font-size: 0.8rem;
        opacity: 0.85;
        margin-left: auto;
      }
      .container {
        padding: 1rem;
        max-width: 800px;
        margin: 0 auto;
      }

      .peer-card {
        background: #fff;
        border-radius: 12px;
        padding: 0.85rem 1rem;
        margin-bottom: 0.7rem;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
      }
      .peer-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.5rem;
      }
      .peer-name {
        font-weight: 700;
        font-size: 1rem;
        color: #1e293b;
      }
      .peer-attempts {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-bottom: 0.5rem;
      }
      .peer-attempt-tag {
        font-size: 0.72rem;
        padding: 0.15rem 0.45rem;
        border-radius: 6px;
        background: #dbeafe;
        color: #2563eb;
        font-weight: 600;
        white-space: nowrap;
      }

      .peer-images {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .peer-thumb {
        width: 70px;
        height: 70px;
        border-radius: 8px;
        overflow: hidden;
        position: relative;
        flex-shrink: 0;
        border: 1px solid #e2e8f0;
      }
      .peer-thumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .peer-thumb.blurred img {
        filter: blur(14px);
      }
      /* Ảnh đang tải: khung xám nhấp nháy, ảnh tải xong tự hiện */
      .thumb-loading {
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, #e2e8f0, #f1f5f9, #e2e8f0);
        background-size: 200% 100%;
        animation: thumb-pulse 1.2s ease-in-out infinite;
      }
      @keyframes thumb-pulse {
        0% {
          background-position: 100% 0;
        }
        100% {
          background-position: -100% 0;
        }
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

      .attempt-row {
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        padding: 0.4rem 0;
        border-bottom: 1px solid #f1f5f9;
      }
      .attempt-row:last-child {
        border-bottom: none;
      }
      .attempt-label {
        font-size: 0.82rem;
        font-weight: 600;
        color: #334155;
        min-width: 85px;
        flex-shrink: 0;
        padding-top: 0.2rem;
      }
      .score-value {
        font-weight: 800;
        font-size: 1.05rem;
        color: #dc2626;
      }
      .score-value.score-perfect {
        color: #16a34a;
      }
      .score-value.score-none {
        color: #94a3b8;
      }
      .attempt-images {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }

      .perm-btn {
        padding: 0.3rem 0.7rem;
        border: none;
        border-radius: 6px;
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.15s;
        flex-shrink: 0;
      }
      .perm-btn-request {
        background: #2563eb;
        color: #fff;
      }
      .perm-btn-request:hover {
        background: #1d4ed8;
      }
      .perm-btn-sent {
        background: #fef3c7;
        color: #d97706;
        cursor: not-allowed;
      }
      .perm-btn-granted {
        background: #dcfce7;
        color: #16a34a;
        cursor: pointer;
      }
      .perm-btn-granted:hover {
        background: #bbf7d0;
      }
      .perm-btn-denied {
        background: #fee2e2;
        color: #dc2626;
        cursor: not-allowed;
      }

      .loading {
        text-align: center;
        padding: 3rem;
        color: #64748b;
      }
      .spinner {
        width: 44px;
        height: 44px;
        margin: 0 auto 1rem;
        border: 4px solid #dbeafe;
        border-top-color: #2563eb;
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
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

      .student-nav {
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        height: 64px;
        background: #fff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        justify-content: space-around;
        align-items: center;
        padding: 0 1rem;
      }
      .nav-link {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        text-decoration: none;
        color: #94a3b8;
        font-size: 0.65rem;
        font-weight: 500;
        padding: 6px 12px;
        border-radius: 8px;
        transition: all 0.2s;
      }
      .nav-link.active {
        color: #2563eb;
      }
      .nav-link .icon {
        font-size: 1.2rem;
      }
    `,
  ],
  template: `
    <div class="page-header">
      <button class="back-btn" (click)="goBack()">←</button>
      <h2>{{ assignmentTitle }}</h2>
      <span class="sub">{{ groupName }}</span>
    </div>

    <div class="container">
      <!-- Mạng yếu: báo và cho thử lại; đang hiện danh sách lần trước thì ghi "Đang cập nhật…" -->
      @if (loadError()) {
        <div class="net-banner net-error">
          @if (quotaMsg()) {
            {{ quotaMsg() }}{{ peers().length ? ' Em vẫn xem được dữ liệu lần trước.' : '' }}
          } @else {
            Mạng yếu, chưa tải được{{ peers().length ? ' dữ liệu mới' : '' }}.
          }
          <button (click)="loadPeers()">Thử lại</button>
        </div>
      } @else if (refreshing() && !loading()) {
        <div class="net-banner">Đang cập nhật…</div>
      }
      @if (loading()) {
        <div class="loading">
          <div class="spinner"></div>
          Đang tải danh sách bài làm…
        </div>
      }

      @if (!loading() && !loadError() && peers().length === 0) {
        <div class="empty-state">
          <div class="icon">∅</div>
          <p>Chưa có học sinh nào</p>
        </div>
      }

      @for (peer of peers(); track peer.student.uid) {
        <div class="peer-card">
          <div class="peer-header">
            <div class="peer-name">{{ peer.student.fullName }}</div>
            @if (peer.student.uid === profile?.uid) {
              <span style="font-size:0.72rem;color:#94a3b8;">Bạn</span>
            } @else if (peer.permissionStatus === 'granted') {
              <button
                class="perm-btn perm-btn-granted"
                (click)="viewPeerImages(peer)"
              >
                Xem bài
              </button>
            } @else if (peer.permissionStatus === 'pending') {
              <button class="perm-btn perm-btn-sent" disabled>Đã gửi</button>
            } @else if (peer.permissionStatus === 'denied') {
              <button class="perm-btn perm-btn-denied" disabled>
                Đã từ chối
              </button>
            } @else {
              <button
                class="perm-btn perm-btn-request"
                (click)="requestView(peer)"
              >
                Yêu cầu xem
              </button>
            }
          </div>

          @if (peer.attempts.length === 0) {
            <div style="padding:0.3rem 0;font-size:0.78rem;color:#94a3b8;">
              Chưa nộp bài
            </div>
          }

          @for (a of peer.attempts; track a.submissionId) {
            <div class="attempt-row">
              <div class="attempt-label">
                Lần {{ a.attemptNumber }}:
                <span
                  class="score-value"
                  [class.score-perfect]="a.score === 10"
                  [class.score-none]="a.score === 0"
                >
                  {{ a.score === 0 ? '-' : (a.score ?? '?') + 'đ' }}
                </span>
              </div>
              <div class="attempt-images">
                @for (imageId of a.imageIds; track $index; let i = $index) {
                  <div
                    class="peer-thumb"
                    [id]="'peer-img-' + a.submissionId + '-' + i"
                    [class.blurred]="
                      peer.student.uid !== profile?.uid &&
                      peer.permissionStatus !== 'granted'
                    "
                    (click)="
                      openZoom(a, i, peer.student.uid, peer.permissionStatus)
                    "
                  >
                    @if (imageUrls()[imageId]; as url) {
                      <img [src]="url" alt="Bài làm" />
                    } @else {
                      <div class="thumb-loading"></div>
                    }
                  </div>
                }
              </div>
            </div>
          }
        </div>
      }
    </div>

    <!-- Màn hình xem ảnh bài làm (CONTEXT.md): ‹ › chỉ trong ảnh của một Lần nộp -->
    <attachment-lightbox
      [urls]="zoomUrls()"
      label="Ảnh"
      [index]="zoomIndex()"
      (indexChange)="onZoomIndexChange($event)"
    />

    <div class="student-nav">
      <a class="nav-link" routerLink="/student/home" routerLinkActive="active">
        Trang chủ
      </a>
      <a
        class="nav-link"
        routerLink="/student/scoreboard"
        routerLinkActive="active"
      >
        Bảng điểm
      </a>
      <a
        class="nav-link"
        routerLink="/student/discussions"
        routerLinkActive="active"
      >
        Thảo luận
      </a>
    </div>
  `,
})
export class PeersComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private firestoreService = inject(FirestoreService);
  private imageService = inject(ImageService);

  profile = this.authService.currentProfile;

  assignmentId = '';
  assignmentTitle = '';
  groupName = '';
  loading = signal(true);
  peers = signal<PeerInfo[]>([]);
  zoomAttempt = signal<PeerAttempt | null>(null);
  zoomIndex = signal<number | null>(null);

  /** Ảnh đã tải, theo imageId (ảnh hiện dần, từng ảnh một). */
  imageUrls = signal<Record<string, string>>({});
  zoomUrls = computed(() => (this.zoomAttempt()?.imageIds || []).map((id) => this.imageUrls()[id] || ''));
  /** Đang tải dữ liệu mới từ máy chủ (trong lúc vẫn hiện danh sách lần trước). */
  refreshing = signal(false);
  /** Mạng yếu: quá thời gian chờ hoặc lỗi, hiện nút Thử lại. */
  loadError = signal(false);
  /** Lỗi do Hết lượt đọc: câu báo thay cho "Mạng yếu". */
  quotaMsg = signal('');
  private loadSeq = 0;
  private readonly onOnline = () => {
    if (this.loadError()) this.loadPeers();
  };

  ngOnInit(): void {
    this.assignmentId = this.route.snapshot.paramMap.get('assignmentId') || '';
    if (!this.assignmentId) {
      this.router.navigate(['/student/home']);
      return;
    }
    window.addEventListener('online', this.onOnline);
    this.loadPeers();
  }

  ngOnDestroy(): void {
    window.removeEventListener('online', this.onOnline);
  }

  /**
   * Hiện ngay danh sách lần trước (lưu trên máy), rồi tải song song tên bài, học sinh trong nhóm, lần nộp, điểm,
   * Yêu cầu xem bài bạn của em; có danh sách là hiện ngay, ảnh tải sau và hiện dần. Quá thời gian chờ hoặc lỗi
   * thì báo "Mạng yếu" kèm Thử lại.
   */
  async loadPeers(): Promise<void> {
    const uid = this.profile?.uid;
    const groupId = this.profile?.groupId;
    if (!uid || !groupId) {
      this.loading.set(false);
      return;
    }
    const seq = ++this.loadSeq;
    const cacheKey = `peers:${this.assignmentId}:${uid}`;
    type Snap = { title: string; peers: PeerInfo[] };
    if (!this.peers().length) {
      const snap = loadSnapshot<Snap>(cacheKey);
      if (snap?.peers) {
        this.assignmentTitle = snap.title;
        this.peers.set(snap.peers);
        this.loading.set(false);
        this.loadImages(snap.peers);
      }
    }
    this.loadError.set(false);
    this.refreshing.set(true);
    try {
      const [assignment, students, allSubmissions, allGrades, permissions] = await withTimeout(
        Promise.all([
          this.firestoreService.getAssignment(this.assignmentId),
          firstValueFrom(this.firestoreService.getStudentsByGroup(groupId)),
          firstValueFrom(this.firestoreService.getSubmissionsByAssignment(this.assignmentId)),
          firstValueFrom(this.firestoreService.getGradesByAssignment(this.assignmentId)),
          firstValueFrom(this.firestoreService.getPermissionsByRequester(uid)),
        ]),
      );
      if (seq !== this.loadSeq) return;
      this.assignmentTitle = assignment?.title || 'Bài tập';
      const peerList = this.buildPeers(uid, students, allSubmissions, allGrades, permissions);
      this.peers.set(peerList);
      saveSnapshot(cacheKey, { title: this.assignmentTitle, peers: peerList } satisfies Snap);
      this.loadImages(peerList);
    } catch (e) {
      if (seq === this.loadSeq) {
        this.quotaMsg.set(isQuotaError(e) ? quotaMessage.student() : '');
        this.loadError.set(true);
      }
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
        this.refreshing.set(false);
      }
    }
  }

  private buildPeers(
    uid: string,
    students: Student[],
    allSubmissions: Submission[],
    allGrades: Grade[],
    permissions: Permission[],
  ): PeerInfo[] {
    const submissionsByStudent = new Map<string, Submission[]>();
    const gradeBySubmissionId = new Map<string, Grade>();
    const permissionByOwnerId = new Map<string, Permission>();
    allSubmissions.forEach((sub) => {
      const list = submissionsByStudent.get(sub.studentId) || [];
      list.push(sub);
      submissionsByStudent.set(sub.studentId, list);
    });
    allGrades.forEach((grade) => gradeBySubmissionId.set(grade.submissionId, grade));
    permissions.forEach((perm) => {
      if (perm.assignmentId === this.assignmentId) permissionByOwnerId.set(perm.ownerId, perm);
    });

    return students.map((student) => {
      const isOwn = student.uid === uid;
      const perm = isOwn ? undefined : permissionByOwnerId.get(student.uid);
      const permissionStatus: PeerInfo['permissionStatus'] =
        perm?.status === 'granted' || perm?.status === 'pending' || perm?.status === 'denied' ? perm.status : 'none';
      const subs = (submissionsByStudent.get(student.uid) || []).slice().sort((a, b) => {
        const aNum = a.attemptNumber ?? Number.MAX_SAFE_INTEGER;
        const bNum = b.attemptNumber ?? Number.MAX_SAFE_INTEGER;
        if (aNum !== bNum) return aNum - bNum;
        return (a.submittedAt || '').localeCompare(b.submittedAt || '');
      });
      const attempts: PeerAttempt[] = subs.map((sub, i) => ({
        attemptNumber: sub.attemptNumber || i + 1,
        score: sub.status === 'graded' ? gradeBySubmissionId.get(sub.id)?.scoreValue : undefined,
        submissionId: sub.id,
        // Bài của em: mọi ảnh; bài bạn đã cho phép: ảnh đầu; còn lại: không tải ảnh
        imageIds: isOwn ? sub.imageIds || [] : permissionStatus === 'granted' ? (sub.imageIds || []).slice(0, 1) : [],
      }));
      return { student, attempts, permissionStatus };
    });
  }

  /** Tải ảnh song song (bài của em trước), ảnh nào xong hiện ảnh đó. */
  private loadImages(peers: PeerInfo[]): void {
    const uid = this.profile?.uid;
    const ordered = [...peers].sort((a, b) => Number(b.student.uid === uid) - Number(a.student.uid === uid));
    for (const peer of ordered) {
      for (const a of peer.attempts) {
        for (const id of a.imageIds) {
          if (this.imageUrls()[id]) continue;
          this.imageService
            .getSubmissionImage(id)
            .then((url) => {
              if (url) this.imageUrls.update((m) => ({ ...m, [id]: url }));
            })
            .catch(() => {});
        }
      }
    }
  }

  async requestView(peer: PeerInfo): Promise<void> {
    const uid = this.profile?.uid;
    if (!uid) return;

    await this.firestoreService.requestPermission({
      requesterId: uid,
      ownerId: peer.student.uid,
      assignmentId: this.assignmentId,
      status: 'pending',
    });

    const list = this.peers();
    const idx = list.findIndex((p) => p.student.uid === peer.student.uid);
    if (idx >= 0) {
      list[idx] = { ...list[idx], permissionStatus: 'pending' };
      this.peers.set([...list]);
    }
  }

  viewPeerImages(peer: PeerInfo): void {
    if (peer.attempts.length > 0) {
      this.router.navigate(['/student/results', peer.attempts[0].submissionId]);
    }
  }

  openZoom(attempt: PeerAttempt, i: number, studentUid: string, permissionStatus: string): void {
    if (studentUid === this.profile?.uid || permissionStatus === 'granted') {
      this.zoomAttempt.set(attempt);
      this.zoomIndex.set(i);
    }
  }

  /** Đóng màn hình xem ảnh thì cuộn tới ảnh vừa xem cuối cùng (không khoanh viền). */
  onZoomIndexChange(i: number | null): void {
    const last = this.zoomIndex();
    const attempt = this.zoomAttempt();
    this.zoomIndex.set(i);
    if (i === null) {
      this.zoomAttempt.set(null);
      if (attempt && last !== null) {
        const id = 'peer-img-' + attempt.submissionId + '-' + last;
        setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' }));
      }
    }
  }

  goBack(): void {
    this.router.navigate(['/student/home']);
  }
}
