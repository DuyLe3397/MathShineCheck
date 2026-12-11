import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { isQuotaError, loadSnapshot, quotaMessage, saveSnapshot, withTimeout } from '../../shared/page-cache';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { FirestoreService } from '../../services/firestore.service';
import { ImageService } from '../../services/image.service';
import { Grade, Submission, SubmissionComment } from '../../models';
import { AttachmentDraft, notesOf } from '../../services/image.service';
import { AttachmentLightboxComponent } from '../../shared/components/attachment-lightbox.component';
import { CommentAttachmentsComponent } from '../../shared/components/comment-attachments.component';
import { CommentAttachmentsEditorComponent } from '../../shared/components/comment-attachments-editor.component';
import { AutoGrowDirective } from '../../shared/auto-grow.directive';
import { formatScore } from '../../shared/score';
import { readResultPreview, ResultPreview } from './result-preview';
import { MathTextComponent } from '../../shared/math/math-text.component';
import { FormulaButtonComponent } from '../../shared/math/formula-button.component';
import { FormulaPreviewComponent } from '../../shared/math/formula-preview.component';

@Component({
  selector: 'app-results',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    CommentAttachmentsComponent,
    CommentAttachmentsEditorComponent,
    AttachmentLightboxComponent,
    AutoGrowDirective,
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
        padding-bottom: 40px;
        /* Nút Gửi và nút ghim 🖇️ (khung Ảnh đính kèm) cùng rộng để tâm thẳng hàng. */
        --send-btn-width: 64px;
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
        padding: 0;
        line-height: 1;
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
      .page-header h2 {
        margin: 0;
        font-size: 1.15rem;
        font-weight: 600;
        flex: 1;
      }

      .btn-peers {
        padding: 0.35rem 0.8rem;
        border: 1.5px solid rgba(255, 255, 255, 0.5);
        border-radius: 8px;
        background: transparent;
        color: #fff;
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.2s;
        flex-shrink: 0;
      }

      .btn-peers:hover {
        background: rgba(255, 255, 255, 0.15);
        border-color: #fff;
      }

      .container {
        padding: 1rem;
      }

      .score-section {
        text-align: center;
        padding: 2rem 1rem;
        background: #fff;
        border-radius: 16px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        margin-bottom: 1.25rem;
      }

      .score-label {
        font-size: 0.9rem;
        color: #64748b;
        margin-bottom: 0.5rem;
      }

      .score-value {
        font-size: 3.5rem;
        font-weight: 800;
        color: #dc2626;
        line-height: 1.1;
      }

      .score-comment {
        margin-top: 0.75rem;
        padding: 0.75rem;
        background: #f8fafc;
        border-radius: 8px;
        font-size: 0.9rem;
        color: #475569;
        white-space: pre-wrap;
      }

      .no-grade {
        text-align: center;
        padding: 2rem;
        color: #94a3b8;
      }

      .section-title {
        font-size: 1rem;
        font-weight: 600;
        color: #1e293b;
        margin: 0 0 0.75rem;
      }

      /* Điện thoại (cả dọc và xoay ngang): mỗi hàng 1 ảnh để phóng to tối đa theo chiều ngang.
         Chỉ từ tablet/desktop (min-width: 768px VÀ min-height: 600px): chia 2 cột bằng nhau;
         số ảnh lẻ thì ảnh cuối vẫn rộng nửa hàng nhưng nằm giữa. */
      .submission-images {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        align-items: start;
        gap: 1rem;
      }

      @media (min-width: 768px) and (min-height: 600px) {
        .submission-images {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .submission-image-card:last-child:nth-child(odd) {
          grid-column: 1 / -1;
          justify-self: center;
          width: calc(50% - 0.5rem);
        }
      }

      /* Tối ưu khi điện thoại xoay ngang: thu gọn khối điểm số và đệm để ảnh bài làm xuất hiện ngay trong tầm mắt */
      @media (orientation: landscape) and (max-height: 500px) {
        .page-header {
          padding: 0.6rem 1rem;
        }

        .container {
          padding: 0.75rem 1rem;
        }

        .score-section {
          padding: 0.85rem 1rem;
          margin-bottom: 0.85rem;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 1.25rem;
          text-align: left;
          flex-wrap: wrap;
        }

        .score-label {
          margin-bottom: 0;
          font-size: 0.85rem;
        }

        .score-value {
          font-size: 2.2rem;
          line-height: 1;
        }

        .score-comment {
          margin-top: 0;
          padding: 0.4rem 0.75rem;
          font-size: 0.85rem;
        }

        .no-grade {
          padding: 0.75rem;
        }
      }

      .submission-image-card {
        background: #fff;
        border-radius: 12px;
        overflow: hidden;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        min-width: 0;
      }

      /* Hiện trọn ảnh theo tỉ lệ gốc, không cắt vuông. */
      .submission-image-card img {
        width: 100%;
        height: auto;
        display: block;
        cursor: zoom-in;
      }

      .comments-section {
        padding: 0.75rem;
        border-top: 1px solid #f1f5f9;
      }

      .comments-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        cursor: pointer;
        padding: 0.25rem 0 0.5rem;
        font-weight: 600;
        font-size: 0.88rem;
        color: #1e293b;
        user-select: none;
      }
      .comments-header:hover {
        color: #2563eb;
      }
      .comments-toggle {
        font-size: 0.7rem;
        color: #94a3b8;
      }

      .comments-list {
        margin-bottom: 0.75rem;
      }

      .comment-content {
        color: #334155;
        word-break: break-word;
        white-space: pre-wrap;
      }

      .comment-time {
        font-size: 0.72rem;
        color: #94a3b8;
        margin-top: 0.15rem;
      }

      .comment-input-row {
        display: flex;
        gap: 0.5rem;
        align-items: flex-end;
      }

      .comment-input {
        flex: 1;
        padding: 0.5rem 0.75rem;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        font-size: 0.85rem;
        line-height: 1.4;
        font-family: inherit;
        outline: none;
      }

      .comment-input:focus {
        border-color: #2563eb;
      }

      .send-btn {
        width: var(--send-btn-width);
        flex-shrink: 0;
        padding: 0.5rem 0;
        background: #2563eb;
        color: #fff;
        border: none;
        border-radius: 8px;
        font-size: 0.85rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }

      .send-btn:disabled {
        background: #94a3b8;
        cursor: not-allowed;
      }

      .loading {
        text-align: center;
        padding: 2rem;
        color: #64748b;
      }

      /* Khung một ảnh bài làm đang tải / không tải được (ảnh hiện dần, từng ảnh một) */
      .image-slot {
        min-height: 220px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        color: #64748b;
        font-size: 0.9rem;
        background: #f1f5f9;
      }
      .image-slot.failed {
        color: #b91c1c;
        background: #fef2f2;
      }

      .images-loading {
        text-align: center;
        padding: 2.5rem 1rem;
        color: #64748b;
        background: #fff;
        border-radius: 12px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
      }

      .spinner {
        width: 40px;
        height: 40px;
        margin: 0 auto 0.9rem;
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

      .comment-item {
        display: flex;
        gap: 0.5rem;
        padding: 0.5rem;
        border-bottom: 1px solid #f1f5f9;
        font-size: 0.85rem;
        cursor: pointer;
        transition: background 0.15s;
      }
      .comment-item.highlighted {
        background: #eff6ff;
        border-radius: 6px;
      }
      .comment-avatar {
        width: 28px;
        height: 28px;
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
        font-size: 0.85rem;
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
        margin-bottom: 0.15rem;
        cursor: pointer;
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

      .profile-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.5);
        z-index: 999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
      }
      .profile-card {
        background: #fff;
        border-radius: 16px;
        padding: 2rem;
        max-width: 360px;
        width: 100%;
        text-align: center;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        position: relative;
      }
      .profile-back {
        position: absolute;
        top: 12px;
        left: 12px;
        background: #f1f5f9;
        border: none;
        border-radius: 8px;
        padding: 6px 12px;
        font-size: 0.85rem;
        cursor: pointer;
        color: #475569;
        font-weight: 600;
      }
      .profile-back:hover {
        background: #e2e8f0;
      }
      .profile-avatar {
        width: 80px;
        height: 80px;
        border-radius: 50%;
        overflow: hidden;
        background: #f1f5f9;
        margin: 0 auto 1rem;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 2.5rem;
      }
      .profile-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .profile-name {
        font-size: 1.2rem;
        font-weight: 700;
        color: #1e293b;
        margin-bottom: 0.25rem;
      }
      .profile-meta {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
        margin-bottom: 0.75rem;
      }
      .profile-role {
        font-size: 0.8rem;
        background: #dbeafe;
        color: #2563eb;
        padding: 0.15rem 0.6rem;
        border-radius: 6px;
        font-weight: 600;
      }
      .profile-class {
        font-size: 0.8rem;
        background: #f1f5f9;
        color: #64748b;
        padding: 0.15rem 0.6rem;
        border-radius: 6px;
        font-weight: 600;
      }
      .profile-bio {
        font-size: 0.9rem;
        color: #64748b;
        line-height: 1.5;
        white-space: pre-wrap;
      }
      .profile-loading {
        margin-top: 1rem;
        color: #94a3b8;
        font-size: 0.85rem;
      }
      .item-menu { position: relative; margin-left: auto; flex-shrink: 0; }
      .menu-btn { background: #fff; border: 1px solid #cbd5e1; cursor: pointer; font-size: 1.1rem; line-height: 1; padding: 2px 6px; color: #64748b; border-radius: 6px; }
      .menu-btn:hover { background: #f1f5f9; border-color: #94a3b8; color: #1e293b; }
      .menu-popup { position: absolute; right: 100%; margin-right: 4px; top: 50%; transform: translateY(-50%); background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.15); z-index: 50; min-width: 110px; overflow: hidden; }
      .menu-overlay { position: fixed; inset: 0; z-index: 40; }
      .menu-popup button { display: block; width: calc(100% - 8px); margin: 2px 4px; padding: 8px 12px; border: 1px solid transparent; border-radius: 8px; background: none; text-align: left; cursor: pointer; font-size: 0.85rem; color: #334155; }
      .menu-popup button:hover { background: #f8fafc; border-color: #2563eb; box-shadow: 0 3px 12px rgba(37, 99, 235, 0.2); }
      .edit-area { display: flex; flex-direction: column; gap: 6px; padding: 6px 0; }
      .edit-input { width: 100%; padding: 6px 10px; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 0.85rem; line-height: 1.4; font-family: inherit; }
      .edit-actions { display: flex; gap: 6px; }
      .edit-save { background: #2563eb; color: #fff; border: none; border-radius: 6px; padding: 5px 14px; cursor: pointer; font-size: 0.82rem; }
      .edit-cancel { background: #f1f5f9; color: #64748b; border: none; border-radius: 6px; padding: 5px 14px; cursor: pointer; font-size: 0.82rem; }
    `,
  ],
  template: `
    <div class="page-header">
      <button class="back-btn" (click)="goBack()">←</button>
      <h2>Quay lại</h2>
      <button class="btn-peers" (click)="viewPeers()">
        Xem bài làm của bạn khác
      </button>
    </div>
    @if (assignmentTitle()) {
      <div class="assignment-bar" [title]="assignmentTitle()">
        Bài: <strong>{{ assignmentTitle() }}</strong> · Lần {{ attemptNumber() }}
      </div>
    }

    <div class="container">
      <!-- Mạng yếu: báo và cho thử lại; đang hiện dữ liệu lần trước thì ghi "Đang cập nhật…" -->
      @if (loadError()) {
        <div class="net-banner net-error">
          @if (quotaMsg()) {
            {{ quotaMsg() }}{{ submission() ? ' Em vẫn xem được dữ liệu lần trước.' : '' }}
          } @else {
            Mạng yếu, chưa tải được{{ submission() ? ' đầy đủ' : '' }}.
          }
          <button (click)="retryLoad()">Thử lại</button>
        </div>
      } @else if (refreshing() && !loading()) {
        <div class="net-banner">Đang cập nhật…</div>
      }
      @if (loading()) {
        <div class="loading">Đang tải...</div>
      }

      @if (!loading()) {
        @if (grade()) {
          <div class="score-section">
            <div class="score-label">Điểm số</div>
            <div class="score-value">{{ formatScore(grade()?.scoreValue) }}</div>
            @if (grade()?.comment) {
              <div class="score-comment"><math-text [text]="grade()?.comment" /></div>
            }
          </div>
        } @else {
          <div class="score-section">
            <div class="no-grade">Bài chưa được chấm</div>
          </div>
        }

        @if (imagesLoading()) {
          <div class="images-loading">
            <div class="spinner"></div>
            Đang tải hình ảnh bài làm của bạn...
          </div>
        }

        @if (imageSlots().length > 0) {
          <div class="submission-images">
            @for (url of imageSlots(); track $index; let i = $index) {
              <div class="submission-image-card" [id]="'sub-img-' + i">
                @if (url) {
                  <img
                    [src]="url"
                    alt="Submitted image"
                    (click)="openZoom(i)"
                  />
                } @else if (url === null) {
                  <div class="image-slot failed">Chưa tải được ảnh {{ i + 1 }}, em bấm Thử lại ở trên nhé.</div>
                } @else {
                  <div class="image-slot"><div class="spinner"></div>Đang tải ảnh {{ i + 1 }}…</div>
                }

                <div class="comments-section">
                  <div class="comments-header" (click)="toggleComments($index)">
                    <span
                      >Bình luận ({{
                        (commentsMap()[$index] || []).length
                      }})</span
                    >
                    <span class="comments-toggle">{{
                      expandedComments().has($index) ? '▲' : '▼'
                    }}</span>
                  </div>
                  @if (expandedComments().has($index)) {
                    <div class="comments-list">
                      @for (c of commentsMap()[$index] || []; track c.id) {
                        <div
                          class="comment-item"
                          [class.highlighted]="
                            highlightedAuthor() === c.authorName
                          "
                          (click)="toggleHighlightAuthor(c.authorName)"
                        >
                          <div
                            class="comment-avatar"
                            style="cursor:pointer"
                            (click)="
                              openProfile(c.authorId, c.authorName);
                              $event.stopPropagation()
                            "
                          >
                            @if (
                              c.authorAvatarUrl || avatarCache()[c.authorId]
                            ) {
                              <img
                                [src]="
                                  c.authorAvatarUrl || avatarCache()[c.authorId]
                                "
                                alt=""
                              />
                            } @else {
                              <span class="comment-avatar-placeholder">👤</span>
                            }
                          </div>
                          <div class="comment-body">
                            <div
                              class="comment-author"
                              style="cursor:pointer"
                              (click)="
                                openProfile(c.authorId, c.authorName);
                                $event.stopPropagation()
                              "
                            >
                              {{
                                c.authorName ||
                                  (c.authorRole === 'teacher'
                                    ? 'Giáo viên'
                                    : 'Bạn')
                              }}
                            </div>
                            @if (editingId() === c.id) {
                              <div class="edit-area" (click)="$event.stopPropagation()">
                                <div class="fx-row">
                                  <textarea
                                    #editField
                                    class="edit-input"
                                    rows="1"
                                    autoGrow
                                    enterkeyhint="enter"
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
                                [canRotate]="isOwnerOf(c)"
                                [legacyUrl]="c.imageUrl"
                              />
                            }
                            <div class="comment-time">
                              {{ c.createdAt | date: 'dd/MM/yyyy HH:mm' }}
                            </div>
                          </div>
                          @if (isOwnerOf(c)) {
                            <div class="item-menu" (click)="$event.stopPropagation()">
                              <button class="menu-btn" (click)="toggleMenu(c.id)">
                                ⋮
                              </button>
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
                    </div>

                    <div class="comment-input-row">
                      <textarea
                        #newCommentField
                        class="comment-input"
                        rows="1"
                        autoGrow
                        enterkeyhint="enter"
                        placeholder="Thêm bình luận..."
                        [ngModel]="newComments()[$index] || ''"
                        (ngModelChange)="updateNewComment($index, $event)"
                        (paste)="composer.onPaste($event)"
                      ></textarea>
                      <formula-button [field]="newCommentField" />
                      <button
                        class="send-btn"
                        [disabled]="
                          sendingIndex() === $index ||
                          (!newComments()[$index] &&
                            !(commentDrafts()[$index] || []).length)
                        "
                        (click)="sendComment(i)"
                      >
                        {{ sendingIndex() === $index ? '...' : 'Gửi' }}
                      </button>
                    </div>
                    <formula-preview [field]="newCommentField" [text]="newComments()[$index]" />
                    <comment-attachments-editor
                      #composer
                      [items]="commentDrafts()[$index] || []"
                      (itemsChange)="setCommentDrafts($index, $event)"
                    />
                  }
                </div>
              </div>
            }
          </div>
        }
      }
    </div>

    @if (openMenuId()) {
      <div class="menu-overlay" (click)="openMenuId.set('')"></div>
    }

    <!-- Màn hình xem ảnh bài làm (CONTEXT.md) -->
    <attachment-lightbox
      [urls]="submittedImages()"
      label="Ảnh"
      [index]="zoomIndex()"
      (indexChange)="onZoomIndexChange($event)"
    />

    @if (selectedProfile()) {
      <div class="profile-overlay" (click)="closeProfile()">
        <div class="profile-card" (click)="$event.stopPropagation()">
          <button class="profile-back" (click)="closeProfile()">
            ← Quay lại
          </button>
          <div class="profile-avatar">
            @if (selectedProfile()?.avatarUrl) {
              <img [src]="selectedProfile()?.avatarUrl" alt="" />
            } @else {
              <span>👤</span>
            }
          </div>
          <div class="profile-name">{{ selectedProfile()?.fullName }}</div>
          <div class="profile-meta">
            <span class="profile-role">{{ selectedProfile()?.role }}</span>
            @if (selectedProfile()?.className) {
              <span class="profile-class">{{
                selectedProfile()?.className
              }}</span>
            }
          </div>
          <div class="profile-bio">
            {{ selectedProfile()?.bio || 'Chưa có tiểu sử' }}
          </div>
          @if (loadingProfile()) {
            <div class="profile-loading">Đang tải...</div>
          }
        </div>
      </div>
    }
  `,
})
export class ResultsComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private firestoreService = inject(FirestoreService);
  private imageService = inject(ImageService);

  protected readonly formatScore = formatScore;

  grade = signal<Grade | null>(null);
  /** Ảnh bài làm theo thứ tự, hiện dần từng ảnh: chuỗi là ảnh đã tải, undefined đang tải, null không tải được. */
  imageSlots = signal<(string | null | undefined)[]>([]);
  /** Danh sách ảnh cho Màn hình xem ảnh bài làm (giữ đúng vị trí; ảnh chưa có là chuỗi rỗng). */
  submittedImages = computed(() => this.imageSlots().map((u) => u || ''));
  /** Ảnh đang tải theo danh sách nào (để không tải lại khi đã có đủ). */
  private imageIdsLoaded = '';
  /** Thông tin trang chủ đưa sang khi bấm "Xem bài ›" (hiện ngay khi chưa tải xong). */
  private preview: ResultPreview | null = null;
  attemptNumber = computed(() => this.submission()?.attemptNumber || this.previewAttempt() || 1);
  private previewAttempt = signal(0);
  commentsMap = signal<Record<number, SubmissionComment[]>>({});
  newComments = signal<Record<number, string>>({});
  loading = signal(true);
  zoomIndex = signal<number | null>(null);
  highlightedAuthor = signal<string | null>(null);
  avatarCache = signal<Record<string, string>>({});
  selectedProfile = signal<{
    uid: string;
    fullName: string;
    avatarUrl: string;
    bio: string;
    role: string;
    className: string;
  } | null>(null);
  loadingProfile = signal(false);
  expandedComments = signal<Set<number>>(new Set());
  commentDrafts = signal<Record<number, AttachmentDraft[]>>({});
  sendingIndex = signal<number | null>(null);
  openMenuId = signal('');
  editingId = signal('');
  editContent = signal('');
  editAttachments = signal<AttachmentDraft[]>([]);
  savingEdit = signal(false);
  imagesLoading = signal(true);
  submission = signal<Submission | null>(null);
  /** Tên Bài tập của Lần nộp này, hiện ngay dưới thanh đầu trang. */
  assignmentTitle = signal('');
  assignmentId = '';
  profile = this.authService.currentProfile;

  /** Đang tải dữ liệu mới từ máy chủ (trong lúc vẫn hiện dữ liệu lần trước). */
  refreshing = signal(false);
  /** Mạng yếu: quá thời gian chờ hoặc lỗi, hiện nút Thử lại. */
  loadError = signal(false);
  /** Lỗi do Hết lượt đọc: câu báo thay cho "Mạng yếu". */
  quotaMsg = signal('');
  private loadSeq = 0;

  private failLoad(e: unknown): void {
    const quota = isQuotaError(e);
    this.quotaMsg.set(quota ? quotaMessage.student() : '');
    this.loadError.set(true);
  }
  private readonly onOnline = () => {
    if (this.loadError()) this.loadData();
  };

  ngOnInit(): void {
    const submissionId = this.route.snapshot.paramMap.get('submissionId');
    if (!submissionId) {
      this.router.navigate(['/student/home']);
      return;
    }
    window.addEventListener('online', this.onOnline);
    this.applyPreview(submissionId);
    this.loadData();
    this.firestoreService
      .updateSubmission(submissionId, { lastCommentSeenAt: new Date().toISOString() })
      .catch(() => {});
  }

  ngOnDestroy(): void {
    window.removeEventListener('online', this.onOnline);
  }

  /** Vừa bấm "Xem bài ›" ở trang chủ: hiện ngay tên bài, lần nộp, điểm và bắt đầu tải ảnh, trước khi đọc máy chủ. */
  private applyPreview(submissionId: string): void {
    const p = readResultPreview(submissionId);
    if (!p) return;
    this.preview = p;
    this.assignmentId = p.assignmentId;
    this.assignmentTitle.set(p.title);
    this.previewAttempt.set(p.attemptNumber);
    if (p.score !== undefined) this.grade.set({ scoreValue: p.score } as Grade);
    this.loading.set(false);
    if (p.imageIds.length) this.loadSubmissionImages(p.imageIds);
  }

  /**
   * Hiện ngay điểm và nhận xét lần trước (lưu trên máy), rồi tải: Lần nộp, sau đó song song tên bài, điểm, nhận xét.
   * Ảnh bài làm (nặng) tải riêng, không chặn điểm và nhận xét. Quá thời gian chờ hoặc lỗi thì báo "Mạng yếu" + Thử lại.
   */
  async loadData(): Promise<void> {
    const submissionId = this.route.snapshot.paramMap.get('submissionId');
    if (!submissionId) return;
    const seq = ++this.loadSeq;
    const cacheKey = `results:${submissionId}`;
    type Snap = { submission: Submission; title: string; grade: Grade | null; comments: SubmissionComment[] };
    if (!this.submission()) {
      const snap = loadSnapshot<Snap>(cacheKey);
      if (snap?.submission) {
        this.submission.set(snap.submission);
        this.assignmentId = snap.submission.assignmentId;
        this.assignmentTitle.set(snap.title || '');
        this.grade.set(snap.grade);
        this.applyComments(snap.comments || []);
        this.loading.set(false);
        if (snap.submission.imageIds?.length) this.loadSubmissionImages(snap.submission.imageIds);
      }
    }
    this.loadError.set(false);
    this.refreshing.set(true);
    try {
      const sub = await withTimeout(this.firestoreService.getSubmission(submissionId));
      if (seq !== this.loadSeq) return;
      if (!sub) {
        this.loading.set(false);
        this.imagesLoading.set(false);
        return;
      }
      this.submission.set(sub);
      this.assignmentId = sub.assignmentId;
      this.loadSubmissionImages(sub.imageIds || []);
      const [assignment, grade, comments] = await withTimeout(
        Promise.all([
          this.firestoreService.getAssignment(sub.assignmentId),
          firstValueFrom(this.firestoreService.getGradeBySubmission(sub.id)),
          firstValueFrom(this.firestoreService.getCommentsBySubmission(sub.id)),
        ]),
      );
      if (seq !== this.loadSeq) return;
      this.assignmentTitle.set(assignment?.title || '');
      this.grade.set(grade);
      this.applyComments(comments);
      saveSnapshot(cacheKey, { submission: sub, title: assignment?.title || '', grade, comments } satisfies Snap);
    } catch (e) {
      if (seq === this.loadSeq) this.failLoad(e);
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
        this.refreshing.set(false);
      }
    }
  }

  /**
   * Tải ảnh bài làm song song, ảnh nào xong hiện ảnh đó (khung "Đang tải ảnh…" thay chỗ ảnh chưa có).
   * Đã có đủ ảnh của đúng danh sách này thì thôi; force (Thử lại) thì tải lại những ảnh chưa có.
   */
  private loadSubmissionImages(imageIds: string[], force = false): void {
    const key = imageIds.join(',');
    const slots = this.imageSlots();
    const same = key === this.imageIdsLoaded;
    if (same && (!force || slots.every((u) => u))) return;
    this.imageIdsLoaded = key;
    this.imagesLoading.set(false);
    this.imageSlots.set(imageIds.map((_, i) => (same && slots[i]) || undefined));
    imageIds.forEach((id, i) => {
      if (this.imageSlots()[i]) return;
      withTimeout(this.imageService.getSubmissionImage(id), 45000)
        .then((url) => this.setImageSlot(key, i, url ?? null))
        .catch((e) => {
          this.setImageSlot(key, i, null);
          this.failLoad(e);
        });
    });
  }

  private setImageSlot(key: string, i: number, url: string | null): void {
    if (key !== this.imageIdsLoaded) return;
    this.imageSlots.update((s) => s.map((u, j) => (j === i ? url : u)));
  }

  private applyComments(comments: SubmissionComment[]): void {
    const map: Record<number, SubmissionComment[]> = {};
    for (const c of comments) {
      const idx = c.imageIndex ?? 0;
      if (!map[idx]) map[idx] = [];
      map[idx].push(c);
    }
    this.commentsMap.set(map);
    this.loadAvatarForComments(comments);
  }

  /** Thử lại: tải lại dữ liệu, và ảnh bài làm nếu lần trước chưa tải được. */
  retryLoad(): void {
    this.loadData();
    const ids = this.submission()?.imageIds || this.preview?.imageIds;
    if (ids) this.loadSubmissionImages(ids, true);
  }

  /** Tải lại nhận xét (sau khi gửi / sửa / xoá). */
  private loadComments(): void {
    const sub = this.submission();
    if (!sub) return;
    this.firestoreService.getCommentsBySubmission(sub.id).subscribe((comments) => this.applyComments(comments));
  }

  updateNewComment(index: number, value: string): void {
    this.newComments.update((current) => ({ ...current, [index]: value }));
  }

  async sendComment(imageIndex: number): Promise<void> {
    const sub = this.submission();
    const profile = this.authService.currentProfile;
    const content = this.newComments()[imageIndex];
    const drafts = this.commentDrafts()[imageIndex] || [];
    if (!sub || !profile || (!content && !drafts.length)) return;
    if (this.sendingIndex() !== null) return;

    this.sendingIndex.set(imageIndex);
    try {
      const imageIds = await this.imageService.persistAttachments(drafts);
      await this.firestoreService.addComment({
        submissionId: sub.id,
        imageIndex,
        authorId: profile.uid,
        authorName: profile.fullName,
        authorAvatarUrl: profile.avatarUrl || '',
        authorRole: 'student',
        content: content || '',
        imageIds,
        imageNotes: notesOf(drafts),
      });
      this.updateNewComment(imageIndex, '');
      this.setCommentDrafts(imageIndex, []);
      this.loadComments();
    } finally {
      this.sendingIndex.set(null);
    }
  }

  setCommentDrafts(imageIndex: number, drafts: AttachmentDraft[]): void {
    this.commentDrafts.update((m) => ({ ...m, [imageIndex]: drafts }));
  }

  private loadAvatarForComments(comments: SubmissionComment[]): void {
    const authorsToLoad = new Set<string>();
    for (const c of comments) {
      if (c.authorId && !c.authorAvatarUrl && !this.avatarCache()[c.authorId]) {
        authorsToLoad.add(c.authorId);
      }
    }
    authorsToLoad.forEach((id) => this.loadAuthorAvatar(id));
  }

  private async loadAuthorAvatar(authorId: string): Promise<void> {
    try {
      const teacher = await this.firestoreService.getDocById(
        'teachers',
        authorId,
      );
      if (teacher?.avatarUrl) {
        this.avatarCache.update((m) => ({
          ...m,
          [authorId]: teacher.avatarUrl,
        }));
        return;
      }
    } catch {}
    try {
      const student = await this.firestoreService.getDocById(
        'students',
        authorId,
      );
      if (student?.avatarUrl) {
        this.avatarCache.update((m) => ({
          ...m,
          [authorId]: student.avatarUrl,
        }));
        return;
      }
    } catch {}
    this.avatarCache.update((m) => ({ ...m, [authorId]: '' }));
  }

  toggleHighlightAuthor(authorName: string): void {
    this.highlightedAuthor.update((current) =>
      current === authorName ? null : authorName,
    );
  }

  async openProfile(uid: string, fullName: string): Promise<void> {
    this.loadingProfile.set(true);
    let avatarUrl = '';
    let bio = '';
    let role = '';
    let className = '';
    try {
      const teacher = await this.firestoreService.getDocById('teachers', uid);
      if (teacher) {
        role = 'Giáo viên';
        if (teacher.avatarUrl) avatarUrl = teacher.avatarUrl;
      }
    } catch {}
    if (!role) {
      try {
        const student = await this.firestoreService.getDocById('students', uid);
        if (student) {
          role = 'Học sinh';
          className = student.className || '';
          if (student.avatarUrl) avatarUrl = student.avatarUrl;
        }
      } catch {}
    }
    try {
      const profile = await this.firestoreService.getDocById(
        'userProfiles',
        uid,
      );
      if (profile?.bio) bio = profile.bio;
    } catch {}
    this.selectedProfile.set({
      uid,
      fullName,
      avatarUrl,
      bio,
      role,
      className,
    });
    this.loadingProfile.set(false);
  }

  closeProfile(): void {
    this.selectedProfile.set(null);
  }

  openZoom(i: number): void {
    this.zoomIndex.set(i);
  }

  /** Đóng màn hình xem ảnh thì cuộn tới ảnh vừa xem cuối cùng (không khoanh viền). */
  onZoomIndexChange(i: number | null): void {
    const last = this.zoomIndex();
    this.zoomIndex.set(i);
    if (i === null && last !== null) {
      setTimeout(() => document.getElementById('sub-img-' + last)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }

  goBack(): void {
    this.router.navigate(['/student/home']);
  }

  viewPeers(): void {
    if (this.assignmentId) {
      this.router.navigate(['/student/peers', this.assignmentId]);
    }
  }

  toggleComments(index: number): void {
    this.expandedComments.update((s) => {
      const next = new Set(s);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  isOwnerOf(item: any): boolean {
    return item.authorId === this.profile?.uid;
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
      this.commentsMap.update((map) => {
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
    this.commentsMap.update((map) => {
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
