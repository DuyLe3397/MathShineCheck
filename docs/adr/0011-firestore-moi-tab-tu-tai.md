# Firestore mỗi tab tự tải (bộ nhớ đệm trong tab), không dùng chung kho IndexedDB giữa các tab

Trước đây web khởi tạo Firestore với `persistentLocalCache` + `persistentMultipleTabManager`: mọi tab dùng chung một kho IndexedDB, và chỉ một tab chính giữ kết nối tới máy chủ; các tab khác nhờ tab chính tải hộ (cả `getDocs`). Giáo viên làm việc với rất nhiều tab cùng lúc (Tổng quan, nhiều tab Chi tiết bài tập, tab chấm mở từ Thống kê), tab chính thường là một tab đang nằm nền bị trình duyệt làm chậm, nên tab mới mở phải chờ rất lâu dù dữ liệu chỉ vài KB và máy chủ trả trong khoảng 150 ms (đo 2026-12-09).

Chúng tôi chuyển sang `memoryLocalCache()`: mỗi tab tự kết nối và tự giữ bộ nhớ đệm của riêng nó trong lúc mở. Việc "mở trang là thấy ngay dữ liệu cũ" do từng trang tự lo bằng bản lưu trên máy (`shared/page-cache.ts`, localStorage) rồi cập nhật từ máy chủ, kèm báo "Mạng yếu" + Thử lại khi quá 15 giây.

## Considered Options

- **Giữ kho chung nhiều tab**: dữ liệu Firestore còn dùng được khi mất mạng hẳn, nhưng tab nền làm chậm mọi tab khác — đúng thứ giáo viên đang gặp. Bị loại.
- **`persistentSingleTabManager`**: tab đầu có kho IndexedDB, các tab sau không được dùng kho (phải tự chạy không kho), hành vi khác nhau tuỳ tab nào mở trước, khó đoán. Bị loại.

## Consequences

- Mất mạng hẳn thì các trang chưa có bản lưu trên máy không hiện dữ liệu cũ của Firestore; các trang hay dùng (trang học sinh, Chi tiết bài tập, Bài tập, Tổng quan) có bản lưu riêng.
- Mỗi tab tải lại từ máy chủ khi mở; dữ liệu nhỏ nên không đáng kể so với việc chờ tab chính.
- Riêng trang giáo viên, từ ADR 0012: bản lưu đọc trong hôm nay thì dùng luôn, không tải lại khi mở; chỉ tải khi bấm Làm mới.
