# Thứ tự bài tập do giáo viên sắp (kéo thả), thay ADR 0008

Thay ADR 0008 theo yêu cầu của giáo viên (2026-11-14). Trước đây mọi danh sách bài tập xếp theo thời gian tạo, mới nhất lên đầu. Giờ giáo viên kéo nút ⋮⋮ trên trang Bài tập để sắp lại bài của từng Nhóm. Thứ tự đó dùng ở mọi nơi: trang Bài tập, trang chủ học sinh, ô chọn bài khi nộp, Phân quyền, Ẩn bài tập và thứ tự cột ở Thống kê.

Mỗi bài có thêm trường số `orderKey`; danh sách xếp giảm dần theo **khoá thứ tự** = `orderKey` nếu có, không thì thời gian tạo đổi ra mili giây (`createdAt`, thiếu thì `sessionDate`). Bài chưa từng được kéo vì thế đứng đúng chỗ như ADR 0008, và bài mới tạo luôn lên đầu vì thời gian tạo của nó lớn nhất. Kéo một bài chỉ ghi `orderKey` của đúng bài đó: lấy giữa khoá của hai bài kề bên chỗ thả (lên đầu thì lớn hơn bài đầu 1000, xuống cuối thì nhỏ hơn bài cuối 1000). Khi hai bài kề bên có khoá bằng nhau (không còn chỗ chen) thì đánh lại khoá cả nhóm một lần.

Việc sắp xếp làm ở trình duyệt (`assignmentOrderKey`), không dùng `orderBy` của Firestore: Firestore bỏ qua mọi document thiếu trường đem ra sắp, nên sắp theo `orderKey` sẽ làm mất các bài cũ chưa có trường này. Vì vậy trang chủ học sinh không còn đọc bài theo từng trang bằng con trỏ Firestore. Nó đọc hết bài của nhóm một lần, xếp theo khoá thứ tự, rồi vẫn hiện dần 8 bài một đợt khi cuộn (`getAssignmentsPage` nhận vị trí bắt đầu là một số).

## Considered Options

- **`orderBy('orderKey')` trên Firestore và chạy một lần ghi `orderKey` cho mọi bài cũ**: giữ được đọc theo trang, nhưng bài nào sót bước ghi (hoặc tạo bởi bản web cũ còn mở) sẽ biến mất khỏi danh sách học sinh. API trên Vercel không ghi được `assignments` (luật chỉ cho giáo viên), nên phải chờ giáo viên mở từng nhóm. Bị loại.
- **Lưu một mảng thứ tự trong document của Nhóm**: một chỗ ghi duy nhất, nhưng phải giữ đồng bộ khi tạo hoặc xoá bài, và ai chỉ đọc bài thì phải đọc thêm document nhóm. Bị loại.

## Consequences

- Nhóm có rất nhiều bài thì trang chủ học sinh đọc nhiều hơn trước ở lần mở đầu (document bài tập nhỏ, vài trăm bài vẫn nhẹ).
- Index `(groupId, createdAt DESC)` của ADR 0008 không còn cần cho trang chủ học sinh, giữ lại cũng không sao.
