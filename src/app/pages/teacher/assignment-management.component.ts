import { Component, HostListener, inject, OnInit } from '@angular/core';
import {
  recallFocusAssignment,
  recallFocusGroup,
  rememberFocusAssignment,
  rememberFocusGroup,
} from '../../shared/focus-submission';
import { isQuotaError, isSavedToday, loadSnapshot, patchSnapshot, quotaMessage, saveSnapshot, snapshotSavedAt, withTimeout } from '../../shared/page-cache';
import { AssignmentDetailSnap, assignmentDetailKey } from '../../shared/teacher-snapshots';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { FirestoreService } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { TeacherNotificationBellComponent } from '../../shared/components/teacher-notification-bell.component';
import { RefreshButtonComponent } from '../../shared/components/refresh-button.component';
import { firstValueFrom } from 'rxjs';
import { SchoolClass, Group, Assignment, assignmentOrderKey } from '../../models';
import { FormulaButtonComponent } from '../../shared/math/formula-button.component';
import { FormulaPreviewComponent } from '../../shared/math/formula-preview.component';
import { MathPlainPipe } from '../../shared/math/math-plain.pipe';

@Component({
  selector: 'app-assignment-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NavbarComponent,
    TeacherNotificationBellComponent, RefreshButtonComponent,
    FormulaButtonComponent,
    FormulaPreviewComponent,
    MathPlainPipe,
  ],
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

        h1 {
          margin: 0;
          font-size: 1.5rem;
          color: #1e293b;
        }
      }

      .content {
        padding: 24px 32px;
        max-width: 1000px;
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

      .filters-row {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
      }

      .form-group {
        flex: 1;
        min-width: 150px;

        label {
          display: block;
          font-size: 0.85rem;
          font-weight: 500;
          color: #475569;
          margin-bottom: 6px;
        }
      }

      .form-input,
      .form-select,
      .form-textarea {
        width: 100%;
        padding: 10px 14px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font-size: 0.95rem;
        outline: none;
        transition: border-color 0.2s;
        box-sizing: border-box;
        background: #fff;
        font-family: inherit;

        &:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
        }
      }

      .form-textarea {
        resize: vertical;
        min-height: 80px;
      }

      .form-row {
        display: flex;
        gap: 12px;
        align-items: flex-end;
        flex-wrap: wrap;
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
        padding: 6px 14px;
        font-size: 0.8rem;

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

      .td-actions {
        display: flex;
        gap: 8px;
      }

      .empty-state {
        text-align: center;
        padding: 40px 20px;
        color: #94a3b8;
        font-size: 0.95rem;
      }

      .dialog-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
      }

      .dialog {
        background: #fff;
        border-radius: 16px;
        padding: 32px;
        max-width: 420px;
        width: 90%;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);

        h3 {
          margin: 0 0 12px;
          color: #1e293b;
        }

        p {
          color: #64748b;
          margin: 0 0 24px;
          line-height: 1.5;
        }
      }

      .dialog-actions {
        display: flex;
        gap: 12px;
        justify-content: flex-end;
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
        padding: 24px;
        color: #64748b;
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
        .form-row {
          flex-direction: column;
        }
        .filters-row {
          flex-direction: column;
        }
        .form-group {
          min-width: 100%;
        }
      }
      /* Kéo ⋮⋮ để đổi thứ tự bài tập (ADR 0010) */
      .drag-col {
        width: 28px;
      }
      .drag-cell {
        width: 28px;
        padding-left: 6px !important;
        padding-right: 0 !important;
      }
      .drag-handle {
        cursor: grab;
        touch-action: none;
        user-select: none;
        color: #94a3b8;
        font-weight: 700;
        letter-spacing: -2px;
        padding: 6px 4px;
        display: inline-block;
      }
      .drag-handle:hover {
        color: #2563eb;
      }
      tr.row-dragging td {
        background: #dbeafe;
        opacity: 0.85;
      }
      /* Bài tập đang khoanh: viền xanh (↑ ↓ dời, Enter hoặc → mở) */
      tr.row-selected {
        outline: 2px solid #2563eb;
        outline-offset: -2px;
      }
      tr.row-selected td {
        background: #eff6ff;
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
          <a class="nav-item" routerLink="/teacher/profile">Hồ sơ</a>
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
          <app-refresh-button [action]="refresh" [disabled]="!selectedGroupId" [dataAt]="listAt" />
          <h1>Quản lý bài tập</h1>
        </div>

        <div class="content">
          <div class="card">
            <h3 class="card-title">Bộ lọc</h3>
            <div class="filters-row">
              <div class="form-group">
                <label>Lớp</label>
                <select
                  class="form-select"
                  [(ngModel)]="selectedClassId"
                  (change)="onClassChange()"
                >
                  <option value="">-- Chọn lớp --</option>
                  <option *ngFor="let c of classes" [value]="c.id">
                    {{ c.name }}
                  </option>
                </select>
              </div>
              <div class="form-group">
                <label>Nhóm</label>
                <select
                  class="form-select"
                  [(ngModel)]="selectedGroupId"
                  (change)="onGroupChange()"
                >
                  <option value="">-- Chọn nhóm --</option>
                  <option *ngFor="let g of filteredGroups" [value]="g.id">
                    {{ g.name }}
                  </option>
                </select>
              </div>
            </div>
          </div>

          <div class="card" *ngIf="selectedGroupId">
            <h3 class="card-title">Tạo bài tập mới</h3>
            <div class="form-row">
              <div class="form-group">
                <label>Tiêu đề</label>
                <input
                  class="form-input"
                  [(ngModel)]="newAssignment.title"
                  placeholder="Ví dụ: Bài tập tuần 1"
                />
              </div>
              <div class="form-group">
                <label>Ngày học</label>
                <input
                  class="form-input"
                  [(ngModel)]="newAssignment.sessionDate"
                  type="date"
                />
              </div>
            </div>
            <div class="form-group" style="margin-top: 12px;">
              <label>Mô tả</label>
              <div class="fx-row">
                <textarea
                  #descField
                  class="form-textarea"
                  enterkeyhint="enter"
                  [(ngModel)]="newAssignment.description"
                  placeholder="Mô tả nội dung bài tập..."
                ></textarea>
                <formula-button [field]="descField" />
              </div>
              <formula-preview [field]="descField" [text]="newAssignment.description" />
            </div>
            <div style="margin-top: 16px;">
              <button
                class="btn btn-primary"
                (click)="createNewAssignment()"
                [disabled]="
                  !newAssignment.title.trim() ||
                  !newAssignment.sessionDate ||
                  saving
                "
              >
                {{ saving ? 'Đang tạo...' : 'Tạo bài tập' }}
              </button>
            </div>
          </div>

          <div class="card" *ngIf="selectedGroupId">
            <h3 class="card-title">
              Danh sách bài tập ({{ assignments.length }})
            </h3>

            <div *ngIf="loading" class="loading-state">Đang tải...</div>
            <div class="net-banner net-error" *ngIf="loadError">
              @if (quotaMsg) {
                {{ quotaMsg }}{{ assignments.length ? ' Đang hiện danh sách lần trước.' : '' }}
              } @else {
                Mạng yếu, chưa tải được{{ assignments.length ? ' dữ liệu mới' : '' }}.
              }
              <button (click)="loadAssignments()">Thử lại</button>
            </div>
            <div class="net-banner" *ngIf="!loadError && refreshing && !loading">Đang cập nhật…</div>

            <table class="table" *ngIf="!loading && assignments.length > 0">
              <thead>
                <tr>
                  <th class="drag-col"></th>
                  <th>Tiêu đề</th>
                  <th>Ngày học</th>
                  <th>Mô tả</th>
                  <th>Ngày tạo</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  *ngFor="let a of assignments"
                  [attr.id]="'asg-' + a.id"
                  [class.row-selected]="a.id === selectedAssignmentId"
                  [class.row-dragging]="a.id === draggingId"
                  (click)="selectRow(a, $event)"
                >
                  <td class="drag-cell">
                    <span
                      class="drag-handle"
                      title="Kéo để đổi thứ tự bài"
                      (pointerdown)="startDrag($event, a)"
                    >⋮⋮</span>
                  </td>
                  <td>
                    <strong>{{ a.title }}</strong>
                  </td>
                  <td>{{ a.sessionDate | date: 'dd/MM/yyyy' }}</td>
                  <td>
                    {{ (a.description | mathPlain) | slice: 0 : 60
                    }}{{ (a.description | mathPlain).length > 60 ? '...' : '' }}
                  </td>
                  <td>{{ a.createdAt | date: 'dd/MM/yyyy' }}</td>
                  <td>
                    <div class="td-actions">
                      <button
                        class="btn btn-outline btn-sm"
                        (click)="viewDetail(a.id)"
                      >
                        Xem
                      </button>
                      <button
                        class="btn btn-outline btn-sm"
                        (click)="startRename(a)"
                      >
                        Đổi tên
                      </button>
                      <button class="btn btn-danger" (click)="confirmDelete(a)">
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <div
              class="empty-state"
              *ngIf="!loading && assignments.length === 0"
            >
              Chưa có bài tập nào trong nhóm này.
            </div>
          </div>
        </div>
      </main>
    </div>

    <div class="dialog-overlay" *ngIf="deleteTarget" (click)="cancelDelete()">
      <div class="dialog" (click)="$event.stopPropagation()">
        <h3>Xác nhận xóa</h3>
        <p>
          Bạn có chắc chắn muốn xóa bài tập
          <strong>{{ deleteTarget.title }}</strong
          >? Hành động này không thể hoàn tác.
        </p>
        <div class="dialog-actions">
          <button class="btn btn-outline" (click)="cancelDelete()">Hủy</button>
          <button class="btn btn-danger" (click)="executeDelete()">Xóa</button>
        </div>
      </div>
    </div>

    <div class="dialog-overlay" *ngIf="renameTarget" (click)="cancelRename()">
      <div class="dialog" (click)="$event.stopPropagation()">
        <h3>Đổi tên bài tập</h3>
        <div class="form-group">
          <label>Tiêu đề mới</label>
          <input
            class="form-input"
            [(ngModel)]="renameTitle"
            placeholder="Nhập tên mới..."
          />
        </div>
        <div class="dialog-actions">
          <button class="btn btn-outline" (click)="cancelRename()">Hủy</button>
          <button
            class="btn btn-primary"
            [disabled]="!renameTitle.trim() || renaming"
            (click)="saveRename()"
          >
            {{ renaming ? 'Đang lưu...' : 'Lưu' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class AssignmentManagementComponent implements OnInit {
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);
  private router = inject(Router);

  classes: SchoolClass[] = [];
  allGroups: Group[] = [];
  filteredGroups: Group[] = [];
  assignments: Assignment[] = [];
  selectedClassId = '';
  selectedGroupId = '';
  loading = false;
  saving = false;
  deleteTarget: Assignment | null = null;
  renameTarget: Assignment | null = null;
  renameTitle = '';
  renaming = false;

  newAssignment = {
    title: '',
    sessionDate: '',
    description: '',
  };

  userFullName = '';
  userSubject = '';

  ngOnInit(): void {
    const profile = this.authService.currentProfile;
    if (profile) {
      this.userFullName = profile.fullName;
      this.userSubject = profile.subject || '';
    }

    this.restoreSelection();
  }

  /** Bài tập đang khoanh viền xanh (bài vừa xem, hoặc chọn bằng ↑ ↓ / bấm chuột). */
  selectedAssignmentId: string | null = null;

  /** Tải lớp, nhóm rồi tự chọn lại Nhóm của bài vừa xem (hoặc nhóm chọn lần trước) và khoanh bài đó. */
  private async restoreSelection(): Promise<void> {
    // Hiện ngay lớp/nhóm lần trước (lưu trên máy), rồi tải mới từ máy chủ (ADR 0011)
    const meta = loadSnapshot<{ classes: SchoolClass[]; groups: Group[] }>('asg-mgmt:meta');
    if (meta?.classes) this.selectGroupFrom(meta.classes, meta.groups);
    try {
      const [classes, groups] = await withTimeout(
        Promise.all([
          firstValueFrom(this.firestoreService.getClasses()),
          firstValueFrom(this.firestoreService.getAllGroups()),
        ]),
      );
      saveSnapshot('asg-mgmt:meta', { classes, groups });
      this.selectGroupFrom(classes, groups);
    } catch (e) {
      if (!meta) this.failLoad(e);
    }
  }

  private selectGroupFrom(classes: SchoolClass[], groups: Group[]): void {
    this.classes = classes;
    this.allGroups = groups;
    if (this.selectedClassId) this.filteredGroups = groups.filter((g) => g.classId === this.selectedClassId);
    const group = groups.find((g) => g.id === recallFocusGroup());
    if (!group || this.selectedGroupId) return;
    this.selectedClassId = group.classId;
    this.filteredGroups = groups.filter((g) => g.classId === group.classId);
    this.selectedGroupId = group.id;
    this.selectedAssignmentId = recallFocusAssignment();
    this.loadAssignments(true);
  }

  private scrollToSelected(block: ScrollLogicalPosition): void {
    const id = this.selectedAssignmentId;
    if (id) setTimeout(() => document.getElementById('asg-' + id)?.scrollIntoView({ block }));
  }

  private select(a: Assignment): void {
    this.selectedAssignmentId = a.id;
    rememberFocusAssignment(a.id, a.groupId || this.selectedGroupId);
  }

  // ==================== KÉO ĐỔI THỨ TỰ (ADR 0010) ====================
  draggingId: string | null = null;
  private dragFrom = -1;

  /** Nắm nút ⋮⋮ rồi kéo lên/xuống (chuột hoặc cảm ứng); thả tay là lưu ngay. */
  startDrag(e: PointerEvent, a: Assignment): void {
    if (this.loading || this.draggingId) return;
    e.preventDefault();
    this.select(a);
    this.draggingId = a.id;
    this.dragFrom = this.assignments.indexOf(a);
    const move = (ev: PointerEvent) => this.onDragMove(ev);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.endDrag();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  private onDragMove(ev: PointerEvent): void {
    const from = this.assignments.findIndex((x) => x.id === this.draggingId);
    const rows = Array.from(document.querySelectorAll<HTMLElement>('tr[id^="asg-"]'));
    const to = rows.findIndex((r) => {
      const b = r.getBoundingClientRect();
      return ev.clientY >= b.top && ev.clientY <= b.bottom;
    });
    if (from >= 0 && to >= 0 && to !== from) {
      const list = [...this.assignments];
      const [it] = list.splice(from, 1);
      list.splice(to, 0, it);
      this.assignments = list;
    }
    // Kéo sát mép màn hình thì tự cuộn
    if (ev.clientY < 70) window.scrollBy(0, -14);
    else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
  }

  private async endDrag(): Promise<void> {
    const id = this.draggingId;
    this.draggingId = null;
    const list = this.assignments;
    const at = list.findIndex((x) => x.id === id);
    if (!id || at < 0 || at === this.dragFrom) return;
    const above = list[at - 1];
    const below = list[at + 1];
    const ka = above ? assignmentOrderKey(above) : undefined;
    const kb = below ? assignmentOrderKey(below) : undefined;
    let keys: Record<string, number>;
    let key = ka === undefined ? (kb ?? Date.now()) + 1000 : kb === undefined ? ka - 1000 : (ka + kb) / 2;
    if (ka !== undefined && kb !== undefined && !(ka > key && key > kb)) {
      // Hai bài kề bên trùng khoá: đánh lại khoá cả nhóm theo thứ tự đang thấy
      const top = Math.max(...list.map((x) => assignmentOrderKey(x)));
      keys = Object.fromEntries(list.map((x, i) => [x.id, top - i * 1000]));
    } else {
      keys = { [id]: key };
    }
    try {
      await this.firestoreService.setAssignmentOrderKeys(keys);
      for (const x of list) if (keys[x.id] !== undefined) x.orderKey = keys[x.id];
      patchSnapshot<Assignment[]>(`asg-mgmt:list:${this.selectedGroupId}`, () => list);
    } catch (err: any) {
      alert('Không lưu được thứ tự: ' + (err?.message || ''));
      this.loadAssignments(false, true);
    }
  }

  /** Bấm chuột vào dòng (ngoài các nút) chỉ chọn, không mở. */
  selectRow(a: Assignment, e: MouseEvent): void {
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    this.select(a);
  }

  /** ↑ ↓ dời viền xanh (dừng ở đầu/cuối); Enter hoặc → mở Chi tiết bài tập của bài đang khoanh, ngay trong tab này. */
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (!['ArrowUp', 'ArrowDown', 'ArrowRight', 'Enter'].includes(e.key)) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || this.loading || this.draggingId) return;
    if (this.deleteTarget || this.renameTarget || !this.assignments.length) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button, a, [contenteditable="true"], math-field')) return;
    const at = this.assignments.findIndex((a) => a.id === this.selectedAssignmentId);
    e.preventDefault();
    if (e.key === 'Enter' || e.key === 'ArrowRight') {
      if (at >= 0) this.router.navigate(['/teacher/assignments', this.assignments[at].id]);
      return;
    }
    const next = at < 0 ? 0 : Math.max(0, Math.min(this.assignments.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
    this.select(this.assignments[next]);
    this.scrollToSelected('nearest');
  }

  onClassChange(): void {
    this.selectedGroupId = '';
    this.assignments = [];
    if (!this.selectedClassId) {
      this.filteredGroups = [];
      return;
    }
    this.filteredGroups = this.allGroups.filter(
      (g) => g.classId === this.selectedClassId,
    );
  }

  onGroupChange(): void {
    this.selectedAssignmentId = null;
    if (!this.selectedGroupId) {
      this.assignments = [];
      return;
    }
    rememberFocusGroup(this.selectedGroupId);
    this.loadAssignments();
  }

  /** Làm mới danh sách bài tập của nhóm đang chọn (đọc máy chủ, cập nhật bản lưu). */
  refresh = async (): Promise<void> => {
    const groupId = this.selectedGroupId;
    const data = await firstValueFrom(this.firestoreService.getAssignmentsByGroup(groupId));
    if (groupId !== this.selectedGroupId) return;
    this.assignments = data;
    this.saveList(groupId, data);
  };

  /** Giờ đọc máy chủ của danh sách đang hiện, cho nút Làm mới hiện "Cập nhật lúc …". */
  listAt: number | null = null;

  private saveList(groupId: string, data: Assignment[]): void {
    saveSnapshot(`asg-mgmt:list:${groupId}`, data);
    this.listAt = snapshotSavedAt(`asg-mgmt:list:${groupId}`);
  }

  /** Đang tải dữ liệu mới từ máy chủ (trong lúc vẫn hiện danh sách lần trước). */
  refreshing = false;
  /** Mạng yếu: quá thời gian chờ hoặc lỗi, hiện nút Thử lại. */
  loadError = false;
  /** Lỗi do Hết lượt đọc: câu báo thay cho "Mạng yếu". */
  quotaMsg = '';
  private loadSeq = 0;

  private failLoad(e: unknown): void {
    this.quotaMsg = isQuotaError(e) ? quotaMessage.teacher() : '';
    this.loadError = true;
  }

  /**
   * Hiện ngay danh sách bài lần trước của nhóm (lưu trên máy). Đã đọc trong hôm nay thì thôi (ADR 0012); chưa thì
   * tải mới, quá thời gian chờ hoặc lỗi thì báo "Mạng yếu" + Thử lại. focus: cuộn bài đang khoanh ra giữa (khi quay
   * về trang này). force: vừa thêm/sửa/xoá bài, đọc lại dù đã có bản hôm nay.
   */
  async loadAssignments(focus = false, force = false): Promise<void> {
    const groupId = this.selectedGroupId;
    if (!groupId) return;
    const seq = ++this.loadSeq;
    const key = `asg-mgmt:list:${groupId}`;
    const snap = loadSnapshot<Assignment[]>(key);
    this.listAt = snapshotSavedAt(key);
    if (snap) {
      this.assignments = snap;
      this.loading = false;
      if (focus) this.scrollToSelected('center');
      if (!force && isSavedToday(key)) {
        this.loadError = false;
        this.refreshing = false;
        return;
      }
    } else {
      this.assignments = [];
      this.loading = true;
    }
    this.loadError = false;
    this.refreshing = true;
    try {
      const data = await withTimeout(firstValueFrom(this.firestoreService.getAssignmentsByGroup(groupId)));
      if (seq !== this.loadSeq) return;
      this.assignments = data;
      this.saveList(groupId, data);
      if (!data.some((a) => a.id === this.selectedAssignmentId)) this.selectedAssignmentId = null;
      if (focus && !snap) this.scrollToSelected('center');
    } catch (e) {
      if (seq === this.loadSeq) this.failLoad(e);
    } finally {
      if (seq === this.loadSeq) {
        this.loading = false;
        this.refreshing = false;
      }
    }
  }

  createNewAssignment(): void {
    if (
      !this.newAssignment.title.trim() ||
      !this.newAssignment.sessionDate ||
      !this.selectedGroupId
    )
      return;

    this.saving = true;
    const profile = this.authService.currentProfile;

    this.firestoreService
      .createAssignment({
        title: this.newAssignment.title.trim(),
        sessionDate: this.newAssignment.sessionDate,
        description: this.newAssignment.description.trim(),
        groupId: this.selectedGroupId,
        createdBy: profile?.uid || '',
      })
      .then(() => {
        this.newAssignment = { title: '', sessionDate: '', description: '' };
        this.saving = false;
        this.loadAssignments(false, true);
      })
      .catch(() => {
        this.saving = false;
      });
  }

  viewDetail(assignmentId: string): void {
    const a = this.assignments.find((x) => x.id === assignmentId);
    if (a) this.select(a);
    const url = this.router.createUrlTree(['/teacher/assignments', assignmentId]).toString();
    window.open(url, '_blank');
  }

  startRename(a: Assignment): void {
    this.renameTarget = a;
    this.renameTitle = a.title;
  }

  cancelRename(): void {
    this.renameTarget = null;
    this.renameTitle = '';
  }

  saveRename(): void {
    if (!this.renameTarget || !this.renameTitle.trim()) return;
    this.renaming = true;
    this.firestoreService
      .updateAssignment(this.renameTarget.id, { title: this.renameTitle.trim() })
      .then(() => {
        // Chi tiết bài tập của bài này hiện đúng tên mới mà khỏi đọc lại (ADR 0012)
        const title = this.renameTitle.trim();
        patchSnapshot<AssignmentDetailSnap>(assignmentDetailKey(this.renameTarget!.id), (d) => ({
          ...d,
          assignment: { ...d.assignment, title },
        }));
        this.renameTarget = null;
        this.renameTitle = '';
        this.renaming = false;
        this.loadAssignments(false, true);
      })
      .catch(() => {
        this.renaming = false;
      });
  }

  confirmDelete(a: Assignment): void {
    this.deleteTarget = a;
  }

  cancelDelete(): void {
    this.deleteTarget = null;
  }

  executeDelete(): void {
    if (!this.deleteTarget) return;
    this.firestoreService
      .deleteAssignmentCascade(this.deleteTarget.id)
      .then(() => {
        this.deleteTarget = null;
        this.loadAssignments(false, true);
      });
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/role-select']);
  }
}
