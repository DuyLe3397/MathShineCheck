import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { FirestoreService } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { TeacherNotificationBellComponent } from '../../shared/components/teacher-notification-bell.component';
import { RefreshButtonComponent } from '../../shared/components/refresh-button.component';
import { firstValueFrom } from 'rxjs';
import { VerifiedBadgeComponent } from '../../shared/components/verified-badge.component';
import { SchoolClass, Group, Student } from '../../models';

import { isSavedToday, loadSnapshot, saveSnapshot, snapshotSavedAt, withoutAvatars } from '../../shared/page-cache';

@Component({
  selector: 'app-student-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NavbarComponent,
    TeacherNotificationBellComponent, RefreshButtonComponent, VerifiedBadgeComponent,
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
      .form-select {
        width: 100%;
        padding: 10px 14px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font-size: 0.95rem;
        outline: none;
        transition: border-color 0.2s;
        box-sizing: border-box;
        background: #fff;

        &:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
        }
      }

      .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr auto;
        gap: 12px;
        align-items: start;
      }

      .form-row .form-group {
        min-width: 0;

        label {
          line-height: 1.2;
        }
      }

      .form-group-btn {
        min-width: 0;

        label {
          display: block;
          font-size: 0.85rem;
          font-weight: 500;
          margin-bottom: 6px;
          line-height: 1.2;
          visibility: hidden;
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
        justify-self: start;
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

        &:hover {
          background: #f1f5f9;
        }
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

      .zalo-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 18px;
        align-items: baseline;
        margin: -4px 0 12px;
        font-size: 0.88rem;
        color: #334155;
      }
      .zalo-near-full {
        color: #ea580c;
      }
      .zalo-on {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: #1d4ed8;
        font-weight: 600;
      }
      .zalo-off {
        border: none;
        background: none;
        color: #64748b;
        text-decoration: underline;
        cursor: pointer;
        font-size: 0.8rem;
        padding: 0 0 0 4px;
      }

      .td-actions {
        display: flex;
        gap: 8px;
        align-items: center;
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

        .form-group {
          margin-bottom: 16px;
        }
      }

      .dialog-actions {
        display: flex;
        gap: 12px;
        justify-content: flex-end;
      }

      .loading-state {
        text-align: center;
        padding: 24px;
        color: #64748b;
      }

      .status-badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 20px;
        font-size: 0.8rem;
        font-weight: 500;
      }

      .status-active {
        background: #d1fae5;
        color: #065f46;
      }

      .field-error {
        color: #ef4444;
        font-size: 0.8rem;
        margin-top: 4px;
        line-height: 1.3;
      }

      .text-muted {
        color: #94a3b8;
        font-style: italic;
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
        .filters-row,
        .form-row {
          display: flex;
          flex-direction: column;
        }
        .form-group {
          min-width: 100%;
        }
        .form-group-btn label {
          display: none;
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
          <a class="nav-item active" routerLink="/teacher/students"
            >Quản lý học sinh</a
          >
          <a class="nav-item" routerLink="/teacher/assignments">Bài tập</a>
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
          <app-refresh-button [action]="refresh" [disabled]="!selectedGroupId" [dataAt]="studentsAt" />
          <h1>Quản lý học sinh</h1>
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
            <h3 class="card-title">Thêm học sinh mới</h3>
            <div class="form-row">
              <div class="form-group">
                <label>Họ tên</label>
                <input
                  class="form-input"
                  [(ngModel)]="newStudent.fullName"
                  placeholder="Nguyễn Văn A"
                />
              </div>
              <div class="form-group">
                <label>Số điện thoại</label>
                <input
                  class="form-input"
                  type="tel"
                  [(ngModel)]="newStudent.phone"
                  (keypress)="onPhoneKeyPress($event)"
                  maxlength="10"
                  placeholder="0912345678"
                />
                <div
                  class="field-error"
                  *ngIf="newStudent.phone && !isValidPhone(newStudent.phone)"
                >
                  SĐT phải gồm 10 chữ số (bắt đầu bằng số 0)
                </div>
              </div>
              <div class="form-group-btn">
                <label>&nbsp;</label>
                <button
                  class="btn btn-primary"
                  (click)="addStudent()"
                  [disabled]="!canAddStudent() || saving"
                >
                  {{ saving ? 'Đang thêm...' : 'Thêm học sinh' }}
                </button>
              </div>
            </div>
          </div>

          <div class="card" *ngIf="selectedGroupId">
            <h3 class="card-title">
              Danh sách học sinh ({{ students.length }})
            </h3>
            <div class="zalo-summary" *ngIf="!loading && students.length > 0">
              <span>Nhóm này: <strong>{{ groupZaloCount }}/{{ students.length }}</strong> em đã bật Zalo</span>
              <span [class.zalo-near-full]="zaloChats.size >= 45">
                Đã bật (mọi lớp): <strong>{{ zaloChats.size }}/50</strong>
              </span>
              <small class="text-muted">Gói miễn phí của Zalo Bot: tối đa khoảng 50 người</small>
            </div>

            <div *ngIf="loading" class="loading-state">Đang tải...</div>

            <table class="table" *ngIf="!loading && students.length > 0">
              <thead>
                <tr>
                  <th>Họ tên</th>
                  <th>Số điện thoại</th>
                  <th>Lớp</th>
                  <th>Nhóm</th>
                  <th>Zalo</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let s of students">
                  <td>
                    <strong>{{ s.fullName }}</strong>
                  </td>
                  <td>
                    <span *ngIf="s.phone">{{ s.phone }}</span>
                    <span *ngIf="!s.phone" class="text-muted">—</span>
                  </td>
                  <td>{{ s.className }}</td>
                  <td>{{ getGroupName(s.groupId) }}</td>
                  <td>
                    <!-- Bật thông báo Zalo (CONTEXT.md) -->
                    <span *ngIf="zaloChats.get(s.uid) as z; else noZalo" class="zalo-on">
                      <verified-badge [size]="20" />
                      <span class="zalo-name">{{ z.zaloName || 'Đã bật' }}</span>
                      <button class="zalo-off" (click)="unlinkZalo(s)" [disabled]="unlinkingId === s.uid">Tắt</button>
                    </span>
                    <ng-template #noZalo><span class="text-muted">–</span></ng-template>
                  </td>
                  <td>
                    <div class="td-actions">
                      <button
                        class="btn btn-outline"
                        (click)="startEdit(s)"
                      >
                        Sửa
                      </button>
                      <button class="btn btn-danger" (click)="confirmDelete(s)">
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <div class="empty-state" *ngIf="!loading && students.length === 0">
              Chưa có học sinh nào trong nhóm này.
            </div>
          </div>
        </div>
      </main>
    </div>

    <div class="dialog-overlay" *ngIf="deleteTarget" (click)="cancelDelete()">
      <div class="dialog" (click)="$event.stopPropagation()">
        <h3>Xác nhận xóa</h3>
        <p>
          Bạn có chắc chắn muốn xóa học sinh
          <strong>{{ deleteTarget.fullName }}</strong
          >? Hành động này không thể hoàn tác.
        </p>
        <div class="dialog-actions">
          <button class="btn btn-outline" (click)="cancelDelete()">Hủy</button>
          <button class="btn btn-danger" (click)="executeDelete()">Xóa</button>
        </div>
      </div>
    </div>

    <div class="dialog-overlay" *ngIf="editTarget" (click)="cancelEdit()">
      <div class="dialog" (click)="$event.stopPropagation()">
        <h3>Sửa thông tin học sinh</h3>
        <div class="form-group">
          <label>Họ tên</label>
          <input
            class="form-input"
            [(ngModel)]="editFullName"
            placeholder="Nhập họ tên..."
          />
        </div>
        <div class="form-group">
          <label>Số điện thoại</label>
          <input
            class="form-input"
            type="tel"
            [(ngModel)]="editPhone"
            (keypress)="onPhoneKeyPress($event)"
            maxlength="10"
            placeholder="0912345678"
          />
          <div
            class="field-error"
            *ngIf="editPhone && !isValidPhone(editPhone)"
          >
            SĐT phải gồm 10 chữ số (bắt đầu bằng số 0)
          </div>
        </div>
        <div class="dialog-actions">
          <button class="btn btn-outline" (click)="cancelEdit()">Hủy</button>
          <button
            class="btn btn-primary"
            [disabled]="!canSaveEdit() || editing"
            (click)="saveEdit()"
          >
            {{ editing ? 'Đang lưu...' : 'Lưu' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class StudentManagementComponent implements OnInit {
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);
  private router = inject(Router);

  classes: SchoolClass[] = [];
  allGroups: Group[] = [];
  filteredGroups: Group[] = [];
  students: Student[] = [];
  selectedClassId = '';
  selectedGroupId = '';
  loading = false;
  saving = false;
  deleteTarget: Student | null = null;
  editTarget: Student | null = null;
  editFullName = '';
  editPhone = '';
  editing = false;

  newStudent = { fullName: '', phone: '' };

  userFullName = '';
  userSubject = '';

  onPhoneKeyPress(event: KeyboardEvent): void {
    const char = event.key;
    if (
      !/^[0-9]$/.test(char) &&
      char !== 'Backspace' &&
      char !== 'Delete' &&
      char !== 'Tab' &&
      char !== 'ArrowLeft' &&
      char !== 'ArrowRight'
    ) {
      event.preventDefault();
    }
  }

  isValidPhone(phone: string): boolean {
    return /^0[0-9]{9}$/.test(phone ? phone.trim() : '');
  }

  canAddStudent(): boolean {
    return (
      !!this.newStudent.fullName.trim() &&
      this.isValidPhone(this.newStudent.phone) &&
      !!this.selectedGroupId &&
      !!this.selectedClassId
    );
  }

  canSaveEdit(): boolean {
    return (
      !!this.editFullName.trim() &&
      this.isValidPhone(this.editPhone)
    );
  }

  ngOnInit(): void {
    const profile = this.authService.currentProfile;
    if (profile) {
      this.userFullName = profile.fullName;
      this.userSubject = profile.subject || '';
    }

    this.firestoreService.getClasses().subscribe((classesData) => {
      this.classes = classesData;
    });

    this.firestoreService.getAllGroups().subscribe((groupsData) => {
      this.allGroups = groupsData;
    });
  }

  onClassChange(): void {
    this.selectedGroupId = '';
    this.students = [];
    if (!this.selectedClassId) {
      this.filteredGroups = [];
      return;
    }
    this.filteredGroups = this.allGroups.filter(
      (g) => g.classId === this.selectedClassId,
    );
  }

  onGroupChange(): void {
    if (!this.selectedGroupId) {
      this.students = [];
      return;
    }
    this.loadStudents();
  }

  /** Làm mới danh sách học sinh của nhóm đang chọn (đọc máy chủ, cập nhật bản lưu). */
  refresh = async (): Promise<void> => {
    const groupId = this.selectedGroupId;
    const data = await firstValueFrom(this.firestoreService.getStudentsByGroup(groupId));
    this.saveStudents(groupId, data);
    if (groupId === this.selectedGroupId) this.students = data;
    await this.loadZaloChats(true);
  };

  /** Giờ đọc máy chủ của danh sách đang hiện, cho nút Làm mới hiện "Cập nhật lúc …". */
  studentsAt: number | null = null;

  private saveStudents(groupId: string, data: Student[]): void {
    saveSnapshot(`students:${groupId}`, withoutAvatars(data));
    if (groupId === this.selectedGroupId) this.studentsAt = snapshotSavedAt(`students:${groupId}`);
  }

  /** Học sinh đã Bật thông báo Zalo (mọi lớp): mã học sinh → tên Zalo. */
  zaloChats = new Map<string, { zaloName: string }>();
  unlinkingId = '';

  get groupZaloCount(): number {
    return this.students.filter((s) => this.zaloChats.has(s.uid)).length;
  }

  /** Ai đã bật Zalo: lưu trên máy, mỗi ngày đọc một lần; force: đọc lại (Làm mới, vừa tắt hộ). */
  async loadZaloChats(force = false): Promise<void> {
    const saved = loadSnapshot<[string, { zaloName: string }][]>('zalo-chats');
    if (saved) this.zaloChats = new Map(saved);
    if (saved && !force && isSavedToday('zalo-chats')) return;
    try {
      this.zaloChats = await this.firestoreService.getZaloChats();
      saveSnapshot('zalo-chats', [...this.zaloChats]);
    } catch {
      // không đọc được thì coi như chưa ai bật
    }
  }

  /** Giáo viên tắt hộ thông báo Zalo của một em (im lặng, bot không nhắn). */
  async unlinkZalo(s: Student): Promise<void> {
    if (!confirm(`Tắt thông báo Zalo của ${s.fullName}?`)) return;
    this.unlinkingId = s.uid;
    try {
      await this.firestoreService.unlinkZalo(s.uid);
      await this.loadZaloChats(true);
    } catch (err: any) {
      alert('Lỗi khi tắt: ' + (err?.message || ''));
    } finally {
      this.unlinkingId = '';
    }
  }

  /**
   * Hiện danh sách học sinh lần trước của nhóm (lưu trên máy); đã đọc trong hôm nay thì thôi (ADR 0012).
   * force: vừa thêm/sửa/xoá học sinh, đọc lại.
   */
  loadStudents(force = false): void {
    this.loadZaloChats();
    const groupId = this.selectedGroupId;
    const key = `students:${groupId}`;
    const snap = loadSnapshot<Student[]>(key);
    this.studentsAt = snapshotSavedAt(key);
    if (snap) this.students = snap;
    if (snap && !force && isSavedToday(key)) return;
    this.loading = !snap;
    this.firestoreService.getStudentsByGroup(groupId).subscribe({
      next: (data) => {
        this.saveStudents(groupId, data);
        if (groupId === this.selectedGroupId) this.students = data;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  async addStudent(): Promise<void> {
    if (!this.canAddStudent()) {
      return;
    }

    this.saving = true;
    try {
      const classDoc = this.classes.find((c) => c.id === this.selectedClassId);
      const className = classDoc?.name || '';

      await this.firestoreService.createStudentDoc('', {
        fullName: this.newStudent.fullName.trim().toUpperCase(),
        phone: this.newStudent.phone.trim(),
        className,
        groupId: this.selectedGroupId,
        username: '',
        mustChangePassword: false,
      });

      this.newStudent = { fullName: '', phone: '' };
      this.loadStudents(true);
    } catch (err: any) {
      alert('Lỗi khi tạo học sinh: ' + (err.message || 'Không xác định'));
    } finally {
      this.saving = false;
    }
  }

  confirmDelete(s: Student): void {
    this.deleteTarget = s;
  }

  cancelDelete(): void {
    this.deleteTarget = null;
  }

  executeDelete(): void {
    if (!this.deleteTarget) return;
    this.firestoreService
      .deleteStudentCascade(this.deleteTarget.uid)
      .then(() => {
        this.deleteTarget = null;
        this.loadStudents(true);
      });
  }

  startEdit(s: Student): void {
    this.editTarget = s;
    this.editFullName = s.fullName;
    this.editPhone = s.phone || '';
  }

  cancelEdit(): void {
    this.editTarget = null;
    this.editFullName = '';
    this.editPhone = '';
  }

  saveEdit(): void {
    if (!this.editTarget || !this.canSaveEdit()) return;
    this.editing = true;
    this.firestoreService
      .updateStudent(this.editTarget.uid, {
        fullName: this.editFullName.trim().toUpperCase(),
        phone: this.editPhone.trim(),
      })
      .then(() => {
        this.editTarget = null;
        this.editFullName = '';
        this.editPhone = '';
        this.editing = false;
        this.loadStudents(true);
      })
      .catch((err: any) => {
        alert('Lỗi khi cập nhật học sinh: ' + (err.message || 'Không xác định'));
        this.editing = false;
      });
  }

  getGroupName(groupId: string): string {
    return this.allGroups.find((g) => g.id === groupId)?.name || groupId;
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/role-select']);
  }
}
