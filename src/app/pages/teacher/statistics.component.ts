import { Component, inject, OnInit, OnDestroy, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { FirestoreService } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { TeacherNotificationBellComponent } from '../../shared/components/teacher-notification-bell.component';
import { RefreshButtonComponent } from '../../shared/components/refresh-button.component';
import { SchoolClass, Group, Student, Assignment } from '../../models';
import { firstValueFrom, forkJoin, map, switchMap, of } from 'rxjs';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import {
  attemptsLine,
  attemptsOf,
  bestAttempt,
  bestCell,
  formatAttemptScore,
  rankStudentRows,
  ScopedStudentRow,
  StudentGradeRow,
  studentScope,
} from './statistics-ranking';
import { bestScore } from '../../shared/score';
import { isSavedToday, loadSnapshot, saveSnapshot, snapshotSavedAt, withoutAvatars } from '../../shared/page-cache';

/** Bản lưu bảng thống kê của một nhóm (ADR 0012). */
interface StatsSnap {
  assignments: Assignment[];
  students: Student[];
  studentRows: StudentGradeRow[];
}

@Component({
  selector: 'app-statistics',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NavbarComponent, TeacherNotificationBellComponent, RefreshButtonComponent],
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
        max-width: 1400px;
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
        align-items: flex-end;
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

      .form-select,
      .form-input {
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

      .filters-divider {
        width: 100%;
        height: 1px;
        background: #e2e8f0;
        margin: 12px 0 4px;
      }

      .filter-label-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.8rem;
        font-weight: 600;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-bottom: 8px;
        margin-top: 4px;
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
        display: inline-flex;
        align-items: center;
        gap: 6px;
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

      .btn-success {
        background: #16a34a;
        color: #fff;

        &:hover {
          background: #15803d;
        }

        &:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
      }

      .btn-pdf {
        background: #dc2626;
        color: #fff;

        &:hover {
          background: #b91c1c;
        }

        &:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
      }

      .export-bar {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        padding: 14px 24px;
      }

      /* ── Table ── */
      .table-wrapper {
        overflow-x: auto;
      }

      .table {
        border-collapse: collapse;
        table-layout: fixed;

        th,
        td {
          padding: 10px 14px;
          text-align: center;
          border: 2px solid #000;
          font-size: 0.9rem;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        th {
          color: #1e293b;
          font-weight: 700;
          font-size: 0.8rem;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          background: #e5e7eb;
          position: relative;
          user-select: none;
        }

        /* Assignment title headers: allow wrapping by height */
        th.th-assignment {
          white-space: normal;
          word-break: break-word;
          text-overflow: clip;
          overflow: hidden;
          vertical-align: middle;
          line-height: 1.3;
        }

        td {
          color: #334155;

          &:first-child {
            text-align: left;
            font-weight: 500;
            position: relative; /* needed for row-resize-handle */
          }
        }
      }

      /* Column resize handle (horizontal drag) */
      .resize-handle {
        position: absolute;
        right: 0;
        top: 0;
        bottom: 0;
        width: 6px;
        cursor: col-resize;
        background: transparent;
        transition: background 0.15s;

        &:hover,
        &.active {
          background: rgba(37, 99, 235, 0.4);
        }
      }

      /* Row resize handle (vertical drag) — sits at bottom of first td */
      .row-resize-handle {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 6px;
        cursor: row-resize;
        background: transparent;
        transition: background 0.15s;
        z-index: 1;

        &:hover,
        &.active {
          background: rgba(37, 99, 235, 0.4);
        }
      }

      .score-cell {
        font-weight: 600;
      }

      .score-high {
        color: #16a34a;
      }

      .score-mid {
        color: #d97706;
      }

      .score-low {
        color: #ef4444;
      }

      .score-na {
        color: #94a3b8;
        font-style: italic;
      }

      /* Khối các lần nộp nằm giữa ô, nhưng các dòng "Lần N" căn trái để thẳng hàng */
      .attempt-list {
        display: inline-block;
        text-align: left;
      }

      .attempt-line {
        font-weight: 500;
        line-height: 1.5;
      }

      /* Điểm của một Lần nộp: rê chuột nổi bật, bấm mở trang chấm lần đó ở tab mới */
      .score-link {
        cursor: pointer;
        display: inline-block;
        border-radius: 6px;
        padding: 0 3px;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      /* Ô Điểm cao nhất còn Lần nộp chờ chấm */
      .score-pending {
        color: #ea580c;
        font-weight: 800;
      }
      /* Dòng "Lần N: điểm" vẫn mỗi lần một dòng, phóng to từ mép trái */
      .attempt-line.score-link {
        display: block;
        transform-origin: left center;
      }
      .score-link:hover {
        transform: scale(1.2);
        font-weight: 800;
        color: #2563eb !important;
        background: #eff6ff;
      }

      .attempt-best {
        font-weight: 800;
        color: #1e293b;
      }

      .mode-toggle {
        display: flex;
        gap: 20px;
        flex-wrap: wrap;
        font-size: 0.95rem;
        color: #334155;

        label {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
        }
      }

      .avg-cell {
        font-weight: 700;
        color: #2563eb;
        font-size: 1rem;
      }

      .summary-bar {
        display: flex;
        gap: 20px;
        margin-bottom: 20px;
        flex-wrap: wrap;
      }

      .summary-item {
        background: #fff;
        border-radius: 10px;
        padding: 16px 20px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        font-size: 0.9rem;
        color: #64748b;

        strong {
          display: block;
          font-size: 1.4rem;
          color: #1e293b;
          margin-bottom: 4px;
        }
      }

      .empty-state {
        text-align: center;
        padding: 40px 20px;
        color: #94a3b8;
        font-size: 0.95rem;
      }

      .loading-state {
        text-align: center;
        padding: 40px;
        color: #64748b;
      }

      /* PDF capture area header */
      .pdf-header {
        padding: 16px 20px 8px;
        background: #fff;

        .pdf-title {
          font-size: 1.15rem;
          font-weight: 700;
          color: #1e293b;
          margin: 0 0 4px;
        }

        .pdf-subtitle {
          font-size: 0.85rem;
          color: #64748b;
          margin: 0;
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
        .filters-row {
          flex-direction: column;
        }
        .form-group {
          min-width: 100%;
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
          <a class="nav-item" routerLink="/teacher/students">Quản lý học sinh</a>
          <a class="nav-item" routerLink="/teacher/assignments">Bài tập</a>
          <a class="nav-item" routerLink="/teacher/discussions">Thảo luận</a>
          <a class="nav-item active" routerLink="/teacher/statistics">Thống kê</a>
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
          <app-refresh-button [action]="refresh" [disabled]="!selectedGroupId" [dataAt]="statsAt" />
          <h1>Thống kê</h1>
        </div>

        <div class="content">
          <!-- Filter card -->
          <div class="card">
            <h3 class="card-title">Bộ lọc</h3>
            <div class="filters-row">
              <div class="form-group">
                <label>Lớp</label>
                <select class="form-select" [(ngModel)]="selectedClassId" (change)="onClassChange()">
                  <option value="">-- Chọn lớp --</option>
                  <option *ngFor="let c of classes" [value]="c.id">{{ c.name }}</option>
                </select>
              </div>
              <div class="form-group">
                <label>Nhóm</label>
                <select class="form-select" [(ngModel)]="selectedGroupId" (change)="onGroupChange()">
                  <option value="">-- Chọn nhóm --</option>
                  <option *ngFor="let g of filteredGroups" [value]="g.id">{{ g.name }}</option>
                </select>
              </div>
              <div class="form-group">
                <label>Học sinh</label>
                <select
                  class="form-select"
                  [(ngModel)]="selectedStudentId"
                  (change)="onStudentChange()"
                  [disabled]="!selectedGroupId"
                >
                  <option value="">Tất cả học sinh</option>
                  <option *ngFor="let s of students" [value]="s.uid">{{ s.fullName }}</option>
                </select>
              </div>
            </div>

            <!-- Date range filter -->
            <div *ngIf="selectedGroupId" style="margin-top: 16px;">
              <div class="filters-divider"></div>
              <div class="filter-label-row">
                <span>📅</span> Lọc bài tập theo ngày buổi học
              </div>
              <div class="filters-row">
                <div class="form-group">
                  <label>Từ ngày</label>
                  <input
                    type="date"
                    class="form-input"
                    [(ngModel)]="filterFromDate"
                    (change)="applyDateFilter()"
                  />
                </div>
                <div class="form-group">
                  <label>Đến ngày</label>
                  <input
                    type="date"
                    class="form-input"
                    [(ngModel)]="filterToDate"
                    (change)="applyDateFilter()"
                  />
                </div>
                <div class="form-group" style="flex: 0; min-width: auto; align-self: flex-end;">
                  <button class="btn btn-primary" (click)="clearDateFilter()" style="height: 42px;">
                    Xoá bộ lọc ngày
                  </button>
                </div>
              </div>

              <div class="filters-divider"></div>
              <div class="filter-label-row">Hiển thị điểm</div>
              <div class="mode-toggle">
                <label>
                  <input type="radio" name="scoreMode" [value]="false" [(ngModel)]="showAllAttempts" (change)="onModeChange()" />
                  Điểm cao nhất
                </label>
                <label>
                  <input type="radio" name="scoreMode" [value]="true" [(ngModel)]="showAllAttempts" (change)="onModeChange()" />
                  Mọi lần nộp
                </label>
              </div>
            </div>
          </div>

          <div *ngIf="selectedGroupId && !loading">
            <!-- Summary -->
            <div class="summary-bar">
              <div class="summary-item" *ngIf="!selectedStudentId">
                <strong>{{ studentRows.length }}</strong>
                Học sinh
              </div>
              <div class="summary-item" *ngIf="selectedStudentId && tableRows[0] as row">
                <strong>{{ row.gradedCount }}/{{ tableAssignments.length }}</strong>
                Bài có điểm
              </div>
              <div class="summary-item">
                <strong>{{ tableAssignments.length }}</strong>
                Bài tập{{ filterFromDate || filterToDate ? ' (đã lọc)' : '' }}
              </div>
              <div class="summary-item">
                <strong>{{ overallAverage }}</strong>
                {{ selectedStudentId ? 'Điểm TB' : 'Điểm TB toàn nhóm' }}
              </div>
            </div>

            <!-- Export buttons -->
            <div class="card" style="padding: 0;">
              <div class="export-bar">
                <button
                  id="btn-export-img"
                  class="btn btn-success"
                  (click)="exportPNG()"
                  [disabled]="exporting"
                >
                  <span>🖼️</span>
                  {{ exporting ? 'Đang xuất...' : 'Xuất Ảnh PNG' }}
                </button>
                <button
                  id="btn-export-pdf"
                  class="btn btn-pdf"
                  (click)="exportPDF()"
                  [disabled]="exporting"
                >
                  <span>📄</span>
                  {{ exporting ? 'Đang xuất...' : 'Xuất PDF' }}
                </button>
              </div>
            </div>

            <!-- Grade table card — this area is captured for export -->
            <div class="card" style="padding: 0; overflow: hidden;">
              <div id="grade-table-container" #gradeTableContainer>
                <!-- Header shown in PDF/PNG -->
                <div class="pdf-header">
                  <p class="pdf-title">
                    Bảng điểm chi tiết —
                    <ng-container *ngIf="selectedStudentName">{{ selectedStudentName }} — </ng-container>
                    {{ selectedClassName }} / {{ selectedGroupName }}
                  </p>
                  <p class="pdf-subtitle" *ngIf="filterFromDate || filterToDate">
                    Khoảng thời gian:
                    {{ filterFromDate || '...' }} → {{ filterToDate || '...' }}
                  </p>
                </div>

                <div class="table-wrapper" *ngIf="tableRows.length > 0 && tableAssignments.length > 0" style="padding: 0 20px 20px;">
                  <table
                    class="table"
                    [style.width]="tableWidth + 'px'"
                    #gradeTable
                  >
                    <thead>
                      <tr [style.height]="headerHeight + 'px'">
                        <!-- Student name column -->
                        <th [style.width]="columnWidths[0] + 'px'" [style.min-width]="columnWidths[0] + 'px'">
                          Học sinh
                          <!-- Column width resize -->
                          <div
                            class="resize-handle"
                            [class.active]="resizingColIndex === 0"
                            (mousedown)="startResize($event, 0)"
                          ></div>
                          <!-- Header row height resize -->
                          <div
                            class="row-resize-handle"
                            [class.active]="resizingHeader"
                            (mousedown)="startHeaderResize($event)"
                          ></div>
                        </th>
                        <!-- Assignment columns -->
                        <th
                          *ngFor="let a of tableAssignments; let i = index"
                          class="th-assignment"
                          [style.width]="columnWidths[i + 1] + 'px'"
                          [style.min-width]="columnWidths[i + 1] + 'px'"
                          [title]="a.title + ' (' + a.sessionDate + ')'"
                        >
                          {{ a.title }}
                          <div
                            class="resize-handle"
                            [class.active]="resizingColIndex === i + 1"
                            (mousedown)="startResize($event, i + 1)"
                          ></div>
                        </th>
                        <!-- Average column -->
                        <th [style.width]="columnWidths[tableAssignments.length + 1] + 'px'" [style.min-width]="columnWidths[tableAssignments.length + 1] + 'px'">
                          Trung bình
                          <div
                            class="resize-handle"
                            [class.active]="resizingColIndex === tableAssignments.length + 1"
                            (mousedown)="startResize($event, tableAssignments.length + 1)"
                          ></div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr *ngFor="let row of tableRows">
                        <td>{{ row.studentName }}</td>
                        <td *ngFor="let g of row.filteredGrades" class="score-cell" [title]="showAllAttempts ? attemptsLine(g.attempts) : ''">
                          <ng-container *ngIf="showAllAttempts && selectedStudentId">
                            <div *ngIf="g.attempts.length === 0" class="score-na">-</div>
                            <div class="attempt-list" *ngIf="g.attempts.length > 0">
                              <div
                                *ngFor="let a of g.attempts"
                                class="attempt-line"
                                [class.attempt-best]="a.score !== null && a.score === g.score"
                                [class.score-link]="!!a.submissionId"
                                [title]="a.submissionId ? 'Mở trang chấm Lần ' + a.attempt : ''"
                                (click)="openAttempt(a)"
                              >
                                Lần {{ a.attempt }}: {{ formatAttemptScore(a.score) }}
                              </div>
                            </div>
                          </ng-container>
                          <ng-container *ngIf="showAllAttempts && !selectedStudentId">
                            <span *ngIf="g.attempts.length === 0">-</span>
                            <ng-container *ngFor="let a of g.attempts; let last = last">
                              <span
                                [class.score-link]="!!a.submissionId"
                                [title]="a.submissionId ? 'Mở trang chấm Lần ' + a.attempt : ''"
                                (click)="openAttempt(a)"
                              >{{ formatAttemptScore(a.score) }}</span>{{ last ? '' : ' → ' }}
                            </ng-container>
                          </ng-container>
                          <!-- Điểm cao nhất: "chấm" khi còn lần chờ, điểm cao nhất, hoặc "-" (CONTEXT.md, Chế độ hiển thị điểm) -->
                          <ng-container *ngIf="!showAllAttempts">
                            <ng-container *ngIf="bestCell(g.attempts, g.score) as c">
                              <span
                                [class.score-high]="c.kind === 'score' && g.score! >= 8"
                                [class.score-mid]="c.kind === 'score' && g.score! >= 5 && g.score! < 8"
                                [class.score-low]="c.kind === 'score' && g.score! < 5"
                                [class.score-pending]="c.kind === 'pending'"
                                [class.score-na]="c.kind === 'ungraded' || c.kind === 'none'"
                                [class.score-link]="!!c.attempt"
                                [title]="c.attempt ? 'Mở trang chấm Lần ' + c.attempt.attempt : ''"
                                (click)="openAttempt(c.attempt)"
                              >{{ c.kind === 'score' ? g.score : c.kind === 'pending' ? 'chấm' : '-' }}</span>
                            </ng-container>
                          </ng-container>
                        </td>
                        <td>
                          <span class="avg-cell" *ngIf="row.filteredAverage !== null">{{ row.filteredAverage }}</span>
                          <span class="score-na" *ngIf="row.filteredAverage === null">-</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div class="empty-state" *ngIf="studentRows.length === 0" style="padding: 40px 20px;">
                  Không có dữ liệu điểm cho nhóm này.
                </div>
                <div
                  class="empty-state"
                  *ngIf="studentRows.length > 0 && tableAssignments.length === 0"
                  style="padding: 40px 20px;"
                >
                  Không có bài nào trong phạm vi.
                </div>
              </div>
            </div>
          </div>

          <div class="loading-state" *ngIf="loading">Đang tải dữ liệu...</div>
        </div>
      </main>
    </div>
  `,
})
export class StatisticsComponent implements OnInit, OnDestroy {
  @ViewChild('gradeTableContainer') gradeTableContainerRef!: ElementRef<HTMLElement>;

  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);
  private router = inject(Router);

  classes: SchoolClass[] = [];
  allGroups: Group[] = [];
  filteredGroups: Group[] = [];
  selectedClassId = '';
  selectedGroupId = '';
  loading = false;
  exporting = false;

  assignments: Assignment[] = [];
  students: Student[] = [];
  studentRows: StudentGradeRow[] = [];

  /** "" là Bảng điểm nhóm; uid một em là Bảng điểm học sinh của em đó. */
  selectedStudentId = '';
  /** Bài bị ẩn của học sinh đang chọn. */
  private hiddenIds: string[] = [];
  /** Chế độ hiển thị điểm: false là Điểm cao nhất, true là Mọi lần nộp. */
  showAllAttempts = false;

  readonly attemptsLine = attemptsLine;
  readonly bestAttempt = bestAttempt;
  readonly bestCell = bestCell;

  /** Mở trang chấm đúng Lần nộp đó ở tab mới. */
  openAttempt(a?: { submissionId?: string }): void {
    if (!a?.submissionId) return;
    const url = this.router.createUrlTree(['/teacher/grade', a.submissionId]).toString();
    window.open(url, '_blank');
  }
  readonly formatAttemptScore = formatAttemptScore;

  // Date filter
  filterFromDate = '';
  filterToDate = '';

  // Column resize
  columnWidths: number[] = [];
  resizingColIndex = -1;
  private resizeStartX = 0;
  private resizeStartWidth = 0;
  private mouseMoveListener!: (e: MouseEvent) => void;
  private mouseUpListener!: (e: MouseEvent) => void;

  // Header row height resize
  headerHeight = 44;
  resizingHeader = false;
  private headerResizeStartY = 0;
  private headerResizeStartHeight = 0;
  private rowMouseMoveListener!: (e: MouseEvent) => void;
  private rowMouseUpListener!: (e: MouseEvent) => void;

  userFullName = '';
  userSubject = '';

  // ── Derived getters ──────────────────────────────────────────

  get selectedClassName(): string {
    return this.classes.find(c => c.id === this.selectedClassId)?.name ?? '';
  }

  get selectedGroupName(): string {
    return this.allGroups.find(g => g.id === this.selectedGroupId)?.name ?? '';
  }

  get selectedStudentName(): string {
    return this.students.find(s => s.uid === this.selectedStudentId)?.fullName ?? '';
  }

  get filteredAssignments(): Assignment[] {
    if (!this.filterFromDate && !this.filterToDate) return this.assignments;

    return this.assignments.filter(a => {
      const d = a.sessionDate;
      if (this.filterFromDate && d < this.filterFromDate) return false;
      if (this.filterToDate && d > this.filterToDate) return false;
      return true;
    });
  }

  /** Cột của bảng đang hiện: Bảng điểm học sinh bỏ thêm các Bài bị ẩn của em đó. */
  get tableAssignments(): Assignment[] {
    if (!this.selectedStudentId) return this.filteredAssignments;
    const scope = new Set(studentScope(this.filteredAssignments.map(a => a.id), this.hiddenIds));
    return this.filteredAssignments.filter(a => scope.has(a.id));
  }

  get tableRows(): ScopedStudentRow[] {
    const rows = this.selectedStudentId
      ? this.studentRows.filter(r => r.studentId === this.selectedStudentId)
      : this.studentRows;
    return rankStudentRows(rows, this.tableAssignments.map(a => a.id));
  }

  get tableWidth(): number {
    return this.columnWidths.reduce((sum, w) => sum + w, 0);
  }

  get overallAverage(): string {
    const rows = this.tableRows;
    const allScores = rows
      .filter(r => r.filteredAverage !== null)
      .map(r => r.filteredAverage as number);
    if (allScores.length === 0) return 'N/A';
    const avg = allScores.reduce((s, v) => s + v, 0) / allScores.length;
    return avg.toFixed(1);
  }

  // ── Lifecycle ────────────────────────────────────────────────

  ngOnInit(): void {
    const profile = this.authService.currentProfile;
    if (profile) {
      this.userFullName = profile.fullName;
      this.userSubject = profile.subject || '';
    }

    this.firestoreService.getClasses().subscribe(classesData => {
      this.classes = classesData;
    });

    this.firestoreService.getAllGroups().subscribe(groupsData => {
      this.allGroups = groupsData;
    });
  }

  ngOnDestroy(): void {
    this.cleanupResizeListeners();
    this.cleanupRowResizeListeners();
  }

  // ── Filter handlers ──────────────────────────────────────────

  onClassChange(): void {
    this.selectedGroupId = '';
    this.selectedStudentId = '';
    this.hiddenIds = [];
    this.students = [];
    this.studentRows = [];
    this.assignments = [];
    this.filterFromDate = '';
    this.filterToDate = '';
    if (!this.selectedClassId) {
      this.filteredGroups = [];
      return;
    }
    this.filteredGroups = this.allGroups.filter(g => g.classId === this.selectedClassId);
  }

  onGroupChange(): void {
    this.selectedStudentId = '';
    this.hiddenIds = [];
    if (!this.selectedGroupId) {
      this.students = [];
      this.studentRows = [];
      this.assignments = [];
      return;
    }
    this.filterFromDate = '';
    this.filterToDate = '';
    this.loadStatistics();
  }

  onStudentChange(): void {
    this.hiddenIds = [];
    this.initColumnWidths();
    const uid = this.selectedStudentId;
    if (!uid) return;
    this.firestoreService.getHiddenAssignmentIds(uid).subscribe(ids => {
      if (this.selectedStudentId !== uid) return;
      this.hiddenIds = ids;
      this.initColumnWidths();
    });
  }

  onModeChange(): void {
    this.fitAttemptColumns();
  }

  applyDateFilter(): void {
    // Reactive — filteredAssignments getter handles it automatically.
    // Re-initialize column widths when filter changes column count
    this.initColumnWidths();
  }

  clearDateFilter(): void {
    this.filterFromDate = '';
    this.filterToDate = '';
    this.initColumnWidths();
  }

  // ── Data loading ─────────────────────────────────────────────

  /** Giờ đọc máy chủ của bảng đang hiện, cho nút Làm mới hiện "Cập nhật lúc …". */
  statsAt: number | null = null;

  private statsKey(groupId = this.selectedGroupId): string {
    return `stats:${groupId}`;
  }

  /**
   * Hiện bảng thống kê lần trước của nhóm (lưu trên máy). Đã đọc trong hôm nay thì thôi: cả nhóm có thể tới
   * gần nghìn lượt đọc (ADR 0012). Điểm mới chấm chỉ hiện khi bấm Làm mới.
   */
  loadStatistics(force = false): void {
    const groupId = this.selectedGroupId;
    const snap = loadSnapshot<StatsSnap>(this.statsKey(groupId));
    this.statsAt = snapshotSavedAt(this.statsKey(groupId));
    if (snap) this.applyStats(snap);
    if (snap && !force && isSavedToday(this.statsKey(groupId))) {
      this.loading = false;
      return;
    }
    this.loading = !snap;
    this.fetchStatistics().subscribe({
      next: () => { this.loading = false; },
      error: () => { this.loading = false; },
    });
  }

  private applyStats(snap: StatsSnap): void {
    this.assignments = snap.assignments;
    this.students = snap.students;
    this.studentRows = snap.studentRows;
    if (!this.students.some(s => s.uid === this.selectedStudentId)) this.selectedStudentId = '';
    this.initColumnWidths();
  }

  /** Lưu bảng đã tính (không lưu từng lần nộp, điểm gốc) để bản lưu nhỏ. */
  private saveStats(groupId: string): void {
    saveSnapshot(this.statsKey(groupId), {
      assignments: this.assignments,
      students: withoutAvatars(this.students),
      studentRows: this.studentRows,
    } satisfies StatsSnap);
    if (groupId === this.selectedGroupId) this.statsAt = snapshotSavedAt(this.statsKey(groupId));
  }

  /** Làm mới bảng thống kê của nhóm đang chọn, giữ nguyên bảng cũ trong lúc tải. */
  refresh = (): Promise<void> =>
    firstValueFrom(this.fetchStatistics(), { defaultValue: undefined });

  private fetchStatistics() {
    const groupId = this.selectedGroupId;
    return forkJoin([
      this.firestoreService.getAssignmentsByGroup(this.selectedGroupId),
      this.firestoreService.getStudentsByGroup(this.selectedGroupId),
      this.firestoreService.getHiddenAssignmentIds(this.selectedStudentId),
    ])
      .pipe(
        switchMap(([assignments, students, hiddenIds]) => {
          this.assignments = assignments;
          this.students = students;
          this.hiddenIds = hiddenIds;
          if (!students.some(s => s.uid === this.selectedStudentId)) this.selectedStudentId = '';

          if (assignments.length === 0 || students.length === 0) {
            this.studentRows = students.map(s => ({
              studentId: s.uid,
              studentName: s.fullName,
              grades: assignments.map(a => ({ assignmentId: a.id, score: null, attempts: [] })),
              average: null,
            }));
            this.initColumnWidths();
            this.saveStats(groupId);
            return of(void 0);
          }

          const ids = assignments.map(a => a.id);
          return forkJoin([
            this.firestoreService.getGradesByAssignmentIds(ids),
            this.firestoreService.getSubmissionsByAssignmentIds(ids),
          ]).pipe(
            map(([grades, submissions]) => {
              const key = (studentId: string, assignmentId: string) => `${studentId}|${assignmentId}`;
              const gradesByKey = groupBy(grades, g => key(g.studentId, g.assignmentId));
              const submissionsByKey = groupBy(submissions, s => key(s.studentId, s.assignmentId));

              this.studentRows = students.map(s => {
                const grades = assignments.map(a => {
                  const sg = gradesByKey.get(key(s.uid, a.id)) ?? [];
                  const ss = submissionsByKey.get(key(s.uid, a.id)) ?? [];
                  return { assignmentId: a.id, score: bestScore(sg.map(g => g.scoreValue)), attempts: attemptsOf(ss, sg) };
                });
                const validScores = grades.filter(g => g.score !== null).map(g => g.score as number);
                const average =
                  validScores.length > 0
                    ? +(validScores.reduce((sum, sc) => sum + sc, 0) / validScores.length).toFixed(1)
                    : null;
                return { studentId: s.uid, studentName: s.fullName, grades, average };
              });

              this.initColumnWidths();
              this.saveStats(groupId);
            }),
          );
        }),
      );
  }

  // ── Column resize ────────────────────────────────────────────

  private initColumnWidths(): void {
    const numCols = this.tableAssignments.length + 2; // name + assignments + avg
    const currentLen = this.columnWidths.length;
    if (currentLen === numCols) {
      this.fitAttemptColumns();
      return;
    }

    const newWidths: number[] = [];
    newWidths.push(currentLen > 0 ? this.columnWidths[0] : 180); // student name
    for (let i = 1; i <= numCols - 2; i++) {
      newWidths.push(currentLen > i ? this.columnWidths[i] : 110);
    }
    newWidths.push(currentLen > 0 ? this.columnWidths[currentLen - 1] : 100); // avg
    this.columnWidths = newWidths;
    this.fitAttemptColumns();
  }

  /** Bảng điểm nhóm ở chế độ Mọi lần nộp: nới cột bài cho vừa chuỗi "6 → 8 → 9" dài nhất. */
  private fitAttemptColumns(): void {
    if (!this.showAllAttempts || this.selectedStudentId) return;
    const rows = this.tableRows;
    this.columnWidths = this.columnWidths.map((w, i) => {
      if (i === 0 || i > this.tableAssignments.length) return w;
      const longest = Math.max(0, ...rows.map(r => attemptsLine(r.filteredGrades[i - 1]?.attempts ?? []).length));
      return Math.max(w, longest * 9 + 30);
    });
  }

  startResize(event: MouseEvent, colIndex: number): void {
    event.preventDefault();
    this.resizingColIndex = colIndex;
    this.resizeStartX = event.clientX;
    this.resizeStartWidth = this.columnWidths[colIndex];

    this.mouseMoveListener = (e: MouseEvent) => {
      const delta = e.clientX - this.resizeStartX;
      const newWidth = Math.max(60, this.resizeStartWidth + delta);
      this.columnWidths = this.columnWidths.map((w, i) => (i === colIndex ? newWidth : w));
    };

    this.mouseUpListener = () => {
      this.resizingColIndex = -1;
      this.cleanupResizeListeners();
    };

    document.addEventListener('mousemove', this.mouseMoveListener);
    document.addEventListener('mouseup', this.mouseUpListener);
  }

  private cleanupResizeListeners(): void {
    if (this.mouseMoveListener) {
      document.removeEventListener('mousemove', this.mouseMoveListener);
    }
    if (this.mouseUpListener) {
      document.removeEventListener('mouseup', this.mouseUpListener);
    }
  }

  // ── Header row height resize ──────────────────────────────────

  startHeaderResize(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.resizingHeader = true;
    this.headerResizeStartY = event.clientY;
    this.headerResizeStartHeight = this.headerHeight;

    this.rowMouseMoveListener = (e: MouseEvent) => {
      const delta = e.clientY - this.headerResizeStartY;
      this.headerHeight = Math.max(28, this.headerResizeStartHeight + delta);
    };

    this.rowMouseUpListener = () => {
      this.resizingHeader = false;
      this.cleanupRowResizeListeners();
    };

    document.addEventListener('mousemove', this.rowMouseMoveListener);
    document.addEventListener('mouseup', this.rowMouseUpListener);
  }

  private cleanupRowResizeListeners(): void {
    if (this.rowMouseMoveListener) {
      document.removeEventListener('mousemove', this.rowMouseMoveListener);
    }
    if (this.rowMouseUpListener) {
      document.removeEventListener('mouseup', this.rowMouseUpListener);
    }
  }

  // ── Export ───────────────────────────────────────────────────

  private async captureTable(scale = 3): Promise<HTMLCanvasElement> {
    const el = this.gradeTableContainerRef.nativeElement;
    return html2canvas(el, {
      scale,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });
  }

  private buildFileName(ext: string): string {
    const group = (this.selectedStudentName || this.selectedGroupName).replace(/\s+/g, '_');
    const today = new Date().toISOString().slice(0, 10);
    return `bangdiem_${group}_${today}.${ext}`;
  }

  async exportPNG(): Promise<void> {
    if (this.exporting) return;
    this.exporting = true;
    try {
      const canvas = await this.captureTable(3);

      // Rotate to landscape if width < height (unlikely but safe)
      let finalCanvas = canvas;
      if (canvas.height > canvas.width) {
        finalCanvas = document.createElement('canvas');
        finalCanvas.width = canvas.height;
        finalCanvas.height = canvas.width;
        const ctx = finalCanvas.getContext('2d')!;
        ctx.translate(finalCanvas.width / 2, finalCanvas.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      }

      const link = document.createElement('a');
      link.download = this.buildFileName('png');
      link.href = finalCanvas.toDataURL('image/png');
      link.click();
    } finally {
      this.exporting = false;
    }
  }

  async exportPDF(): Promise<void> {
    if (this.exporting) return;
    this.exporting = true;
    try {
      const canvas = await this.captureTable(3);
      const imgData = canvas.toDataURL('image/png');

      // A4 landscape in mm
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;

      const usableW = pageW - margin * 2;
      const usableH = pageH - margin * 2;

      const imgW = canvas.width;
      const imgH = canvas.height;
      const ratio = Math.min(usableW / imgW, usableH / imgH);

      const finalW = imgW * ratio;
      const finalH = imgH * ratio;
      const offsetX = margin + (usableW - finalW) / 2;
      const offsetY = margin + (usableH - finalH) / 2;

      pdf.addImage(imgData, 'PNG', offsetX, offsetY, finalW, finalH);
      pdf.save(this.buildFileName('pdf'));
    } finally {
      this.exporting = false;
    }
  }

  logout(): void {
    this.authService.logout();
  }
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
