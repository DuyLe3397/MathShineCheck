import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterModule } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { StudentHomeComponent } from './home.component';
import { FirestoreService } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { StudentNotificationService } from '../../services/student-notification.service';
import { Permission, Submission } from '../../models';

function submission(id: string, studentId: string, attemptNumber: number): Submission {
  return {
    id,
    assignmentId: 'bt1',
    studentId,
    imageIds: [],
    attemptNumber,
    status: 'submitted',
    submittedAt: `2026-09-2${attemptNumber}`,
  };
}

async function renderHome(
  allSubmissions: Submission[],
  permissions: Permission[],
  assignmentsList: any[] = [],
  overrides: Record<string, unknown> = {},
) {
  localStorage.clear();
  const firestore = {
    updateStudent: async () => {},
    getGroup: () => of({ id: 'nhom1', name: 'Nhóm A' }),
    getPermissionsForOwner: () => of(permissions),
    getUsersByIds: () => of([{ id: 'hs2', fullName: 'Trần Bình' }]),
    getAssignmentsByIds: async () => [{ id: 'bt1', title: 'Bài tập phân số' }],
    getHiddenAssignmentIds: () => of([]),
    getAssignmentsByGroup: () => of(assignmentsList),
    getSubmissionsByStudent: (studentId: string) => of(allSubmissions.filter((s) => s.studentId === studentId)),
    getSubmissionsByStudentForAssignments: async (studentId: string) =>
      allSubmissions.filter((s) => s.studentId === studentId),
    getAllSubmissionsByStudentAndAssignment: (studentId: string, assignmentId: string) =>
      of(allSubmissions.filter((s) => s.studentId === studentId && s.assignmentId === assignmentId)),
    getGradesBySubmissionIds: () => of([]),
    getCommentsBySubmissionIds: async () => [],
    ...overrides,
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'student/home', component: StudentHomeComponent }]),
      { provide: FirestoreService, useValue: firestore },
      {
        provide: AuthService,
        useValue: { currentProfile: { uid: 'hs1', fullName: 'Nguyễn An', role: 'student', groupId: 'nhom1' } },
      },
      { provide: StudentNotificationService, useValue: { markTabVisited: () => {} } },
    ],
  });
  // Thanh điều hướng tự đọc Firestore riêng; không thuộc phạm vi trang này.
  TestBed.overrideComponent(StudentHomeComponent, {
    set: { imports: [CommonModule, FormsModule, RouterModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
  });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/student/home', StudentHomeComponent);
  await harness.fixture.whenStable();
  harness.fixture.detectChanges();
  return harness.routeNativeElement as HTMLElement;
}

describe('Trang chủ học sinh — Yêu cầu xem bài bạn', () => {
  it('hiện lần nộp mới nhất của người xin, không phải của chủ bài', async () => {
    const page = await renderHome(
      [
        submission('a1', 'hs1', 1),
        submission('b1', 'hs2', 1),
        submission('b2', 'hs2', 2),
      ],
      [
        {
          id: 'p1',
          requesterId: 'hs2',
          ownerId: 'hs1',
          assignmentId: 'bt1',
          status: 'pending',
          createdAt: '2026-09-25',
        },
      ],
    );

    const text = page.querySelector('.notif-text')!.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Trần Bình muốn được xem bài làm Bài tập phân số (lần 2)');
  });
});

describe('Trang chủ học sinh — Chống trùng lặp Lần nộp', () => {
  it('nhiều bản ghi trùng Lần 1 chỉ hiện 1 kết quả và nút nộp tiếp theo là Lần 2', async () => {
    const page = await renderHome(
      [
        { ...submission('sub1', 'hs1', 1), submittedAt: '2026-10-18T13:35:44.807Z' },
        { ...submission('sub2', 'hs1', 1), submittedAt: '2026-10-18T13:35:45.717Z' },
        { ...submission('sub3', 'hs1', 1), submittedAt: '2026-10-18T13:35:46.666Z' },
      ],
      [],
      [
        {
          id: 'bt1',
          groupId: 'nhom1',
          title: 'Bài tập hình học',
          sessionDate: '2026-10-18',
        },
      ],
    );

    const attemptRows = page.querySelectorAll('.attempt-row');
    expect(attemptRows.length).withContext('chỉ hiện 1 dòng kết quả lần 1').toBe(1);

    const newAttemptBtn = page.querySelector('.btn-new-attempt');
    expect(newAttemptBtn).not.toBeNull();
    expect(newAttemptBtn!.textContent!.trim()).toBe('Nộp bài lần 2');
  });
});

describe('Trang chủ học sinh — Bài vừa xem', () => {
  afterEach(() => sessionStorage.clear());

  // 12 bài, bài thứ 11 (ngoài 8 bài hiện đầu) có Lần nộp vừa xem
  const assignments = Array.from({ length: 12 }, (_, i) => ({
    id: `bt${i}`,
    groupId: 'nhom1',
    title: `Bài ${i}`,
    orderKey: i,
  }));
  const viewedSub: Submission = { ...submission('s10', 'hs1', 1), assignmentId: 'bt10' };

  it('quay về trang chủ: hiện tới bài vừa xem, khoanh viền xanh thẻ và tô dòng Lần nộp đó', async () => {
    sessionStorage.setItem(
      'mathshine.studentLastViewed',
      JSON.stringify({ assignmentId: 'bt10', submissionId: 's10' }),
    );
    const page = await renderHome([viewedSub], [], assignments);
    const card = page.querySelector('#asg-bt10');
    expect(card).withContext('bài ngoài 8 bài đầu vẫn được hiện ra').not.toBeNull();
    expect(card!.classList).toContain('card-last');
    expect(page.querySelectorAll('.card-last').length).toBe(1);
    expect(card!.querySelector('.attempt-row')!.classList).toContain('attempt-last');
  });

  it('chưa xem bài nào thì không khoanh thẻ nào', async () => {
    const page = await renderHome([viewedSub], [], assignments);
    expect(page.querySelectorAll('.card-last').length).toBe(0);
  });

  it('nút xem kết quả ghi "Xem bài ›"; bấm thì ghi nhận Bài vừa xem kèm Lần nộp', async () => {
    const page = await renderHome([{ ...viewedSub, assignmentId: 'bt0' }], [], assignments);
    const btn = page.querySelector('#asg-bt0 .btn-view-attempt') as HTMLButtonElement;
    expect(btn.textContent).toContain('Xem bài ›');
    btn.click();
    expect(JSON.parse(sessionStorage.getItem('mathshine.studentLastViewed')!)).toEqual({
      assignmentId: 'bt0',
      submissionId: 's10',
    });
  });
});

describe('Trang chủ học sinh — mạng yếu', () => {
  it('lỗi mạng thì báo "Mạng yếu" có nút Thử lại, không báo nhầm "Chưa có bài tập nào"', async () => {
    const page = await renderHome([], [], [], {
      getAssignmentsByGroup: () => throwError(() => new Error('offline')),
    });
    expect(page.textContent).toContain('Mạng yếu, chưa tải được');
    expect(page.querySelector('.net-error button')?.textContent).toContain('Thử lại');
    expect(page.textContent).not.toContain('Chưa có bài tập nào');
  });

  it('Hết lượt đọc thì không báo "Mạng yếu" mà báo tạm nghỉ, kèm giờ có lại', async () => {
    const page = await renderHome([], [], [], {
      getAssignmentsByGroup: () => throwError(() => ({ code: 'resource-exhausted', message: 'Quota exceeded.' })),
    });
    const text = page.textContent!.replace(/\s+/g, ' ');
    expect(text).toMatch(/Hệ thống đang tạm nghỉ, dữ liệu sẽ cập nhật lại lúc \d{1,2}h/);
    expect(text).not.toContain('Mạng yếu');
    expect(page.querySelector('.net-error button')?.textContent).toContain('Thử lại');
  });
});
