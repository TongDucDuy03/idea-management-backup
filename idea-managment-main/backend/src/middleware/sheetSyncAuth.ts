import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { rateLimit } from './rateLimit';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export const sheetSyncAuth = (req: Request, res: Response, next: NextFunction) => {
  const secret = (process.env.GSHEET_SYNC_SECRET || '').trim();
  if (!secret) {
    return res.status(503).json({
      success: false,
      error: 'sync_not_configured',
      message: 'Chưa cấu hình GSHEET_SYNC_SECRET trên máy chủ',
    });
  }

  const presented = String(req.header('X-SYNC-SECRET') || '').trim();
  if (!presented || !safeEqual(presented, secret)) {
    return res.status(401).json({
      success: false,
      error: 'unauthorized',
      message: 'X-SYNC-SECRET không hợp lệ',
    });
  }

  return next();
};

export const sheetSyncRateLimit = rateLimit({
  scope: 'gsheet-sync',
  windowMs: 60 * 1000,
  max: Number(process.env.GSHEET_SYNC_RATE_LIMIT_PER_MINUTE || 120),
});
