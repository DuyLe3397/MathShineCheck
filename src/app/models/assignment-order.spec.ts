import { Assignment, assignmentOrderKey, byAssignmentOrder } from './index';

const a = (id: string, extra: Partial<Assignment>): Assignment =>
  ({ id, groupId: 'g', title: id, sessionDate: '', description: '', createdBy: 't', createdAt: '', ...extra }) as Assignment;

describe('Thứ tự bài tập (ADR 0010)', () => {
  it('bài chưa kéo xếp theo thời gian tạo, mới trước; thiếu thời gian tạo thì theo ngày buổi học', () => {
    const list = [
      a('cu', { createdAt: '2026-10-01T00:00:00Z' }),
      a('moi', { createdAt: '2026-11-01T00:00:00Z' }),
      a('khong-tao', { sessionDate: '2026-10-15' }),
    ].sort(byAssignmentOrder);
    expect(list.map((x) => x.id)).toEqual(['moi', 'khong-tao', 'cu']);
  });

  it('bài đã kéo dùng orderKey; bài mới tạo sau đó vẫn lên đầu', () => {
    const cu = a('cu', { createdAt: '2026-10-01T00:00:00Z' });
    const keo = a('keo', { createdAt: '2026-09-01T00:00:00Z', orderKey: assignmentOrderKey(cu) + 1000 });
    const moi = a('moi', { createdAt: '2026-11-14T00:00:00Z' });
    expect([cu, keo, moi].sort(byAssignmentOrder).map((x) => x.id)).toEqual(['moi', 'keo', 'cu']);
  });
});
