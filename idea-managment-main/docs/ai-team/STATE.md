# Trạng thái dự án

- 19/12/2026 · Brownfield · nhánh fix/vico-data-integrity, gốc 85e7953.
- Đã rà README, cấu hình, điểm vào, lịch sử gần nhất, bộ test và báo cáo đối chiếu. Không thấy AGENTS.md, workflow CI hay TODO/FIXME trong phạm vi mã ứng dụng đã tìm.
- React/CRA → Express → MongoDB. Excel dùng worker. Web ghi Sheet theo hàng đợi; kéo qua API hoặc CSV. Make đọc dữ liệu tăng dần; Đường đua dùng CSV hoặc Mongo.
- Đã sửa các lỗi kỹ thuật có ca tái hiện trong phạm vi ứng dụng và kiểm tra cục bộ (36 Jest, 77 backend, 30 Chrome). Các commit mã nguồn: fa963d3, 317cadf, ba6816d.
- Chưa triển khai. Còn bước xử lý kiểm tra thư viện và khóa cũ trước phát hành. Xác nhận định dạng Sheet và nâng cấp Make theo DECISIONS.md. Không kết nối dữ liệu sản xuất. Giữ các thay đổi không liên quan của workspace ngoài commit.
- Đọc TEST_REPORT.md và BACKLOG.md trước khi tiếp tục.
