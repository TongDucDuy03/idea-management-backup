import mongoose, { Schema } from 'mongoose';

/**
 * Ý tưởng đã xoá trên Web nhưng dòng tương ứng trên Google Sheet chưa xoá được.
 * Lưu trong database (không giữ trong RAM) để lệnh xoá không bị mất khi Google
 * lỗi hoặc server khởi động lại: lượt đồng bộ sau hoặc nút "Đẩy toàn bộ" sẽ xoá tiếp.
 */
const schema = new Schema({
  ideaCode: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('SheetPendingDelete', schema);
