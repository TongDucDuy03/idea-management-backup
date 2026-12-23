# Trang 2 "Quyết định khen thưởng" trong PDF báo cáo A3

**Mục đích:** xuất báo cáo A3 kèm luôn quyết định khen thưởng, khỏi lập tay ở tab FR-QĐ của Google Sheet.

**Phạm vi:** màn hình "Xem trước & căn chỉnh A3". Nút "Export PDF A3" hàng loạt giữ nguyên. Không đổi database, không ghi vào Sheet, web không tự sinh số quyết định.

## Phương án
- A. Trang 2 dạng ảnh như trang A3: ít việc, chữ không sao chép được.
- **B. Trang 2 dạng chữ thật (đã chọn):** nét, tìm kiếm được; phải nhúng font tiếng Việt.
- C. Server điền mẫu Word rồi ghép PDF: phải cài thêm phần mềm, quá nặng.

## Quy tắc
- Trang 1 A3 ngang như cũ; trang 2 A4 dọc theo mẫu tab `FR-QĐ1`, font Tinos nhúng trong PDF.
- Số QĐ: tab `QĐ-CT`, cột `Mã QĐ` tra theo cột `Mã ý tưởng` (tìm cột theo tên). Không có số hoặc Sheet lỗi: gõ tay hoặc để trống.
- Tên cải tiến: đúng tiêu đề trên trang A3, sửa được trước khi xuất.
- "và đơn vị hỗ trợ triển khai": chỉ hiện khi phòng triển khai có từ 2 ký tự và khác phòng của người đề xuất.
- Số tiền: ô Tiền thưởng (`rewardAmount`), kiểu `800,000 đ (Tám trăm nghìn đồng)`. Trống, bằng 0 hoặc không phải số nguyên: không có trang 2. Khác dòng "THƯỞNG CUỐI CÙNG" trên A3: cảnh báo.
- Ngày và chữ ký để trống cho bước ký. Con dấu công ty được đóng mặc định, có thể tắt; ảnh dấu (`backend/assets/company-seal.png`) không nằm trong Git, phải chép tay lên server.
- Tên file `CT26.304_ABcdef12.pdf`; chưa có số thì giữ tên file cũ.
