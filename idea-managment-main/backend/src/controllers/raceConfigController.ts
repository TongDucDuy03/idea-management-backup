import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import {
  getRaceConfig,
  getRaceDiagnostics,
  resetRaceConfig,
  saveRaceConfig,
  validateAndNormalizeRaceConfig,
} from '../services/raceConfigService';
import { clearRaceDataCache } from '../services/raceDataService';

export const getRaceConfigHandler = async (_req: AuthRequest, res: Response) => {
  try {
    const config = await getRaceConfig();
    const diagnostics = await getRaceDiagnostics(config);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ config, diagnostics });
  } catch (error) {
    console.error('[RACE_CONFIG] Error loading race config:', error);
    return res.status(500).json({ message: 'Không thể tải cấu hình Đường đua Kaizen' });
  }
};

export const updateRaceConfigHandler = async (req: AuthRequest, res: Response) => {
  try {
    const { value, error } = validateAndNormalizeRaceConfig(req.body);
    if (!value || error) {
      return res.status(400).json({ message: error || 'Cấu hình không hợp lệ' });
    }

    const username = req.user?.username || 'admin';
    const config = await saveRaceConfig(value, username);
    clearRaceDataCache();
    const diagnostics = await getRaceDiagnostics(config);

    return res.json({
      message: 'Đã lưu cấu hình Đường đua Kaizen thành công',
      config,
      diagnostics,
    });
  } catch (error) {
    console.error('[RACE_CONFIG] Error updating race config:', error);
    return res.status(500).json({ message: 'Không thể lưu cấu hình Đường đua Kaizen' });
  }
};

export const resetRaceConfigHandler = async (req: AuthRequest, res: Response) => {
  try {
    const username = req.user?.username || 'admin';
    const config = await resetRaceConfig(username);
    clearRaceDataCache();
    const diagnostics = await getRaceDiagnostics(config);

    return res.json({
      message: 'Đã khôi phục cấu hình mặc định theo CT.QĐ.01',
      config,
      diagnostics,
    });
  } catch (error) {
    console.error('[RACE_CONFIG] Error resetting race config:', error);
    return res.status(500).json({ message: 'Không thể khôi phục cấu hình mặc định' });
  }
};
