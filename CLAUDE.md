# Hướng dẫn cho AI agent

- Làm việc với Google Cloud/Firebase của Mimi: tuân theo `docs/buildhybridai/gcp-section17-agent-policy.md`
  (Google Cloud SST Section 17). Tóm tắt: chỉ ghi quyết định, không lưu output gcloud/IAM/secret/chi phí;
  thông tin kỹ thuật Google Cloud tạm thời xóa trong 30 ngày; không dùng tài khoản Owner.
- Không đụng project `mimi-1-5` (bản demo đang chạy). Deploy thử lên `mimi-food-devpost`.
- Không commit secret (USDA key, google-services.json, key service account).
