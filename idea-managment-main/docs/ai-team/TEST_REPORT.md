# Kết quả kiểm tra ngày 19/12/2026

Windows, Node 22.16.0, npm 10.9.2, Chrome headless, múi giờ Việt Nam. Dữ liệu giả, MongoDB tạm, mock email/AI/Sheet. Không thao tác trên ứng dụng sản xuất.

| Kiểm tra | Gốc 85e7953 | Sau sửa |
|---|---|---|
| npm test -- --watchAll=false --runInBand --silent | 29/29 | 36/36, 7 bộ trên bản cài sạch |
| Node test backend, nay dùng npm --prefix backend test | 57/57 | 77/77, 6 tệp |
| npm run build, npm --prefix backend run build, playwright test | 28/28 | 30/30 trên Chrome, gồm tải XLSX thật rồi nhập lại và giữ mô tả khi sửa |
| tsc --noEmit frontend, tsc backend | đạt | đạt |
| eslint src --ext .ts,.tsx --quiet | 4 lỗi đọc trực tiếp DOM trong test PDF | 0 lỗi; giữ nguyên assertion DOM, ngoại lệ giới hạn vào clone và HTML tách rời |
| npm ci ở hai thư mục mới, build từ mã nguồn | — | 1.466 gói frontend, 317 backend; cả hai build thành công |

Tổng 143 ca sau sửa. Khi chạy Playwright gốc trong sandbox, máy chủ thử nghiệm không tự dừng; đã xác minh đúng tiến trình fixture rồi dừng để hoàn tất. Lần cuối chạy riêng ngoài sandbox kết thúc bình thường. Không chạy thử quy trình tạo admin với cơ sở dữ liệu thật.

Các ca mới được kiểm tra trên bản chưa sửa hoặc tái hiện bằng dữ liệu tạm, sau đó chạy lại từng nhóm và toàn bộ. Review chéo phát hiện thêm trường hợp mất khoảng trắng, trùng tên ảnh, tăng phiên bản khi không đổi, ngày không tồn tại, xóa bản ghi cũ, xung đột giữa lúc ghi Sheet. Đã thêm ca bao phủ. [Chi tiết](BUGS.md).

## Kiểm tra an toàn và giới hạn

- npm audit --omit=dev: frontend 392 mục (94 high, 17 critical, gồm cây công cụ CRA), backend 14 (7 high, 4 critical). npm không đề xuất bản sửa tự động cho một số phụ thuộc trực tiếp như Axios, Mongoose, Express và jsPDF trong kết quả đã kiểm tra. Không chạy audit fix --force. Cần đợt nâng cấp và kiểm tra tương thích riêng trước phát hành. Không coi các số này là bằng chứng có sự cố thực tế.
- Không thấy giá trị giống khóa trong kiểm tra mẫu trên các dòng code mới. Lịch sử có backend/.env và dòng dạng cấu hình nhạy cảm; tệp không được Git theo dõi ở HEAD. Chưa xác minh hiệu lực hoặc việc thay khóa, không công bố giá trị.
- Chưa thử với Sheet, Make, email, AI hoặc dữ liệu thật; chưa kiểm thử tải dài hạn và chưa kiểm tra quy định nội bộ. Chưa đủ điều kiện kết luận sẵn sàng phát hành.
