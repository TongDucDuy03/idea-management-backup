import { versionFilter, hasRewardConflict, isValidVnd, parseStrictIsoTimestamp, vietnamDay } from '../services/ideaIntegrity';
import { assetBaseUrl as configuredAssetBaseUrl } from '../config/security';
import { AuthRequest } from '../middleware/auth';
import { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import Idea, { IIdea, IdeaStatus, RewardCalculationMethod } from '../models/Idea';
import IdeaHistory from '../models/IdeaHistory';
import { sendIdeaSubmittedEmail } from '../services/emailService';
import { resolveUploadDir } from '../utils/uploadDir';
import {
  isBase64DataUrl,
  parseDataUrl,
  saveBase64ToFile,
} from '../services/imageStorageService';
import {
  buildActorFromRequest,
  diffIdeaChanges,
  recordIdeaHistory,
  sanitizeIdeaSnapshot,
} from '../services/ideaHistoryService';
import { buildRaceDataPayload, fetchRaceDataFromGoogleSheet } from '../services/raceDataService';
import { getRaceConfig } from '../services/raceConfigService';
import { readIdeaCursorPage } from '../services/ideaCursorPage';
import { enqueueIdeaDeletionOnSheet, enqueueIdeaPushToSheet } from '../services/sheetSyncService';

/**
 * Các trường client được phép ghi khi cập nhật ý tưởng.
 *
 * Trước đây code dùng `{ ...req.body }` nên client gửi field nào cũng ghi được
 * vào document (mass assignment) — kể cả các field nội bộ.
 */
const UPDATABLE_IDEA_FIELDS = [
  'fullName',
  'department',
  'idea',
  'solution',
  'benefit',
  'status',
  'implementationDepartment',
  'implementationDirection',
  'note',
  'benefitValue',
  'rewardAmount',
  'rewardApprovalDate',
  'rewardStatuses',
  'rewardCalculationMethod',
  'benefitOutcome',
  'resourcesUsed',
  'calculationDescription',
  'scalingOpportunity',
  'beforeImage',
  'afterImage',
  'implementationStatus',
  'expectedCompletionDate',
  'netReserveStatus',
  'reasonNote',
  'laborType',
  'signedDate',
  'fbPosted',
  'fbPostedDate',
  'fbPostUrl',
  'isPaid',
] as const;

function pickUpdatableFields(body: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {};
  for (const field of UPDATABLE_IDEA_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      result[field] = body[field];
    }
  }
  return result;
}

/**
 * Escape ký tự đặc biệt của regex.
 *
 * Không có bước này, người dùng gõ "(" vào ô tìm kiếm sẽ làm server trả 500,
 * còn chuỗi kiểu "(a+)+$" gây ReDoS treo tiến trình.
 */
function normalizeLaborType(raw: unknown): '' | 'Lao động trực tiếp' | 'Lao động gián tiếp' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'trực tiếp' || s === 'lao động trực tiếp') return 'Lao động trực tiếp';
  if (s === 'gián tiếp' || s === 'lao động gián tiếp') return 'Lao động gián tiếp';
  return '';
}

function normalizeOptionalUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return s;
    return null;
  } catch {
    return null;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Sinh mã ý tưởng ngắn (8 ký tự) nhưng vẫn khó đoán.
 *
 * Bản cũ dùng `${Date.now()}-${random 0..999}`: không gian tìm kiếm nhỏ nên có
 * thể dò ra mã của người khác, trong khi GET /ideas/code/:ideaCode là công khai.
 * Alphabet 62 ký tự (chữ hoa/thường + số) x 8 ký tự cho ~2×10^14 khả năng,
 * đủ chống dò dù không còn tiền tố ngày và độ dài đã giảm nhiều.
 */
const IDEA_CODE_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const IDEA_CODE_LENGTH = 8;

function generateIdeaCode(): string {
  let code = '';
  for (let i = 0; i < IDEA_CODE_LENGTH; i++) {
    code += IDEA_CODE_ALPHABET[crypto.randomInt(IDEA_CODE_ALPHABET.length)];
  }
  return code;
}

function buildImageUrl(rawPath: string | undefined, baseUrl: string): string | null {
  if (!rawPath) return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;

  // Nếu DB đã lưu full URL: chuẩn hóa http:// thành https://
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }

  const base = (baseUrl || '').replace(/\/$/, '');
  if (!base) return null;

  const pathPart = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base}${pathPart}`;
}

export function transformIdeaWithImageUrls(idea: any, baseUrl: string): any {
  const result = { ...idea.toObject ? idea.toObject() : idea };

  // Ưu tiên: beforeImageUrl/afterImageUrl (nếu có), sau đó build từ path, cuối cùng fallback về base64 cũ
  result.beforeImageUrl = result.beforeImageUrl ||
    buildImageUrl(result.beforeImagePath, baseUrl) ||
    (result.beforeImage && !isBase64DataUrl(result.beforeImage) ? result.beforeImage : null);

  result.afterImageUrl = result.afterImageUrl ||
    buildImageUrl(result.afterImagePath, baseUrl) ||
    (result.afterImage && !isBase64DataUrl(result.afterImage) ? result.afterImage : null);

  // Giữ lại beforeImage/afterImage nếu là base64 (cho backward compat)
  if (!result.beforeImageUrl && isBase64DataUrl(result.beforeImage)) {
    result.beforeImageUrl = result.beforeImage;
  }
  if (!result.afterImageUrl && isBase64DataUrl(result.afterImage)) {
    result.afterImageUrl = result.afterImage;
  }

  return result;
}

function validateIdeaFields(fields: Record<string, any>, creating = false): string | null {
  for (const key of ['department', 'idea']) {
    if ((creating || key in fields) && (typeof fields[key] !== 'string' || !fields[key].trim())) {
      return 'Vui lòng nhập phòng ban và nội dung ý tưởng';
    }
  }
  for (const key of ['rewardAmount', 'benefitValue']) {
    if (!(key in fields)) continue;
    const raw = fields[key];
    if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
      fields[key] = null;
      continue;
    }
    const amount = typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw.trim()) : raw;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 ||
        amount > Number.MAX_SAFE_INTEGER || (key === 'rewardAmount' && !isValidVnd(amount))) return 'Giá trị tiền không hợp lệ';
    fields[key] = amount;
  }
  if ('rewardStatuses' in fields && (!Array.isArray(fields.rewardStatuses) || hasRewardConflict(fields.rewardStatuses))) {
    return 'Tình trạng khen thưởng không hợp lệ hoặc mâu thuẫn';
  }
  if (fields.rewardApprovalDate != null && fields.rewardApprovalDate !== '') {
    const parsed = parseStrictIsoTimestamp(fields.rewardApprovalDate);
    if (!parsed) return 'Ngày duyệt khen thưởng không hợp lệ';
    fields.rewardApprovalDate = parsed;
  }
  for (const key of ['signedDate', 'fbPostedDate', 'expectedCompletionDate']) {
    if (fields[key] == null || fields[key] === '') continue;
    const day = vietnamDay(fields[key]);
    const prefix = /^(\d{4}-\d{2}-\d{2})(?:T|$)/.exec(String(fields[key]));
    if (!day || !prefix || vietnamDay(prefix[1]) !== prefix[1]) return 'Ngày không hợp lệ';
    fields[key] = day;
  }
  return null;
}

const EDIT_CONFLICT = 'Ý tưởng đã được cập nhật. Hãy tải lại dữ liệu trước khi chỉnh sửa tiếp.';

async function discardUploads(files: string[]) {
  await Promise.all(files.map(async file => {
    try { await fs.unlink(path.join(resolveUploadDir(), path.basename(file))); }
    catch (error: any) { if (error.code !== 'ENOENT') console.error('[IDEA] Không thể dọn ảnh:', error.code); }
  }));
}

export const createIdea = async (req: AuthRequest, res: Response) => {
  const createdFiles: string[] = [];
  let persisted = false;
  try {
    if (!req.user) {
      const body = req.body || {};
      const publicFields = ['fullName', 'department', 'idea', 'solution', 'benefit', 'beforeImage', 'afterImage'];
      const safe: Record<string, any> = {};
      for (const field of publicFields) {
        const value = body[field];
        const maxLength = field.endsWith('Image') ? 12 * 1024 * 1024 : (field === 'fullName' || field === 'department' ? 200 : 20000);
        if (value != null && (typeof value !== 'string' || value.length > maxLength)) {
          return res.status(400).json({ message: 'Dữ liệu gửi ý tưởng không hợp lệ' });
        }
        safe[field] = value;
      }
      req.body = safe;
    }
    const validation = validateIdeaFields(req.body, true);
    if (validation) return res.status(400).json({ message: validation });
    for (const field of ['beforeImage', 'afterImage']) {
      const image = req.body[field];
      if (image && ((!req.user && !isBase64DataUrl(image)) || (isBase64DataUrl(image) && !parseDataUrl(image)))) {
        return res.status(400).json({ message: 'Ảnh phải là PNG, JPEG, GIF hoặc WebP hợp lệ, tối đa 10MB' });
      }
    }
    const {
      fullName,
      department,
      idea,
      solution,
      benefit,
      status,
      implementationDepartment,
      note,
      benefitValue,
      rewardAmount,
      rewardApprovalDate,
      beforeImage,
      afterImage,
      implementationStatus,
      expectedCompletionDate,
      netReserveStatus,
      reasonNote
    } = req.body;

    // Mã ý tưởng ngẫu nhiên bằng crypto, không đoán được
    const ideaCode = generateIdeaCode();

    // Validate và set status mặc định
    const ideaStatus = status && Object.values(IdeaStatus).includes(status)
      ? status
      : IdeaStatus.DE_NGHI_MOI;

    let adminExtras: Record<string, any> = {};
    if (req.user) {
      adminExtras = pickUpdatableFields(req.body);
      if (Object.prototype.hasOwnProperty.call(adminExtras, 'rewardCalculationMethod')) {
        const rawMethod = adminExtras.rewardCalculationMethod;
        if (rawMethod === null || rawMethod === undefined || (typeof rawMethod === 'string' && rawMethod.trim() === '')) {
          delete adminExtras.rewardCalculationMethod;
        } else if (typeof rawMethod === 'string') {
          adminExtras.rewardCalculationMethod = rawMethod.trim();
        }
      }
      if (req.body?.laborType !== undefined) {
        adminExtras.laborType = normalizeLaborType(req.body.laborType);
      }
      if (Object.prototype.hasOwnProperty.call(adminExtras, 'signedDate')) {
        adminExtras.signedDate = adminExtras.signedDate ? new Date(adminExtras.signedDate) : undefined;
      }
      if (Object.prototype.hasOwnProperty.call(adminExtras, 'fbPosted')) {
        adminExtras.fbPosted = Boolean(adminExtras.fbPosted);
      }
      if (Object.prototype.hasOwnProperty.call(adminExtras, 'fbPostedDate')) {
        adminExtras.fbPostedDate = adminExtras.fbPostedDate ? new Date(adminExtras.fbPostedDate) : undefined;
      }
      if (adminExtras.fbPosted === true && !adminExtras.fbPostedDate) {
        adminExtras.fbPostedDate = new Date();
      }
      if (Object.prototype.hasOwnProperty.call(adminExtras, 'fbPostUrl')) {
        const cleanUrl = normalizeOptionalUrl(adminExtras.fbPostUrl);
        if (cleanUrl === null) {
          return res.status(400).json({ message: 'Link bài Facebook không hợp lệ (chỉ chấp nhận http/https)' });
        }
        adminExtras.fbPostUrl = cleanUrl || undefined;
      }
    }

    const newIdea = new Idea({
      ...adminExtras,
      fullName,
      department,
      idea,
      solution,
      benefit,
      ideaCode,
      submissionDate: new Date(),
      status: ideaStatus,
      implementationDepartment,
      note,
      benefitValue: req.user
        ? (benefitValue === undefined ? 0 : benefitValue)
        : 0,
      rewardAmount: req.user
        ? (rewardAmount === undefined ? 0 : rewardAmount)
        : 0,
      rewardApprovalDate: rewardApprovalDate ? new Date(rewardApprovalDate) : undefined,
      implementationStatus,
      expectedCompletionDate: expectedCompletionDate ? new Date(expectedCompletionDate) : undefined,
      netReserveStatus,
      reasonNote,
      // Validate before creating files. A partial upload must not create a receipt.
      beforeImage: isBase64DataUrl(beforeImage) ? undefined : (beforeImage || undefined),
      afterImage: isBase64DataUrl(afterImage) ? undefined : (afterImage || undefined),
    });
    await newIdea.validate();
    for (const [kind, image] of [['before', beforeImage], ['after', afterImage]] as const) {
      if (!isBase64DataUrl(image)) continue;
      const uploaded = await saveBase64ToFile(image, ideaCode, kind);
      createdFiles.push(uploaded);
      newIdea.set(kind + 'ImagePath', uploaded);
    }
    for (let attempt = 0; ; attempt++) {
      try {
        await newIdea.save();
        break;
      } catch (error: any) {
        if (attempt >= 2 || error.code !== 11000 || !error.keyPattern?.ideaCode) throw error;
        newIdea.ideaCode = generateIdeaCode();
      }
    }
    persisted = true;
    const savedIdea = newIdea;

    const actor = buildActorFromRequest(req, {
      username: savedIdea.fullName?.trim() || 'Người nộp (công khai)',
      role: 'public',
    });
    await recordIdeaHistory({
      ideaId: savedIdea._id,
      ideaCode: savedIdea.ideaCode,
      action: 'create',
      source: req.user ? 'admin_create' : 'public_submit',
      actor,
      changes: diffIdeaChanges({}, savedIdea),
      summary: req.user ? 'Quản trị viên tạo ý tưởng mới' : 'Nộp ý tưởng mới (công khai)',
    });

    // Fire-and-forget email & Google Sheet push (do not block response)
    sendIdeaSubmittedEmail(savedIdea as IIdea).catch((err) => {
      console.error('Failed to send idea notification email:', err);
    });
    await enqueueIdeaPushToSheet(savedIdea);

    // Transform response với image URLs
    const assetBaseUrl = configuredAssetBaseUrl();
    const transformed = transformIdeaWithImageUrls(savedIdea, assetBaseUrl);

    res.status(201).json(req.user ? transformed : { ideaCode: savedIdea.ideaCode, status: savedIdea.status, submissionDate: savedIdea.submissionDate });
  } catch (error: any) {
    if (error?.name === 'ValidationError' || error?.name === 'CastError') return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
    console.error('[IDEA] Error creating idea:', error?.name, error?.code);
    res.status(500).json({ message: 'Không thể tạo ý tưởng' });
  } finally {
    if (!persisted) await discardUploads(createdFiles);
  }
};

/**
 * Số liệu tổng hợp cho trang chủ.
 *
 * Trang chủ trước đây tải TOÀN BỘ danh sách ý tưởng (kèm ảnh base64) chỉ để
 * đếm 3 con số. Endpoint này gộp việc đếm về phía database.
 */
export const getIdeaStats = async (_req: Request, res: Response) => {
  try {
    const APPROVED_STATUSES = [
      IdeaStatus.TRIEN_KHAI,
      IdeaStatus.BAO_CAO_A3,
      IdeaStatus.KHEN_THUONG,
      IdeaStatus.DONE,
    ];
    const REWARDED_STATUSES = [IdeaStatus.KHEN_THUONG, IdeaStatus.DONE];

    const [total, approved, rewarded] = await Promise.all([
      Idea.countDocuments({}),
      Idea.countDocuments({ status: { $in: APPROVED_STATUSES } }),
      Idea.countDocuments({ status: { $in: REWARDED_STATUSES } }),
    ]);

    res.json({ total, approved, rewarded });
  } catch (error: any) {
    if (error?.name === 'ValidationError' || error?.name === 'CastError') return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
    console.error('[IDEA] Error fetching stats:', error);
    res.status(500).json({ message: 'Không thể tải số liệu thống kê' });
  }
};

export const getAllIdeas = async (req: Request, res: Response) => {
  try {
    const {
      search,
      isPaid,
      rewardCalculationMethod,
      status,
      department,
      implementationDepartment,
      rewardStatuses,
      implementationStatus,
      dateFrom,
      dateTo,
      rewardDateFrom,
      rewardDateTo,
      page,
      limit,
      sortBy = 'submissionDate',
      sortOrder = 'desc',
      all,
    } = req.query;

    const query: any = {};

    // 1. Tìm kiếm văn bản (họ tên, mã ý tưởng, nội dung ý tưởng)
    if (typeof search === 'string' && search.trim()) {
      const safeSearch = escapeRegExp(search.trim().slice(0, 100));
      query.$or = [
        { fullName: { $regex: safeSearch, $options: 'i' } },
        { ideaCode: { $regex: safeSearch, $options: 'i' } },
        { idea: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    // 2. Lọc trạng thái thanh toán
    if (isPaid !== undefined) {
      query.isPaid = isPaid === 'true';
    }

    // 3. Lọc trạng thái ý tưởng (hỗ trợ single hoặc danh sách phân tách bằng dấu phẩy)
    if (status) {
      const statusArr = (Array.isArray(status) ? status : String(status).split(','))
        .map(s => String(s).trim())
        .filter(Boolean);
      if (statusArr.length > 0) {
        query.status = statusArr.length === 1 ? statusArr[0] : { $in: statusArr };
      }
    }

    // 4. Lọc phòng ban đề xuất
    if (department) {
      const deptArr = (Array.isArray(department) ? department : String(department).split(','))
        .map(d => String(d).trim())
        .filter(Boolean);
      if (deptArr.length > 0) {
        query.department = deptArr.length === 1 ? deptArr[0] : { $in: deptArr };
      }
    }

    // 5. Lọc phòng ban triển khai
    if (implementationDepartment) {
      const implDeptArr = (Array.isArray(implementationDepartment) ? implementationDepartment : String(implementationDepartment).split(','))
        .map(d => String(d).trim())
        .filter(Boolean);
      if (implDeptArr.length > 0) {
        query.implementationDepartment = implDeptArr.length === 1 ? implDeptArr[0] : { $in: implDeptArr };
      }
    }

    // 6. Lọc tình trạng khen thưởng
    if (rewardStatuses) {
      const rewardArr = (Array.isArray(rewardStatuses) ? rewardStatuses : String(rewardStatuses).split(','))
        .map(r => String(r).trim())
        .filter(Boolean);
      if (rewardArr.length > 0) {
        query.rewardStatuses = { $in: rewardArr };
      }
    }

    // 7. Lọc phương thức tính thưởng
    if (rewardCalculationMethod && Object.values(RewardCalculationMethod).includes(rewardCalculationMethod as RewardCalculationMethod)) {
      query.rewardCalculationMethod = rewardCalculationMethod;
    }

    // 8. Lọc trạng thái triển khai
    if (implementationStatus && typeof implementationStatus === 'string' && implementationStatus.trim()) {
      query.implementationStatus = implementationStatus.trim();
    }

    // Helper chuẩn hóa biên ngày theo múi giờ Việt Nam (GMT+7) để không lọt sổ ca đêm 00:00-06:59
    const parseVnDayBound = (raw: unknown, endOfDay: boolean): Date => {
      const s = String(raw).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        return new Date(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+07:00`);
      }
      const d = new Date(s);
      if (endOfDay) d.setHours(23, 59, 59, 999);
      return d;
    };

    // 9. Lọc khoảng ngày nộp
    if (dateFrom || dateTo) {
      query.submissionDate = {};
      if (dateFrom) query.submissionDate.$gte = parseVnDayBound(dateFrom, false);
      if (dateTo) query.submissionDate.$lte = parseVnDayBound(dateTo, true);
    }

    // 10. Lọc khoảng ngày duyệt khen thưởng
    if (rewardDateFrom || rewardDateTo) {
      query.rewardApprovalDate = {};
      if (rewardDateFrom) query.rewardApprovalDate.$gte = parseVnDayBound(rewardDateFrom, false);
      if (rewardDateTo) query.rewardApprovalDate.$lte = parseVnDayBound(rewardDateTo, true);
    }

    if (req.query.cursor !== undefined) {
      const batch = await readIdeaCursorPage(req.query.cursor, query);
      if (!batch) return res.status(400).json({ message: 'Mốc phân trang không hợp lệ' });
      const baseUrl = configuredAssetBaseUrl();
      return res.json({
        ...batch,
        ideas: batch.ideas.map(idea => transformIdeaWithImageUrls(idea, baseUrl)),
      });
    }

    // Sắp xếp
    const sortField = typeof sortBy === 'string' && ['submissionDate', 'rewardApprovalDate', 'benefitValue', 'rewardAmount', 'createdAt'].includes(sortBy)
      ? sortBy
      : 'submissionDate';
    const sortDirection = sortOrder === 'asc' ? 1 : -1;
    const sortOptions: any = { [sortField]: sortDirection, _id: sortDirection };

    const total = await Idea.countDocuments(query);

    let queryBuilder = Idea.find(query).sort(sortOptions);

    // Phân trang
    const isExportOrAll = all === 'true' || limit === '0' || limit === 'all';
    let pageNum = Math.max(1, parseInt(String(page || 1), 10) || 1);
    let limitNum = Math.min(1000, Math.max(1, parseInt(String(limit || 50), 10) || 50));

    if (!isExportOrAll && (page !== undefined || limit !== undefined)) {
      queryBuilder = queryBuilder.skip((pageNum - 1) * limitNum).limit(limitNum);
    }

    const ideas = await queryBuilder.lean();

    // Build base URL cho image URLs
    const assetBaseUrl = configuredAssetBaseUrl();

    const transformedIdeas = ideas.map(idea => transformIdeaWithImageUrls(idea, assetBaseUrl));

    // Nếu request yêu cầu phân trang rõ ràng
    if (page !== undefined || limit !== undefined) {
      return res.json({
        ideas: transformedIdeas,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      });
    }

    return res.json(transformedIdeas);
  } catch (error: any) {
    if (error?.name === 'ValidationError' || error?.name === 'CastError') return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
    console.error('[IDEA] Error fetching ideas:', error);
    res.status(500).json({ message: 'Không thể tải danh sách ý tưởng' });
  }
};

export const getPublicIdeas = async (req: Request, res: Response) => {
  try {
    const fields = 'ideaCode fullName department idea status implementationStatus implementationDepartment rewardStatuses rewardApprovalDate submissionDate expectedCompletionDate';
    res.setHeader('Cache-Control', 'no-store');
    if (req.query.cursor !== undefined) {
      const batch = await readIdeaCursorPage(req.query.cursor, {}, fields);
      if (!batch) return res.status(400).json({ message: 'Mốc phân trang không hợp lệ' });
      return res.json(batch);
    }
    // Keep the original array response for existing clients without a cursor.
    const ideas = await Idea.find({}).select(fields).sort({ submissionDate: -1, _id: -1 }).limit(1000).lean();
    return res.json(ideas);
  } catch (error) {
    console.error('[IDEA] Error fetching public ideas:', error);
    return res.status(500).json({ message: 'Không thể tải danh sách ý tưởng' });
  }
};

export const getRaceData = async (req: Request, res: Response) => {
  try {
    const config = await getRaceConfig();
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const csvUrl = (
      config.gsheetCsvUrl ||
      process.env.RACE_GSHEET_CSV_URL ||
      process.env.GSHEET_CSV_URL ||
      ''
    ).trim();

    const envTtlRaw = Number(process.env.RACE_GSHEET_CACHE_TTL_MS);
    const cacheTtlMs = Number.isFinite(envTtlRaw) && envTtlRaw >= 0
      ? envTtlRaw
      : (config.gsheetCacheTtlSeconds || 120) * 1000;

    let fallbackUsed = false;
    if ((config.dataSource === 'auto' || config.dataSource === 'gsheet') && csvUrl) {
      try {
        const payload = await fetchRaceDataFromGoogleSheet(csvUrl, {
          forceRefresh,
          config,
          cacheTtlMs,
        });
        res.setHeader('Cache-Control', 'no-store');
        return res.json(payload);
      } catch (err) {
        console.warn('[IDEA] Google Sheet race fetch failed, falling back to MongoDB:', err);
        fallbackUsed = true;
      }
    }

    const ideas = await Idea.find({})
      .select('ideaCode submissionDate department fullName status laborType -_id')
      .lean();
    const payload = {
      ...buildRaceDataPayload(ideas, new Date(), config),
      source: 'mongodb' as const,
      ...(fallbackUsed ? { fallbackUsed: true } : {}),
    };
    res.setHeader('Cache-Control', 'no-store');
    return res.json(payload);
  } catch (error) {
    console.error('[IDEA] Error building race data:', error);
    return res.status(500).json({ message: 'Không thể tải dữ liệu đường đua Kaizen' });
  }
};

export const updatePaymentStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { isPaid } = req.body;

    if (typeof isPaid !== 'boolean') {
      return res.status(400).json({ message: 'Trường isPaid phải là kiểu boolean (true/false)' });
    }

    const existing = await Idea.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy ý tưởng' });
    }

    const version = existing.__v ?? 0;
    if (req.body?.__v !== undefined && req.body.__v !== version) {
      return res.status(409).json({
        message: EDIT_CONFLICT,
        latest: transformIdeaWithImageUrls(existing, configuredAssetBaseUrl()),
      });
    }

    const actor = buildActorFromRequest(req, { username: 'admin', role: 'system' });
    const hasChanged = Boolean(existing.isPaid) !== isPaid;
    if (!hasChanged) {
      return res.json(transformIdeaWithImageUrls(existing, configuredAssetBaseUrl()));
    }

    const updatePayload: Record<string, any> = {
      isPaid,
      updatedAt: new Date(),
      updatedBy: actor.username,
    };

    const updatedIdea = await Idea.findOneAndUpdate(
      { _id: id, ...versionFilter(version) },
      { $set: updatePayload, $inc: { __v: 1 } },
      { new: true }
    );

    if (!updatedIdea) {
      const latestDoc = await Idea.findById(id);
      return res.status(409).json(
        latestDoc
          ? { message: EDIT_CONFLICT, latest: transformIdeaWithImageUrls(latestDoc, configuredAssetBaseUrl()) }
          : { message: EDIT_CONFLICT, latest: null, deleted: true }
      );
    }

    await recordIdeaHistory({
      ideaId: updatedIdea._id,
      ideaCode: updatedIdea.ideaCode,
      action: 'payment_update',
      source: 'payment_toggle',
      actor,
      changes: [
        {
          field: 'isPaid',
          label: 'Đã thanh toán',
          oldValue: Boolean(existing.isPaid),
          newValue: isPaid,
        },
      ],
    });
    await enqueueIdeaPushToSheet(updatedIdea);

    res.json(transformIdeaWithImageUrls(updatedIdea, configuredAssetBaseUrl()));
  } catch (error: any) {
    if (error?.name === 'ValidationError' || error?.name === 'CastError') return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
    console.error('[IDEA] Error updating payment status:', error);
    res.status(500).json({ message: 'Không thể cập nhật trạng thái thanh toán' });
  }
};

export const updateIdea = async (req: AuthRequest, res: Response) => {
  const createdFiles: string[] = [];
  let persisted = false;
  try {
    const existing = await Idea.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy ý tưởng' });
    }

    // Helper xóa file ảnh trên server
    const uploadDir = resolveUploadDir();
    const deleteFileIfLocal = async (imagePath?: string) => {
      if (!imagePath || !imagePath.startsWith('/uploads/')) return;
      const fileName = path.basename(imagePath);
      const fullPath = path.join(uploadDir, fileName);
      try {
        await fs.unlink(fullPath);
      } catch (err: any) {
        if (err.code !== 'ENOENT') {
          console.error('[IDEA] Failed to delete old image file:', fullPath, err);
        }
      }
    };

    // Chỉ nhận các trường nằm trong whitelist (chống mass assignment)
    const version = existing.__v ?? 0;
    if (req.body?.__v !== undefined && req.body.__v !== version) {
      return res.status(409).json({
        message: EDIT_CONFLICT,
        latest: transformIdeaWithImageUrls(existing, configuredAssetBaseUrl()),
      });
    }
    const updateData: any = pickUpdatableFields(req.body || {});
    if (!Object.keys(updateData).length) return res.json(transformIdeaWithImageUrls(existing, configuredAssetBaseUrl()));
    const unsetFields: Record<string, 1> = {};
    if (Object.prototype.hasOwnProperty.call(updateData, 'rewardCalculationMethod')) {
      const rawMethod = updateData.rewardCalculationMethod;
      if (rawMethod === null || rawMethod === undefined || (typeof rawMethod === 'string' && rawMethod.trim() === '')) {
        delete updateData.rewardCalculationMethod;
        if (existing.rewardCalculationMethod !== undefined) {
          unsetFields.rewardCalculationMethod = 1;
        }
      } else if (typeof rawMethod === 'string') {
        updateData.rewardCalculationMethod = rawMethod.trim();
      }
    }
    const validation = validateIdeaFields(updateData);
    if (validation) return res.status(400).json({ message: validation });
    if (Object.prototype.hasOwnProperty.call(updateData, 'laborType')) {
      updateData.laborType = normalizeLaborType(updateData.laborType);
    }
    if (Object.prototype.hasOwnProperty.call(updateData, 'signedDate')) {
      updateData.signedDate = updateData.signedDate ? new Date(updateData.signedDate) : null;
    }
    if (Object.prototype.hasOwnProperty.call(updateData, 'fbPosted')) {
      updateData.fbPosted = Boolean(updateData.fbPosted);
    }
    const clearedFbDateExplicitly =
      Object.prototype.hasOwnProperty.call(updateData, 'fbPostedDate') && !updateData.fbPostedDate;
    if (Object.prototype.hasOwnProperty.call(updateData, 'fbPostedDate')) {
      updateData.fbPostedDate = updateData.fbPostedDate ? new Date(updateData.fbPostedDate) : null;
    }
    const fbFlippedToTrue = updateData.fbPosted === true && !Boolean(existing.fbPosted);
    if (fbFlippedToTrue && !updateData.fbPostedDate && !existing.fbPostedDate && !clearedFbDateExplicitly) {
      updateData.fbPostedDate = new Date();
    }
    if (Object.prototype.hasOwnProperty.call(updateData, 'fbPostUrl')) {
      const cleanUrl = normalizeOptionalUrl(updateData.fbPostUrl);
      if (cleanUrl === null) {
        return res.status(400).json({ message: 'Link bài Facebook không hợp lệ (chỉ chấp nhận http/https)' });
      }
      updateData.fbPostUrl = cleanUrl;
    }

    // Convert rewardApprovalDate to Date if it's a string
    if (updateData.rewardApprovalDate) {
      updateData.rewardApprovalDate = new Date(updateData.rewardApprovalDate);
    } else if (updateData.rewardApprovalDate === null || updateData.rewardApprovalDate === '') {
      updateData.rewardApprovalDate = null;
    }

    // Convert expectedCompletionDate to Date if it's a string
    if (updateData.expectedCompletionDate) {
      updateData.expectedCompletionDate = new Date(updateData.expectedCompletionDate);
    } else if (updateData.expectedCompletionDate === null || updateData.expectedCompletionDate === '') {
      updateData.expectedCompletionDate = null;
    }

    // Validate before changing any files; a rejected edit must preserve old media.
    const validationDoc: Record<string, any> = { ...existing.toObject<IIdea>(), ...updateData };
    for (const unsetKey of Object.keys(unsetFields)) {
      delete validationDoc[unsetKey];
    }
    await new Idea(validationDoc).validate();
    for (const field of ['beforeImage', 'afterImage']) {
      if (isBase64DataUrl(updateData[field]) && !parseDataUrl(updateData[field])) {
        return res.status(400).json({ message: 'Ảnh không hợp lệ' });
      }
    }
    const filesToDelete = new Set<string>();

    // Xử lý beforeImage & beforeImagePath
    // undefined → field not sent, ảnh không thay đổi → giữ nguyên
    // null / '' → user xóa ảnh → xóa file và unset
    // base64 → upload mới → lưu file, cập nhật path
    // URL string → ảnh cũ gửi lại → bỏ qua, giữ nguyên
    if (updateData.beforeImage === undefined) {
      // Không gửi field → giữ nguyên, không làm gì
      delete updateData.beforeImage;
    } else if (updateData.beforeImage === null || updateData.beforeImage === '') {
      delete updateData.beforeImage;
      if (existing.beforeImagePath || existing.beforeImage) {
        if (existing.beforeImagePath) {
          filesToDelete.add(existing.beforeImagePath);
        }
        delete updateData.beforeImagePath;
        unsetFields.beforeImage = 1;
        unsetFields.beforeImagePath = 1;
      }
    } else if (isBase64DataUrl(updateData.beforeImage)) {
      try {
        const newPath = await saveBase64ToFile(
          updateData.beforeImage,
          existing.ideaCode,
          'before'
        );
        if (existing.beforeImagePath && existing.beforeImagePath !== newPath) {
          filesToDelete.add(existing.beforeImagePath);
        }
        createdFiles.push(newPath);
        updateData.beforeImagePath = newPath;
        delete updateData.beforeImage;
        unsetFields.beforeImage = 1;
      } catch (e) {
        throw e;
      }
    } else {
      // URL string or unexpected value → giữ nguyên ảnh hiện tại
      delete updateData.beforeImage;
    }

    // Xử lý afterImage & afterImagePath
    if (updateData.afterImage === undefined) {
      delete updateData.afterImage;
    } else if (updateData.afterImage === null || updateData.afterImage === '') {
      delete updateData.afterImage;
      if (existing.afterImagePath || existing.afterImage) {
        if (existing.afterImagePath) {
          filesToDelete.add(existing.afterImagePath);
        }
        delete updateData.afterImagePath;
        unsetFields.afterImage = 1;
        unsetFields.afterImagePath = 1;
      }
    } else if (isBase64DataUrl(updateData.afterImage)) {
      try {
        const newPath = await saveBase64ToFile(
          updateData.afterImage,
          existing.ideaCode,
          'after'
        );
        if (existing.afterImagePath && existing.afterImagePath !== newPath) {
          filesToDelete.add(existing.afterImagePath);
        }
        createdFiles.push(newPath);
        updateData.afterImagePath = newPath;
        delete updateData.afterImage;
        unsetFields.afterImage = 1;
      } catch (e) {
        throw e;
      }
    } else {
      // URL string or unexpected value → giữ nguyên ảnh hiện tại
      delete updateData.afterImage;
    }

    const previewAfter: Record<string, any> = { ...existing.toObject(), ...updateData };
    for (const unsetKey of Object.keys(unsetFields)) {
      delete previewAfter[unsetKey];
    }
    const changes = diffIdeaChanges(existing, previewAfter);
    if (changes.length === 0) {
      await discardUploads(createdFiles);
      return res.json(transformIdeaWithImageUrls(existing, configuredAssetBaseUrl()));
    }

    const actor = buildActorFromRequest(req, { username: 'admin', role: 'system' });
    const mongoUpdate: any = {
      $set: {
        ...updateData,
        updatedAt: new Date(),
        updatedBy: actor.username,
      },
      $inc: { __v: 1 },
    };
    if (Object.keys(unsetFields).length > 0) {
      mongoUpdate.$unset = unsetFields;
    }

    const idea = await Idea.findOneAndUpdate(
      { _id: req.params.id, ...versionFilter(version) },
      mongoUpdate,
      { new: true, runValidators: true }
    );
    if (!idea) {
      await discardUploads(createdFiles);
      const latestDoc = await Idea.findById(req.params.id);
      return res.status(409).json(
        latestDoc
          ? { message: EDIT_CONFLICT, latest: transformIdeaWithImageUrls(latestDoc, configuredAssetBaseUrl()) }
          : { message: EDIT_CONFLICT, latest: null, deleted: true }
      );
    }

    persisted = true;
    await Promise.all([...filesToDelete].map(deleteFileIfLocal));

    await recordIdeaHistory({
      ideaId: idea._id,
      ideaCode: idea.ideaCode,
      action: 'update',
      source: 'admin_edit',
      actor,
      changes,
    });
    await enqueueIdeaPushToSheet(idea);

    // Transform response với image URLs
    const assetBaseUrl = configuredAssetBaseUrl();
    const transformed = transformIdeaWithImageUrls(idea, assetBaseUrl);

    res.json(transformed);
  } catch (error: any) {
    if (!persisted) {
      await discardUploads(createdFiles);
    }
    if (error?.name === 'ValidationError' || error?.name === 'CastError') {
      return res.status(400).json({ message: 'Dữ liệu cập nhật không hợp lệ. Vui lòng kiểm tra kiểu dữ liệu, ngày và trạng thái.' });
    }
    console.error('Error updating idea:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

export const deleteIdea = async (req: AuthRequest, res: Response) => {
  try {
    const idea = await Idea.findById(req.params.id);
    if (!idea) {
      return res.status(404).json({ message: 'Không tìm thấy ý tưởng' });
    }

    if (req.body?.__v !== undefined && req.body.__v !== (idea.__v ?? 0)) {
      return res.status(409).json({ message: EDIT_CONFLICT });
    }
    // Xóa file ảnh đính kèm trên ổ đĩa nếu có
    const uploadDir = resolveUploadDir();
    const deleteFileIfLocal = async (imagePath?: string) => {
      if (!imagePath || !imagePath.startsWith('/uploads/')) return;
      const fileName = path.basename(imagePath);
      const fullPath = path.join(uploadDir, fileName);
      try {
        await fs.unlink(fullPath);
      } catch (err: any) {
        if (err.code !== 'ENOENT') {
          console.error('[IDEA] Failed to delete image file:', fullPath, err);
        }
      }
    };

    const snapshot = sanitizeIdeaSnapshot(idea);
    const removed = await Idea.findOneAndDelete({ _id: idea._id, ...versionFilter(idea.__v ?? 0) });
    if (!removed) return res.status(409).json({ message: EDIT_CONFLICT });
    await Promise.all([
      deleteFileIfLocal(idea.beforeImagePath),
      deleteFileIfLocal(idea.afterImagePath),
    ]);
    await enqueueIdeaDeletionOnSheet(idea.ideaCode);

    await recordIdeaHistory({
      ideaId: idea._id,
      ideaCode: idea.ideaCode,
      action: 'delete',
      source: 'admin_delete',
      actor: buildActorFromRequest(req, { username: 'admin', role: 'system' }),
      summary: `Xóa ý tưởng ${idea.ideaCode}`,
      metadata: { snapshot },
    });

    res.json({ message: 'Đã xóa ý tưởng thành công' });
  } catch (error: any) {
    if (error?.name === 'ValidationError' || error?.name === 'CastError') return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
    console.error('[IDEA] Error deleting idea:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

export const getIdeaHistory = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'ID ý tưởng không hợp lệ' });
    }

    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '20'), 10) || 20));
    const filter = { ideaId: new mongoose.Types.ObjectId(id) };

    const [items, total] = await Promise.all([
      IdeaHistory.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      IdeaHistory.countDocuments(filter),
    ]);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    });
  } catch (error: any) {
    console.error('[IDEA] Error fetching idea history:', error);
    return res.status(500).json({ message: 'Không thể tải lịch sử chỉnh sửa' });
  }
};

export const getRecentIdeaHistory = async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '20'), 10) || 20));
    const filter: Record<string, any> = {};

    if (typeof req.query.action === 'string' && req.query.action.trim()) {
      filter.action = req.query.action.trim();
    }
    if (typeof req.query.ideaCode === 'string' && req.query.ideaCode.trim()) {
      filter.ideaCode = { $regex: escapeRegExp(req.query.ideaCode.trim().slice(0, 80)), $options: 'i' };
    }

    const [items, total] = await Promise.all([
      IdeaHistory.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      IdeaHistory.countDocuments(filter),
    ]);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    });
  } catch (error: any) {
    console.error('[IDEA] Error fetching recent idea history:', error);
    return res.status(500).json({ message: 'Không thể tải lịch sử hoạt động' });
  }
};
