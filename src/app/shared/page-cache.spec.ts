import { dropSnapshot, isSavedToday, loadSnapshot, patchSnapshot, quotaResetLabel, saveSnapshot, snapshotSavedAt } from './page-cache';

/** Giờ cấp lại tính theo đồng hồ máy; so với 0h giờ Thái Bình Dương quy ra giờ máy để test chạy ở múi giờ nào cũng đúng. */
function expectedLabel(resetUtc: string): string {
  const d = new Date(resetUtc);
  const mm = d.getMinutes();
  return `${d.getHours()}h${mm ? String(mm).padStart(2, '0') : ''}`;
}

describe('quotaResetLabel — giờ có lại lượt đọc miễn phí', () => {
  it('mùa đông (giờ chuẩn Thái Bình Dương, UTC-8): 0h LA = 08:00 UTC = 15h giờ Việt Nam', () => {
    // 23h ngày 9/12 giờ Việt Nam = 16:00 UTC
    expect(quotaResetLabel(new Date('2026-12-09T16:00:00Z'))).toBe(expectedLabel('2026-12-10T08:00:00Z'));
  });

  it('mùa hè (giờ mùa hè Thái Bình Dương, UTC-7): 0h LA = 07:00 UTC = 14h giờ Việt Nam', () => {
    expect(quotaResetLabel(new Date('2026-07-01T10:00:00Z'))).toBe(expectedLabel('2026-07-02T07:00:00Z'));
  });

  it('ngay trước giờ cấp lại vẫn chỉ đúng giờ đó, không làm tròn thành 59 phút', () => {
    expect(quotaResetLabel(new Date('2026-12-10T07:59:59.500Z'))).toBe(expectedLabel('2026-12-10T08:00:00Z'));
  });
});

describe('Bản lưu trên máy của trang giáo viên (ADR 0012)', () => {
  beforeEach(() => localStorage.clear());

  it('vừa lưu thì là bản hôm nay; sang ngày khác thì không', () => {
    saveSnapshot('t:a', [1]);
    expect(isSavedToday('t:a')).toBeTrue();
    const tomorrow = new Date(Date.now() + 86_400_000);
    expect(isSavedToday('t:a', tomorrow)).toBeFalse();
  });

  it('chưa có bản lưu thì không phải bản hôm nay', () => {
    expect(isSavedToday('t:none')).toBeFalse();
  });

  it('sửa bản lưu giữ nguyên giờ đọc máy chủ', () => {
    saveSnapshot('t:b', { n: 1 });
    const at = snapshotSavedAt('t:b');
    patchSnapshot<{ n: number }>('t:b', (d) => ({ n: d.n + 1 }));
    expect(loadSnapshot<{ n: number }>('t:b')).toEqual({ n: 2 });
    expect(snapshotSavedAt('t:b')).toBe(at);
  });

  it('bỏ bản lưu thì lần sau phải đọc lại', () => {
    saveSnapshot('t:c', 1);
    dropSnapshot('t:c');
    expect(loadSnapshot('t:c')).toBeNull();
    expect(isSavedToday('t:c')).toBeFalse();
  });
});
