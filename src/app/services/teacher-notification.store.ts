import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FirestoreService } from './firestore.service';
import { TeacherNotification } from '../models';

/**
 * Danh sách thông báo của giáo viên, giữ chung cho mọi trang.
 * Mỗi trang giáo viên có một chuông riêng; nếu mỗi chuông tự đọc thì mỗi lần chuyển trang tốn 50 lượt đọc.
 * Ở đây chỉ đọc lần đầu, và khi bấm Làm mới (reload). Đăng xuất thì clear.
 */
@Injectable({ providedIn: 'root' })
export class TeacherNotificationStore {
  private firestoreService = inject(FirestoreService);

  readonly notifications = signal<TeacherNotification[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter((n) => !n.isRead).length);

  private uid: string | null = null;
  private loaded: Promise<void> | null = null;

  /** Đọc nếu chưa có danh sách của giáo viên này; đã có thì dùng lại, không tốn lượt đọc. */
  ensureLoaded(uid: string): Promise<void> {
    if (this.uid !== uid) {
      this.clear();
      this.uid = uid;
    }
    if (!this.loaded) {
      const loading = this.reload(uid).catch((e) => {
        if (this.loaded === loading) this.loaded = null; // lỗi thì trang sau thử đọc lại
        throw e;
      });
      this.loaded = loading;
    }
    return this.loaded;
  }

  /** Đọc lại từ máy chủ (nút Làm mới). */
  async reload(uid: string): Promise<void> {
    this.uid = uid;
    const items = await firstValueFrom(this.firestoreService.getNotificationsForTeacher(uid));
    if (this.uid !== uid) return;
    this.notifications.set(items);
    this.loaded ??= Promise.resolve(); // Làm mới thành công sau lần đầu lỗi thì trang sau khỏi đọc lại
  }

  markRead(id: string): void {
    this.notifications.update((list) => list.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
  }

  markAllRead(): void {
    this.notifications.update((list) => list.map((x) => ({ ...x, isRead: true })));
  }

  /** Đăng xuất: bỏ danh sách đang giữ. */
  clear(): void {
    this.uid = null;
    this.loaded = null;
    this.notifications.set([]);
  }
}
