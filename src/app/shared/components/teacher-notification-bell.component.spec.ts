import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TeacherNotificationBellComponent } from './teacher-notification-bell.component';
import { AuthService } from '../../services/auth.service';
import { FirestoreService } from '../../services/firestore.service';
import { NotificationRefreshService } from '../../services/notification-refresh.service';
import { TeacherNotificationStore } from '../../services/teacher-notification.store';
import { TeacherNotification } from '../../models';

const notif = (id: string, isRead = false) =>
  ({ id, teacherId: 'gv1', type: 'new_submission', message: id, isRead, createdAt: '2026-12-11' }) as unknown as TeacherNotification;

describe('Chuông thông báo giáo viên', () => {
  let read: jasmine.Spy;
  let list: TeacherNotification[];

  beforeEach(() => {
    list = [notif('a'), notif('b', true)];
    read = jasmine.createSpy('getNotificationsForTeacher').and.callFake(() => of(list));
    TestBed.configureTestingModule({
      imports: [TeacherNotificationBellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentProfile: { uid: 'gv1', role: 'teacher' } } },
        {
          provide: FirestoreService,
          useValue: {
            getNotificationsForTeacher: read,
            markNotificationRead: () => Promise.resolve(),
            markAllNotificationsRead: () => Promise.resolve(),
          },
        },
      ],
    });
  });

  async function openPage() {
    const fixture = TestBed.createComponent(TeacherNotificationBellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('chuyển sang trang khác không đọc lại thông báo', async () => {
    const first = await openPage();
    first.destroy();
    const second = await openPage();
    expect(read).toHaveBeenCalledTimes(1);
    expect(second.componentInstance.unreadCount()).toBe(1);
  });

  it('bấm Làm mới thì đọc lại và thấy thông báo mới', async () => {
    const page = await openPage();
    list = [notif('c'), ...list];
    await TestBed.inject(NotificationRefreshService).reloadAll();
    page.detectChanges();
    expect(read).toHaveBeenCalledTimes(2);
    expect(page.componentInstance.unreadCount()).toBe(2);
  });

  it('đánh dấu đã đọc ở trang này thì sang trang khác vẫn thấy đã đọc', async () => {
    const first = await openPage();
    first.componentInstance.openNotification(list[0]);
    first.destroy();
    const second = await openPage();
    expect(second.componentInstance.unreadCount()).toBe(0);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('đăng xuất thì lần sau đọc lại từ đầu', async () => {
    (await openPage()).destroy();
    TestBed.inject(TeacherNotificationStore).clear();
    await openPage();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('lần đọc đầu lỗi thì trang sau thử đọc lại', async () => {
    read.and.returnValues(
      new (await import('rxjs')).Observable((s) => s.error(new Error('mất mạng'))),
      of(list),
    );
    (await openPage()).destroy();
    const second = await openPage();
    expect(read).toHaveBeenCalledTimes(2);
    expect(second.componentInstance.unreadCount()).toBe(1);
  });
});
