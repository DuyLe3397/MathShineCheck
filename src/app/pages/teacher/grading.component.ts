import { applyGradedToSnapshots } from '../../shared/teacher-snapshots';
import {
  Component,
  HostBinding,
  HostListener,
  OnDestroy,
  inject,
  OnInit,
  signal,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FirestoreService } from '../../services/firestore.service';
import { ImageService } from '../../services/image.service';
import { AuthService } from '../../services/auth.service';
import { Submission, Grade, SubmissionComment } from '../../models';
import { AttachmentDraft, notesOf, rotateDataUrl } from '../../services/image.service';
import { CommentAttachmentsComponent } from '../../shared/components/comment-attachments.component';
import { CommentAttachmentsEditorComponent } from '../../shared/components/comment-attachments-editor.component';
import { AutoGrowDirective } from '../../shared/auto-grow.directive';
import { EnterSendDirective, isDesktop } from '../../shared/enter-send.directive';
import { rememberFocusSubmission } from '../../shared/focus-submission';
import { RefreshButtonComponent } from '../../shared/components/refresh-button.component';
import { MathTextComponent } from '../../shared/math/math-text.component';
import { FormulaButtonComponent } from '../../shared/math/formula-button.component';
import { FormulaPreviewComponent } from '../../shared/math/formula-preview.component';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-grading',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    RefreshButtonComponent,
    CommentAttachmentsComponent,
    CommentAttachmentsEditorComponent,
    AutoGrowDirective,
    EnterSendDirective,
    MathTextComponent,
    FormulaButtonComponent,
    FormulaPreviewComponent,
  ],
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        background: #f5f7fa;
        /* Nút Gửi và nút ghim 🖇️ (khung Ảnh đính kèm) cùng rộng để tâm thẳng hàng. */
        --send-btn-width: 64px;
      }
      .app-header {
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
      .app-header h2 {
        margin: 0;
        font-size: 1.15rem;
        font-weight: 600;
      }
      /* Tên bài đang chấm / đang xem: tối đa 2 dòng, dài hơn thì "…"; dính ở mép trên khi lướt xuống.
         z-index dưới nút Làm mới (100) và các popup (150+) để không che chúng. */
      .assignment-bar {
        position: sticky;
        top: 0;
        z-index: 50;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
        background: #fff;
        border-bottom: 1px solid #e2e8f0;
        padding: 8px 16px;
        font-size: 0.95rem;
        color: #334155;
        line-height: 1.4;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .assignment-bar strong {
        color: #0f172a;
      }
      .app-header .sub {
        font-size: 0.8rem;
        opacity: 0.85;
        margin-left: auto;
      }
      .profile-link {
        color: #fff;
        text-decoration: none;
        font-size: 0.85rem;
        font-weight: 600;
        padding: 6px 12px;
        border: 1.5px solid rgba(255, 255, 255, 0.5);
        border-radius: 8px;
        white-space: nowrap;
        transition: all 0.2s;
      }
      .profile-link:hover {
        background: rgba(255, 255, 255, 0.15);
        border-color: #fff;
      }
      .container {
        padding: 1rem;
        max-width: 900px;
        margin: 0 auto;
      }

      .nav-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 1rem;
      }
      .nav-btn {
        padding: 0.45rem 1rem;
        border: 1.5px solid #cbd5e1;
        border-radius: 8px;
        background: #fff;
        cursor: pointer;
        font-size: 0.85rem;
        color: #475569;
        transition: all 0.2s;
      }
      .nav-btn:hover:not(:disabled) {
        background: #f1f5f9;
      }
      .nav-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .nav-keys {
        font-size: 0.72rem;
        color: #94a3b8;
        white-space: nowrap;
      }
      .nav-warn {
        color: #dc2626;
        font-size: 0.82rem;
        font-weight: 600;
        margin-top: 4px;
      }
      .nav-label {
        font-size: 0.9rem;
        font-weight: 600;
        color: #334155;
      }

      .image-loading {
        height: 320px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #64748b;
        font-size: 0.9rem;
        background: #f8fafc;
      }
      .image-card {
        background: #fff;
        border-radius: 12px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        overflow: hidden;
        margin-bottom: 1rem;
      }
      .image-card img {
        width: 100%;
        display: block;
      }
      .image-actions {
        display: flex;
        gap: 10px;
        padding: 0.75rem 1rem;
        border-bottom: 1px solid #e2e8f0;
        background: #f8fafc;
      }
      .action-btn {
        flex: 1;
        padding: 0.55rem;
        border: none;
        border-radius: 8px;
        font-size: 0.85rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s;
        text-align: center;
      }
      .btn-upload {
        background: #f59e0b;
        color: #fff;
      }
      .btn-upload:hover {
        background: #d97706;
      }
      .upload-input {
        display: none;
      }

      .comment-section {
        padding: 0.75rem 1rem;
        border-top: 1px solid #f1f5f9;
      }
      .comment-item {
        display: flex;
        gap: 0.5rem;
        padding: 0.4rem;
        border-bottom: 1px solid #f1f5f9;
        font-size: 0.85rem;
      }
      .comment-item:last-child {
        border-bottom: none;
      }
      .comment-avatar {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        overflow: hidden;
        flex-shrink: 0;
        background: #f1f5f9;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .comment-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .comment-avatar-placeholder {
        font-size: 0.9rem;
        color: #94a3b8;
      }
      .comment-body {
        flex: 1;
        min-width: 0;
      }
      .comment-author {
        font-weight: 600;
        color: #2563eb;
        font-size: 0.8rem;
        margin-bottom: 0.1rem;
      }
      .comment-content {
        color: #334155;
        word-break: break-word;
        white-space: pre-wrap;
      }
      .comment-actions {
        display: flex;
        gap: 0.5rem;
        margin-top: 0.2rem;
      }
      .comment-action-btn {
        background: none;
        border: none;
        color: #94a3b8;
        font-size: 0.7rem;
        cursor: pointer;
        padding: 0;
      }
      .comment-action-btn:hover {
        color: #2563eb;
      }
      .comment-time {
        font-size: 0.72rem;
        color: #94a3b8;
        margin-top: 0.15rem;
      }
      .comment-input-row {
        display: flex;
        gap: 0.5rem;
        margin-top: 0.5rem;
        align-items: flex-end;
      }
      .comment-input {
        flex: 1;
        padding: 0.45rem 0.7rem;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        font-size: 0.85rem;
        line-height: 1.4;
        outline: none;
        font-family: inherit;
      }
      .comment-input:focus {
        border-color: #2563eb;
      }
      .comment-toolbar {
        display: flex;
        gap: 2px;
        margin-bottom: 0.3rem;
      }
      .comment-toolbar button {
        padding: 2px 6px;
        border: 1px solid #e2e8f0;
        border-radius: 4px;
        background: #fff;
        cursor: pointer;
        font-size: 0.75rem;
        color: #64748b;
        transition: all 0.1s;
      }
      .comment-toolbar button:hover {
        background: #f1f5f9;
        color: #2563eb;
      }
      .comment-toolbar button.active {
        background: #eff6ff;
        color: #2563eb;
        border-color: #2563eb;
      }
      .send-btn {
        width: var(--send-btn-width);
        flex-shrink: 0;
        padding: 0.45rem 0;
        background: #2563eb;
        color: #fff;
        border: none;
        border-radius: 8px;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      .send-btn:disabled {
        background: #94a3b8;
        cursor: not-allowed;
      }

      .bottom-panel {
        background: #fff;
        border-radius: 12px;
        padding: 1rem;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        margin-bottom: 1rem;
      }
      /* Màn hình rộng: 2 cột, cột phải (nhận xét + khối điểm) dính ngay dưới dòng tên bài, cao vừa màn hình */
      @media (min-width: 1000px) {
        .container {
          max-width: none;
        }
        .grade-layout {
          display: grid;
          grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
          gap: 1rem;
          align-items: start;
        }
        .col-right {
          position: sticky;
          /* sticky tạo lớp riêng: phải nằm trên lớp phủ đóng menu (.menu-overlay, z 40), nếu không menu
             Sửa/Xóa bình luận bên trong bị lớp phủ che, bấm vào chỉ đóng menu. Dưới dòng tên bài (z 50). */
          z-index: 45;
          top: calc(var(--bar-h, 0px) + 8px);
          max-height: calc(100vh - var(--bar-h, 0px) - 16px);
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        .col-right #comments-section {
          flex: 1 1 auto;
          min-height: 120px;
          overflow-y: auto;
          margin-bottom: 0;
        }
        .col-right .bottom-panel {
          flex: none;
          margin-bottom: 0;
          max-height: 60vh;
          overflow-y: auto;
        }
      }
      .form-row {
        display: flex;
        gap: 12px;
        align-items: flex-end;
        flex-wrap: wrap;
      }
      .form-group {
        flex: 1;
        min-width: 120px;
      }
      .form-group label {
        display: block;
        font-size: 0.82rem;
        font-weight: 500;
        color: #475569;
        margin-bottom: 4px;
      }
      .form-input,
      .form-textarea {
        width: 100%;
        padding: 8px 12px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font-size: 0.9rem;
        outline: none;
        transition: border-color 0.2s;
        box-sizing: border-box;
        font-family: inherit;
      }
      .form-input:focus,
      .form-textarea:focus {
        border-color: #2563eb;
      }
      .form-textarea {
        resize: vertical;
        min-height: 60px;
      }
      .btn-save {
        padding: 0.7rem 2rem;
        background: #16a34a;
        color: #fff;
        border: none;
        border-radius: 8px;
        font-size: 0.95rem;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.2s;
      }
      .btn-save:hover:not(:disabled) {
        background: #15803d;
      }
      .btn-save:disabled {
        background: #94a3b8;
        cursor: not-allowed;
      }
      .save-actions {
        display: inline-flex;
        flex-direction: column;
        gap: 0.5rem;
        max-width: 100%;
      }
      .btn-save-zalo {
        background: #dc2626;
      }
      .btn-save-zalo:hover:not(:disabled) {
        background: #b91c1c;
      }
      .btn-review {
        background: #ea580c;
      }
      .btn-review:hover:not(:disabled) {
        background: #c2410c;
      }
      .review-msg {
        font-size: 0.82rem;
        font-weight: 600;
        color: #dc2626;
        max-width: 100%;
      }
      .review-msg.review-ok {
        color: #15803d;
      }
      .loading-state {
        text-align: center;
        padding: 3rem;
        color: #64748b;
      }

      .reply-image {
        max-width: 200px;
        max-height: 200px;
        border-radius: 8px;
        margin-top: 0.4rem;
        cursor: zoom-in;
        display: block;
        border: 1px solid #e2e8f0;
      }
      .reply-img-btn {
        cursor: pointer;
        font-size: 1.1rem;
        line-height: 1;
        padding: 4px;
        border-radius: 4px;
        transition: background 0.15s;
      }
      .reply-img-btn:hover {
        background: #e2e8f0;
      }
      .reply-img-preview {
        cursor: pointer;
        font-size: 0.8rem;
        color: #16a34a;
        font-weight: 600;
      }
      .lightbox {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.92);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 9999;
        cursor: zoom-out;
        padding: 1rem;
      }
      .lightbox img {
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
        border-radius: 4px;
      }
      .item-menu {
        position: relative;
        margin-left: auto;
        flex-shrink: 0;
      }
      .menu-btn {
        background: #fff;
        border: 1px solid #cbd5e1;
        cursor: pointer;
        font-size: 1.1rem;
        line-height: 1;
        padding: 2px 6px;
        color: #64748b;
        border-radius: 6px;
      }
      .menu-btn:hover {
        background: #f1f5f9;
        border-color: #94a3b8;
        color: #1e293b;
      }
      .menu-popup {
        position: absolute;
        right: 100%;
        margin-right: 4px;
        top: 50%;
        transform: translateY(-50%);
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
        z-index: 50;
        min-width: 110px;
        overflow: hidden;
      }
      .menu-overlay {
        position: fixed;
        inset: 0;
        z-index: 40;
      }
      .menu-popup button {
        display: block;
        width: calc(100% - 8px);
        margin: 2px 4px;
        padding: 8px 12px;
        border: 1px solid transparent;
        border-radius: 8px;
        background: none;
        text-align: left;
        cursor: pointer;
        font-size: 0.85rem;
        color: #334155;
      }
      .menu-popup button:hover {
        background: #f8fafc;
        border-color: #2563eb;
        box-shadow: 0 3px 12px rgba(37, 99, 235, 0.2);
      }
      .edit-area {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 6px 0;
      }
      .edit-input {
        width: 100%;
        padding: 6px 10px;
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        font-size: 0.85rem;
        line-height: 1.4;
        font-family: inherit;
      }
      .edit-actions {
        display: flex;
        gap: 6px;
      }
      .edit-save {
        background: #2563eb;
        color: #fff;
        border: none;
        border-radius: 6px;
        padding: 5px 14px;
        cursor: pointer;
        font-size: 0.82rem;
      }
      .edit-cancel {
        background: #f1f5f9;
        color: #64748b;
        border: none;
        border-radius: 6px;
        padding: 5px 14px;
        cursor: pointer;
        font-size: 0.82rem;
      }
      .draw-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: #fff;
        z-index: 9999;
        display: flex;
        flex-direction: column;
      }
      .draw-toolbar {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0.6rem 1rem;
        background: #1e293b;
        color: #fff;
        flex-shrink: 0;
        flex-wrap: wrap;
      }
      .draw-toolbar button {
        padding: 6px 14px;
        border: 1.5px solid #475569;
        border-radius: 6px;
        background: transparent;
        color: #fff;
        cursor: pointer;
        font-size: 0.82rem;
        font-weight: 600;
        transition: all 0.2s;
      }
      .draw-toolbar button.active {
        background: #2563eb;
        border-color: #2563eb;
      }
      .draw-toolbar button:hover {
        border-color: #60a5fa;
      }
      .draw-toolbar button:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .draw-toolbar .sep {
        width: 1px;
        height: 28px;
        background: #475569;
        margin: 0 4px;
      }
      .draw-toolbar input[type='color'] {
        width: 32px;
        height: 32px;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        padding: 0;
        background: none;
      }
      .draw-toolbar select {
        padding: 4px 8px;
        border-radius: 4px;
        border: 1px solid #475569;
        background: #334155;
        color: #fff;
        font-size: 0.8rem;
        outline: none;
      }
      .draw-canvas-wrap {
        flex: 1;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #e2e8f0;
        position: relative;
      }
      .draw-canvas-wrap canvas {
        max-width: 100%;
        max-height: 100%;
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        /* Bắt buộc để bút điện tử / cảm ứng không bị trình duyệt
           cướp thao tác (cuộn trang, zoom, pan) trước khi tới canvas */
        touch-action: none;
        -ms-touch-action: none;
      }
      .draw-toolbar .btn-close-draw {
        margin-left: auto;
        background: #ef4444;
        border-color: #ef4444;
      }
      .draw-toolbar .btn-close-draw:hover {
        background: #dc2626;
      }
      .draw-toolbar .btn-save-draw {
        background: #16a34a;
        border-color: #16a34a;
      }
      .draw-toolbar .btn-save-draw:hover {
        background: #15803d;
      }
    `,
  ],
  template: `
    <div class="app-header">
      <button class="back-btn" (click)="goBack()">←</button>
      <h2>Chấm bài</h2>
      <span class="sub">{{ studentName }}</span>
      <app-refresh-button [action]="refresh" [top]="72" [disabled]="loading || !submission" />
      <a class="profile-link" routerLink="/teacher/profile">Hồ sơ</a>
    </div>
    <div class="assignment-bar" #asgBar *ngIf="submission && assignmentTitle" [title]="assignmentTitle">
      Bài: <strong>{{ assignmentTitle }}</strong> · Lần {{ submission.attemptNumber || 1 }}
    </div>

    <div class="container" *ngIf="!loading">
      <!-- Màn hình rộng: ảnh bên trái, nhận xét + khối điểm bên phải dính cố định khi lướt ảnh -->
      <div class="grade-layout">
      <div class="col-left">
      <div class="nav-bar">
        <button
          class="nav-btn"
          (click)="prevPage()"
          [disabled]="currentPage === 0"
        >
          ◀ Trước
        </button>
        <span class="nav-label"
          >Ảnh {{ currentPage + 1 }} / {{ totalPages }}</span
        >
        <span class="nav-keys">← → chuyển ảnh · ↑ ↓ xoay</span>
        <button
          class="nav-btn"
          (click)="nextPage()"
          [disabled]="currentPage >= totalPages - 1"
        >
          Sau ▶
        </button>
      </div>

      <div class="image-card">
        <div class="image-actions">
          <button class="action-btn" (click)="openDrawer()">Vẽ</button>
          <button class="action-btn" (click)="downloadSubmission()">
            Tải bài làm
          </button>
          <label
            class="action-btn btn-upload"
            style="display:block;text-align:center;cursor:pointer;"
          >
            Tải ảnh đã chấm
            <input
              class="upload-input"
              type="file"
              accept="image/*"
              (change)="onImageUploaded($event)"
            />
          </label>
        </div>
        @if (submission && submission.imageIds && submission.imageIds.length > 0) {
          @if (currentImageUrl) {
            <img [src]="currentImageUrl" alt="Bài làm" />
          } @else {
            <div class="image-loading">Đang tải ảnh bài làm…</div>
          }
        } @else {
          <div style="background: #fff; height: 300px; display: flex; align-items: center; justify-content: center;">
            <span style="color: #94a3b8; font-size: 0.9rem;">Không có ảnh bài làm</span>
          </div>
        }
      </div>

      </div>
      <div class="col-right">
      <div
        class="image-card"
        style="padding:0.75rem 1rem;"
        id="comments-section"
      >
        <div class="comment-section" style="border-top:none;padding:0;">
          <div class="comment-toolbar">
            <button
              type="button"
              [class.active]="boldActive"
              (click)="applyFormat('bold')"
            >
              <b>B</b>
            </button>
            <button
              type="button"
              [class.active]="italicActive"
              (click)="applyFormat('italic')"
            >
              <i>I</i>
            </button>
          </div>
          @for (c of imageComments(); track c.id) {
            <div class="comment-item">
              <div class="comment-avatar">
                @if (c.authorAvatarUrl) {
                  <img [src]="c.authorAvatarUrl" alt="" />
                } @else {
                  <span class="comment-avatar-placeholder">👤</span>
                }
              </div>
              <div class="comment-body">
                <div class="comment-author">{{ c.authorName }}</div>
                @if (editingId() === c.id) {
                  <div class="edit-area" (click)="$event.stopPropagation()">
                    <div class="fx-row">
                      <textarea
                        #editField
                        class="edit-input"
                        rows="1"
                        autoGrow
                        enterkeyhint="enter"
                        enterSend
                        (enterSend)="saveEdit(c)"
                        [(ngModel)]="editContent"
                        placeholder="Nội dung... (Ctrl+V để dán ảnh)"
                        (paste)="editEditor.onPaste($event)"
                      ></textarea>
                      <formula-button [field]="editField" />
                    </div>
                    <formula-preview [field]="editField" [text]="editContent()" />
                    <comment-attachments-editor
                      #editEditor
                      [(items)]="editAttachments"
                    />
                    <div class="edit-actions">
                      <button
                        class="edit-save"
                        [disabled]="savingEdit()"
                        (click)="saveEdit(c)"
                      >
                        {{ savingEdit() ? 'Đang lưu...' : 'Lưu' }}
                      </button>
                      <button class="edit-cancel" (click)="cancelEdit()">
                        Hủy
                      </button>
                    </div>
                  </div>
                } @else {
                  <div class="comment-content"><math-text [text]="c.content" /></div>
                  <comment-attachments
                    [imageIds]="c.imageIds"
                    [imageNotes]="c.imageNotes"
                    [canRotate]="true"
                    [legacyUrl]="c.imageUrl"
                  />
                }
                <div class="comment-time">
                  {{ c.createdAt | date: 'dd/MM/yyyy HH:mm' }}
                </div>
              </div>
              @if (isOwnerOf(c)) {
                <div class="item-menu" (click)="$event.stopPropagation()">
                  <button class="menu-btn" (click)="toggleMenu(c.id)">⋮</button>
                  @if (openMenuId() === c.id) {
                    <div class="menu-popup">
                      <button (click)="startEdit(c)">Sửa bình luận</button>
                      <button (click)="deleteItem(c)">Xóa bình luận</button>
                    </div>
                  }
                </div>
              }
            </div>
          }
          @if (imageComments().length === 0) {
            <div style="color:#94a3b8;font-size:0.82rem;padding:0.3rem 0;">
              Chưa có bình luận cho ảnh này
            </div>
          }
          <div class="comment-input-row">
            <textarea
              #newCommentField
              class="comment-input"
              placeholder="Nhận xét cho ảnh này... (Ctrl+V để dán ảnh)"
              [(ngModel)]="newCommentText"
              rows="1"
              autoGrow
              enterkeyhint="enter"
              enterSend
              (enterSend)="sendComment()"
              (paste)="composer.onPaste($event)"
            ></textarea>
            <formula-button [field]="newCommentField" />
            <button
              class="send-btn"
              [disabled]="
                sendingComment() ||
                (!newCommentText.trim() && !commentDrafts().length)
              "
              (click)="sendComment()"
            >
              {{ sendingComment() ? '...' : 'Gửi' }}
            </button>
          </div>
          @if (navWarn()) {
            <div class="nav-warn">Còn nhận xét chưa gửi, gửi hoặc xóa trước khi chuyển ảnh hoặc thoát</div>
          }
          <formula-preview [field]="newCommentField" [text]="newCommentText" />
          <comment-attachments-editor #composer [(items)]="commentDrafts" />
        </div>
      </div>

      <div class="bottom-panel">
        <div class="form-row">
          <div class="form-group" style="max-width:100px;">
            <label>Điểm</label>
            <input
              class="form-input"
              type="number"
              [(ngModel)]="scoreValue"
              min="0"
              max="10"
              step="0.5"
              placeholder="0-10"
              (keydown.enter)="onScoreEnter($event)"
            />
          </div>
          <div class="form-group" style="flex:2;">
            <label>Nhận xét chung</label>
            <div class="fx-row">
              <textarea
                #overallField
                class="form-textarea"
                enterkeyhint="enter"
                [(ngModel)]="overallComment"
                placeholder="Nhận xét chung cho bài làm..."
              ></textarea>
              <formula-button [field]="overallField" />
            </div>
            <formula-preview [field]="overallField" [text]="overallComment" />
          </div>
          <div class="save-actions">
            <button
              class="btn-save"
              (click)="saveGrade()"
              [disabled]="saving || scoreValue === null"
            >
              {{ saving ? 'Đang lưu...' : 'Lưu & Chấm điểm' }}
            </button>
            <!-- Thông báo Zalo (CONTEXT.md): chỉ nút này gửi Zalo cho học sinh -->
            <button
              class="btn-save btn-save-zalo"
              (click)="saveGrade(true)"
              [disabled]="saving || scoreValue === null || zaloLinked() === false"
            >
              {{ saving ? 'Đang lưu...' : 'Lưu, Chấm điểm & Gửi Zalo cho HS' }}
            </button>
            <!-- Yêu cầu xem lại (CONTEXT.md): chỉ nhắn Zalo, không lưu điểm -->
            <button
              class="btn-save btn-review"
              (click)="sendReview()"
              [disabled]="saving || reviewing() || !submission || zaloLinked() === false"
            >
              {{ reviewing() ? 'Đang gửi...' : 'Yêu cầu xem lại' }}
            </button>
            @if (zaloLinked() === false) {
              <div class="review-msg">Học sinh chưa bật thông báo Zalo</div>
            }
            @if (reviewMsg()) {
              <div class="review-msg" [class.review-ok]="reviewOk()">{{ reviewMsg() }}</div>
            }
          </div>
        </div>
      </div>
      </div>
      </div>
    </div>

    <div class="loading-state" *ngIf="loading">Đang tải dữ liệu...</div>


    @if (openMenuId()) {
      <div class="menu-overlay" (click)="openMenuId.set('')"></div>
    }

    @if (zoomedImage()) {
      <div class="lightbox" (click)="zoomedImage.set(null)">
        <img [src]="zoomedImage()" alt="" (click)="$event.stopPropagation()" />
      </div>
    }

    @if (drawingMode) {
      <div class="draw-overlay">
        <div class="draw-toolbar">
          <button
            [class.active]="drawTool === 'pen'"
            (click)="drawTool = 'pen'; updateBrush()"
          >
            🖊
          </button>
          <button
            [class.active]="drawTool === 'eraser'"
            (click)="drawTool = 'eraser'; updateBrush()"
          >
            🧹
          </button>
          <div class="sep"></div>
          <input
            type="color"
            [ngModel]="drawColor"
            (ngModelChange)="drawColor = $event; updateBrush()"
          />
          <select
            [ngModel]="drawSize"
            (ngModelChange)="drawSize = $event; updateBrush()"
          >
            <option [value]="1">1px</option>
            <option [value]="2">2px</option>
            <option [value]="4">4px</option>
            <option [value]="6">6px</option>
            <option [value]="10">10px</option>
            <option [value]="16">16px</option>
            <option [value]="24">24px</option>
            <option [value]="32">32px</option>
            <option [value]="50">50px</option>
            <option [value]="80">80px</option>
            <option [value]="100">100px</option>
          </select>
          <button [disabled]="!canUndo()" (click)="undoDraw()">Undo</button>
          <button [disabled]="!canRedo()" (click)="redoDraw()">Redo</button>
          <button (click)="rotateImage(1)">↻ Xoay 90°</button>
          <button (click)="rotateImage(-1)">↺ Xoay -90°</button>
          <button (click)="clearDraw()">Xóa hết</button>
          <div class="sep"></div>
          <button class="btn-save-draw" (click)="saveDraw()" title="Lưu (Enter)">💾 Lưu</button>
          <button class="btn-close-draw" (click)="closeDraw()" title="Đóng (Esc)">✕ Đóng</button>
        </div>
        <div class="draw-canvas-wrap">
          <canvas #baseCanvas></canvas>
          <canvas #drawCanvas></canvas>
        </div>
      </div>
    }
  `,
})
export class GradingComponent implements OnInit, OnDestroy {
  /** Chiều cao dòng tên bài (dính ở mép trên), để cột nhận xét bên phải dính ngay bên dưới nó. */
  @HostBinding('style.--bar-h') barHeight = '0px';
  private barObserver?: ResizeObserver;
  @ViewChild('asgBar') set asgBar(el: ElementRef<HTMLElement> | undefined) {
    this.barObserver?.disconnect();
    if (!el || typeof ResizeObserver === 'undefined') {
      this.barHeight = '0px';
      return;
    }
    this.barObserver = new ResizeObserver(() => (this.barHeight = el.nativeElement.offsetHeight + 'px'));
    this.barObserver.observe(el.nativeElement);
  }

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private firestoreService = inject(FirestoreService);
  private imageService = inject(ImageService);
  private authService = inject(AuthService);

  submissionId = '';
  submission: Submission | null = null;
  currentPage = 0;
  totalPages = 0;
  loading = true;
  saving = false;

  scoreValue: number | null = null;
  overallComment = '';
  // Điểm và Nhận xét chung đang lưu trên server, để biết giáo viên đã sửa mà chưa lưu
  private savedScore: number | null = null;
  private savedComment = '';
studentName = '';
  /** Tên Bài tập của Lần nộp đang chấm, hiện ngay dưới thanh đầu trang. */
  assignmentTitle = '';
  studentId = '';
  currentImageUrl = '';

  imageComments = signal<SubmissionComment[]>([]);
  newCommentText = '';
  imageCommentsMap = signal<Record<number, SubmissionComment[]>>({});
  commentDrafts = signal<AttachmentDraft[]>([]);
  sendingComment = signal(false);
  zoomedImage = signal<string | null>(null);
  boldActive = false;
  italicActive = false;
  currentUid = this.authService.currentUser?.uid || '';

  @ViewChild('drawCanvas', { static: false })
  drawCanvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('baseCanvas', { static: false })
  baseCanvasRef!: ElementRef<HTMLCanvasElement>;
  drawingMode = false;
  drawTool: 'pen' | 'eraser' = 'pen';
  drawColor = '#ef4444';
  drawSize = 6;
  private ctx: CanvasRenderingContext2D | null = null;
  private isDrawing = false;
  private lastPoint: { x: number; y: number } | null = null;
  private lastMid: { x: number; y: number } | null = null;
  private activePointerId: number | null = null;
  private undoStack: ImageData[] = [];
  private redoStack: ImageData[] = [];
  canUndo = signal(false);
  /** Nhắc "còn nhận xét chưa gửi" khi nhấn ← → (tự tắt sau vài giây). */
  navWarn = signal(false);
  private navWarnTimer?: ReturnType<typeof setTimeout>;
  private keyBusy = false;
  canRedo = signal(false);

  openMenuId = signal('');
  editingId = signal('');
  editContent = signal('');
  editAttachments = signal<AttachmentDraft[]>([]);
  savingEdit = signal(false);

  ngOnInit(): void {
    window.addEventListener('keydown', this.drawKeyCapture, true);
    this.submissionId = this.route.snapshot.paramMap.get('submissionId') || '';
    if (!this.submissionId) {
      this.loading = false;
      return;
    }
    this.loadSubmission();
  }

  async loadSubmission(): Promise<void> {
    this.loading = true;
    const submission = await this.firestoreService.getSubmission(
      this.submissionId,
    );
    if (!submission) {
      this.loading = false;
      this.submission = null;
      this.totalPages = 0;
      this.currentPage = 0;
      this.studentName = '';
      this.scoreValue = null;
      this.overallComment = '';
      this.studentId = this.submissionId;
      return;
    }
    this.submission = submission;
    rememberFocusSubmission(submission.assignmentId, submission.id);
    this.checkZaloLinked(submission.studentId);
    this.totalPages = submission.imageIds.length;
    this.currentPage = 0;

    const commentParam = this.route.snapshot.queryParamMap.get('comment');
    if (commentParam) {
      const idx = parseInt(commentParam, 10);
      if (!isNaN(idx) && idx >= 0 && idx < this.totalPages) {
        this.currentPage = idx;
      }
    }

    this.firestoreService
      .getGradeBySubmission(this.submissionId)
      .subscribe((grade) => this.applyGrade(grade));

    // Ảnh bài làm nặng (~700 KB/ảnh) và Firestore chở mọi yêu cầu trên cùng một kết nối: tải ảnh cùng lúc thì dữ liệu
    // nhỏ (tên, nhận xét) phải xếp hàng sau ảnh. Nên tải phần chữ trước, hiện trang, rồi mới tải ảnh.
    // Mạng 3G yếu trước đây phải chờ ~17 giây mới thấy cả trang.
    this.currentImageUrl = '';
    const [student, assignment] = await Promise.all([
      this.firestoreService.getStudent(submission.studentId),
      this.firestoreService.getAssignment(submission.assignmentId),
      firstValueFrom(this.firestoreService.getCommentsBySubmission(this.submissionId))
        .then((comments) => this.applyComments(comments))
        .catch(() => this.loadComments()),
    ]);
    this.studentName = student?.fullName || '';
    this.assignmentTitle = assignment?.title || '';
    this.loading = false;
    this.loadImage(this.currentPage).catch(() => {});

    if (commentParam) {
      setTimeout(() => {
        const el = document.getElementById('comments-section');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 400);
    }
  }

  async loadImage(pageIndex: number): Promise<void> {
    if (!this.submission || pageIndex >= this.submission.imageIds.length)
      return;
    const imageIds = this.submission.imageIds;
    const base64Data = await this.imageService.getSubmissionImage(imageIds[pageIndex]);
    this.currentImageUrl = base64Data || '';
    // Tải trước ảnh kế tiếp để chuyển trang không phải chờ
    const next = imageIds[pageIndex + 1];
    if (next) this.imageService.getSubmissionImage(next).catch(() => {});
  }

  loadComments(): void {
    if (!this.submission) return;
    this.firestoreService
      .getCommentsBySubmission(this.submissionId)
      .subscribe((comments) => this.applyComments(comments));
  }

  private applyComments(comments: SubmissionComment[]): void {
    const map: Record<number, SubmissionComment[]> = {};
    for (const c of comments) {
      const idx = c.imageIndex ?? 0;
      if (!map[idx]) map[idx] = [];
      map[idx].push(c);
    }
    this.imageCommentsMap.set(map);
    this.imageComments.set(map[this.currentPage] || []);
  }

  private applyGrade(grade: Grade | null): void {
    this.scoreValue = grade ? grade.scoreValue : null;
    this.overallComment = grade?.comment || '';
    this.savedScore = this.scoreValue;
    this.savedComment = this.overallComment;
  }

  /** Điểm hoặc Nhận xét chung đã sửa mà chưa lưu, hoặc bình luận đang gõ dở. */
  private hasUnsavedChanges(): boolean {
    return (
      this.scoreValue !== this.savedScore ||
      this.overallComment !== this.savedComment ||
      this.newCommentText.trim() !== ''
    );
  }

  /** Làm mới Lần nộp, điểm, bình luận và ảnh đang xem (lấy từ server, bỏ cache). */
  refresh = async (): Promise<boolean> => {
    if (
      this.hasUnsavedChanges() &&
      !confirm('Bỏ các thay đổi chưa lưu (điểm, nhận xét chung, bình luận đang gõ)?')
    ) {
      return false;
    }

    const submission = await this.firestoreService.getSubmission(this.submissionId);
    if (!submission) throw new Error('Không tìm thấy bài nộp');
    this.submission = submission;
    this.totalPages = submission.imageIds.length;
    this.currentPage = Math.min(this.currentPage, Math.max(this.totalPages - 1, 0));

    // Đang mở khung vẽ thì giữ ảnh trên canvas để không mất nét vẽ dở
    const imageId = submission.imageIds[this.currentPage];
    const [grade, comments, image] = await Promise.all([
      firstValueFrom(this.firestoreService.getGradeBySubmission(this.submissionId)),
      firstValueFrom(this.firestoreService.getCommentsBySubmission(this.submissionId)),
      imageId && !this.drawingMode
        ? this.imageService.refreshSubmissionImage(imageId)
        : Promise.resolve(undefined),
    ]);

    this.applyGrade(grade);
    this.newCommentText = '';
    this.applyComments(comments);
    if (image !== undefined) this.currentImageUrl = image || '';
    return true;
  };

  async sendComment(): Promise<void> {
    const text = this.newCommentText.trim();
    const drafts = this.commentDrafts();
    const profile = this.authService.currentProfile;
    if ((!text && !drafts.length) || !this.submission || !profile) return;
    if (this.sendingComment()) return;

    this.sendingComment.set(true);
    try {
      const imageIds = await this.imageService.persistAttachments(drafts);
      await this.firestoreService.addComment({
        submissionId: this.submissionId,
        imageIndex: this.currentPage,
        authorId: profile.uid,
        authorName: profile.fullName,
        authorAvatarUrl: profile.avatarUrl || '',
        authorRole: 'teacher',
        content: text,
        imageIds,
        imageNotes: notesOf(drafts),
      });
      this.newCommentText = '';
      this.commentDrafts.set([]);
      this.loadComments();
    } finally {
      this.sendingComment.set(false);
    }
  }

  openDrawer(): void {
    // Bỏ con trỏ khỏi ô đang gõ (ô Điểm, ô nhận xét…) để Enter trong chế độ Vẽ không chạy việc của ô đó
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.drawingMode = true;
    setTimeout(() => this.initDrawCanvas(), 50);
  }

  closeDraw(): void {
    this.drawingMode = false;
    this.ctx = null;
    // Nét chưa lưu bị bỏ khi đóng: xoá lịch sử Undo/Redo để lần mở sau bắt đầu sạch
    this.undoStack = [];
    this.redoStack = [];
    this.canUndo.set(false);
    this.canRedo.set(false);
  }

  private initDrawCanvas(): void {
    const drawCanvas = this.drawCanvasRef?.nativeElement;
    const baseCanvas = this.baseCanvasRef?.nativeElement;
    if (!drawCanvas || !baseCanvas || !this.currentImageUrl) return;

    const img = new Image();
    img.onload = () => {
      baseCanvas.width = img.width;
      baseCanvas.height = img.height;
      const baseCtx = baseCanvas.getContext('2d')!;
      baseCtx.clearRect(0, 0, baseCanvas.width, baseCanvas.height);
      baseCtx.drawImage(img, 0, 0, baseCanvas.width, baseCanvas.height);

      drawCanvas.width = img.width;
      drawCanvas.height = img.height;
      this.ctx = drawCanvas.getContext('2d')!;
      this.ctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
      this.setupDrawEvents();
      this.updateBrush();
    };
    img.src = this.currentImageUrl;
  }

  /**
   * Dùng Pointer Events (thay vì Mouse Events + Touch Events tách rời) để hỗ trợ
   * đồng thời chuột, cảm ứng và đặc biệt là bút điện tử (XPPen, Wacom, Huion...).
   * - pointerdown/pointermove/pointerup xử lý được cả 3 loại thiết bị trong 1 luồng.
   * - setPointerCapture giữ nét vẽ liên tục dù bút di chuyển nhanh ra khỏi canvas.
   * - e.pressure (0..1, mặc định 0.5 với chuột) dùng để mô phỏng nét đậm/nhạt
   *   theo lực nhấn bút thật.
   */
  private setupDrawEvents(): void {
    const canvas = this.drawCanvasRef.nativeElement;
    if (!canvas) return;

    // Đảm bảo trình duyệt không tự ý cuộn/zoom khi nhận thao tác từ bút/ngón tay
    canvas.style.touchAction = 'none';

    const getPos = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) * canvas.width) / rect.width,
        y: ((e.clientY - rect.top) * canvas.height) / rect.height,
      };
    };

    // Áp lực bút: mặc định 0.5 cho chuột (không hỗ trợ áp lực).
    // Với bút điện tử, giá trị chạy từ ~0 (chạm nhẹ) đến 1 (nhấn mạnh).
    const pressureWidth = (basePx: number, pressure: number) => {
      const p = pressure && pressure > 0 ? pressure : 0.5;
      const factor = 0.5 + p; // dao động trong khoảng ~0.5x - 1.5x nét gốc
      return Math.max(0.5, basePx * factor);
    };

    const startDraw = (e: PointerEvent) => {
      // Nếu đang có 1 pointer khác đang vẽ (vd 2 ngón chạm nhầm) thì bỏ qua
      if (this.activePointerId !== null) return;

      const pos = getPos(e);
      this.activePointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);

      this.isDrawing = true;
      this.lastPoint = pos;
      this.lastMid = pos;

      if (this.ctx) {
        this.undoStack.push(
          this.ctx.getImageData(0, 0, canvas.width, canvas.height),
        );
        if (this.undoStack.length > 20) this.undoStack.shift();
        this.canUndo.set(this.undoStack.length > 0);
        this.redoStack = [];
        this.canRedo.set(false);

        const baseWidth = this.drawSize;
        const width =
          e.pointerType === 'pen'
            ? pressureWidth(baseWidth, e.pressure)
            : baseWidth;
        this.ctx.lineWidth = width;

        this.ctx.beginPath();
        this.ctx.arc(pos.x, pos.y, width / 2, 0, Math.PI * 2);
        this.ctx.fill();
      }
    };

    const moveDraw = (e: PointerEvent) => {
      if (
        !this.isDrawing ||
        !this.ctx ||
        !this.lastPoint ||
        !this.lastMid ||
        e.pointerId !== this.activePointerId
      )
        return;

      const pos = getPos(e);
      const newMid = {
        x: (this.lastPoint.x + pos.x) / 2,
        y: (this.lastPoint.y + pos.y) / 2,
      };

      const baseWidth = this.drawSize;
      this.ctx.lineWidth =
        e.pointerType === 'pen'
          ? pressureWidth(baseWidth, e.pressure)
          : baseWidth;

      this.ctx.beginPath();
      this.ctx.moveTo(this.lastMid.x, this.lastMid.y);
      this.ctx.quadraticCurveTo(
        this.lastPoint.x,
        this.lastPoint.y,
        newMid.x,
        newMid.y,
      );
      this.ctx.stroke();
      this.lastPoint = pos;
      this.lastMid = newMid;
    };

    const endDraw = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {}
      this.activePointerId = null;
      this.isDrawing = false;
      this.lastPoint = null;
      this.lastMid = null;
    };

    // Gỡ các listener cũ (nếu init lại canvas do xoay ảnh, đổi trang, v.v.)
    canvas.onpointerdown = null;
    canvas.onpointermove = null;
    canvas.onpointerup = null;
    canvas.onpointercancel = null;
    canvas.onpointerleave = null;
    canvas.onmousedown = null;
    canvas.onmousemove = null;
    canvas.onmouseup = null;
    canvas.onmouseleave = null;
    canvas.ontouchstart = null;
    canvas.ontouchmove = null;
    canvas.ontouchend = null;

    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      startDraw(e);
    });
    canvas.addEventListener('pointermove', (e: PointerEvent) => {
      e.preventDefault();
      moveDraw(e);
    });
    canvas.addEventListener('pointerup', (e: PointerEvent) => {
      e.preventDefault();
      endDraw(e);
    });
    canvas.addEventListener('pointercancel', (e: PointerEvent) => {
      endDraw(e);
    });
    // Không kết thúc nét khi con trỏ chỉ rời khỏi canvas trong lúc capture,
    // vì setPointerCapture đã đảm bảo move/up vẫn được nhận đúng pointer.
  }

  updateBrush(): void {
    if (!this.ctx) return;
    if (this.drawTool === 'pen') {
      this.ctx.strokeStyle = this.drawColor;
      this.ctx.fillStyle = this.drawColor;
      this.ctx.globalCompositeOperation = 'source-over';
    } else {
      this.ctx.strokeStyle = '#ffffff';
      this.ctx.fillStyle = '#ffffff';
      this.ctx.globalCompositeOperation = 'destination-out';
    }
    this.ctx.lineWidth = this.drawSize;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  undoDraw(): void {
    const canvas = this.drawCanvasRef?.nativeElement;
    if (!canvas || !this.ctx || this.undoStack.length === 0) return;
    this.redoStack.push(
      this.ctx.getImageData(0, 0, canvas.width, canvas.height),
    );
    const state = this.undoStack.pop()!;
    this.ctx.putImageData(state, 0, 0);
    this.canUndo.set(this.undoStack.length > 0);
    this.canRedo.set(true);
  }

  redoDraw(): void {
    const canvas = this.drawCanvasRef?.nativeElement;
    if (!canvas || !this.ctx || this.redoStack.length === 0) return;
    this.undoStack.push(
      this.ctx.getImageData(0, 0, canvas.width, canvas.height),
    );
    const state = this.redoStack.pop()!;
    this.ctx.putImageData(state, 0, 0);
    this.canUndo.set(true);
    this.canRedo.set(this.redoStack.length > 0);
  }

  async rotateImage(direction: number = 1): Promise<void> {
    if (!this.submission) return;
    const imageId = this.submission.imageIds[this.currentPage];
    if (!imageId || !this.currentImageUrl) return;
    // Đợi xoay và lưu xong mới trả về, để nhấn ↑ ↓ liên tiếp xoay đúng từng bước
    const dataUrl = await rotateDataUrl(this.currentImageUrl, direction < 0 ? -1 : 1).catch(() => '');
    if (!dataUrl) return;
    await this.imageService.updateSubmissionImage(imageId, dataUrl);
    this.currentImageUrl = dataUrl;
    this.undoStack = [];
    this.redoStack = [];
    this.canUndo.set(false);
    this.canRedo.set(false);
    if (this.drawingMode) this.initDrawCanvas();
  }

  clearDraw(): void {
    const canvas = this.drawCanvasRef?.nativeElement;
    if (!canvas || !this.ctx) return;
    this.undoStack.push(
      this.ctx.getImageData(0, 0, canvas.width, canvas.height),
    );
    if (this.undoStack.length > 20) this.undoStack.shift();
    this.canUndo.set(this.undoStack.length > 0);
    this.redoStack = [];
    this.canRedo.set(false);
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /** close = false: lưu nét vẽ nhưng vẫn ở chế độ Vẽ (dùng cho phím ← → ↑ ↓). */
  async saveDraw(close = true): Promise<void> {
    const drawCanvas = this.drawCanvasRef?.nativeElement;
    const baseCanvas = this.baseCanvasRef?.nativeElement;
    if (!drawCanvas || !baseCanvas || !this.submission) return;
    const tmp = document.createElement('canvas');
    tmp.width = drawCanvas.width;
    tmp.height = drawCanvas.height;
    const tmpCtx = tmp.getContext('2d')!;
    tmpCtx.fillStyle = '#ffffff';
    tmpCtx.fillRect(0, 0, tmp.width, tmp.height);
    tmpCtx.drawImage(baseCanvas, 0, 0);
    tmpCtx.drawImage(drawCanvas, 0, 0);
    const dataUrl = tmp.toDataURL('image/jpeg', 0.9);
    if (!dataUrl || dataUrl.length < 100) return;
    const imageId = this.submission.imageIds[this.currentPage];
    if (imageId) {
      await this.imageService.updateSubmissionImage(imageId, dataUrl);
      this.currentImageUrl = dataUrl;
    }
    this.undoStack = [];
    this.redoStack = [];
    this.canUndo.set(false);
    this.canRedo.set(false);
    if (close) this.closeDraw();
  }

  /**
   * Phím tắt trang chấm (máy tính): ← → chuyển ảnh, ↑ xoay 90° ngược chiều kim đồng hồ, ↓ xoay cùng chiều (lưu ngay).
   * Chế độ Vẽ: có nét vẽ chưa lưu thì lưu trước. Không chạy khi đang gõ trong ô hoặc đang mở màn hình xem ảnh.
   */
  /**
   * Chế độ Vẽ: Enter = 💾 Lưu (chưa vẽ nét nào thì chỉ đóng, không lưu lại ảnh), Esc = ✕ Đóng (bỏ nét chưa lưu).
   * Bắt ở pha capture trên window và chặn lan tiếp, để chạy trước mọi ô khác: ô Điểm (Enter = lưu điểm, gửi Zalo),
   * ô nhận xét (Enter = gửi), nút công cụ vừa bấm (Enter = bấm lại nút đó).
   */
  private readonly drawKeyCapture = (e: KeyboardEvent): void => {
    if (!this.drawingMode || (e.key !== 'Enter' && e.key !== 'Escape')) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'Escape') {
      this.closeDraw();
      return;
    }
    if (this.keyBusy) return;
    this.keyBusy = true;
    const done = () => (this.keyBusy = false);
    if (this.canUndo()) this.saveDraw().finally(done);
    else {
      this.closeDraw();
      done();
    }
  };

  ngOnDestroy(): void {
    this.barObserver?.disconnect();
    window.removeEventListener('keydown', this.drawKeyCapture, true);
  }

  @HostListener('document:keydown', ['$event'])
  async onArrowKey(e: KeyboardEvent): Promise<void> {
    const dir = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (dir === undefined || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], math-field')) return;
    if (this.zoomedImage() || document.querySelector('.att-lightbox')) return;
    if (!this.submission || this.loading) return;
    e.preventDefault();
    if (this.keyBusy) return;
    this.keyBusy = true;
    try {
      const turn = e.key === 'ArrowUp' || e.key === 'ArrowDown';
      if (!turn) {
        const atEdge = dir < 0 ? this.currentPage === 0 : this.currentPage >= this.totalPages - 1;
        // Ảnh cuối nhấn → thì thôi; ảnh đầu nhấn ← thì thoát về Chi tiết bài tập
        if (atEdge && dir > 0) return;
        if (this.newCommentText.trim() || this.commentDrafts().length) {
          this.navWarn.set(true);
          clearTimeout(this.navWarnTimer);
          this.navWarnTimer = setTimeout(() => this.navWarn.set(false), 3500);
          return;
        }
      }
      if (this.drawingMode && this.canUndo()) await this.saveDraw(false);
      if (!turn && dir < 0 && this.currentPage === 0) {
        this.goBack();
        return;
      }
      if (turn) {
        await this.rotateImage(dir);
      } else {
        await (dir < 0 ? this.prevPage() : this.nextPage());
        if (this.drawingMode) setTimeout(() => this.initDrawCanvas(), 50);
      }
    } finally {
      this.keyBusy = false;
    }
  }

  applyFormat(format: 'bold' | 'italic'): void {
    const textarea = document.querySelector(
      '.comment-input',
    ) as HTMLTextAreaElement;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = this.newCommentText;
    const selected = text.substring(start, end);
    let replacement: string;
    if (format === 'bold') {
      replacement = `**${selected || 'nội dung'}**`;
      this.boldActive = !this.boldActive;
    } else {
      replacement = `*${selected || 'nội dung'}*`;
      this.italicActive = !this.italicActive;
    }
    this.newCommentText =
      text.substring(0, start) + replacement + text.substring(end);
    setTimeout(() => {
      textarea.focus();
      const newPos = start + replacement.length;
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  }

  async nextPage(): Promise<void> {
    if (this.currentPage < this.totalPages - 1) {
      this.newCommentText = '';
      this.currentPage++;
      this.currentImageUrl = '';
      await this.loadImage(this.currentPage);
      this.loadComments();
    }
  }

  async prevPage(): Promise<void> {
    if (this.currentPage > 0) {
      this.newCommentText = '';
      this.currentPage--;
      this.currentImageUrl = '';
      await this.loadImage(this.currentPage);
      this.loadComments();
    }
  }

  downloadSubmission(): void {
    const link = document.createElement('a');
    link.href = this.currentImageUrl;
    link.download = `bai_lam_${this.submission?.studentId || ''}_${this.currentPage + 1}.jpg`;
    link.click();
  }

  async onImageUploaded(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file || !this.submission) return;

    try {
      const compressed = await this.imageService.compressImage(file);
      const imageId = this.submission.imageIds[this.currentPage];
      if (imageId) {
        await this.imageService.updateSubmissionImage(imageId, compressed);
        this.currentImageUrl = compressed;
      }
    } catch (e) {
      console.error('Upload failed:', e);
    }
    input.value = '';
  }

  /** Máy tính: Enter trong ô Điểm = nút đỏ "Lưu, Chấm điểm & Gửi Zalo cho HS" (ngoại lệ ADR 0006). */
  onScoreEnter(e: Event): void {
    const k = e as KeyboardEvent;
    if (!isDesktop() || k.isComposing) return;
    k.preventDefault();
    if (this.saving || this.scoreValue === null || this.scoreValue === undefined) return;
    // Học sinh chưa bật Zalo thì Enter = nút xanh (chỉ lưu điểm)
    this.saveGrade(this.zaloLinked() !== false);
  }

  /**
   * Học sinh đã Bật thông báo Zalo chưa: true / false; null khi chưa kiểm tra xong hoặc lỗi mạng
   * (khi đó không khoá nút, server vẫn tự bỏ qua nếu em chưa bật).
   */
  zaloLinked = signal<boolean | null>(null);

  private checkZaloLinked(studentId: string): void {
    this.zaloLinked.set(null);
    if (!studentId) return;
    this.firestoreService
      .getZaloChat(studentId)
      .then((chat) => this.zaloLinked.set(!!chat))
      .catch(() => this.zaloLinked.set(null));
  }

  // ==================== YÊU CẦU XEM LẠI (nút cam) ====================
  reviewing = signal(false);
  reviewMsg = signal('');
  reviewOk = signal(false);
  private reviewMsgTimer?: ReturnType<typeof setTimeout>;

  /** Nhắn Zalo học sinh xem lại Lần nộp này; không lưu điểm. Nhận xét đang gõ dở thì gửi trước. */
  async sendReview(): Promise<void> {
    if (!this.submission || this.reviewing()) return;
    this.reviewing.set(true);
    let msg = '';
    let ok = false;
    try {
      if (this.newCommentText.trim() || this.commentDrafts().length) await this.sendComment();
      const out = await this.firestoreService.requestZaloReview(this.submission.id);
      ok = out.sent > 0;
      msg = ok
        ? 'Đã gửi yêu cầu xem lại qua Zalo'
        : out.reason === 'not-linked'
          ? 'Học sinh chưa bật thông báo Zalo'
          : out.reason === 'too-soon'
            ? 'Vừa gửi, chờ 1 phút rồi gửi lại'
            : 'Gửi lỗi, thử lại sau';
    } catch (err: any) {
      msg = 'Gửi lỗi: ' + (err?.message || '');
    } finally {
      this.reviewing.set(false);
    }
    this.reviewOk.set(ok);
    this.reviewMsg.set(msg);
    clearTimeout(this.reviewMsgTimer);
    this.reviewMsgTimer = setTimeout(() => this.reviewMsg.set(''), 6000);
  }

  /** sendZalo: nút đỏ, lưu y như nút xanh rồi gửi Thông báo Zalo cho học sinh. */
  async saveGrade(sendZalo = false): Promise<void> {
    if (this.scoreValue === null || this.scoreValue === undefined) return;
    const score = Number(this.scoreValue);
    if (!Number.isFinite(score) || score < 0 || score > 10) {
      alert('Điểm phải từ 0 đến 10');
      return;
    }
    this.saving = true;

    try {
      // Nhận xét theo ảnh đang gõ dở thì gửi trước (lỗi thì dừng, ở lại trang), để không mất khi chuyển trang
      // và để tin Zalo tính cả nhận xét đó.
      if (this.newCommentText.trim() || this.commentDrafts().length) await this.sendComment();
      const profile = this.authService.currentProfile;
      const gradeData: any = {
        scoreValue: this.scoreValue,
        comment: this.overallComment,
        gradedBy: profile?.uid || '',
      };
      if (this.submission?.studentId) {
        gradeData.studentId = this.submission.studentId;
      }
      if (this.submission?.assignmentId) {
        gradeData.assignmentId = this.submission.assignmentId;
      }
      if (this.submission?.id) {
        gradeData.submissionId = this.submission.id;
      }
      const saved = await this.firestoreService.createOrUpdateGrade(gradeData);
      if (this.submission) {
        await this.firestoreService.updateSubmissionStatus(
          this.submissionId,
          'graded',
        );
        if (this.submission.assignmentId && this.submission.studentId) {
          await this.firestoreService.syncSubmissionsGraded(
            this.submission.assignmentId,
            this.submission.studentId,
            this.submission.attemptNumber || 1,
          );
        }
      }
      // Chi tiết bài tập và Tổng quan sửa bản lưu của mình, quay về khỏi đọc lại (ADR 0012)
      if (this.submission) applyGradedToSnapshots(this.submission, saved);
      if (sendZalo && this.submission?.id) this.firestoreService.requestZaloNotice(this.submission.id);
      this.savedScore = this.scoreValue;
      this.savedComment = this.overallComment;
      // Lưu xong về thẳng Chi tiết bài tập, cuộn tới dòng Lần nộp vừa chấm
      this.goBack(this.submission?.id);
    } catch (err: any) {
      alert('Lỗi khi lưu: ' + (err.message || 'Không xác định'));
    } finally {
      this.saving = false;
    }
  }

  /** Về Chi tiết bài tập; trang đó cuộn tới và khoanh viền xanh dòng Lần nộp đang chấm. */
  goBack(focusSubmissionId = this.submission?.id): void {
    if (this.submission) {
      this.router.navigate(
        ['/teacher/assignments', this.submission.assignmentId],
        focusSubmissionId ? { queryParams: { focus: focusSubmissionId } } : {},
      );
    } else {
      this.router.navigate(['/teacher/assignments']);
    }
  }

  isOwnerOf(item: any): boolean {
    return item.authorId === this.currentUid;
  }

  toggleMenu(id: string): void {
    this.openMenuId.update((c) => (c === id ? '' : id));
  }

  async startEdit(item: SubmissionComment): Promise<void> {
    this.openMenuId.set('');
    this.editAttachments.set(await this.imageService.loadAttachmentDrafts(item));
    this.editingId.set(item.id);
    this.editContent.set(item.content || '');
  }

  cancelEdit(): void {
    this.editingId.set('');
    this.editContent.set('');
    this.editAttachments.set([]);
  }

  async saveEdit(c: SubmissionComment): Promise<void> {
    if (this.savingEdit()) return;
    this.savingEdit.set(true);
    try {
      const content = this.editContent() || '';
      const drafts = this.editAttachments();
      const imageIds = await this.imageService.persistAttachments(drafts);
      const changes = { content, imageIds, imageNotes: notesOf(drafts), imageUrl: '' };
      await this.firestoreService.updateComment(c.id, changes);
      const removed = (c.imageIds || []).filter((id) => !imageIds.includes(id));
      if (removed.length) this.imageService.deleteCommentImages(removed);
      this.imageComments.update((list) =>
        list.map((x) => (x.id === c.id ? { ...x, ...changes } : x)),
      );
      this.imageCommentsMap.update((map) => {
        const next: Record<number, SubmissionComment[]> = {};
        Object.keys(map).forEach((key) => {
          const idx = Number(key);
          next[idx] = map[idx].map((x) => (x.id === c.id ? { ...x, ...changes } : x));
        });
        return next;
      });
      this.cancelEdit();
    } finally {
      this.savingEdit.set(false);
    }
  }

  async deleteItem(c: SubmissionComment): Promise<void> {
    if (!confirm('Xóa bình luận này?')) return;
    await this.firestoreService.deleteComment(c.id);
    this.imageComments.update((list) => list.filter((x) => x.id !== c.id));
    this.imageCommentsMap.update((map) => {
      const next: Record<number, SubmissionComment[]> = {};
      Object.keys(map).forEach((key) => {
        const idx = Number(key);
        next[idx] = map[idx].filter((x) => x.id !== c.id);
      });
      return next;
    });
    this.cancelEdit();
  }
}
