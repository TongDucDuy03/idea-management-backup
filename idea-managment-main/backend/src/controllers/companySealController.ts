import fs from 'fs/promises';
import path from 'path';
import { Request, Response } from 'express';

/**
 * Con dấu công ty để đóng lên quyết định khen thưởng.
 * File không nằm trong Git hay thư mục web công khai; phải chép tay lên server.
 */
export async function getCompanySeal(_req: Request, res: Response) {
  const file = process.env.COMPANY_SEAL_PATH || path.resolve(__dirname, '../../assets/company-seal.png');
  res.setHeader('Cache-Control', 'no-store');
  try {
    res.type('png').send(await fs.readFile(file));
  } catch (error) {
    console.error('[SEAL] Không đọc được file con dấu:', error);
    res.status(404).type('json').json({ message: 'Server chưa có file con dấu' });
  }
}
