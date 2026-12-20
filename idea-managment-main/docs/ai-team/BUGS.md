# Nhật ký lỗi — 19/12/2026

Bằng chứng trước sửa và dữ liệu tái hiện: [báo cáo gốc](../DOI_CHIEU_VA_PHUONG_AN_SUA_VICO_2026-12-19.md). Các sửa dưới đây mới được xác nhận trong môi trường thử.

| Mã | Mức | Nguyên nhân → xử lý | Ca hồi quy |
|---|---|---|---|
| BUG-01/07, BS-02/04/05 | P0 | Chuỗi tiền, ngày có giờ, mặc định dấu gạch, dữ liệu không đổi vẫn ghi, trùng mã → ô số, nhận định dạng cũ, bỏ qua trường không đổi và ngày gửi, kiểm tra dữ liệu cũ và phiên bản | excelIntegrity, E2E Excel |
| BS-03/04/05, BUG-02 | P0 | Đọc lại Sheet khác preview, xử lý lặp mã, trạng thái và ngày theo quy tắc khác nhau → previewId, kiểm tra phiên bản và trùng mã, quy ước ngày theo nguồn, báo dòng bỏ qua | sheetSync, SheetSyncDialog |
| BUG-05/06, BS-01/08 | P0 | Form tự lọc nội dung, gửi cả bản ghi, bỏ qua ô trống, validation theo tab → giữ nguyên mô tả, gửi trường thay đổi và phiên bản, kiểm tra nội dung tại API, mã tự cấp | ideaSubmitPayload, ideaHistory, user-flows |
| BS-06 | P1 | Nuốt lỗi lưu ảnh và trùng tên theo mili giây → báo lỗi, dọn ảnh dở, UUID và ghi độc quyền, xóa DB trước khi dọn ảnh | ideaHistory, api-flows |
| BUG-03, BS-09 | P1 | Cắt UTC cho mọi ngày → so sánh ngày Việt Nam, giữ giờ duyệt khi ghi lịch sử | ideaHistory, ideaSubmitPayload |
| BUG-08, BS-07 | P1 | Giới hạn 1.000 và tính dư ngày đầu → tải theo con trỏ, sửa hai biên khoảng lọc, cập nhật tại dòng | ideaPagination, dashboardIdeas, statisticsMetrics |
| BS-10 | P1 | Mốc thời gian không phân biệt dòng → bổ sung after kết hợp ID, phải chuyển client sang nextCursor | ideaHistory, ideaPagination |
| BUG-04 | Theo yêu cầu | Giữ nguyên chế độ View. Bổ sung mẫu đủ trường tiến độ cho API xem và tra cứu. | security, user-flows |

## Còn mở

- Ưu tiên cao trước phát hành: xử lý thư viện bị npm cảnh báo và kiểm tra việc thu hồi bí mật cũ. Xem TEST_REPORT.md. Không tự thay khóa hay xóa lịch sử.
- Hiệu năng: trang thống kê vẫn giữ dữ liệu đã tải trong RAM; đo với tải thực trước khi quyết định chuyển sang tổng hợp tại DB. Phiên bản cũ của client không gửi mã xác nhận không có đủ bảo vệ như UI mới.
- GAP-09/10/11: cần quyết định nghiệp vụ, chưa thay quy chế, KPI hay cách lưu A3. Chưa khôi phục dữ liệu cũ. Thấp: cảnh báo Browserslist/baseline-browser-mapping và React test utilities.
