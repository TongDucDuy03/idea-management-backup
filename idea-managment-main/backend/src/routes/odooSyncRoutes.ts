import crypto from 'crypto';
import express, { Request, Response } from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import Idea, { IdeaStatus, RewardStatus } from '../models/Idea';
import A3Report from '../models/A3Report';
import { auth, requireRole } from '../middleware/auth';
import { diffIdeaChanges, recordIdeaHistory } from '../services/ideaHistoryService';

function isValidIntegrationToken(providedRaw: string | undefined): boolean {
  const expected = (process.env.ODOO_INTEGRATION_TOKEN || '').trim();
  const provided = (providedRaw || '').trim();
  if (!expected || !provided) return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Route nội bộ nhận trạng thái ký / chi thưởng từ Odoo (127.0.0.1:8069).
 * Mount tại /api/internal/odoo
 */
export const odooInternalRoutes = express.Router();

odooInternalRoutes.post('/sync-status', async (req: Request, res: Response) => {
  if (!isValidIntegrationToken(req.get('X-Vico-Integration-Token'))) {
    return res.status(401).json({ ok: false, message: 'Unauthorized' });
  }

  try {
    const {
      ideaCode,
      ideaMongoId,
      state,
      isPaid,
      rewardType,
      voucherName,
      paymentDate,
    } = req.body || {};

    let idea = null;
    if (ideaMongoId && mongoose.Types.ObjectId.isValid(String(ideaMongoId))) {
      idea = await Idea.findById(ideaMongoId);
    }
    if (!idea && ideaCode) {
      idea = await Idea.findOne({ ideaCode: String(ideaCode).trim() });
    }
    if (!idea) {
      return res.status(404).json({ ok: false, message: 'Không tìm thấy ý tưởng tương ứng' });
    }

    const beforeSnapshot = idea.toObject();
    const paid = Boolean(isPaid || state === 'paid');
    if (paid) {
      idea.isPaid = true;

      const statuses = new Set<RewardStatus>(idea.rewardStatuses || []);
      if (rewardType === 'reward_50k') {
        statuses.delete(RewardStatus.CHO_KHEN_THUONG_50K);
        statuses.add(RewardStatus.DA_KHEN_THUONG_50K);
      } else {
        statuses.delete(RewardStatus.CHO_KHEN_THUONG_20);
        statuses.add(RewardStatus.DA_KHEN_THUONG_20);
      }
      idea.rewardStatuses = Array.from(statuses);

      if (
        idea.status === IdeaStatus.BAO_CAO_A3 ||
        idea.status === IdeaStatus.KHEN_THUONG
      ) {
        idea.status = IdeaStatus.DONE;
      }

      const tag = `[Odoo] Đã chi thưởng${voucherName ? ` (${voucherName})` : ''}${paymentDate ? ` ngày ${paymentDate}` : ''}`;
      if (!idea.note || !idea.note.includes(tag)) {
        idea.note = idea.note ? `${idea.note}\n${tag}` : tag;
      }
    }

    const changes = diffIdeaChanges(beforeSnapshot, idea);
    if (changes.length > 0) {
      idea.updatedAt = new Date();
      idea.updatedBy = 'Odoo';
    }

    await idea.save();

    if (changes.length > 0) {
      await recordIdeaHistory({
        ideaId: idea._id,
        ideaCode: idea.ideaCode,
        action: 'odoo_sync',
        source: 'odoo_sync',
        actor: {
          username: 'Odoo',
          role: 'system',
          ip: req.ip || undefined,
        },
        changes,
        summary: `Đồng bộ chi thưởng từ Odoo${voucherName ? ` (${voucherName})` : ''}`,
        metadata: voucherName ? { voucherName: String(voucherName) } : undefined,
      });
    }
    return res.json({
      ok: true,
      ideaCode: idea.ideaCode,
      isPaid: idea.isPaid,
      status: idea.status,
      rewardStatuses: idea.rewardStatuses,
    });
  } catch (error) {
    console.error('[ODOO_SYNC_STATUS_ERROR]', error);
    return res.status(500).json({ ok: false, message: 'Lỗi cập nhật trạng thái từ Odoo' });
  }
});

/**
 * Route dành cho Admin trên Web Idea đẩy hồ sơ + PDF A3 sang Odoo ký duyệt.
 * Mount tại /api/odoo-sync
 */
export const odooAdminSyncRoutes = express.Router();
odooAdminSyncRoutes.use(auth);

odooAdminSyncRoutes.post('/push/:ideaId', requireRole('admin'), async (req: Request, res: Response) => {
  const token = (process.env.ODOO_INTEGRATION_TOKEN || '').trim();
  const odooBaseUrl = (process.env.ODOO_SYNC_URL || 'http://127.0.0.1:8069').trim().replace(/\/+$/, '');
  if (!token) {
    return res.status(503).json({
      ok: false,
      message: 'Chưa cấu hình ODOO_INTEGRATION_TOKEN trên backend Web Idea.',
    });
  }

  try {
    const { ideaId } = req.params;
    const idea = mongoose.Types.ObjectId.isValid(ideaId)
      ? await Idea.findById(ideaId)
      : await Idea.findOne({ ideaCode: ideaId });

    if (!idea) {
      return res.status(404).json({ ok: false, message: 'Không tìm thấy ý tưởng' });
    }

    const a3 = await A3Report.findOne({
      $or: [{ ideaId: String(idea._id) }, { ideaCode: idea.ideaCode }],
    }).sort({ updatedAt: -1 });

    const { a3PdfBase64, a3PdfFilename, rewardType } = req.body || {};

    const payload = {
      ideaCode: idea.ideaCode,
      ideaMongoId: String(idea._id),
      topicTitle: a3?.topicTitle || idea.idea || idea.ideaCode,
      idea: idea.idea || '',
      fullName: idea.fullName || a3?.fullName || '',
      department: idea.department || a3?.department || '',
      benefitValue: Number(idea.benefitValue || 0),
      rewardAmount: Number(idea.rewardAmount || 0),
      rewardType: rewardType === 'reward_50k' ? 'reward_50k' : 'reward_20',
      submissionDate: idea.submissionDate ? new Date(idea.submissionDate).toISOString().slice(0, 10) : '',
      rewardApprovalDate: idea.rewardApprovalDate ? new Date(idea.rewardApprovalDate).toISOString().slice(0, 10) : '',
      note: idea.note || '',
      a3PdfBase64: typeof a3PdfBase64 === 'string' ? a3PdfBase64 : '',
      a3PdfFilename: typeof a3PdfFilename === 'string' ? a3PdfFilename : '',
    };

    const odooResp = await axios.post(`${odooBaseUrl}/vico/internal/idea/sync`, payload, {
      headers: {
        'Content-Type': 'application/json',
        'X-Vico-Integration-Token': token,
      },
      timeout: 15000,
    });

    return res.json({
      ok: true,
      odoo: odooResp.data,
      message: 'Đã gửi hồ sơ A3 sang Odoo thành công.',
    });
  } catch (error: any) {
    const status = error?.response?.status || 502;
    const detail = error?.response?.data?.error || error?.message || 'Không kết nối được Odoo';
    console.error('[ODOO_PUSH_ERROR]', detail);
    return res.status(status).json({
      ok: false,
      message: `Không gửi được sang Odoo: ${detail}`,
    });
  }
});
