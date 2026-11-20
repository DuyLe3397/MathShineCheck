---
name: chia-tai-khoan-claude
description: Thiết lập 2 tài khoản Claude Code trên Windows (chính A, phụ B) — lệnh claude-a/claude-b trong PowerShell và Antigravity IDE tự chọn tài khoản theo thư mục dự án.
disable-model-invocation: true
---

# Chia tài khoản Claude Code

Thiết lập một máy Windows dùng song song hai tài khoản Claude Code, mỗi tài khoản một thư mục cấu hình (biến `CLAUDE_CONFIG_DIR`):

- **Tài khoản chính (A)**: thư mục cấu hình `~/.claude`. Chỉ dùng ở các **thư mục A** khai báo khi chạy skill.
- **Tài khoản phụ (B)**: thư mục cấu hình `~/.claude-b`. Dùng ở các **thư mục B** khai báo khi chạy skill **và mọi thư mục không có trong danh sách**.

Quy tắc trên áp dụng khi mở Claude Code trong Antigravity IDE. Trong terminal, `claude-a` / `claude-b` chọn tài khoản tường minh ở bất kỳ thư mục nào.

Mọi thao tác nằm trong [`setup.ps1`](setup.ps1) cạnh file này; việc của bạn là thu đầu vào, chạy thử, xin xác nhận, chạy thật và báo cáo. Đăng nhập là việc của người dùng: script và bạn chỉ đọc/ghi file cấu hình, còn credentials, `/login` và keychain để nguyên.

## Các bước

### 1. Thu đầu vào

Lấy từ tham số khi gọi skill; thiếu gì thì hỏi bằng `AskUserQuestion`:

- **Thư mục A**: bắt buộc, một hoặc nhiều đường dẫn tuyệt đối.
- **Thư mục B**: tùy chọn, một hoặc nhiều đường dẫn tuyệt đối. Khai báo để ghi rõ trong danh sách gán; bỏ trống vẫn đúng vì B là mặc định.

Xong khi: có ≥ 1 thư mục A, mọi đường dẫn tuyệt đối, không thư mục nào vừa A vừa B.

### 2. Chạy thử

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "<thư mục skill>\setup.ps1" -PathsA "<A1>;<A2>" -PathsB "<B1>;<B2>" -DryRun
```

Nhiều đường dẫn nối bằng `;`. Xong khi dòng cuối là `KET QUA: DRYRUN_OK`; nếu script dừng vì lỗi, báo lỗi cho người dùng và quay lại bước 1.

### 3. Xác nhận một lần

Tóm tắt kết quả DryRun cho người dùng: bảng thư mục → tài khoản (mới / đổi / giữ nguyên, kể cả dòng `*` = mọi thư mục khác), danh sách file sẽ tạo hoặc sửa, các cảnh báo, các chỗ ghi cứng `~/.claude` tìm thấy. Hỏi một câu xác nhận bằng `AskUserQuestion`. Người dùng muốn chỉnh thì quay lại bước 1.

### 4. Chạy thật

Chạy lại đúng lệnh ở bước 2, bỏ `-DryRun`. Xong khi dòng cuối là `KET QUA: XONG` và phần **Kiểm tra** báo OK cho `claude-a`/`claude-b`, cho từng thư mục đã có trên máy và cho thư mục ngoài danh sách. Cảnh báo nào trong phần Kiểm tra thì đọc kỹ, xử lý nguyên nhân rồi chạy lại (script chạy lại an toàn).

### 5. Báo cáo

Gửi người dùng:

- File đã tạo/sửa và file sao lưu (lấy từ phần Tổng kết).
- Bảng thư mục → tài khoản.
- Chỗ ghi cứng `~/.claude` (nếu có): đề xuất sửa, chỉ sửa khi người dùng đồng ý.
- **Các bước người dùng tự làm**, theo thứ tự:
  1. Mở cửa sổ PowerShell **mới**, gõ `claude-a`, đăng nhập tài khoản chính nếu được hỏi, gõ `/status` kiểm tra, thoát.
  2. Gõ `claude-b`, đăng nhập tài khoản phụ, `/status` kiểm tra, thoát. Trình duyệt tự vào tài khoản A thì copy link đăng nhập in trong terminal sang cửa sổ ẩn danh (`Ctrl+Shift+N`).
  3. Trong Antigravity IDE: `Ctrl+Shift+P` → **Developer: Reload Window** ở mọi cửa sổ (hoặc tắt/mở lại IDE).
  4. Mở một thư mục A và một thư mục ngoài danh sách, mở Claude Code, gõ `/status` để thấy đúng tài khoản.
- Đăng nhập qua terminal (`claude-a`, `claude-b`), đừng qua nút đăng nhập của khung chat IDE: nút đó có thể ghi vào thư mục cấu hình của tài khoản khác.

## Tham khảo

### Script làm gì

| Phần | Kết quả | Chạy lại |
|---|---|---|
| Thư mục B | Tạo `~/.claude-b`; chép từ `~/.claude` những gì B **chưa có**: `settings.json` (bỏ quy tắc quyền / biến env có dấu hiệu chứa mật khẩu, token), `CLAUDE.md`, `commands/`, `agents/`, `skills/` (trừ `.trash`, `synced`). Không bao giờ chép `.credentials.json`, `projects/`, `history.jsonl`, file nghi chứa token. | Giữ nguyên thứ B đã có |
| PowerShell | Hàm `claude-a`, `claude-b` trong khối `# >>> claude multi-account >>>` … `# <<< claude multi-account <<<` của profile Windows PowerShell (và PowerShell 7 nếu có). `claude-a` gỡ `CLAUDE_CONFIG_DIR`; `claude-b` đặt nó trong `try`, trả giá trị cũ trong `finally`. | Thay đúng khối đó, có sao lưu |
| Wrapper | Biên dịch [`claude-account-wrapper.cs`](claude-account-wrapper.cs) bằng `csc.exe` của .NET Framework 4 vào `~/.claude-wrapper/`. | Biên dịch lại |
| Gán thư mục | `~/.claude-wrapper/accounts.txt`: `<thư mục> = A` hoặc `= %USERPROFILE%\.claude-b`, và dòng cuối `* = %USERPROFILE%\.claude-b` cho mọi thư mục khác. Áp dụng cả thư mục con, đường dẫn dài nhất thắng. | **Gộp**: giữ dòng cũ, thêm/cập nhật dòng mới; dòng `= default` của bản cũ đổi thành `= A` |
| IDE | `claudeCode.claudeProcessWrapper` trong `settings.json` của Antigravity IDE có extension Claude Code. | Cập nhật đúng khóa đó, có sao lưu |
| Báo cáo | Liệt kê lệnh hook / statusLine ghi cứng `~/.claude`. | Chỉ báo cáo |

### Cách wrapper hoạt động

Extension Claude Code chạy `wrapper <claude.exe đi kèm> <tham số…>` với thư mục làm việc là workspace. Wrapper tra `accounts.txt` theo thư mục đó (không khớp dòng nào thì dùng dòng `*`): tài khoản A thì gỡ `CLAUDE_CONFIG_DIR`, tài khoản khác thì đặt `CLAUDE_CONFIG_DIR` bằng thư mục cấu hình của nó. Sau đó chạy `claude.exe` với nguyên tham số và stdin/stdout, gắn vào job object để `claude.exe` tắt theo khi extension tắt wrapper. Mỗi lần chạy ghi một dòng vào `~/.claude-wrapper/wrapper.log` (thư mục, tài khoản) để đối chiếu.

### Giới hạn

- Workspace nhiều thư mục gốc: chọn tài khoản theo thư mục đầu tiên.
- Danh sách hội thoại cũ trong khung chat có thể thiếu phiên của tài khoản B (lịch sử B nằm trong `~/.claude-b`).
- Khi có wrapper, extension mở phiên mới ở chế độ quyền `default`.
- Lệnh `claude` gõ trực tiếp trong terminal (không phải `claude-a`/`claude-b`) vẫn dùng `~/.claude` (tài khoản A).

### Thêm thư mục sau này

Gọi lại skill với thư mục mới (danh sách được gộp), hoặc thêm một dòng vào `~/.claude-wrapper/accounts.txt` rồi Reload Window.

### Gỡ bỏ

1. Xóa khối giữa hai dòng `# >>> claude multi-account >>>` và `# <<< claude multi-account <<<` trong profile PowerShell.
2. Xóa dòng `claudeCode.claudeProcessWrapper` trong `settings.json` của Antigravity IDE, Reload Window.
3. Xóa `~/.claude-wrapper`. Bỏ hẳn tài khoản phụ thì xóa thêm `~/.claude-b`.
