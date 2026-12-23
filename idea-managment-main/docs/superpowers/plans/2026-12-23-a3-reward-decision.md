# Trang quyết định khen thưởng trong PDF A3 - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** PDF xuất từ màn hình bố cục A3 có thêm trang A4 "Quyết định khen thưởng" bằng chữ thật.

**Architecture:** Backend có một endpoint chỉ đọc để tra Mã QĐ. Frontend tính vị trí từng dòng chữ bằng một hàm thuần, dùng chung cho xem trước (SVG) và PDF (jsPDF), nên hai bên giống nhau.

**Tech Stack:** Express, Google Sheets API v4, React, MUI, jsPDF 3, Tinos TTF.

**Spec:** docs/superpowers/specs/2026-12-23-a3-reward-decision-design.md

## Global Constraints
- Chỉ đọc Sheet; không đổi schema; không thêm thư viện npm.
- Font tải khi xuất, phục vụ từ `/fonts` (CSP `connect-src 'self'`).

## Review Focus
- Số QĐ cũ dạng `75.25/QĐ-KT`: không in lặp đuôi `/QĐ-KT` (Task 2).
- Một ý tưởng có hai số QĐ khác nhau: không tự chọn, yêu cầu nhập tay (Task 1).
- Tên cải tiến quá dài: xuống dòng; vượt trang thì báo lỗi, không cắt chữ (Task 2).
- `/fonts/...` trả về index.html do SPA fallback: báo lỗi font rõ ràng (Task 2).
- Đổi ý tưởng khi số QĐ đang tải: kết quả cũ không được điền vào ý tưởng mới (Task 3).

### Task 1: API tra Mã QĐ
Files: `backend/src/services/googleSheetsClient.ts`, `backend/src/services/decisionNumberService.ts`, `backend/src/controllers/sheetSyncController.ts`, `backend/src/routes/sheetSyncRoutes.ts`; test `backend/tests/decisionNumber.test.cjs`
Produces: `GET /api/sync/decision-number/:ideaCode` -> 200 `{ decisionNumber: string | null, message?: string }`, 503 chưa cấu hình, 502 lỗi Sheet.
- [ ] Test: tìm thấy, không thấy, trùng số, thiếu cột, chưa cấu hình, chưa đăng nhập
- [ ] `readSheetRanges(sheetName, ranges)` và `findDecisionNumber(ideaCode)`; tab lấy từ `GSHEET_DECISION_SHEET_NAME`, mặc định `QĐ-CT`

### Task 2: Nội dung, bố cục và PDF
Files: `src/utils/vndWords.ts`, `src/utils/rewardDecision.ts`, `public/fonts/Tinos-*.ttf`; test cùng tên `.test.ts`
Produces: `vndToWords(n)`, `layoutDecision(data, measure)`, `addDecisionPage(pdf, data)`, `decisionFileName(no, code)`, `rewardTextMismatch(text, amount)`
- [ ] Test số thành chữ (đối chiếu thêm với cột "Đọc giá trị tiền thưởng" của Sheet), bố cục, tên file, cảnh báo lệch tiền

### Task 3: Màn hình A3
Files: `src/components/RewardDecisionPreview.tsx`, `src/components/A3LayoutEditor.tsx`; test `src/components/A3RewardDecision.test.tsx`, `tests/e2e/user-flows.spec.js`
- [ ] Công tắc, ô số QĐ, tên cải tiến, đơn vị hỗ trợ, xem trước, xuất 2 trang
- [ ] E2E tải PDF thật: 2 trang, khổ A3 ngang và A4 dọc; xem bằng mắt
