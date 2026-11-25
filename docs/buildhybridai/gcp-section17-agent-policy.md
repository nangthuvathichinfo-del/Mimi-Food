# Quy tắc dùng AI agent với Google Cloud (Section 17)

Áp dụng cho mọi AI agent (Claude Code, Gemini CLI, MCP, script tự động...) làm việc với các project
Google Cloud/Firebase của Mimi (`mimi-food-devpost`, `mimi-1-5`).

Căn cứ: [Google Cloud Service Specific Terms](https://cloud.google.com/terms/service-terms), Section 17
"Google Cloud Platform Access Tools", hiệu lực 01/01/2027. Bản rà soát: ngày 25/11/2026.

## Thông tin bị giới hạn

"Google Technical Information" là thông tin **về dịch vụ Google Cloud** lấy qua API, CLI, MCP, console:
IAM, kiến trúc/topology, chi phí và billing, tool schema, cấu hình dịch vụ, tóm tắt hoặc kết luận rút ra
từ đó, và mẫu lỗi rút ra từ các lần gọi API. Dữ liệu của Mimi và người dùng (Customer Data) không thuộc loại này.

## Quy tắc

1. **Chỉ ghi quyết định, không ghi output thô.** Memory dự án, CLAUDE.md, tài liệu trong repo chỉ ghi
   quyết định và lý do (ví dụ "web dùng Vertex AI để dùng credit dùng thử"). Không dán kết quả
   `gcloud`/`firebase` CLI, IAM policy, danh sách service account, danh sách secret, hóa đơn hay số liệu chi phí.
2. **Tối đa 30 ngày.** Ghi chú tạm có thông tin kỹ thuật Google Cloud (ví dụ khi đang debug deploy) phải
   xóa trong vòng 30 ngày, và xóa ngay khi ngắt kết nối hoặc thu hồi quyền của agent.
3. **Chỉ dùng cho việc đang được giao.** Không dò quét hay liệt kê hàng loạt API/MCP ngoài việc cần cho
   nhiệm vụ. Không dùng thông tin đó để training, fine-tune, làm bộ dữ liệu đánh giá hay distillation.
4. **Quyền tối thiểu.** Agent không dùng tài khoản Owner. Khi agent cần chạy lệnh trên Google Cloud, dùng
   service account riêng chỉ có các role cần cho việc đó, có hạn (xem bên dưới), và thu hồi khi xong.
   Không đưa key/credential của Google Cloud cho agent bên thứ ba lưu giữ.
5. **Log của app.** Nhật ký hybrid trên Android (`mimi-events.jsonl`) tự xóa dòng cũ hơn 30 ngày
   (`android/.../data/LogRetention.kt`). Log mới có lỗi/độ trễ của lần gọi Cloud cũng phải có hạn xóa ≤ 30 ngày.

## Cấp quyền tối thiểu cho agent (làm trên console)

Hiện agent (Claude) không giữ credential Google Cloud; người dùng tự chạy script deploy trong Cloud Shell.
Nếu sau này cần cho agent chạy lệnh:

1. IAM & Admin → Service Accounts → tạo `agent-readonly` (hoặc tên theo việc).
2. Chỉ gán role cần cho việc đó, ví dụ `roles/viewer` để đọc, `roles/firebasehosting.admin` chỉ khi deploy Hosting.
   Không gán `roles/owner` hay `roles/editor`.
3. Ưu tiên cho mượn quyền ngắn hạn (impersonation / IAM Conditions có hạn) thay vì tải file key JSON.
4. Xong việc thì xóa role hoặc tắt service account.
