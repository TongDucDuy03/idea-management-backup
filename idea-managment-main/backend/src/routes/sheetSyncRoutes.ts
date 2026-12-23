import express from 'express';
import { auth, requireRole } from '../middleware/auth';
import { sheetSyncAuth, sheetSyncRateLimit } from '../middleware/sheetSyncAuth';
import {
  getDecisionNumberHandler,
  getSyncStatusHandler,
  pullFromSheetHandler,
  pushAllToSheetHandler,
  sheetToWebWebhookHandler,
} from '../controllers/sheetSyncController';

const router = express.Router();

// Machine-to-machine endpoint called by Google Apps Script.
// Giới hạn tần suất đứng trước kiểm tra secret để cả yêu cầu sai secret cũng bị chặn.
router.post('/sheet-to-web', sheetSyncRateLimit, sheetSyncAuth, sheetToWebWebhookHandler);

// Admin UI controls
router.use(auth);
// Chỉ đọc; người chỉ xem cũng xuất được báo cáo A3 nên không giới hạn admin.
router.get('/decision-number/:ideaCode', getDecisionNumberHandler);
router.get('/status', requireRole('admin'), getSyncStatusHandler);
router.post('/pull-from-sheet', requireRole('admin'), pullFromSheetHandler);
router.post('/push-all-to-sheet', requireRole('admin'), pushAllToSheetHandler);

export default router;
