import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { AuthGuard, rememberTeacherReturnUrl, takeTeacherReturnUrl } from './auth.guard';

describe('teacher return url (link trong Email thông báo)', () => {
  afterEach(() => sessionStorage.clear());

  it('trả lại đúng trang giáo viên đã nhớ, kèm query', () => {
    rememberTeacherReturnUrl('/teacher/grade/sub1?comment=2');
    expect(takeTeacherReturnUrl()).toBe('/teacher/grade/sub1?comment=2');
  });

  it('chỉ dùng một lần', () => {
    rememberTeacherReturnUrl('/teacher/discussions?discussion=d1&reply=r1');
    takeTeacherReturnUrl();
    expect(takeTeacherReturnUrl()).toBeNull();
  });

  it('bỏ qua đường dẫn ngoài khu giáo viên', () => {
    rememberTeacherReturnUrl('https://evil.example/teacher/');
    expect(takeTeacherReturnUrl()).toBeNull();
    rememberTeacherReturnUrl('/student/home');
    expect(takeTeacherReturnUrl()).toBeNull();
  });
});

describe('AuthGuard khi mạng yếu', () => {
  const run = (currentUser: unknown) => {
    const navigated: unknown[] = [];
    const authStub = {
      currentProfile: null,
      currentUser,
      profileDone$: of(true),
    };
    TestBed.configureTestingModule({
      providers: [
        AuthGuard,
        { provide: AuthService, useValue: authStub },
        { provide: Router, useValue: { navigate: (c: unknown[]) => navigated.push(c) } },
      ],
    });
    const guard = TestBed.inject(AuthGuard);
    const result = guard.canActivate({ data: { role: 'teacher' } } as any, { url: '/teacher/dashboard' } as any);
    (result as any).subscribe?.(() => {});
    return navigated;
  };
  afterEach(() => {
    TestBed.resetTestingModule();
    sessionStorage.clear();
  });

  it('đã đăng nhập nhưng chưa tải được hồ sơ: về trang đăng nhập giáo viên, không về role-select', () => {
    expect(run({ uid: 't1' })).toEqual([['/auth/teacher/login']]);
  });

  it('chưa đăng nhập: về role-select như cũ', () => {
    expect(run(null)).toEqual([['/role-select']]);
  });
});
