import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getSheetConfigInfo } from '../services/googleSheetsClient';
import { DecisionSheetLayoutError, findDecisionNumber } from '../services/decisionNumberService';
import {
  applySheetRowToIdea,
  countPendingSheetDeletes,
  countPendingSheetPushes,
  generateAppsScriptTemplate,
  getSyncRuntimeState,
  indexIdeaCodes,
  markWebhookReceived,
  pushAllIdeasToSheet,
  SheetPreviewConflict,
  syncSheetToWebBatch,
} from '../services/sheetSyncService';

function asPlainObject(value: unknown): Record<string, any> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : undefined;
}

export const sheetToWebWebhookHandler = async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const editor = typeof body.editor === 'string' && body.editor.trim() ? body.editor.trim() : 'Google Sheet';

    if (Array.isArray(body.rows)) {
      try {
        indexIdeaCodes(body.rows.map((row: any) => row?.ideaCode));
      } catch (error) {
        return res.status(400).json({ success: false, message: (error as Error).message });
      }
      const results = [];
      for (const row of body.rows) {
        const resItem = await applySheetRowToIdea({
          ideaCode: row?.ideaCode,
          fields: row?.fields && typeof row.fields === 'object' ? row.fields : {},
          fillIfEmpty: asPlainObject(row?.fillIfEmpty),
          editor,
          sourceLabel: 'Đồng bộ từ Google Sheet',
        });
        if (resItem.ideaCode) markWebhookReceived(resItem.ideaCode);
        results.push(resItem);
      }
      return res.json({ success: true, results });
    }

    if (typeof body.ideaCode === 'string' && body.fields && typeof body.fields === 'object') {
      const result = await applySheetRowToIdea({
        ideaCode: body.ideaCode,
        fields: body.fields,
        fillIfEmpty: asPlainObject(body.fillIfEmpty),
        editor,
        sourceLabel: 'Đồng bộ từ Google Sheet',
      });
      if (result.ideaCode) markWebhookReceived(result.ideaCode);
      return res.json({ success: true, result, results: [result] });
    }

    return res.status(400).json({
      success: false,
      message: 'Payload không hợp lệ (cần { ideaCode, fields } hoặc { rows: [...] })',
    });
  } catch (error: any) {
    console.error('[SHEET_SYNC] Webhook error:', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi đồng bộ dữ liệu từ Google Sheet',
    });
  }
};

export const getSyncStatusHandler = async (_req: AuthRequest, res: Response) => {
  try {
    const sheetInfo = getSheetConfigInfo();
    const secretConfigured = Boolean((process.env.GSHEET_SYNC_SECRET || '').trim());
    const csvConfigured = Boolean(
      (process.env.RACE_GSHEET_CSV_URL || process.env.GSHEET_CSV_URL || '').trim()
    );
    const apiBaseUrl = (process.env.FRONTEND_URL || process.env.PUBLIC_ASSET_BASE_URL || 'https://idea.ducthangloi.com').trim();

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      webToSheetConfigured: sheetInfo.configured,
      sheetToWebSecretConfigured: secretConfigured,
      csvConfigured,
      spreadsheetIdMasked: sheetInfo.spreadsheetIdMasked,
      sheetName: sheetInfo.sheetName,
      pendingPushCount: sheetInfo.configured ? await countPendingSheetPushes() : 0,
      pendingDeleteCount: sheetInfo.configured ? await countPendingSheetDeletes() : 0,
      runtime: getSyncRuntimeState(),
      appsScriptCode: generateAppsScriptTemplate(apiBaseUrl),
    });
  } catch (error) {
    console.error('[SHEET_SYNC] Status error:', error);
    return res.status(500).json({ message: 'Không thể tải trạng thái đồng bộ Google Sheet' });
  }
};

export const pullFromSheetHandler = async (req: AuthRequest, res: Response) => {
  try {
    const dryRun = Boolean(req.body?.dryRun);
    const actor = req.user?.username ? `Admin (${req.user.username})` : 'Admin Sync';
    const summary = await syncSheetToWebBatch({ dryRun, actor, previewId: req.body?.previewId });
    return res.json({
      message: dryRun
        ? `Xem trước: ${summary.updated} bài cần cập nhật, ${summary.warningCount} cảnh báo định dạng`
        : `Đã cập nhật ${summary.updated} bài, giữ nguyên ${summary.unchanged} bài` +
          (summary.skippedConflict ? `, bỏ qua ${summary.skippedConflict} bài do xung đột` : ''),
      summary,
    });
  } catch (error: any) {
    if (error instanceof SheetPreviewConflict) {
      return res.status(409).json({ message: error.message });
    }
    console.error('[SHEET_SYNC] Pull batch error:', error);
    return res.status(400).json({
      message: error?.message || 'Không thể kéo dữ liệu từ Google Sheet',
    });
  }
};

export const pushAllToSheetHandler = async (_req: AuthRequest, res: Response) => {
  try {
    const result = await pushAllIdeasToSheet();
    return res.json({
      message: `Đã đẩy ${result.totalIdeas} ý tưởng sang Google Sheet (cập nhật ${result.updatedRows}, thêm mới ${result.appendedRows}${result.deletedRows ? `, xoá ${result.deletedRows} dòng của ý tưởng đã xoá trên Web` : ''})`,
      result,
    });
  } catch (error: any) {
    console.error('[SHEET_SYNC] Push all error:', error);
    return res.status(400).json({
      message: error?.message || 'Không thể đẩy dữ liệu sang Google Sheet',
    });
  }
};

export const getDecisionNumberHandler = async (req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!getSheetConfigInfo().configured) {
    return res.status(503).json({ message: 'Máy chủ chưa kết nối Google Sheet. Vui lòng nhập số quyết định.' });
  }
  try {
    return res.json(await findDecisionNumber(req.params.ideaCode));
  } catch (error: any) {
    console.error('[SHEET_SYNC] Decision number error:', error?.message);
    return res.status(502).json({
      message: error instanceof DecisionSheetLayoutError
        ? error.message
        : 'Không đọc được số quyết định từ Google Sheet. Vui lòng nhập tay.',
    });
  }
};
