# Trang giáo viên dùng bản lưu trên máy trong ngày, chỉ đọc lại khi bấm Làm mới

Dự án ở gói Firestore miễn phí (50.000 lượt đọc/ngày) và đã có ngày Hết lượt đọc. Đo 2026-12-11 trên dữ liệu thật: mở Thống kê một nhóm tốn 440–940 lượt (mọi Lần nộp và điểm của nhóm), mỗi lần chấm xong một bài quay về Chi tiết bài tập đọc lại cả bảng 25–36 lượt, chuông thông báo đọc 50 thông báo ở mỗi trang. Trang học sinh thì giữ nguyên (luôn đọc mới) để học sinh thấy điểm ngay.

Chúng tôi chọn: các trang giáo viên (Tổng quan, Bài tập, Chi tiết bài tập, Thống kê, Ẩn bài tập, Học sinh, danh sách lớp/nhóm, chuông thông báo) hiện bản đã đọc trước đó, lưu trên máy (`shared/page-cache.ts`). Bản đó đọc trong hôm nay (theo lịch máy) thì không đọc máy chủ nữa; chỉ đọc lại khi bấm Làm mới, hoặc lần đầu mở trang đó trong ngày. Nút Làm mới hiện "Cập nhật lúc …" theo giờ đọc của bản đang hiện. Giáo viên tự thay đổi dữ liệu thì trang đó sửa bản lưu cho khớp (`shared/teacher-snapshots.ts`): chấm xong một bài thì Chi tiết bài tập và Tổng quan sửa đúng dòng đó; thêm/xoá lớp, nhóm thì bỏ bản lưu lớp/nhóm. Trang chấm bài vẫn luôn đọc mới (ít lượt, và cần đúng điểm, nhận xét mới nhất để không ghi đè).

## Considered Options

- **Luôn đọc lại khi mở trang** (như ADR 0011): luôn mới nhưng tốn lượt đọc như đo ở trên. Bị loại.
- **Đọc lại nếu bản lưu quá 30 phút**: giáo viên chọn giữ cả ngày để tiết kiệm tối đa.
- **Tự đếm bài nộp mới (1 lượt) để báo**: giáo viên chọn dựa vào chuông thông báo và nút Làm mới; ngày Hết lượt đọc thì phép đếm cũng bị chặn.
- **Bảng điểm tính sẵn trên máy chủ**: tiết kiệm hơn cho Thống kê nhưng gói miễn phí không có Cloud Functions, phải tự giữ cho khớp từ phía trình duyệt. Để sau.

## Consequences

- Giáo viên không tự thấy bài học sinh vừa nộp, điểm do người khác chấm, hay thay đổi từ tab khác, cho tới khi bấm Làm mới hoặc sang ngày mới. Chuông thông báo báo bài nộp mới.
- Thống kê không cập nhật điểm vừa chấm cho tới khi bấm Làm mới.
- Ẩn bài tập lưu cả danh sách của một học sinh: nếu giáo viên khác vừa sửa cùng học sinh đó mà trang chưa Làm mới thì sẽ ghi đè.
- Bản lưu bỏ ảnh đại diện học sinh (trang giáo viên không hiện) để không vượt cỡ localStorage.
