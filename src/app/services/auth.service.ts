import { Injectable, inject } from '@angular/core';
import {
  Auth, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, onAuthStateChanged, User,
  browserLocalPersistence, setPersistence, browserSessionPersistence,
} from '@angular/fire/auth';
import { Firestore, doc, getDoc, setDoc, collection, query, where, getDocs, updateDoc } from '@angular/fire/firestore';
import { BehaviorSubject, from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { UserProfile } from '../models';
import { TeacherNotificationStore } from './teacher-notification.store';

const STUDENT_SESSION_KEY = 'mathshine_student';
/** Hồ sơ giáo viên lưu trên máy: mở web là vào thẳng, không chờ mạng (vẫn tải lại ngầm). */
const TEACHER_PROFILE_KEY = 'mathshine_teacher_profile';
/** Chờ giữa các lần thử tải hồ sơ giáo viên khi mạng yếu (tổng khoảng 45 giây). */
const TEACHER_RETRY_DELAYS = [0, 1000, 2000, 3000, 5000, 8000, 10000, 15000];

/** Trạng thái tải hồ sơ giáo viên: '' bình thường, 'slow' mạng yếu đang thử lại, 'failed' thử hết lượt. */
export type TeacherProfileStatus = '' | 'slow' | 'failed';

function readCachedTeacher(): UserProfile | null {
  try {
    const raw = localStorage.getItem(TEACHER_PROFILE_KEY);
    const p = raw ? JSON.parse(raw) : null;
    return p?.uid && p.role === 'teacher' ? p : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private auth = inject(Auth);
  private firestore = inject(Firestore);
  private teacherNotifications = inject(TeacherNotificationStore);

  private currentUserSubject = new BehaviorSubject<User | null>(null);
  currentUser$ = this.currentUserSubject.asObservable();

  private userProfileSubject = new BehaviorSubject<UserProfile | null>(null);
  userProfile$ = this.userProfileSubject.asObservable();

  private profileDoneSubject = new BehaviorSubject<boolean>(false);
  profileDone$ = this.profileDoneSubject.asObservable();

  private teacherStatusSubject = new BehaviorSubject<TeacherProfileStatus>('');
  teacherStatus$ = this.teacherStatusSubject.asObservable();
  private loadingTeacher?: { uid: string; promise: Promise<boolean> };

  constructor() {
    const saved = localStorage.getItem(STUDENT_SESSION_KEY);
    if (saved) {
      try {
        const student = JSON.parse(saved);
        this.userProfileSubject.next({
          uid: student.id || student.uid,
          fullName: student.fullName,
          role: 'student',
          className: student.className,
          groupId: student.groupId,
        });
        this.profileDoneSubject.next(true);
      } catch {}
    }

    // Giáo viên đã đăng nhập trên máy này: dùng ngay hồ sơ đã lưu, tải lại ngầm khi Firebase xác nhận
    const cachedTeacher = readCachedTeacher();
    if (cachedTeacher && !saved) {
      this.userProfileSubject.next(cachedTeacher);
      this.profileDoneSubject.next(true);
    }

    onAuthStateChanged(this.auth, (user) => {
      this.currentUserSubject.next(user);
      if (user) {
        const cached = readCachedTeacher();
        if (cached?.uid === user.uid) {
          this.userProfileSubject.next(cached);
          this.profileDoneSubject.next(true);
        } else {
          this.profileDoneSubject.next(false);
        }
        this.loadTeacherProfile(user.uid).then((ok) => {
          // Thử hết lượt mà chưa có hồ sơ: báo xong để guard đưa về trang đăng nhập giáo viên (có nút Thử lại)
          if (!ok && !this.currentProfile) this.profileDoneSubject.next(true);
        });
      } else {
        // Đã đăng xuất (hoặc phiên hết hạn): bỏ hồ sơ giáo viên đã lưu
        if (readCachedTeacher()) {
          localStorage.removeItem(TEACHER_PROFILE_KEY);
          this.teacherNotifications.clear();
          if (this.currentProfile?.role === 'teacher') this.userProfileSubject.next(null);
        }
      }
      if (!user && !localStorage.getItem(STUDENT_SESSION_KEY)) {
        setTimeout(() => {
          if (!this.currentUser) {
            this.userProfileSubject.next(null);
            this.profileDoneSubject.next(true);
          }
        }, 800);
      }
    });

    // Safety net: never leave the app stuck on "loading" if profile lookup
    // hangs (e.g. slow mobile network). After 5s with no profile, resolve
    // as "not logged in" so guards redirect to role-select instead of hanging.
    // Không áp dụng khi đã có tài khoản giáo viên đăng nhập: khi đó chờ tải hồ sơ (có thử lại), không đẩy về role-select.
    setTimeout(() => {
      if (!this.currentProfile && !this.currentUser) {
        this.profileDoneSubject.next(true);
      }
    }, 5000);
  }

  /**
   * Tải hồ sơ giáo viên, thử lại lâu khi mạng yếu (teacherStatus$ = 'slow'); xong thì lưu trên máy.
   * Trả về true nếu đã có hồ sơ. Gọi nhiều lần cùng lúc thì dùng chung một lượt tải.
   */
  loadTeacherProfile(uid: string): Promise<boolean> {
    if (this.loadingTeacher?.uid === uid) return this.loadingTeacher.promise;
    const promise = (async () => {
      for (let i = 0; i < TEACHER_RETRY_DELAYS.length; i++) {
        if (TEACHER_RETRY_DELAYS[i]) await new Promise((r) => setTimeout(r, TEACHER_RETRY_DELAYS[i]));
        if (this.currentUser?.uid !== uid) return false;
        if (i > 0) this.teacherStatusSubject.next('slow');
        try {
          await this.fetchTeacherProfile(uid);
          this.teacherStatusSubject.next('');
          return true;
        } catch {}
      }
      this.teacherStatusSubject.next('failed');
      return !!this.currentProfile;
    })().finally(() => {
      if (this.loadingTeacher?.promise === promise) this.loadingTeacher = undefined;
    });
    this.loadingTeacher = { uid, promise };
    return promise;
  }

  private async fetchTeacherProfile(uid: string): Promise<void> {
    const teacherDoc = await getDoc(doc(this.firestore, 'teachers', uid));
    let profile: UserProfile;
    if (teacherDoc.exists()) {
      const data = teacherDoc.data() as any;
      profile = { uid, fullName: data['fullName'], role: 'teacher', subject: data['subject'] };
    } else {
      // Teacher authenticated but no Firestore doc — create one
      const emailName = this.currentUser?.email?.split('@')[0] || uid;
      await setDoc(doc(this.firestore, 'teachers', uid), {
        uid, fullName: emailName, role: 'teacher', subject: '', createdAt: new Date().toISOString(),
      });
      profile = { uid, fullName: emailName, role: 'teacher', subject: '' };
    }
    try {
      localStorage.setItem(TEACHER_PROFILE_KEY, JSON.stringify(profile));
    } catch {}
    this.userProfileSubject.next(profile);
    this.profileDoneSubject.next(true);
  }

  async refreshProfile(): Promise<void> {
    const user = this.currentUser;
    if (user) {
      this.loadingTeacher = undefined;
      await this.loadTeacherProfile(user.uid);
    }
  }

  get currentUser(): User | null {
    return this.currentUserSubject.value;
  }

  get currentProfile(): UserProfile | null {
    return this.userProfileSubject.value;
  }

  loginStudentAsGuest(student: any): void {
    localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(student));
    this.userProfileSubject.next({
      uid: student.id || student.uid,
      fullName: student.fullName,
      role: 'student',
      className: student.className,
      groupId: student.groupId,
      avatarUrl: student.avatarUrl || '',
    });
    this.profileDoneSubject.next(true);
  }

  async setPersistenceMode(local: boolean): Promise<void> {
    await setPersistence(this.auth, local ? browserLocalPersistence : browserSessionPersistence);
  }

  /**
   * Đăng nhập rồi CHỜ tải xong hồ sơ giáo viên (thử lại lâu khi mạng yếu) mới trả về, để không chuyển trang
   * khi hồ sơ chưa có (trước đây bị guard đẩy về role-select). Trả về false nếu mạng yếu, thử hết lượt.
   */
  async loginAsTeacher(email: string, password: string): Promise<boolean> {
    const result = await signInWithEmailAndPassword(this.auth, email, password);
    this.currentUserSubject.next(result.user);
    return this.loadTeacherProfile(result.user.uid);
  }

  async registerTeacher(email: string, password: string, fullName: string, subject: string): Promise<void> {
    const result = await createUserWithEmailAndPassword(this.auth, email, password);
    await setDoc(doc(this.firestore, 'teachers', result.user.uid), {
      uid: result.user.uid, fullName, subject, role: 'teacher', createdAt: new Date().toISOString(),
    });
    await this.refreshProfile();
  }

  async logout(): Promise<void> {
    localStorage.removeItem(STUDENT_SESSION_KEY);
    localStorage.removeItem(TEACHER_PROFILE_KEY);
    this.teacherNotifications.clear();
    const profile = this.currentProfile;
    if (profile?.role === 'teacher' || this.currentUser) {
      await signOut(this.auth);
    }
    this.userProfileSubject.next(null);
    this.profileDoneSubject.next(true);
  }

  getStudentByInfo(fullName: string, className: string, groupId: string, phone?: string): Observable<any> {
    const conditions = [
      where('fullName', '==', fullName),
      where('className', '==', className),
      where('groupId', '==', groupId),
    ];
    if (phone) conditions.push(where('phone', '==', phone));
    const q = query(collection(this.firestore, 'students'), ...conditions);
    return from(getDocs(q)).pipe(
      map(snapshot => snapshot.empty ? null : ({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() })),
    );
  }


}
