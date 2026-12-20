# VICO — Đối chiếu báo cáo và phương án sửa

Ngày 19/12/2026 · Mã nguồn `85e7953` · Phạm vi: 11 nhận định, kiểm thử và cấu hình đi kèm. Đây là báo cáo trước sửa. Xem [nhật ký sửa](ai-team/BUGS.md) và [kết quả sau sửa](ai-team/TEST_REPORT.md).

**Ưu tiên bảo toàn tiền và nội dung trước khi nhập Excel hoặc sửa hàng loạt.** Giữ nguyên chế độ xem công khai theo yêu cầu của chủ dự án. Chưa có bằng chứng cho thấy đã trả sai tiền hoặc sai kết quả một kỳ cụ thể.

## Bằng chứng kiểm tra

- TypeScript frontend (`tsc --noEmit`) và backend (`npm --prefix backend run build`) thành công. Jest: **29/29**, 6 bộ. Node test backend: **57/57** ở 4 tệp (security 22, ideaHistory 2, raceConfig 2, sheetSync 31). Có cảnh báo công cụ frontend, không có lỗi kiểm thử. Con số 86 không bao gồm Playwright; lần này chỉ đọc mã E2E.
- Dùng dữ liệu giả và MongoDB tạm. Thử Excel bằng cách chạy phần tạo hàng của `handleExportExcel` trích từ mã hiện tại với các cột lựa chọn, tạo tệp XLSX trong bộ nhớ, chạy worker và `previewImport` thật rồi đọc phiên nhập. Không bấm nút trên trình duyệt, không xác nhận ghi file vào dữ liệu thật.
- Thử riêng logic Đường đua, đồng bộ, so sánh lịch sử, xử lý mô tả, tạo ý tưởng admin (giả lập email và đẩy Sheet) và danh sách chỉ xem. Không truy cập máy chủ triển khai, dữ liệu vận hành, Google Sheet thật hoặc tài liệu nội bộ ngoài dự án.

| Đầu vào | Kết quả quan sát |
|---|---|
| Thưởng 50.000 đồng, ghi chú trống | Xuất ra chuỗi `50.000` và `-`. Xem trước đề xuất số **50** và ghi chú **-**. Trạng thái WARNING, không tự chọn. |
| Thưởng 5.000.000 đồng | ERROR, số tiền không hợp lệ. |
| Ngày gửi 11/12/2026, bản gốc đúng 00:00 UTC | WARNING, không tự chọn, không có khác biệt, vẫn có ngày gửi trong dữ liệu dự kiến ghi. |
| Duyệt lúc 14:30 giờ Việt Nam ngày 11/12/2026 | Xuất `14:30:00 11/12/2026`, nhập báo ERROR. |
| Chuỗi 05/11/2026 | Đường đua: **11/05**. Đồng bộ ngày ký: **05/11**. Ngày gửi đã lưu không đổi khi kéo Sheet. |
| Ngày ký 17/12 lúc 00:00 UTC so với 00:00 UTC+7 cùng ngày | Nhật ký trả thay đổi từ **17/12 sang 16/12**. |
| Mô tả có dòng trống, tiêu đề Giải pháp, dòng tiếp theo, tiêu đề Lợi ích | Hàm khởi tạo form bỏ hai dòng có tiêu đề và dòng trống; dòng tiếp theo còn nhưng mất ngữ cảnh. |
| Admin, đủ tên và đơn vị, nội dung rỗng, nhập mã MANUAL | Controller trả **201**, nội dung rỗng, mã khác MANUAL. |
| 1.001 ý tưởng, có đủ trường tùy chọn | Controller danh sách công khai trả 1.000 dòng, thiếu dòng cũ nhất; mỗi dòng mẫu có 12 khóa, trong khi test chỉ cho phép 8. |
| 20 đơn vị hiện hành trong form so với 18 đơn vị KPI mặc định | Chỉ **Thư ký An toàn 5S** không khớp. Mẫu riêng cho đơn vị này: 1 chưa ánh xạ, 0 được tính. Hai tên cách nhau bằng dấu phẩy thuộc đơn vị hợp lệ vẫn là một tác giả. |

## Đối chiếu từng nhận định

| Mã | Kết luận và điều kiện | Vị trí đối chiếu |
|---|---|---|
| BUG-01 | **Đúng về sai số.** Excel lưu tiền dạng chữ. Không tự động mất tiền khi xuất hoặc xem trước: phải chọn dòng cảnh báo và xác nhận nhập thì giá trị sai mới có thể được ghi. Dấu gạch ngang là văn bản nên cả chế độ chỉ cập nhật ô có dữ liệu cũng có thể ghi nó. Chỉ các cột được xuất và nhận diện mới chịu tác động. | [Xuất](../src/components/AdminDashboard.tsx#L2840), [đọc tiền](../backend/src/controllers/importController.ts#L717), [ghi](../backend/src/controllers/importController.ts#L1010) |
| BUG-02 | **Đúng về cách đọc, chưa đúng về luồng.** CSV Đường đua ưu tiên tháng trước; đồng bộ ưu tiên ngày trước, Excel không tự đổi tháng/ngày kiểu Mỹ. Đường đua có thể dùng MongoDB, đồng bộ có thể dùng Sheets API. Kéo Sheet loại `submissionDate` khỏi trường được sửa. Chỉ khẳng định sai kỳ nếu biết định dạng nguồn và đối chiếu ngày gửi thực. | [Race](../backend/src/services/raceDataService.ts#L160), [nguồn](../backend/src/controllers/ideaController.ts#L528), [đồng bộ](../backend/src/services/sheetSyncService.ts#L155), [đọc ngày](../backend/src/services/sheetSyncService.ts#L247) |
| BUG-03 | **Đúng, có điều kiện.** Chọn lại ngày ở UTC+7 có thể làm nhật ký lùi ngày. Chỉ mở rồi lưu cùng một thời điểm không nhất thiết tạo thay đổi giả. Không có cơ sở cộng một ngày cho toàn bộ dữ liệu. | [Form](../src/components/IdeaDialog.tsx#L1020), [gửi API](../src/utils/ideaSubmitPayload.ts#L3), [lịch sử](../backend/src/services/ideaHistoryService.ts#L83) |
| BUG-04 | **Giữ nguyên theo yêu cầu.** Mọi người tiếp tục xem và xuất dữ liệu như hiện tại, không cần đăng nhập. Không thay đổi quyền, route hay trường công khai. | [Route](../src/App.tsx#L155), [API](../backend/src/routes/ideaRoutes.ts#L32), [E2E](../tests/e2e/user-flows.spec.js#L46) |
| BUG-05 | **Đúng.** Form biến đổi nội dung ngay khi khởi tạo. Chỉ lấy dòng khớp đầu tiên để điền trường phụ nếu trống. Khi lưu thành công, văn bản gốc có thể bị ghi đè, kể cả khi chỉ sửa ghi chú. Có thể đối soát lịch sử nếu còn, không mặc định mất vĩnh viễn. | [Lọc](../src/components/IdeaDialog.tsx#L63), [khởi tạo](../src/components/IdeaDialog.tsx#L196), [lưu](../src/components/IdeaDialog.tsx#L320) |
| BUG-06 | **Đúng.** HTML chỉ kiểm tra tab đang hiển thị, API admin thiếu kiểm tra nội dung, model cho phép trống. Mã ngẫu nhiên được sinh có chủ đích cho tra cứu công khai, nhưng ô nhập gây hiểu nhầm. Sáu trường nêu trong báo cáo không có trong danh sách cột chuẩn; chỉ năm trường có ánh xạ Excel. **Không có import isPaid**. | [Form](../src/components/IdeaDialog.tsx#L448), [tạo](../backend/src/controllers/ideaController.ts#L165), [model](../backend/src/models/Idea.ts#L77), [cột](../src/components/AdminDashboard.tsx#L134), [mapping](../backend/src/controllers/importController.ts#L70) |
| BUG-07 | **Đúng với tệp có các cột đó.** Vòng kiểm tra ngày sau cùng gán WARNING cả khi không có khác biệt. Dòng ERROR cũng không được chọn. Không phải mọi cấu hình xuất đều chứa ngày duyệt hoặc ngày gửi. Nguy cơ lớn hơn là giờ gửi bị thay bằng 00:00 UTC khi nhập lại ngày; hàm tạo lịch sử không duyệt trường này. | [Kiểm tra](../backend/src/controllers/importController.ts#L756), [chọn dòng](../src/components/ImportDialog.tsx#L91), [ghi](../backend/src/controllers/importController.ts#L1065), [lịch sử](../backend/src/services/ideaHistoryService.ts#L147) |
| BUG-08 | **Đúng.** Danh sách chỉ xem giới hạn 1.000 bản ghi mới nhất, thống kê lấy chính danh sách đó. Admin không truyền tham số nên tải tất cả, dù API đã hỗ trợ phân trang. API `/stats` đếm toàn bộ nhưng chỉ có ba tổng, chưa thay được biểu đồ. | [Admin](../src/components/AdminDashboard.tsx#L1169), [thống kê](../src/components/StatisticsDashboard.tsx#L167), [phân trang](../backend/src/controllers/ideaController.ts#L478), [đếm](../backend/src/controllers/ideaController.ts#L329) |
| GAP-09 | **Thiếu cấu trúc, chưa đủ căn cứ quy định.** Có trạng thái 50.000/20%, phương thức 20% hoặc công cụ, số tiền nhập trực tiếp và liên kết ngoài. Không thấy bộ tính AI, điểm PL01, chia PL02 trong mã đã xét. Tên quy định trên cấu hình Đường đua không xác nhận các mức thưởng, điều kiện và cách làm tròn. | [Model](../backend/src/models/Idea.ts#L3), [công cụ ngoài](../src/components/AdminDashboard.tsx#L129), [cấu hình](../backend/src/services/raceConfigService.ts#L197) |
| GAP-10 | **Đúng ở mặc định.** Đã có chẩn đoán và cấu hình tên tương ứng. Không suy ra hệ thống đang chạy cũng thiếu ánh xạ hoặc mặc định chọn đơn vị như dữ liệu test. Tên ghép được tính một người; quy tắc chia điểm phải do nghiệp vụ quyết định. | [Đơn vị](../src/constants/departments.ts#L6), [test cấu hình](../backend/tests/raceConfig.test.cjs#L195), [xếp hạng](../src/components/KaizenRacePage.tsx#L377) |
| GAP-11 | **Đúng một phần.** Tab A3 không nối vào màn hình chính; ngay cả form cũ cũng lưu vào Idea, không phải A3Report. Xuất PDF vẫn có luồng riêng. Không thấy màn hình chuyên dụng gọi API thanh toán, lịch sử gần đây hoặc 4 API AI; không thể kết luận không có khách tích hợp ngoài. AI có giới hạn mặc định 10 yêu cầu/phút. Make trả tên trường cũ, AI hiểu solution là giải pháp: rủi ro hiểu sai, chưa chứng minh hệ thống ngoài đã nhận sai. | [A3](../src/components/A3ReportForm.tsx#L155), [AI](../backend/src/routes/aiRoutes.ts#L15), [ngữ nghĩa](../backend/src/controllers/aiController.ts#L82), [Make](../backend/src/services/makeRealtimeService.ts#L93) |

## Kế hoạch sửa theo thứ tự triển khai

### 1. Chặn ghi sai trước lần nhập tiếp theo — BUG-01, 07, 05, 06

- Trước khi có bản sửa, không dùng file báo cáo hiển thị để cập nhật hàng loạt. Đối chiếu tiền, ngày và mô tả trong bản xem trước với file nguồn. Không bật mặc định chọn mọi cảnh báo.
- Tách **báo cáo theo cột hiển thị** và **mẫu cập nhật** có phiên bản, luôn có mã ý tưởng, chỉ chứa cột có thể cập nhật. Tiền lưu bằng ô số, định dạng hiển thị riêng. Ô thiếu, ô trống, số 0 và thao tác xóa phải phân biệt. Bỏ dấu `-` tự sinh; không xóa đồng loạt dấu gạch do người dùng nhập. Patch bỏ qua ô trống; ghi đè cần thể hiện rõ trường sẽ bị xóa.
- Dùng chung bộ đọc tiền cho Sheet/Excel sau khi kiểm tra kiểu. Giữ số nguyên hợp lệ kể cả 0; hỗ trợ file cũ có dấu phân nhóm đã xác định định dạng. Chặn chuỗi mơ hồ, sai nhóm, vượt giới hạn hoặc phần lẻ không hợp lệ theo quy ước VND. Không dùng `Number(value) || 0` cho dữ liệu lỗi. Bộ `parseSheetNumber` hiện vẫn nhận số lẻ nên chưa đủ để dùng trực tiếp.
- Mỗi cột ngày chỉ phân tích một lần. Mặc định ngày gửi chỉ đọc cả lúc xem trước và xác nhận; nếu cần hiệu chỉnh ngày gửi, dùng thao tác riêng có lịch sử. Ngày duyệt có giờ phải giữ cả giờ và múi giờ, hỗ trợ file cũ định dạng Việt Nam. Chỉ đưa trường thay đổi thực vào bản cập nhật. Dòng không đổi: bỏ qua, không ghi DB, lịch sử hoặc đẩy Sheet. Nếu bản ghi đã đổi sau xem trước, yêu cầu xem lại dòng đó.
- Nạp nguyên văn mô tả. Chỉ gợi ý tách trường khi người dùng chủ động chọn, gửi các trường đã chỉnh sửa. Kiểm tra phòng ban và nội dung sau khi loại khoảng trắng ở cả frontend và backend khi tạo hoặc sửa; chỉ rõ tab có lỗi. Kiểm tra dữ liệu cũ trước khi siết ràng buộc model. Hiển thị “Mã tự cấp sau khi lưu”, giữ mã bất biến và thử lại có giới hạn khi trùng khóa mã.
- **Nghiệm thu:** Playwright tải file thật rồi nhập lại qua giao diện. Với 0, 1.000, 50.000, 999.999, 1.000.000, 5.000.000, ô trống, ngày có giờ và văn bản nhiều dòng: không có thay đổi ngoài ý muốn, Excel tính tổng được. Sửa đúng một ô chỉ cập nhật ô đó ở cả hai chế độ. Tạo rỗng từ mọi tab bị chặn; sửa riêng ghi chú giữ nguyên mô tả.

### 2. Kiểm tra tương thích khi sửa thống kê

- Kiểm tra người chưa đăng nhập vẫn dùng được danh sách, thống kê, Đường đua và xuất Excel như trước. BUG-04 không thuộc phạm vi sửa.

### 3. Thống nhất ngày trước khi chốt kỳ — BUG-02, 03

- Phân biệt **ngày lịch** (ký, đăng Facebook, hạn hoàn thành) và **thời điểm** (gửi, duyệt nếu có giờ). Form và API dùng `YYYY-MM-DD` cho ngày lịch; nếu vẫn lưu Mongo Date, quy ước 00:00 UTC cho ngày đó. Chuẩn hóa dữ liệu cũ theo ngày Việt Nam trước khi so sánh. Với thời điểm, gửi ISO có múi giờ, lưu UTC, hiển thị và xác định kỳ theo giờ Việt Nam.
- Ghi rõ định dạng từng nguồn: ưu tiên ISO, ngày dạng số của Sheets/Excel khi có thông tin kiểu, nếu dùng CSV thì khai báo DMY hoặc MDY theo nguồn. Không tự đảo ưu tiên toàn hệ thống: [test CSV](../backend/tests/security.test.cjs#L438) đang yêu cầu 11/10 là 10 tháng 11. Nguồn chưa rõ định dạng phải chỉ ra dòng mơ hồ để đối chiếu. Dùng chung quy tắc ở Đường đua, Sheet, Excel, lịch sử và bộ lọc.
- **Nghiệm thu:** 05/11/2026, 11/28/2026 theo nguồn Mỹ, 29/02 hợp lệ và không hợp lệ, sát nửa đêm, ngày chốt kỳ, chuyển quý/năm. Kiểm tra trên trình duyệt UTC và UTC+7. Chọn lại cùng ngày không tạo nhật ký giả. So sánh hai bảng xếp hạng trước và sau trên cùng dữ liệu đóng băng trước khi áp dụng.

### 4. Thống kê đủ dữ liệu và giảm tải — BUG-08

- Tổng hợp tại backend theo bộ lọc, kỳ và trạng thái; dùng cùng quy tắc cho biểu đồ, danh sách khi bấm vào biểu đồ và báo cáo. Phân trang bảng kèm tổng số, sắp xếp ổn định bằng ngày và ID. Cập nhật dòng vừa sửa hoặc tải lại trang bị ảnh hưởng; xuất toàn bộ kết quả theo bộ lọc và quyền, độc lập với trang hiện tại.
- **Nghiệm thu:** với 999, 1.000, 1.001 và nhiều nghìn dòng qua hai năm, tổng và từng kỳ phải khớp truy vấn đối chứng. Không xử lý bằng cách bỏ giới hạn rồi trả toàn bộ dữ liệu ra trình duyệt.

### 5. Cấu hình và nghiệp vụ — GAP-09 đến GAP-11

1. Kiểm tra chẩn đoán đơn vị chưa khớp trong cấu hình đang dùng. Gán 5S vào đơn vị được phê duyệt hoặc thiết lập đơn vị riêng kèm chỉ tiêu. Không tự thêm đơn vị thứ 19. Chốt cách ghi nhận đồng tác giả, tránh đếm đôi điểm tập thể.
2. Đối chiếu bản có hiệu lực CT.QĐ.01, CT.QĐ.02, PL01, PL02 và ví dụ tính đã duyệt. Chốt căn cứ chọn phiên bản, định nghĩa GI, điều kiện AI, đơn giá, điểm, làm tròn và chia tiền. Nếu cần tính trong ứng dụng, lưu phiên bản quy định, đầu vào, bảng tính và phần chia; kiểm tra tổng phần chia đúng bằng tiền duyệt. Không tính lại hồ sơ đã trả theo quy định mới.
3. Chọn một nguồn lưu A3 sau khi thống kê dữ liệu và khách đang dùng API. Nếu cần hồ sơ A3 riêng, nối đọc, lưu, lịch sử và xuất PDF vào cùng bản ghi. Kiểm kê tích hợp trước khi tắt API AI; ưu tiên cờ bật/tắt và giới hạn chi phí. Bổ sung UI thanh toán, lịch sử, cột nội bộ khi có nhu cầu. Kiểm tra [script cũ xóa isPaid](../backend/src/scripts/migrateStatus.ts#L32) trước khi chạy lại. Chuẩn hóa nghĩa trường ở lớp tích hợp, giữ tương thích khóa Make cũ, không đổi tên DB hàng loạt.

## Kiểm thử, đối soát và phát hành

- [Test phân quyền](../backend/tests/security.test.cjs#L65) thiếu dữ liệu cho bốn trường tùy chọn. Danh sách có thể trả 12 thay vì 8 khóa; tra cứu có thể trả 5 thay vì 3 vì có thêm trạng thái triển khai và hạn dự kiến. Chốt trường được phép trước khi sửa test. [E2E nhập](../tests/e2e/api-flows.spec.js#L13) có tạo file Excel thật từ dữ liệu mẫu; [E2E xuất](../tests/e2e/user-flows.spec.js#L215) cũng đã có. Thiếu bước dùng lại chính file đã tải.
- Thêm script backend build rồi chạy cả bốn tệp test, đưa vào kiểm tra tự động cùng TypeScript, Jest và Playwright. [package.json](../backend/package.json) chỉ có lệnh riêng cho security và history; hai bộ còn lại có 33 test. 86 test đạt không chứng minh mọi luồng an toàn. Có các biện pháp bảo vệ cookie, CSRF, ảnh, nội dung PDF, công thức Sheet và worker Excel như báo cáo nêu.
- Trước khi sửa dữ liệu cũ, sao lưu DB và bản Sheet cùng thời điểm. Lập danh sách chỉ đọc đối chiếu lịch sử nhập, tệp nguồn, phiếu duyệt và bảng chi trả; tìm thay đổi giảm đúng 1.000 lần, dấu gạch mới, ngày mất giờ và mô tả bị cắt. Phiên nhập [hết hạn sau 7 ngày](../backend/src/models/ImportSession.ts#L50); không dựa riêng vào phiên nhập hay nhật ký. Không tự nhân tiền, cộng ngày hoặc viết lại lịch sử.
- Chạy thử bản sửa trên bản sao, kiểm tra chênh lệch từng mã, số tiền theo kỳ và KPI theo đơn vị. Chỉ sửa bản ghi có căn cứ; lưu giá trị trước/sau và lý do. Khi phát hành, ngăn đồng bộ hai chiều ghi đè trong lúc đối soát; nếu có sai lệch, dừng nhập, khôi phục phiên bản ứng dụng và hoàn tác đúng các dòng bị ảnh hưởng trước khi nối lại đồng bộ.
- Việc ít khẩn hơn: `live.js` đang được Git theo dõi (2.334.071 byte); kiểm tra nơi tham chiếu trước khi bỏ theo dõi. CSP Report-Only không chặn MUI; cấu hình đích nhận báo cáo hoặc bỏ riêng header thử nghiệm. Rà soát `cors`, nhóm gói kiểm thử và kiểu Chart.js cũ; chưa thấy lỗi biên dịch do xung đột kiểu.

## Phát hiện bổ sung ngoài báo cáo gốc

Đã thử trên MongoDB tạm, dữ liệu tự tạo, giả lập email, lưu ảnh bị lỗi và nguồn Sheet. Các số tiền dưới đây là ví dụ kiểm chứng, không phải số liệu vận hành. Giữ nguyên các trang view công khai.

### Nhóm cần xử lý trước khi nhập hoặc đồng bộ hàng loạt

| Mã | Tình huống đã tái hiện | Cách sửa và tiêu chí nghiệm thu |
|---|---|---|
| BS-01 | **Hai người sửa cùng bài.** Người A mở khi thưởng 50.000; B lưu 80.000; A chỉ sửa ghi chú nhưng gửi lại dữ liệu cũ. Thưởng trở về 50.000. [Form](../src/components/IdeaDialog.tsx#L196) gửi cả bản ghi; [API](../backend/src/controllers/ideaController.ts#L795) cập nhật theo ID. | Chỉ gửi trường đã sửa. Kiểm tra phiên bản khi ghi và tăng phiên bản ở mọi luồng cập nhật. Hai thay đổi độc lập phải được giữ; nếu trùng trường thì báo xung đột trước khi ghi. |
| BS-02 | **Excel ghi đè cả ô không thay đổi.** File chứa số 50000 đúng bằng DB lúc xem trước, trạng thái OK, tự chọn. Sau khi web đã sửa thành 90.000, xác nhận ở chế độ patch vẫn ghi lại 50.000. Không liên quan dấu phân cách tiền. [Preview](../backend/src/controllers/importController.ts#L729), [commit](../backend/src/controllers/importController.ts#L1037). | Chỉ ghi trường thực sự có thay đổi đã xem trước; đối chiếu phiên bản ngay tại câu lệnh cập nhật. Dòng không đổi phải không ghi. Dòng đã thay đổi sau xem trước phải được xem lại. |
| BS-03 | **Sheet ghi ngoài phạm vi xác nhận.** Xem trước 1 dòng, thêm thay đổi ở dòng thứ 2 trên Sheet rồi xác nhận: cả 2 được ghi. [UI](../src/components/SheetSyncDialog.tsx#L114) chỉ gửi dryRun; [backend](../backend/src/services/sheetSyncService.ts#L1037) đọc lại Sheet. | Lưu phiên xem trước gồm mã, giá trị cũ/mới và phiên bản. Nếu dữ liệu nguồn hoặc đích thay đổi, dừng và hiện lại khác biệt; không ghi dòng ngoài danh sách. |
| BS-04 | **Trùng mã trong file.** Sheet có 2 dòng cùng mã, thưởng lần lượt 100.000 và 80.000, DB ban đầu 80.000: xem trước báo 1 thay đổi, thực tế ghi 2 lần rồi quay về 80.000. [Đẩy lên](../backend/src/services/sheetSyncService.ts#L771) chọn dòng đầu, [kéo về](../backend/src/services/sheetSyncService.ts#L1106) duyệt mọi dòng. Excel cũng nhận cả hai dòng cùng mã. | Phát hiện trùng mã trước khi xử lý cả hai chiều. Hiện số dòng, bỏ qua các mã bị trùng đến khi người dùng xử lý, không tự lấy dòng đầu hoặc cuối. |
| BS-05 | **Tiền âm, lẻ và trạng thái thưởng mâu thuẫn.** Excel có thể lưu -1.000 hoặc 5,5 đồng khi chọn dòng cảnh báo. Sheet chấp nhận cả “Chờ” lẫn “Đã” của cùng nhóm 50.000 mà không báo lỗi. Một nhãn hợp lệ kèm nhãn sai vẫn có thể thay cả danh sách. [Excel](../backend/src/controllers/importController.ts#L717), [Sheet](../backend/src/services/sheetSyncService.ts#L474), [ràng buộc của form](../src/components/IdeaDialog.tsx#L910). | Dùng một quy tắc kiểm tra ở backend cho web, Excel và Sheet: tiền VND nguyên không âm, một trạng thái mỗi nhóm. Khi có nhãn sai hoặc xung đột, giữ nguyên danh sách cũ, nêu lỗi cụ thể. |

### Nhóm cần sửa tiếp theo

| Mã | Tình huống đã tái hiện | Cách sửa và tiêu chí nghiệm thu |
|---|---|---|
| BS-06 | **Gửi bài thành công nhưng thiếu ảnh.** Khi giả lập lỗi ghi tệp, [controller tạo bài](../backend/src/controllers/ideaController.ts#L220) vẫn trả 201 và cấp mã, DB không có ảnh. | Khi có ảnh được gửi nhưng không lưu được, báo rõ lỗi, giữ nội dung để thử lại và dọn tệp đã tạo dở. [Khi xóa](../backend/src/controllers/ideaController.ts#L858), nên xóa bản ghi thành công trước khi dọn ảnh. |
| BS-07 | **Bộ lọc dư 1 ngày.** Dữ liệu một bài/ngày, mốc 19/12/2026: “7 ngày qua” lấy 12–19/12 (8 ngày); “30 ngày qua” lấy 19/11–19/12 (31 ngày). Khác với các nút “Tuần này”, “Tháng này”. [Hàm lọc](../src/utils/statisticsMetrics.ts#L137), [liên kết chi tiết](../src/components/StatisticsDashboard.tsx#L412). | Nếu tính cả hôm nay, lấy từ hôm nay trừ 6 hoặc 29 ngày. Dùng chung cách tính cho biểu đồ, danh sách và báo cáo; kiểm tra cả mốc giao năm. |
| BS-08 | **Chọn lại giá trị trống nhưng không xóa được.** Hàm [xử lý lựa chọn](../src/components/IdeaDialog.tsx#L242) đổi ô trống thành undefined. Khi chạy qua hàm tạo dữ liệu gửi và JSON, cả phân loại lao động và phương thức thưởng đều biến mất khỏi yêu cầu. | Phân biệt không sửa và chủ động xóa; gửi giá trị xóa hợp lệ theo từng trường. Lưu rồi mở lại phải thấy “Chưa phân loại” và phương thức trống. |
| BS-09 | **Đổi giờ duyệt không có dấu vết.** Đổi từ 08:00 sang 10:00 cùng ngày Việt Nam: DB lưu giờ mới, updatedAt không đổi và không gọi hàm đẩy Sheet. [So sánh ngày](../backend/src/services/ideaHistoryService.ts#L71), [điều kiện ghi log](../backend/src/controllers/ideaController.ts#L787). | Nếu nghiệp vụ giữ giờ duyệt như form hiện tại, so sánh theo thời điểm và ghi lịch sử có giờ. Nếu Sheet chỉ lưu ngày thì khi kéo về không được xóa giờ đã lưu. |
| BS-10 | **Make có thể nhận lặp bản ghi.** Có QA1 và QA2 ở hai ngày khác nhau, đặt giới hạn 1, dùng cursor lần trước làm since thì hai lần đều trả QA1 cùng cursor. [Truy vấn](../backend/src/services/makeRealtimeService.ts#L57) lấy cả thời điểm cuối trang trước. | Thêm con trỏ gồm thời điểm và ID, sắp xếp theo cả hai, lấy tiếp sau cặp cuối. Kiểm tra khi nhiều dòng trùng thời điểm và tương thích với khách tích hợp cũ. Nếu cần đồng bộ cả sửa đổi thì cần mốc cập nhật, vì hiện lọc theo ngày gửi. |

**Thứ tự đề xuất:** đưa BS-01 đến BS-05 vào bước 1 cùng sửa Excel; BS-06 và BS-08 đi cùng sửa form; BS-07 và BS-09 đi cùng sửa thống kê, ngày tháng. BS-10 triển khai theo lịch của tích hợp Make.
