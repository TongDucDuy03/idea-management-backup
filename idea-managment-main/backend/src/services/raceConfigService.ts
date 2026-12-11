import Idea, { IdeaStatus } from '../models/Idea';
import RaceConfig, {
  RaceAuthorAliasItem,
  RaceDataSourceMode,
  RacePrizeTierItem,
  RaceScaleTierItem,
  RaceUnitCategory,
  RaceUnitConfigItem,
} from '../models/RaceConfig';

export interface RaceConfigDTO {
  dataSource: RaceDataSourceMode;
  regulationName: string;
  cutoffDay: number;
  refreshIntervalSeconds: number;
  excludedKpiStatuses: string[];
  prizes: {
    month: RacePrizeTierItem;
    quarter: RacePrizeTierItem;
    year: RacePrizeTierItem;
  };
  scaleTiers: RaceScaleTierItem[];
  units: RaceUnitConfigItem[];
  authorAliases: RaceAuthorAliasItem[];
  gsheetCsvUrl: string;
  gsheetCacheTtlSeconds: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface RaceConfigDiagnostics {
  totalMongoIdeas: number;
  unmappedDepartments: Array<{ name: string; count: number }>;
  envGsheetConfigured: boolean;
}

export const DEFAULT_SCALE_TIERS: RaceScaleTierItem[] = [
  { maxHc: 1, factor: 0.3 },
  { maxHc: 3, factor: 0.4 },
  { maxHc: 5, factor: 0.5 },
  { maxHc: 10, factor: 0.6 },
  { maxHc: 20, factor: 0.7 },
  { maxHc: 30, factor: 0.8 },
  { maxHc: 40, factor: 0.9 },
  { maxHc: null, factor: 1.0 },
];

export const DEFAULT_UNITS_CONFIG: RaceUnitConfigItem[] = [
  {
    name: 'Nhà máy DISA',
    hc: 53,
    target: 53,
    cat: 'Trực tiếp',
    aliases: ['PX Đúc 2', 'Phân xưởng Đúc 2', 'PX Nhiệt luyện 2', 'Phân xưởng Nhiệt luyện 2'],
    active: true,
  },
  {
    name: 'PX Hoàn thiện',
    hc: 48,
    target: 48,
    cat: 'Trực tiếp',
    aliases: ['Phân xưởng Hoàn thiện'],
    active: true,
  },
  {
    name: 'PX Mẫu Xốp',
    hc: 28,
    target: 28,
    cat: 'Trực tiếp',
    aliases: ['PX Mẫu', 'Phân xưởng Mẫu xốp', 'Phân xưởng Mẫu'],
    active: true,
  },
  {
    name: 'PX Khuôn',
    hc: 28,
    target: 28,
    cat: 'Trực tiếp',
    aliases: ['Phân xưởng Khuôn'],
    active: true,
  },
  {
    name: 'PX Đúc 1',
    hc: 26,
    target: 26,
    cat: 'Trực tiếp',
    aliases: ['Phân xưởng Đúc 1'],
    active: true,
  },
  {
    name: 'PX Nhiệt luyện',
    hc: 20,
    target: 20,
    cat: 'Trực tiếp',
    aliases: ['PX Nhiệt luyện 1', 'Phân xưởng Nhiệt luyện 1', 'Phân xưởng Nhiệt luyện'],
    active: true,
  },
  {
    name: 'PX Cơ điện',
    hc: 18,
    target: 18,
    cat: 'Trực tiếp',
    aliases: ['Phân xưởng Cơ điện'],
    active: true,
  },
  {
    name: 'PX GCCK',
    hc: 13,
    target: 13,
    cat: 'Trực tiếp',
    aliases: ['Phân xưởng Gia công cơ khí', 'Phân xưởng GCCK'],
    active: true,
  },
  {
    name: 'Phòng Thiết bị',
    hc: 25,
    target: 25,
    cat: 'Gián tiếp',
    aliases: [],
    active: true,
  },
  {
    name: 'Phòng Kiểm soát chất lượng',
    hc: 16,
    target: 16,
    cat: 'Gián tiếp',
    aliases: [],
    active: true,
  },
  {
    name: 'Phòng Nghiên cứu & Công nghệ',
    hc: 14,
    target: 14,
    cat: 'Gián tiếp',
    aliases: ['Phòng Kỹ thuật công nghệ', 'Phòng Nghiên cứu thí nghiệm'],
    active: true,
  },
  {
    name: 'Phòng Vật tư',
    hc: 13,
    target: 13,
    cat: 'Gián tiếp',
    aliases: ['Tổ Liệu', 'Tổ liệu', 'Bản sao của Tổ Liệu'],
    active: true,
  },
  {
    name: 'Phòng Hành chính nhân sự',
    hc: 7,
    target: 7,
    cat: 'Gián tiếp',
    aliases: ['Phòng Hành chính Nhân sự'],
    active: true,
  },
  {
    name: 'Phòng Cải tiến',
    hc: 7,
    target: 7,
    cat: 'Gián tiếp',
    aliases: [],
    active: true,
  },
  {
    name: 'Phòng Kế hoạch',
    hc: 6,
    target: 6,
    cat: 'Gián tiếp',
    aliases: [],
    active: true,
  },
  {
    name: 'Phòng Kinh tế kế toán',
    hc: 5,
    target: 5,
    cat: 'Gián tiếp',
    aliases: ['Phòng Kinh tế Kế toán'],
    active: true,
  },
  {
    name: 'Phòng Kinh doanh quốc tế',
    hc: 3,
    target: 3,
    cat: 'Gián tiếp',
    aliases: [],
    active: true,
  },
  {
    name: 'Thư ký ISO',
    hc: 1,
    target: 1,
    cat: 'Gián tiếp',
    aliases: ['Ban ISO'],
    active: true,
  },
];

export const DEFAULT_RACE_CONFIG: RaceConfigDTO = {
  dataSource: 'auto',
  regulationName: 'CT.QĐ.01 (hiệu lực 05/11/2026)',
  cutoffDay: 6,
  refreshIntervalSeconds: 60,
  excludedKpiStatuses: [IdeaStatus.KHONG_PHU_HOP],
  prizes: {
    month: { unit: 1000000, ind: 500000, indMin: 200000 },
    quarter: { unit: 2000000, ind: 1000000, indMin: 400000 },
    year: { unit: 4000000, ind: 2000000, indMin: 800000 },
  },
  scaleTiers: DEFAULT_SCALE_TIERS.map((t) => ({ ...t })),
  units: DEFAULT_UNITS_CONFIG.map((u) => ({ ...u, aliases: [...u.aliases] })),
  authorAliases: [{ from: 'Tuấn Tú', to: 'Nguyễn Tuấn Tú' }],
  gsheetCsvUrl: '',
  gsheetCacheTtlSeconds: 120,
};

function cloneDefaultConfig(): RaceConfigDTO {
  return {
    dataSource: DEFAULT_RACE_CONFIG.dataSource,
    regulationName: DEFAULT_RACE_CONFIG.regulationName,
    cutoffDay: DEFAULT_RACE_CONFIG.cutoffDay,
    refreshIntervalSeconds: DEFAULT_RACE_CONFIG.refreshIntervalSeconds,
    excludedKpiStatuses: [...DEFAULT_RACE_CONFIG.excludedKpiStatuses],
    prizes: {
      month: { ...DEFAULT_RACE_CONFIG.prizes.month },
      quarter: { ...DEFAULT_RACE_CONFIG.prizes.quarter },
      year: { ...DEFAULT_RACE_CONFIG.prizes.year },
    },
    scaleTiers: DEFAULT_RACE_CONFIG.scaleTiers.map((t) => ({ ...t })),
    units: DEFAULT_RACE_CONFIG.units.map((u) => ({ ...u, aliases: [...u.aliases] })),
    authorAliases: DEFAULT_RACE_CONFIG.authorAliases.map((a) => ({ ...a })),
    gsheetCsvUrl: DEFAULT_RACE_CONFIG.gsheetCsvUrl,
    gsheetCacheTtlSeconds: DEFAULT_RACE_CONFIG.gsheetCacheTtlSeconds,
  };
}

export function normalizeWhitespace(value: unknown): string {
  return String(value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

export function computeScaleFactor(hc: number, tiers?: RaceScaleTierItem[]): number {
  const list = tiers && tiers.length > 0 ? tiers : DEFAULT_SCALE_TIERS;
  const bounded = list
    .filter((t) => t.maxHc !== null && Number.isFinite(Number(t.maxHc)))
    .sort((a, b) => Number(a.maxHc) - Number(b.maxHc));
  for (const tier of bounded) {
    if (hc <= Number(tier.maxHc)) {
      return Number(tier.factor);
    }
  }
  const fallback = list.find((t) => t.maxHc === null) || list[list.length - 1];
  return fallback ? Number(fallback.factor) : 1.0;
}

function docToDTO(doc: any): RaceConfigDTO {
  const fallback = cloneDefaultConfig();
  if (!doc) return fallback;

  const units = Array.isArray(doc.units) && doc.units.length > 0
    ? doc.units.map((u: any) => ({
        name: normalizeWhitespace(u.name),
        hc: Number(u.hc) || 1,
        target: Number(u.target ?? u.hc ?? 1),
        cat: (u.cat === 'Gián tiếp' ? 'Gián tiếp' : 'Trực tiếp') as RaceUnitCategory,
        aliases: Array.isArray(u.aliases)
          ? Array.from(new Set<string>(u.aliases.map((a: any) => normalizeWhitespace(a)).filter(Boolean)))
          : [],
        active: u.active !== false,
      }))
    : fallback.units;

  const scaleTiers = Array.isArray(doc.scaleTiers) && doc.scaleTiers.length > 0
    ? doc.scaleTiers.map((t: any) => ({
        maxHc: t.maxHc === null || t.maxHc === undefined || t.maxHc === '' ? null : Number(t.maxHc),
        factor: Number(t.factor),
      }))
    : fallback.scaleTiers;

  const authorAliases = Array.isArray(doc.authorAliases)
    ? doc.authorAliases
        .map((a: any) => ({
          from: normalizeWhitespace(a?.from),
          to: normalizeWhitespace(a?.to),
        }))
        .filter((a: RaceAuthorAliasItem) => a.from && a.to)
    : fallback.authorAliases;

  return {
    dataSource:
      doc.dataSource === 'mongodb' || doc.dataSource === 'gsheet' || doc.dataSource === 'auto'
        ? doc.dataSource
        : fallback.dataSource,
    regulationName: normalizeWhitespace(doc.regulationName) || fallback.regulationName,
    cutoffDay:
      Number.isInteger(Number(doc.cutoffDay)) && Number(doc.cutoffDay) >= 1 && Number(doc.cutoffDay) <= 28
        ? Number(doc.cutoffDay)
        : fallback.cutoffDay,
    refreshIntervalSeconds:
      Number.isInteger(Number(doc.refreshIntervalSeconds)) &&
      Number(doc.refreshIntervalSeconds) >= 15 &&
      Number(doc.refreshIntervalSeconds) <= 3600
        ? Number(doc.refreshIntervalSeconds)
        : fallback.refreshIntervalSeconds,
    excludedKpiStatuses: Array.isArray(doc.excludedKpiStatuses)
      ? doc.excludedKpiStatuses.filter((s: unknown) =>
          typeof s === 'string' && Object.values(IdeaStatus).includes(s as IdeaStatus)
        )
      : fallback.excludedKpiStatuses,
    prizes: {
      month: {
        unit: Number(doc.prizes?.month?.unit ?? fallback.prizes.month.unit),
        ind: Number(doc.prizes?.month?.ind ?? fallback.prizes.month.ind),
        indMin: Number(doc.prizes?.month?.indMin ?? fallback.prizes.month.indMin),
      },
      quarter: {
        unit: Number(doc.prizes?.quarter?.unit ?? fallback.prizes.quarter.unit),
        ind: Number(doc.prizes?.quarter?.ind ?? fallback.prizes.quarter.ind),
        indMin: Number(doc.prizes?.quarter?.indMin ?? fallback.prizes.quarter.indMin),
      },
      year: {
        unit: Number(doc.prizes?.year?.unit ?? fallback.prizes.year.unit),
        ind: Number(doc.prizes?.year?.ind ?? fallback.prizes.year.ind),
        indMin: Number(doc.prizes?.year?.indMin ?? fallback.prizes.year.indMin),
      },
    },
    scaleTiers,
    units,
    authorAliases,
    gsheetCsvUrl: typeof doc.gsheetCsvUrl === 'string' ? doc.gsheetCsvUrl.trim() : fallback.gsheetCsvUrl,
    gsheetCacheTtlSeconds:
      Number.isInteger(Number(doc.gsheetCacheTtlSeconds)) &&
      Number(doc.gsheetCacheTtlSeconds) >= 10 &&
      Number(doc.gsheetCacheTtlSeconds) <= 3600
        ? Number(doc.gsheetCacheTtlSeconds)
        : fallback.gsheetCacheTtlSeconds,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    updatedBy: typeof doc.updatedBy === 'string' ? doc.updatedBy : undefined,
  };
}

export async function getRaceConfig(): Promise<RaceConfigDTO> {
  const existing = await RaceConfig.findOne({ key: 'default' }).lean();
  if (!existing) {
    return cloneDefaultConfig();
  }
  return docToDTO(existing);
}

export function validateAndNormalizeRaceConfig(
  input: unknown
): { value?: RaceConfigDTO; error?: string } {
  if (!input || typeof input !== 'object') {
    return { error: 'Dữ liệu cấu hình không hợp lệ' };
  }
  const raw = input as Record<string, any>;

  const dataSource = raw.dataSource ?? 'auto';
  if (!['auto', 'mongodb', 'gsheet'].includes(dataSource)) {
    return { error: 'Nguồn dữ liệu phải là auto, mongodb hoặc gsheet' };
  }

  const regulationName = normalizeWhitespace(raw.regulationName);
  if (!regulationName || regulationName.length > 120) {
    return { error: 'Tên quy định phải từ 1 đến 120 ký tự' };
  }

  const cutoffDay = Number(raw.cutoffDay);
  if (!Number.isInteger(cutoffDay) || cutoffDay < 1 || cutoffDay > 28) {
    return { error: 'Ngày chốt hàng tháng phải là số nguyên từ 1 đến 28' };
  }

  const refreshIntervalSeconds = Number(raw.refreshIntervalSeconds);
  if (
    !Number.isInteger(refreshIntervalSeconds) ||
    refreshIntervalSeconds < 15 ||
    refreshIntervalSeconds > 3600
  ) {
    return { error: 'Chu kỳ làm mới phải từ 15 đến 3600 giây' };
  }

  const gsheetCacheTtlSeconds = Number(raw.gsheetCacheTtlSeconds ?? 120);
  if (
    !Number.isInteger(gsheetCacheTtlSeconds) ||
    gsheetCacheTtlSeconds < 10 ||
    gsheetCacheTtlSeconds > 3600
  ) {
    return { error: 'Thời gian cache Google Sheet phải từ 10 đến 3600 giây' };
  }

  const gsheetCsvUrl = String(raw.gsheetCsvUrl ?? '').trim();
  if (gsheetCsvUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(gsheetCsvUrl);
    } catch {
      return { error: 'Link Google Sheet CSV không đúng định dạng URL' };
    }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'docs.google.com') {
      return { error: 'Chỉ chấp nhận link HTTPS thuộc domain docs.google.com' };
    }
  }

  const validStatuses = new Set<string>(Object.values(IdeaStatus));
  if (!Array.isArray(raw.excludedKpiStatuses)) {
    return { error: 'Danh sách trạng thái loại khỏi KPI phải là mảng' };
  }
  const excludedSet = new Set<string>();
  for (const s of raw.excludedKpiStatuses) {
    if (typeof s !== 'string' || !validStatuses.has(s)) {
      return { error: `Trạng thái không hợp lệ trong danh sách loại KPI: ${String(s)}` };
    }
    excludedSet.add(s);
  }

  const parsePrizeTier = (tier: any, label: string): RacePrizeTierItem | string => {
    if (!tier || typeof tier !== 'object') return `Cấu hình giải thưởng ${label} không hợp lệ`;
    const unit = Number(tier.unit);
    const ind = Number(tier.ind);
    const indMin = Number(tier.indMin);
    if (!Number.isFinite(unit) || unit < 0 || !Number.isFinite(ind) || ind < 0 || !Number.isFinite(indMin) || indMin < 0) {
      return `Giá trị tiền thưởng ${label} phải là số không âm`;
    }
    return { unit: Math.round(unit), ind: Math.round(ind), indMin: Math.round(indMin) };
  };

  const monthPrize = parsePrizeTier(raw.prizes?.month, 'Tháng');
  if (typeof monthPrize === 'string') return { error: monthPrize };
  const quarterPrize = parsePrizeTier(raw.prizes?.quarter, 'Quý');
  if (typeof quarterPrize === 'string') return { error: quarterPrize };
  const yearPrize = parsePrizeTier(raw.prizes?.year, 'Năm');
  if (typeof yearPrize === 'string') return { error: yearPrize };

  if (!Array.isArray(raw.scaleTiers) || raw.scaleTiers.length === 0) {
    return { error: 'Phải có ít nhất 1 bậc hệ số quy mô' };
  }
  const boundedTiers: RaceScaleTierItem[] = [];
  let fallbackTier: RaceScaleTierItem | null = null;
  const seenMaxHc = new Set<number>();

  for (const t of raw.scaleTiers) {
    if (!t || typeof t !== 'object') return { error: 'Bậc hệ số quy mô không hợp lệ' };
    const factor = Number(t.factor);
    if (!Number.isFinite(factor) || factor <= 0 || factor > 10) {
      return { error: 'Hệ số quy mô phải lớn hơn 0 và không quá 10' };
    }
    if (t.maxHc === null || t.maxHc === undefined || t.maxHc === '') {
      if (fallbackTier) {
        return { error: 'Chỉ được có duy nhất 1 bậc cuối không giới hạn quân số (null)' };
      }
      fallbackTier = { maxHc: null, factor: Math.round(factor * 1000) / 1000 };
    } else {
      const maxHc = Number(t.maxHc);
      if (!Number.isInteger(maxHc) || maxHc < 1) {
        return { error: 'Ngưỡng quân số của bậc hệ số phải là số nguyên dương' };
      }
      if (seenMaxHc.has(maxHc)) {
        return { error: `Ngưỡng quân số ${maxHc} bị trùng trong bảng hệ số` };
      }
      seenMaxHc.add(maxHc);
      boundedTiers.push({ maxHc, factor: Math.round(factor * 1000) / 1000 });
    }
  }
  boundedTiers.sort((a, b) => Number(a.maxHc) - Number(b.maxHc));
  if (!fallbackTier) {
    fallbackTier = {
      maxHc: null,
      factor: boundedTiers.length > 0 ? boundedTiers[boundedTiers.length - 1].factor : 1.0,
    };
  }
  const normalizedScaleTiers = [...boundedTiers, fallbackTier];

  if (!Array.isArray(raw.units) || raw.units.length === 0) {
    return { error: 'Danh sách đơn vị đường đua phải có ít nhất 1 đơn vị' };
  }
  const seenUnitNames = new Set<string>();
  const normalizedUnits: RaceUnitConfigItem[] = [];
  for (const u of raw.units) {
    if (!u || typeof u !== 'object') return { error: 'Dữ liệu đơn vị không hợp lệ' };
    const name = normalizeWhitespace(u.name);
    if (!name || name.length > 120) {
      return { error: 'Tên đơn vị không được để trống và tối đa 120 ký tự' };
    }
    const lowerName = name.toLowerCase();
    if (seenUnitNames.has(lowerName)) {
      return { error: `Tên đơn vị "${name}" bị trùng lặp` };
    }
    seenUnitNames.add(lowerName);

    const hc = Number(u.hc);
    if (!Number.isInteger(hc) || hc < 1) {
      return { error: `Quân số của đơn vị "${name}" phải là số nguyên >= 1` };
    }
    const target = Number(u.target ?? hc);
    if (!Number.isFinite(target) || target < 0) {
      return { error: `Chỉ tiêu của đơn vị "${name}" phải là số >= 0` };
    }
    const cat: RaceUnitCategory = u.cat === 'Gián tiếp' ? 'Gián tiếp' : 'Trực tiếp';
    if (u.cat !== 'Trực tiếp' && u.cat !== 'Gián tiếp') {
      return { error: `Khối của đơn vị "${name}" phải là Trực tiếp hoặc Gián tiếp` };
    }

    const rawAliases = Array.isArray(u.aliases)
      ? u.aliases
      : typeof u.aliases === 'string'
        ? u.aliases.split(',')
        : [];
    const aliasesSet = new Set<string>();
    for (const a of rawAliases) {
      const cleaned = normalizeWhitespace(a);
      if (cleaned && cleaned.toLowerCase() !== lowerName) {
        aliasesSet.add(cleaned);
      }
    }

    normalizedUnits.push({
      name,
      hc,
      target: Math.round(target * 100) / 100,
      cat,
      aliases: Array.from(aliasesSet),
      active: u.active !== false,
    });
  }

  if (!normalizedUnits.some((u) => u.active)) {
    return { error: 'Phải có ít nhất 1 đơn vị đang kích hoạt trên đường đua' };
  }

  const normalizedAuthorAliases: RaceAuthorAliasItem[] = [];
  const seenAuthorFrom = new Set<string>();
  if (Array.isArray(raw.authorAliases)) {
    for (const item of raw.authorAliases) {
      if (!item || typeof item !== 'object') continue;
      const from = normalizeWhitespace(item.from);
      const to = normalizeWhitespace(item.to);
      if (!from && !to) continue;
      if (!from || !to) {
        return { error: 'Quy tắc gộp tên tác giả cần nhập đủ cả tên gốc và tên chuẩn' };
      }
      const key = from.toLowerCase();
      if (!seenAuthorFrom.has(key)) {
        seenAuthorFrom.add(key);
        normalizedAuthorAliases.push({ from, to });
      }
    }
  }

  return {
    value: {
      dataSource,
      regulationName,
      cutoffDay,
      refreshIntervalSeconds,
      excludedKpiStatuses: Array.from(excludedSet),
      prizes: {
        month: monthPrize,
        quarter: quarterPrize,
        year: yearPrize,
      },
      scaleTiers: normalizedScaleTiers,
      units: normalizedUnits,
      authorAliases: normalizedAuthorAliases,
      gsheetCsvUrl,
      gsheetCacheTtlSeconds,
    },
  };
}

export async function saveRaceConfig(
  validated: RaceConfigDTO,
  username = 'admin'
): Promise<RaceConfigDTO> {
  const updated = await RaceConfig.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        ...validated,
        key: 'default',
        updatedAt: new Date(),
        updatedBy: username,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  return docToDTO(updated);
}

export async function resetRaceConfig(username = 'admin'): Promise<RaceConfigDTO> {
  const defaults = cloneDefaultConfig();
  return saveRaceConfig(defaults, username);
}

export function buildUnitLookupMap(config: RaceConfigDTO): Map<string, string> {
  const map = new Map<string, string>();
  for (const unit of config.units) {
    if (!unit.active) continue;
    map.set(normalizeWhitespace(unit.name).toLowerCase(), unit.name);
    for (const alias of unit.aliases || []) {
      const cleaned = normalizeWhitespace(alias).toLowerCase();
      if (cleaned && !map.has(cleaned)) {
        map.set(cleaned, unit.name);
      }
    }
  }
  return map;
}

export async function getRaceDiagnostics(
  config: RaceConfigDTO
): Promise<RaceConfigDiagnostics> {
  const deptCounts = await Idea.aggregate([
    { $group: { _id: '$department', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  const unitMap = buildUnitLookupMap(config);
  const unmappedMap = new Map<string, { name: string; count: number }>();
  let totalMongoIdeas = 0;

  for (const row of deptCounts) {
    const count = Number(row.count) || 0;
    totalMongoIdeas += count;
    const rawName = normalizeWhitespace(row._id);
    if (!rawName) continue;
    if (!unitMap.has(rawName.toLowerCase())) {
      const key = rawName.toLowerCase();
      const existing = unmappedMap.get(key);
      if (existing) {
        existing.count += count;
      } else {
        unmappedMap.set(key, { name: rawName, count });
      }
    }
  }

  return {
    totalMongoIdeas,
    unmappedDepartments: Array.from(unmappedMap.values()).sort((a, b) => b.count - a.count),
    envGsheetConfigured: Boolean(
      (process.env.RACE_GSHEET_CSV_URL || process.env.GSHEET_CSV_URL || '').trim()
    ),
  };
}
