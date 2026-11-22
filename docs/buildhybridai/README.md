# Mimi Food Intelligence · #BuildHybridAI 2026

Tài liệu làm việc cho cuộc thi Google #BuildHybridAI 2026. Mục tiêu: chứng minh AI của Mimi chạy
thật trên thiết bị bằng Gemini Nano qua **Firebase AI Logic Hybrid Inference**, có Cloud fallback,
và xây hai tính năng mới **Scan Your Meal** và **What Should I Eat Today?** với dinh dưỡng tính từ
**USDA FoodData Central**.

- [gates.md](gates.md): các bước (gate), bài test và điều kiện nghiệm thu.
- [gate0-khao-sat.md](gate0-khao-sat.md): khảo sát mã nguồn, đối chiếu yêu cầu, rủi ro.
- [CONTEST-LOG.md](CONTEST-LOG.md): nhật ký phần phát triển mới trong thời gian cuộc thi.

## Mốc tách code cũ / code mới

Mọi thứ có trước commit `1716911` (main ngày 2026-11-19, bản Mimi 0028 từ cuộc thi PayPal) là
**code có sẵn**. Mọi thay đổi sau mốc này được ghi trong [CONTEST-LOG.md](CONTEST-LOG.md) và đi qua
pull request riêng, để ban giám khảo xem được chính xác phần làm mới bằng:

```bash
git diff 1716911..main --stat
```

## Nguyên tắc

1. Không xây lại Mimi; thêm module mới (`frontend/src/hybrid/`), chỉ chạm code cũ ở điểm gắn.
2. Không đổi chức năng hiện có nếu không cần (đọc hóa đơn, giá online, PayPal, Ask Mimi giữ nguyên).
3. Không giả lập Local AI. "ON_DEVICE" chỉ được ghi khi `response.inferenceSource` của SDK báo vậy
   trên Google Chrome thật, và trang kiểm chứng tự loại bản Prompt API giả của Chromium.
4. Demo trực tiếp `mimi-1-5` không bị đụng tới; bản thử dùng project `mimi-food-devpost`.
