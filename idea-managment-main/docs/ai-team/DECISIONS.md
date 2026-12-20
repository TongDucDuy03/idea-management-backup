# Quyết định 19/12/2026

1. Giữ các trang View và quyền xuất hiện tại theo yêu cầu. Giữ API danh sách cũ, thêm cách đọc theo trang cho UI. So với thay ngay bằng aggregate, phân trang ít ảnh hưởng các bộ lọc và xuất file nhưng vẫn dùng RAM cho toàn danh sách.
2. Dùng phiên bản __v của MongoDB và điều kiện cập nhật nguyên tử thay vì khóa toàn bản ghi trong thời gian người dùng sửa. Dữ liệu cũ thiếu __v được coi là phiên bản 0. Với bản ghi đã thay đổi, từ chối bản sửa cũ, không tự gộp các quyết định nghiệp vụ.
3. Ngày lịch tính theo Việt Nam, giờ duyệt là thời điểm thực. Tiền thưởng nguyên không âm; giá trị làm lợi được phép có phần lẻ để tương thích quy ước hiện có. Ô trống khác 0. Giữ mã tự cấp thay vì cho nhập thủ công.
4. Không suy đoán quy chế thưởng, ánh xạ 5S hay đồng tác giả, không sửa dữ liệu lịch sử. Không thay đổi production hoặc viết lại lịch sử Git. Mục tiêu là lỗi kỹ thuật có ca tái hiện, không phải thay kiến trúc hoặc nâng cấp lớn thiếu kiểm chứng.

## Hợp đồng API và chuyển phiên bản

- Triển khai backend trước, sau đó frontend. Không cần chạy migration. Thử trên bản sao và sao lưu trước khi chạy đồng bộ thật. Nếu phải quay lại, hạ giao diện rồi backend, không trộn các phiên nhập cũ với phiên bản mới. Không chạy script migrate:status để nâng cấp này.
- GET /api/ideas và /api/ideas/public không kèm cursor giữ cách trả cũ. Thêm ?cursor=start rồi ?cursor=<nextCursor>, trả {ideas, nextCursor} tối đa 1.000 bài/lượt theo ID giảm dần, kết thúc khi nextCursor là null. Chỉ hiển thị tổng sau khi nhận đủ trang. Người xem không phải đăng nhập.
- PUT hoặc DELETE /api/ideas/:id từ dashboard gửi __v đã đọc. HTTP 409 khi cũ: giữ lại nội dung định sửa, mở lại bản mới và đối chiếu trước khi lưu. Client cũ không gửi __v không được bảo vệ trước thay đổi xảy ra trước lúc API đọc dữ liệu.
- POST /api/imports/preview trước mỗi lần nhập. Chọn dòng theo chỉ số cũ, kiểm tra diff. Chế độ patch giữ ô trống; overwrite có thể xóa trường tùy chọn. Dòng không thay đổi có trong summary.skipped. Bỏ qua ngày gửi và trạng thái thanh toán. Phiên từ trước nâng cấp phải xem trước lại. Không chọn đồng loạt khi còn cảnh báo chưa đối chiếu.
- POST /api/sync/pull-from-sheet với dryRun=true, sau đó dryRun=false kèm previewId trả về trong summary. 409 nếu nguồn hoặc đích đổi trước khi ghi. Kiểm tra skippedConflict và conflictSample nếu có người sửa trong lúc ghi. Không có giao dịch toàn lô. API tương thích cũ không kèm previewId vẫn chạy trực tiếp; nên nâng cấp client.
- Đặt GSHEET_DATE_ORDER=DMY hoặc MDY theo nguồn thực cho cả Đường đua và đồng bộ; nên xuất ISO nếu đồng thời sử dụng nhiều nguồn. Trước khi chốt kỳ, đối chiếu một ngày mơ hồ và một ngày lớn hơn 12. Nếu không đặt, CSV dùng MDY, API/webhook dùng DMY để tương thích các nguồn hiện có.
- GET /api/make/realtime: giữ cursor ISO và since bao gồm mốc cũ. Để phân trang chính xác, gọi lần đầu với from, sau đó truyền after=<nextCursor> của trang vừa xử lý thành công, giữ nguyên source và bộ lọc. Dừng khi data rỗng, giữ mốc cuối đã xử lý. Không tự cộng thời gian khi các dòng cùng mốc; after không hợp lệ trả 400. Dùng cho ideas và imports, không biến API thành nhật ký cập nhật.
