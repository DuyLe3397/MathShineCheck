import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { HiddenAssignmentsComponent } from './hidden-assignments.component';
import { FirestoreService } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { Assignment, Student } from '../../models';

describe('Ẩn bài tập — nút Ẩn tất cả', () => {
  function render() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: FirestoreService, useValue: { getClasses: () => of([]), getAllGroups: () => of([]) } },
        { provide: AuthService, useValue: { currentProfile: { fullName: 'Cô Lan' } } },
      ],
    });
    TestBed.overrideComponent(HiddenAssignmentsComponent, {
      set: { imports: [CommonModule, FormsModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    const fixture = TestBed.createComponent(HiddenAssignmentsComponent);
    const page = fixture.componentInstance;
    page.students = [{ uid: 'hs1', fullName: 'Nguyễn An' } as Student];
    page.assignments = ['bt1', 'bt2', 'bt3'].map((id) => ({ id, title: id }) as Assignment);
    page.selectedGroupId = 'nhom1';
    page.selectedStudentId = 'hs1';
    page.draftHidden = new Set(['bt1']);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.trim() === label)!;
    return { fixture, page, el, button };
  }

  it('bỏ tích mọi bài của học sinh đang chọn, chưa lưu cho tới khi bấm Lưu', () => {
    const { fixture, page, el, button } = render();
    button('Ẩn tất cả').click();
    fixture.detectChanges();
    expect([...page.draftHidden].sort()).toEqual(['bt1', 'bt2', 'bt3']);
    const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
    expect(boxes.length).toBe(3);
    expect(boxes.every((b) => !b.checked)).toBeTrue();
    expect(page.isDirty).toBeTrue();
  });

  it('đã ẩn hết thì nút Ẩn tất cả bị mờ', () => {
    const { fixture, page, button } = render();
    page.draftHidden = new Set(['bt1', 'bt2', 'bt3']);
    fixture.detectChanges();
    expect(button('Ẩn tất cả').disabled).toBeTrue();
  });
});
