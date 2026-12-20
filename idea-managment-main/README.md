# Hệ thống Quản lý Ý tưởng Cải tiến

Hệ thống cho phép người dùng gửi ý tưởng cải tiến và quản trị viên theo dõi, quản lý các ý tưởng đã gửi.

## Tính năng

### Trang người dùng
- Form nhập ý tưởng cải tiến với các trường:
  - Họ và tên
  - Đơn vị làm việc
  - Ý tưởng cải tiến
  - Giải pháp đề xuất
- Tự động sinh mã ý tưởng duy nhất
- Hiển thị thông báo thành công và mã ý tưởng

### Trang quản trị
- Xem danh sách tất cả ý tưởng đã gửi
- Tìm kiếm theo tên hoặc mã ý tưởng
- Xem danh sách, lọc và thống kê theo kỳ. Các trang View vẫn công khai.
- Quản trị viên cập nhật, theo dõi lịch sử, nhập/xuất Excel và đồng bộ Sheet.

## Cài đặt và chạy cục bộ

Từ thư mục `idea-managment-main` sau khi clone, dùng Node.js 22.16, npm 10, MongoDB đang chạy trên máy phát triển. Cần truy cập npm và CDN SheetJS khi cài, Chrome cho Playwright. Trên PowerShell có thể dùng `npm.cmd` thay cho `npm`.

```sh
npm ci
npm --prefix backend ci
```

Tạo `backend/.env.local` với cấu hình phát triển, ví dụ:

```ini
MONGODB_URI=mongodb://127.0.0.1:27017/vico_dev
PORT=5000
FRONTEND_URL=http://localhost:3000
PUBLIC_ASSET_BASE_URL=http://localhost:5000
GSHEET_DATE_ORDER=DMY
```

Đặt `GSHEET_DATE_ORDER` đúng với ngày trên nguồn thực (DMY cho ngày/tháng, MDY cho tháng/ngày). Nếu không đặt, mặc định CSV là MDY và Sheets API/webhook là DMY. Không cần kết nối dịch vụ bên ngoài cho kiểm thử. Để tạo tài khoản admin cục bộ, đặt riêng `ADMIN_USERNAME` và `ADMIN_PASSWORD` trong môi trường (ít nhất 12 ký tự, tối đa 72 byte), chạy `npm --prefix backend run create-admin` một lần rồi gỡ hai biến khỏi môi trường.

Chạy `npm --prefix backend run dev` và `npm start` ở hai terminal. Mở http://localhost:3000, kiểm tra API qua http://127.0.0.1:5000/api/health. Proxy phát triển chuyển /api và /uploads tới cổng 5000. Môi trường production cần HTTPS và cấu hình riêng; xem [hướng dẫn triển khai](docs/DEPLOYMENT_GUIDE.md).

## Kiểm tra

```sh
npm test -- --watchAll=false --runInBand
npm --prefix backend test
npx --no-install eslint src --ext .ts,.tsx --quiet
npx --no-install tsc --noEmit
npm run test:e2e
```

E2E build cả hai phần, dùng Chrome và máy chủ thử nghiệm tại 127.0.0.1:4173. Test backend và E2E dùng MongoDB tạm, có thể tải binary lần đầu. Không dùng database chạy thật. Xem [thay đổi API và cách vận hành](docs/ai-team/DECISIONS.md) và [kết quả kiểm tra](docs/ai-team/TEST_REPORT.md).

## Công nghệ sử dụng

- Express, MongoDB (Mongoose)
- React
- TypeScript
- Material-UI
- React Router
- XLSX

## Cấu trúc dự án

```
src/
  ├── components/
  │   ├── IdeaForm.tsx
  │   └── AdminDashboard.tsx
  ├── types/
  │   └── index.ts
  ├── App.tsx
  └── index.tsx
```

## Phát triển

1. Tạo branch mới:
```bash
git checkout -b feature/ten-tinh-nang
```

2. Commit thay đổi:
```bash
git commit -m "Thêm tính năng mới"
```

3. Push lên repository:
```bash
git push origin feature/ten-tinh-nang
```

## Đóng góp

Mọi đóng góp đều được hoan nghênh. Vui lòng tạo issue hoặc pull request để đóng góp.
