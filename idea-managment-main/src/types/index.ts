// Enum trạng thái chuẩn - Single Source of Truth
export enum IdeaStatus {
  DE_NGHI_MOI = 'DE_NGHI_MOI',
  XEM_XET = 'XEM_XET',
  CHO_PHE_DUYET = 'CHO_PHE_DUYET',
  TRIEN_KHAI = 'TRIEN_KHAI',
  KHONG_PHU_HOP = 'KHONG_PHU_HOP',
  LUU_Y_TUONG = 'LUU_Y_TUONG',
  BAO_CAO_A3 = 'BAO_CAO_A3',
  KHEN_THUONG = 'KHEN_THUONG',
  DONE = 'DONE',
  REJECTED = 'REJECTED'
}

// Enum tình trạng khen thưởng
export enum RewardStatus {
  CHO_KHEN_THUONG_50K = 'CHO_KHEN_THUONG_50K',
  DA_KHEN_THUONG_50K = 'DA_KHEN_THUONG_50K',
  CHO_KHEN_THUONG_20 = 'CHO_KHEN_THUONG_20',
  DA_KHEN_THUONG_20 = 'DA_KHEN_THUONG_20'
}

// Enum phương thức tính tiền thưởng
export enum RewardCalculationMethod {
  PERCENT_20 = 'PERCENT_20', // Tính được 20%
  TOOL_BASED = 'TOOL_BASED' // Tính bằng công cụ
}

// Mapping để hiển thị tiếng Việt cho RewardCalculationMethod
export const RewardCalculationMethodLabels: Record<RewardCalculationMethod, string> = {
  [RewardCalculationMethod.PERCENT_20]: 'Tính được 20%',
  [RewardCalculationMethod.TOOL_BASED]: 'Tính bằng công cụ'
};

// Mapping để hiển thị tiếng Việt cho RewardStatus
export const RewardStatusLabels: Record<RewardStatus, string> = {
  [RewardStatus.CHO_KHEN_THUONG_50K]: 'Chờ khen thưởng 50.000đ',
  [RewardStatus.DA_KHEN_THUONG_50K]: 'Đã khen thưởng 50.000đ',
  [RewardStatus.CHO_KHEN_THUONG_20]: 'Chờ khen thưởng 20%',
  [RewardStatus.DA_KHEN_THUONG_20]: 'Đã khen thưởng 20%'
};

// Mapping để hiển thị tiếng Việt
export const IdeaStatusLabels: Record<IdeaStatus, string> = {
  [IdeaStatus.DE_NGHI_MOI]: 'Đề nghị mới',
  [IdeaStatus.XEM_XET]: 'Xem xét',
  [IdeaStatus.CHO_PHE_DUYET]: 'Chờ phê duyệt',
  [IdeaStatus.TRIEN_KHAI]: 'Triển khai',
  [IdeaStatus.KHONG_PHU_HOP]: 'Không phù hợp',
  [IdeaStatus.LUU_Y_TUONG]: 'Lưu ý tưởng',
  [IdeaStatus.BAO_CAO_A3]: 'Báo cáo A3',
  [IdeaStatus.KHEN_THUONG]: 'Khen thưởng',
  [IdeaStatus.DONE]: 'Hoàn thành',
  [IdeaStatus.REJECTED]: 'Không thành công'
};

export interface Idea {
  __v?: number;
  _id: string;
  fullName: string;
  department: string;
  idea: string;
  solution: string;
  benefit?: string;
  ideaCode: string;
  submissionDate: Date;
  status: IdeaStatus; // Single source of truth - chỉ sử dụng trường này
  implementationDepartment?: string;
  note?: string;
  benefitValue?: number; // Giá trị làm lợi (VND)
  rewardAmount?: number; // Tiền thưởng (VND)
  rewardApprovalDate?: Date; // Ngày duyệt khen thưởng
  rewardStatuses?: RewardStatus[]; // Tình trạng khen thưởng (multi-select)
  rewardCalculationMethod?: RewardCalculationMethod; // Phương thức tính tiền thưởng
  // New fields
  benefitOutcome?: string; // Lợi ích mang lại (mô tả)
  resourcesUsed?: string; // Nguồn lực sử dụng
  calculationDescription?: string; // Mô tả cách tính
  scalingOpportunity?: string; // Cơ hội nhân rộng phát triển
  beforeImage?: string; // Hình ảnh trước (data URL hoặc URL)
  afterImage?: string; // Hình ảnh sau (data URL hoặc URL)
  // 4 trường mới theo yêu cầu
  implementationStatus?: string; // Trạng thái triển khai
  expectedCompletionDate?: Date; // Hạn dự kiến hoàn thành (dự kiến)
  netReserveStatus?: string; // Trạng thái duy trì/mở rộng
  reasonNote?: string; // Ghi chú lý do (Đăng/Huy)
  laborType?: 'Lao động trực tiếp' | 'Lao động gián tiếp' | '';
  signedDate?: Date | string;
  fbPosted?: boolean;
  fbPostedDate?: Date | string;
  fbPostUrl?: string;
  updatedAt?: Date | string;
  updatedBy?: string;
}

export type RaceDataSourceMode = 'auto' | 'mongodb' | 'gsheet';
export type RaceUnitCategory = 'Trực tiếp' | 'Gián tiếp';

export interface RaceUnitConfig {
  name: string;
  hc: number;
  target: number;
  cat: RaceUnitCategory;
  aliases: string[];
  active: boolean;
}

export interface RaceScaleTier {
  maxHc: number | null;
  factor: number;
}

export interface RacePrizeTier {
  unit: number;
  ind: number;
  indMin: number;
}

export interface RaceAuthorAlias {
  from: string;
  to: string;
}

export interface RacePublicConfig {
  regulationName: string;
  cutoffDay: number;
  refreshIntervalSeconds: number;
  excludedKpiStatuses: string[];
  prizesK: {
    month: RacePrizeTier;
    quarter: RacePrizeTier;
    year: RacePrizeTier;
  };
  scaleTiers: RaceScaleTier[];
}

export interface RaceConfigData extends Omit<RacePublicConfig, 'prizesK'> {
  prizes: {
    month: RacePrizeTier;
    quarter: RacePrizeTier;
    year: RacePrizeTier;
  };
  dataSource: RaceDataSourceMode;
  units: RaceUnitConfig[];
  authorAliases: RaceAuthorAlias[];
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

export type IdeaHistoryAction =
  | 'create'
  | 'update'
  | 'payment_update'
  | 'import_update'
  | 'odoo_sync'
  | 'gsheet_sync'
  | 'delete'
  | 'a3_update';

export type IdeaHistorySource =
  | 'public_submit'
  | 'admin_create'
  | 'admin_edit'
  | 'payment_toggle'
  | 'excel_import'
  | 'odoo_sync'
  | 'gsheet_sync'
  | 'admin_delete'
  | 'a3_report';

export interface IdeaHistoryChange {
  field: string;
  label: string;
  oldValue: any;
  newValue: any;
}

export interface IdeaHistoryEntry {
  _id: string;
  ideaId: string;
  ideaCode: string;
  action: IdeaHistoryAction;
  source: IdeaHistorySource;
  actor: {
    userId?: string;
    username: string;
    role?: 'admin' | 'viewer' | 'public' | 'system';
    ip?: string;
  };
  changes: IdeaHistoryChange[];
  summary: string;
  metadata?: {
    fileName?: string;
    importSessionId?: string;
    importMode?: 'patch' | 'overwrite';
    voucherName?: string;
    a3ReportId?: string;
  };
  createdAt: string;
}

export interface IdeaHistoryResponse {
  items: IdeaHistoryEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface IdeaFormData {
  fullName: string;
  department: string;
  idea: string;
  solution: string;
  benefit?: string;
  // New fields
  benefitOutcome?: string;
  resourcesUsed?: string;
  calculationDescription?: string;
  scalingOpportunity?: string;
  beforeImage?: string;
  afterImage?: string;
  // 4 trường mới theo yêu cầu
  implementationStatus?: string;
  expectedCompletionDate?: Date;
  netReserveStatus?: string;
  reasonNote?: string;
}

export interface A3Report {
  _id?: string;
  ideaId: string;
  ideaCode: string;
  fullName: string;
  department: string;
  topicTitle: string;
  submissionDate: Date;
  
  // Thông tin cơ bản
  problemDescription: string; // Mô tả vấn đề
  currentSituation: string; // Thực trạng hiện tại
  rootCause: string; // Nguyên nhân gốc
  targetSituation: string; // Tình hình mục tiêu
  solution: string; // Giải pháp
  implementationPlan: string; // Kế hoạch triển khai
  resources: string; // Nguồn lực
  timeline: string; // Thời gian thực hiện
  responsiblePerson: string; // Người chịu trách nhiệm
  expectedResult: string; // Kết quả mong đợi
  actualResult: string; // Kết quả thực tế
  benefit: string; // Lợi ích
  cost: string; // Chi phí
  risk: string; // Rủi ro
  followUpAction: string; // Hành động theo dõi
  lessonsLearned: string; // Bài học kinh nghiệm
  scalingOpportunity: string; // Cơ hội nhân rộng
  
  // Thông tin bổ sung
  implementationDepartment?: string;
  implementationDate?: Date;
  completionDate?: Date;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  note?: string;
  createdBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

// Import types
export enum ImportRowStatus {
  OK = 'OK',
  WARNING = 'WARNING',
  ERROR = 'ERROR'
}

export interface ImportRow {
  rowIndex: number;
  ideaCode: string;
  payload: Record<string, any>;
  diff?: {
    current: Record<string, any>;
    new: Record<string, any>;
  };
  status: ImportRowStatus;
  messages: string[];
  selected: boolean;
}

export interface ImportSession {
  _id: string;
  fileName: string;
  uploadedBy?: string;
  createdAt: Date;
  mappingConfig?: Record<string, string>;
  summary: {
    total: number;
    ok: number;
    warn: number;
    error: number;
  };
  rows: ImportRow[];
}
