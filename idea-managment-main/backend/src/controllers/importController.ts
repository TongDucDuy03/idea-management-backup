import { parseExcel } from '../services/excelParser';
import { Request, Response } from 'express';
import * as XLSX from 'xlsx';
import ImportSession, { ImportRowStatus, IImportRow } from '../models/ImportSession';
import Idea, { IdeaStatus, RewardStatus, RewardCalculationMethod } from '../models/Idea';
import { AuthRequest } from '../middleware/auth';
import { enqueueIdeasPushToSheet, parseSheetNumber } from '../services/sheetSyncService';
import { escapeSpreadsheetFormula, hasRewardConflict, isValidVnd, unescapeSpreadsheetFormula, versionFilter, vietnamDay } from '../services/ideaIntegrity';
import {
  buildActorFromRequest,
  diffIdeaChanges,
  recordIdeaHistoryBulk,
  RecordIdeaHistoryInput,
} from '../services/ideaHistoryService';

// Mapping cột Excel → field hệ thống
const DEFAULT_COLUMN_MAPPING: Record<string, string> = {
  'Mã ý tưởng': 'ideaCode',
  'Idea Code': 'ideaCode',
  'Họ và tên': 'fullName',
  'Full Name': 'fullName',
  'Đơn vị': 'department',
  'Department': 'department',
  'Ý tưởng': 'idea',
  'Idea': 'idea',
  'Thực trạng': 'solution',
  'Solution': 'solution',
  'Giải pháp': 'benefit',
  'Benefit': 'benefit',
  'Lợi ích mang lại': 'benefitOutcome',
  'Benefit Outcome': 'benefitOutcome',
  'Nguồn lực sử dụng': 'resourcesUsed',
  'Resources Used': 'resourcesUsed',
  'Mô tả cách tính': 'calculationDescription',
  'Calculation Description': 'calculationDescription',
  'Cơ hội nhân rộng phát triển': 'scalingOpportunity',
  'Scaling Opportunity': 'scalingOpportunity',
  'Trạng thái': 'status',
  'Status': 'status',
  'Quyết định phê duyệt': 'status', // Tên cột từ export
  'Tình trạng khen thưởng': 'rewardStatuses',
  'Reward Statuses': 'rewardStatuses',
  'Ghi chú': 'note',
  'Note': 'note',
  'Lý do không duy trì': 'note',
  'Phòng ban triển khai': 'implementationDepartment',
  'Implementation Department': 'implementationDepartment',
  'Giá trị làm lợi (VND)': 'benefitValue',
  'Benefit Value': 'benefitValue',
  'Tiền thưởng (VND)': 'rewardAmount',
  'Reward Amount': 'rewardAmount',
  'Ngày duyệt khen thưởng': 'rewardApprovalDate',
  'Reward Approval Date': 'rewardApprovalDate',
  'Phương thức tính thưởng': 'rewardCalculationMethod',
  'Reward Calculation Method': 'rewardCalculationMethod',
  'Ngày gửi': 'submissionDate',
  'Submission Date': 'submissionDate',
  'Hình trước': 'beforeImage',
  'Before Image': 'beforeImage',
  'Hình sau': 'afterImage',
  'After Image': 'afterImage',
  // 4 trường mới
  'Trạng thái triển khai': 'implementationStatus',
  'Implementation Status': 'implementationStatus',
  'Hạn dự kiến hoàn thành': 'expectedCompletionDate',
  'Expected Completion Date': 'expectedCompletionDate',
  'Trạng thái duy trì/mở rộng': 'netReserveStatus', // Alias
  'Ghi chú lý do (Dừng/Hủy)': 'reasonNote',
  'Reason Note': 'reasonNote',
  'Phân loại lao động': 'laborType',
  'Labor Type': 'laborType',
  'Ngày ký duyệt': 'signedDate',
  'Ngày ký': 'signedDate',
  'Signed Date': 'signedDate',
  'Đã đăng FB': 'fbPosted',
  'Đã đăng Facebook': 'fbPosted',
  'FB Posted': 'fbPosted',
  'Ngày đăng FB': 'fbPostedDate',
  'Ngày đăng Facebook': 'fbPostedDate',
  'FB Posted Date': 'fbPostedDate',
  'Link bài FB': 'fbPostUrl',
  'Link Facebook': 'fbPostUrl',
  'FB Post URL': 'fbPostUrl'
};

// Excel serials use local wall time. Approval is an instant; other fields
// represent Vietnamese calendar dates and are stored at UTC midnight.
function parseExcelDate(value: unknown, approval: boolean, current: Date | null): Date | null {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return null;
    return approval ? value : new Date(`${vietnamDay(value)!}T00:00:00Z`);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 1 || value >= 2958466 || Math.floor(value) === 60) return null;
    const origin = Date.UTC(1899, 11, value < 60 ? 31 : 30);
    const ms = origin + Math.round((approval ? value : Math.floor(value)) * 86400000);
    return new Date(ms - (approval ? 7 * 3600000 : 0));
  }
  const text = String(value).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  const timeFirst = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2}|\d{4}))?$/.exec(text);
  const dateFirst = /^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2}|\d{4}))?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
  if (!iso && !timeFirst && !dateFirst) return null;

  let day: number;
  let month: number;
  let yearToken: string | undefined;
  let hhStr: string | undefined;
  let mmStr: string | undefined;
  let ssStr: string | undefined;
  let msStr: string | undefined;
  let tzStr: string | undefined;
  let isLocal = false;

  if (iso) {
    yearToken = iso[1];
    month = Number(iso[2]);
    day = Number(iso[3]);
    hhStr = iso[4];
    mmStr = iso[5];
    ssStr = iso[6];
    msStr = iso[7];
    tzStr = iso[8];
  } else if (timeFirst) {
    isLocal = true;
    hhStr = timeFirst[1];
    mmStr = timeFirst[2];
    ssStr = timeFirst[3];
    day = Number(timeFirst[4]);
    month = Number(timeFirst[5]);
    yearToken = timeFirst[6];
  } else {
    isLocal = true;
    day = Number(dateFirst![1]);
    month = Number(dateFirst![2]);
    yearToken = dateFirst![3];
    hhStr = dateFirst![4];
    mmStr = dateFirst![5];
    ssStr = dateFirst![6];
  }

  let year: number;
  if (!yearToken) {
    year = Number(vietnamDay(new Date())?.slice(0, 4));
  } else if (yearToken.length === 2) {
    const yy = Number(yearToken);
    year = yy > 50 ? 1900 + yy : 2000 + yy;
  } else {
    year = Number(yearToken);
    if (year < 1000) return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const ymd = date.toISOString().slice(0, 10);
  const hasClock = hhStr !== undefined;
  if (!hasClock && !approval) return date;
  if (!hasClock && current && vietnamDay(current) === ymd) return current;

  const hh = hasClock ? Number(hhStr) : 0;
  const mm = hasClock ? Number(mmStr) : 0;
  const ss = ssStr !== undefined ? Number(ssStr) : 0;
  if (hh > 23 || mm > 59 || ss > 59) return null;

  let tz = tzStr || '+07:00';
  if (tz !== 'Z') {
    const sign = tz[0];
    const digits = tz.slice(1).replace(':', '');
    const oh = Number(digits.slice(0, 2));
    const om = Number(digits.slice(2, 4));
    if (oh > 23 || om > 59) return null;
    tz = `${sign}${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
  }

  const msPart = msStr ? `.${msStr.slice(0, 3).padEnd(3, '0')}` : '';
  const hhPad = String(hh).padStart(2, '0');
  const mmPad = String(mm).padStart(2, '0');
  const ssPad = String(ss).padStart(2, '0');
  const timestamp = new Date(`${ymd}T${hhPad}:${mmPad}:${ssPad}${msPart}${tz}`);
  if (!Number.isFinite(timestamp.getTime())) return null;
  if (!approval) return new Date(vietnamDay(timestamp)! + 'T00:00:00Z');
  if (isLocal && current) {
    if (ssStr !== undefined && Math.floor(current.getTime() / 1000) === Math.floor(timestamp.getTime() / 1000)) {
      return current;
    }
    if (ssStr === undefined && Math.floor(current.getTime() / 60000) === Math.floor(timestamp.getTime() / 60000)) {
      return current;
    }
  }
  return timestamp;
}

// Mongoose may omit a property whose empty form value is '' or null.
function sameFieldValue(field: string, left: unknown, right: unknown): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
  }
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime();
  if (field === 'fbPosted') return Boolean(left) === Boolean(right);
  return (left ?? '') === (right ?? '');
}

async function validateAndParseRow(
  row: Record<string, any>,
  rowIndex: number,
  columnMapping: Record<string, string>
): Promise<IImportRow> {
  const ideaCode = row[columnMapping['ideaCode']] ??
                    row['Mã ý tưởng'] ?? row['Idea Code'] ??
                    row['ideaCode'] ?? '';
  
  const messages: string[] = [];
  let status: ImportRowStatus = ImportRowStatus.OK;
  const payload: Record<string, any> = {};

  // 1. Kiểm tra ideaCode có tồn tại không
  if (!ideaCode || ideaCode.toString().trim() === '') {
    messages.push('Mã ý tưởng không được để trống');
    status = ImportRowStatus.ERROR;
    return {
      rowIndex,
      ideaCode: ideaCode || '',
      payload: {},
      status,
      messages,
      selected: false
    };
  }

  // Tìm idea trong DB
  const idea = await Idea.findOne({ ideaCode: ideaCode.toString().trim() });
  if (!idea) {
    messages.push(`Không tìm thấy ý tưởng với mã: ${ideaCode}`);
    status = ImportRowStatus.ERROR;
    return {
      rowIndex,
      ideaCode: ideaCode.toString().trim(),
      payload: {},
      status,
      messages,
      selected: false
    };
  }

  const diff: { current: Record<string, any>; new: Record<string, any> } = {
    current: {},
    new: {}
  };

  // 2. Parse các field khác
  // Status
  if (row[columnMapping['status']] !== undefined || row['Trạng thái'] !== undefined || row['Status'] !== undefined || row['Quyết định phê duyệt'] !== undefined) {
    const statusValue = row[columnMapping['status']] ?? row['Trạng thái'] ?? row['Status'] ?? row['Quyết định phê duyệt'];
    if (statusValue !== null && statusValue !== undefined && statusValue !== '') {
      const normalizedStatus = normalizeStatus(statusValue.toString());
      if (normalizedStatus) {
        payload.status = normalizedStatus;
        diff.current.status = idea.status;
        diff.new.status = normalizedStatus;
        // So sánh enum values bằng string để đảm bảo chính xác
        if (String(idea.status) !== String(normalizedStatus)) {
          messages.push(`Trạng thái sẽ thay đổi từ "${idea.status}" sang "${normalizedStatus}"`);
          status = ImportRowStatus.WARNING;
        }
      } else {
        // Vẫn thêm vào diff để hiển thị lỗi
        diff.current.status = idea.status;
        diff.new.status = statusValue.toString();
        messages.push(`Trạng thái không hợp lệ: ${statusValue}`);
        status = ImportRowStatus.ERROR;
      }
    }
  }

  // RewardStatuses - Ưu tiên đọc theo columnMapping (hỗ trợ header có khoảng trắng/NBSP)
  const rewardCol = columnMapping['rewardStatuses'];
  if (
    (rewardCol && row[rewardCol] !== undefined) ||
    row['Tình trạng khen thưởng'] !== undefined ||
    row['Reward Statuses'] !== undefined ||
    row['rewardStatuses'] !== undefined
  ) {
    const rewardValue =
      (rewardCol ? row[rewardCol] : undefined) ??
      row['Tình trạng khen thưởng'] ??
      row['Reward Statuses'] ??
      row['rewardStatuses'];
    const currentRewards = (idea.rewardStatuses || []) as RewardStatus[];

    // LUÔN thêm vào diff (để hiển thị trong preview)
    diff.current.rewardStatuses = currentRewards;

    // Nếu giá trị rỗng hoặc null, coi như muốn xóa (set thành mảng rỗng)
    if (!rewardValue || rewardValue.toString().trim() === '' || rewardValue.toString().trim().toLowerCase() === 'null') {
      payload.rewardStatuses = [];
      diff.new.rewardStatuses = [];
      if (currentRewards.length > 0) {
        messages.push('Tình trạng khen thưởng sẽ bị xóa');
        if (status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
      }
    } else {
      const rewardStatuses = parseRewardStatuses(rewardValue.toString());
      // LUÔN set vào diff.new (kể cả khi parse không thành công)
      diff.new.rewardStatuses = rewardStatuses.length > 0 ? rewardStatuses : [];
      payload.rewardStatuses = rewardStatuses.length > 0 ? rewardStatuses : [];

      if (rewardStatuses.length > 0) {
        // Kiểm tra xung đột
        const hasConflict = hasRewardConflict(rewardStatuses);
        if (hasConflict) {
          messages.push('Có xung đột trong tình trạng khen thưởng (vừa CHỜ vừa ĐÃ cùng loại)');
          status = ImportRowStatus.ERROR;
        }

        // So sánh sau khi sort để phát hiện thay đổi
        const currentSorted = [...currentRewards].sort();
        const newSorted = [...rewardStatuses].sort();
        if (JSON.stringify(currentSorted) !== JSON.stringify(newSorted)) {
          messages.push(`Tình trạng khen thưởng sẽ thay đổi`);
          if (status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
        }
      } else {
        // Parse không thành công
        messages.push(`Tình trạng khen thưởng không hợp lệ: ${rewardValue}`);
        status = ImportRowStatus.ERROR;
      }
    }
  }

  // Note
  if (row[columnMapping['note']] !== undefined || row['Ghi chú'] !== undefined || row['Note'] !== undefined || row['Lý do không duy trì'] !== undefined) {
    const noteValue = row[columnMapping['note']] ?? row['Ghi chú'] ?? row['Note'] ?? row['Lý do không duy trì'];
    // Xử lý cả trường hợp để trống (xóa data)
    if (noteValue !== null && noteValue !== undefined) {
      const trimmedValue = noteValue.toString().trim();
      const currentNote = idea.note || '';
      // Xử lý cả trường hợp muốn xóa data (để trống)
      if (trimmedValue !== currentNote) {
        payload.note = trimmedValue;
        diff.current.note = currentNote;
        diff.new.note = trimmedValue;
        if (currentNote) {
          messages.push('Ghi chú sẽ được ghi đè');
        }
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Implementation Department
  if (row[columnMapping['implementationDepartment']] !== undefined || row['Phòng ban triển khai'] !== undefined || row['Implementation Department'] !== undefined) {
    const deptValue = row[columnMapping['implementationDepartment']] ?? row['Phòng ban triển khai'] ?? row['Implementation Department'];
    if (deptValue !== null && deptValue !== undefined) {
      const trimmedValue = deptValue.toString().trim();
      const currentImplDept = (idea as any).implementationDepartment || '';
      if (trimmedValue !== currentImplDept) {
        payload.implementationDepartment = trimmedValue;
        diff.current.implementationDepartment = currentImplDept;
        diff.new.implementationDepartment = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Full Name
  if (row[columnMapping['fullName']] !== undefined || row['Họ và tên'] !== undefined || row['Full Name'] !== undefined) {
    const fullNameValue = row[columnMapping['fullName']] ?? row['Họ và tên'] ?? row['Full Name'];
    if (fullNameValue !== null && fullNameValue !== undefined) {
      const trimmedValue = fullNameValue.toString().trim();
      const currentFullName = idea.fullName || '';
      if (trimmedValue !== currentFullName) {
        payload.fullName = trimmedValue;
        diff.current.fullName = currentFullName;
        diff.new.fullName = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Department
  if (row[columnMapping['department']] !== undefined || row['Đơn vị'] !== undefined || row['Department'] !== undefined) {
    const deptValue = row[columnMapping['department']] ?? row['Đơn vị'] ?? row['Department'];
    if (deptValue !== null && deptValue !== undefined) {
      const trimmedValue = deptValue.toString().trim();
      const currentDept = idea.department || '';
      if (trimmedValue !== currentDept) {
        payload.department = trimmedValue;
        diff.current.department = currentDept;
        diff.new.department = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Idea
  if (row[columnMapping['idea']] !== undefined || row['Ý tưởng'] !== undefined || row['Idea'] !== undefined) {
    const ideaValue = row[columnMapping['idea']] ?? row['Ý tưởng'] ?? row['Idea'];
    if (ideaValue !== null && ideaValue !== undefined) {
      const trimmedValue = ideaValue.toString().trim();
      const currentIdea = idea.idea || '';
      if (trimmedValue !== currentIdea) {
        payload.idea = trimmedValue;
        diff.current.idea = currentIdea;
        diff.new.idea = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Solution
  if (row[columnMapping['solution']] !== undefined || row['Thực trạng'] !== undefined || row['Solution'] !== undefined) {
    const solutionValue = row[columnMapping['solution']] ?? row['Thực trạng'] ?? row['Solution'];
    if (solutionValue !== null && solutionValue !== undefined) {
      const trimmedValue = solutionValue.toString().trim();
      const currentSolution = idea.solution || '';
      if (trimmedValue !== currentSolution) {
        payload.solution = trimmedValue;
        diff.current.solution = currentSolution;
        diff.new.solution = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Benefit
  if (row[columnMapping['benefit']] !== undefined || row['Giải pháp'] !== undefined || row['Benefit'] !== undefined) {
    const benefitValue = row[columnMapping['benefit']] ?? row['Giải pháp'] ?? row['Benefit'];
    if (benefitValue !== null && benefitValue !== undefined) {
      const trimmedValue = benefitValue.toString().trim();
      const currentBenefit = idea.benefit || '';
      if (trimmedValue !== currentBenefit) {
        payload.benefit = trimmedValue;
        diff.current.benefit = currentBenefit;
        diff.new.benefit = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Benefit Outcome
  if (row[columnMapping['benefitOutcome']] !== undefined || row['Lợi ích mang lại'] !== undefined || row['Benefit Outcome'] !== undefined) {
    const benefitOutcomeValue = row[columnMapping['benefitOutcome']] ?? row['Lợi ích mang lại'] ?? row['Benefit Outcome'];
    if (benefitOutcomeValue !== null && benefitOutcomeValue !== undefined) {
      const trimmedValue = benefitOutcomeValue.toString().trim();
      const currentBenefitOutcome = (idea as any).benefitOutcome || '';
      if (trimmedValue !== currentBenefitOutcome) {
        payload.benefitOutcome = trimmedValue;
        diff.current.benefitOutcome = currentBenefitOutcome;
        diff.new.benefitOutcome = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Resources Used
  if (row[columnMapping['resourcesUsed']] !== undefined || row['Nguồn lực sử dụng'] !== undefined || row['Resources Used'] !== undefined) {
    const resourcesValue = row[columnMapping['resourcesUsed']] ?? row['Nguồn lực sử dụng'] ?? row['Resources Used'];
    if (resourcesValue !== null && resourcesValue !== undefined) {
      const trimmedValue = resourcesValue.toString().trim();
      const currentResourcesUsed = (idea as any).resourcesUsed || '';
      if (trimmedValue !== currentResourcesUsed) {
        payload.resourcesUsed = trimmedValue;
        diff.current.resourcesUsed = currentResourcesUsed;
        diff.new.resourcesUsed = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Calculation Description
  if (row[columnMapping['calculationDescription']] !== undefined || row['Mô tả cách tính'] !== undefined || row['Calculation Description'] !== undefined) {
    const calcValue = row[columnMapping['calculationDescription']] ?? row['Mô tả cách tính'] ?? row['Calculation Description'];
    if (calcValue !== null && calcValue !== undefined) {
      const trimmedValue = calcValue.toString().trim();
      const currentCalc = (idea as any).calculationDescription || '';
      if (trimmedValue !== currentCalc) {
        payload.calculationDescription = trimmedValue;
        diff.current.calculationDescription = currentCalc;
        diff.new.calculationDescription = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Scaling Opportunity
  if (row[columnMapping['scalingOpportunity']] !== undefined || row['Cơ hội nhân rộng phát triển'] !== undefined || row['Scaling Opportunity'] !== undefined) {
    const scalingValue = row[columnMapping['scalingOpportunity']] ?? row['Cơ hội nhân rộng phát triển'] ?? row['Scaling Opportunity'];
    if (scalingValue !== null && scalingValue !== undefined) {
      const trimmedValue = scalingValue.toString().trim();
      const currentScaling = (idea as any).scalingOpportunity || '';
      if (trimmedValue !== currentScaling) {
        payload.scalingOpportunity = trimmedValue;
        diff.current.scalingOpportunity = currentScaling;
        diff.new.scalingOpportunity = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Implementation Status (Trạng thái triển khai)
  // Kiểm tra cột có tồn tại trong Excel không
  const implStatusCol = columnMapping['implementationStatus'];
  const hasImplStatusCol = implStatusCol && row[implStatusCol] !== undefined;
  const hasImplStatusColVN = row['Trạng thái triển khai'] !== undefined;
  const hasImplStatusColEN = row['Implementation Status'] !== undefined;

  if (hasImplStatusCol || hasImplStatusColVN || hasImplStatusColEN) {
    const statusValue = row[implStatusCol] ?? row['Trạng thái triển khai'] ?? row['Implementation Status'];
    // Nếu giá trị là empty/null/undefined trong Excel → xóa data
    if (statusValue === null || statusValue === undefined || statusValue.toString().trim() === '') {
      const currentValue = (idea as any).implementationStatus || '';
      if (currentValue !== '') {
        payload.implementationStatus = '';
        diff.current.implementationStatus = currentValue;
        diff.new.implementationStatus = '';
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    } else {
      const trimmedValue = statusValue.toString().trim();
      const currentValue = (idea as any).implementationStatus || '';
      if (trimmedValue !== currentValue) {
        payload.implementationStatus = trimmedValue;
        diff.current.implementationStatus = currentValue;
        diff.new.implementationStatus = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Net Reserve Status (Trạng thái duy trì mở rộng)
  const netReserveCol = columnMapping['netReserveStatus'];
  const hasNetReserveCol = netReserveCol && row[netReserveCol] !== undefined;
  const hasNetReserveColVN =  row['Trạng thái duy trì/mở rộng'] !== undefined;

  if (hasNetReserveCol || hasNetReserveColVN) {
    const statusValue = row[netReserveCol]  ?? row['Trạng thái duy trì/mở rộng'];
    // Nếu giá trị là empty/null/undefined trong Excel → xóa data
    if (statusValue === null || statusValue === undefined || statusValue.toString().trim() === '') {
      const currentValue = (idea as any).netReserveStatus || '';
      if (currentValue !== '') {
        payload.netReserveStatus = '';
        diff.current.netReserveStatus = currentValue;
        diff.new.netReserveStatus = '';
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    } else {
      const trimmedValue = statusValue.toString().trim();
      const currentValue = (idea as any).netReserveStatus || '';
      if (trimmedValue !== currentValue) {
        payload.netReserveStatus = trimmedValue;
        diff.current.netReserveStatus = currentValue;
        diff.new.netReserveStatus = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Reason Note (Ghi chú lý do Dừng/Hủy)
  const reasonNoteCol = columnMapping['reasonNote'];
  const hasReasonNoteCol = reasonNoteCol && row[reasonNoteCol] !== undefined;
  const hasReasonNoteColVN = row['Ghi chú lý do (Dừng/Hủy)'] !== undefined;
  const hasReasonNoteColEN = row['Reason Note'] !== undefined;

  if (hasReasonNoteCol || hasReasonNoteColVN || hasReasonNoteColEN) {
    const noteValue = row[reasonNoteCol] ?? row['Ghi chú lý do (Dừng/Hủy)'] ?? row['Reason Note'];
    // Nếu giá trị là empty/null/undefined trong Excel → xóa data
    if (noteValue === null || noteValue === undefined || noteValue.toString().trim() === '') {
      const currentValue = (idea as any).reasonNote || '';
      if (currentValue !== '') {
        payload.reasonNote = '';
        diff.current.reasonNote = currentValue;
        diff.new.reasonNote = '';
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    } else {
      const trimmedValue = noteValue.toString().trim();
      const currentValue = (idea as any).reasonNote || '';
      if (trimmedValue !== currentValue) {
        payload.reasonNote = trimmedValue;
        diff.current.reasonNote = currentValue;
        diff.new.reasonNote = trimmedValue;
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    }
  }

  // Phân loại lao động (Lao động trực tiếp / Lao động gián tiếp)
  const laborCol = columnMapping['laborType'];
  const hasLaborCol = Boolean(laborCol && row[laborCol] !== undefined);
  const hasLaborColVN = row['Phân loại lao động'] !== undefined;
  const hasLaborColEN = row['Labor Type'] !== undefined;

  if (hasLaborCol || hasLaborColVN || hasLaborColEN) {
    const rawLabor = String(
      (laborCol ? row[laborCol] : undefined) ?? row['Phân loại lao động'] ?? row['Labor Type'] ?? ''
    ).trim();
    const lowerLabor = rawLabor.toLowerCase();
    let normalizedLabor = '';
    if (lowerLabor === 'trực tiếp' || lowerLabor === 'lao động trực tiếp') {
      normalizedLabor = 'Lao động trực tiếp';
    } else if (lowerLabor === 'gián tiếp' || lowerLabor === 'lao động gián tiếp') {
      normalizedLabor = 'Lao động gián tiếp';
    }

    const currentLabor = (idea as any).laborType || '';
    if (rawLabor === '') {
      if (currentLabor !== '') {
        payload.laborType = '';
        diff.current.laborType = currentLabor;
        diff.new.laborType = '';
        if (status === ImportRowStatus.OK) {
          status = ImportRowStatus.WARNING;
        }
      }
    } else if (!normalizedLabor) {
      messages.push(`Phân loại lao động "${rawLabor}" không hợp lệ (chấp nhận "Lao động trực tiếp" hoặc "Lao động gián tiếp")`);
      status = ImportRowStatus.ERROR;
    } else if (normalizedLabor !== currentLabor) {
      payload.laborType = normalizedLabor;
      diff.current.laborType = currentLabor;
      diff.new.laborType = normalizedLabor;
      if (status === ImportRowStatus.OK) {
        status = ImportRowStatus.WARNING;
      }
    }
  }

  // Đã đăng Facebook
  const fbPostedCol = columnMapping['fbPosted'];
  const fbPostedHeader = ['Đã đăng FB', 'Đã đăng Facebook', 'FB Posted'].find((lbl) => row[lbl] !== undefined);
  if ((fbPostedCol && row[fbPostedCol] !== undefined) || fbPostedHeader) {
    const rawFb = String(
      (fbPostedCol ? row[fbPostedCol] : undefined) ?? (fbPostedHeader ? row[fbPostedHeader] : '')
    ).trim().toLowerCase();
    const currentFb = Boolean((idea as any).fbPosted);
    if (rawFb === '') {
      if (currentFb) {
        payload.fbPosted = null; // Patch ignores a blank cell; overwrite clears it.
        diff.current.fbPosted = true;
        diff.new.fbPosted = false;
        if (status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
      }
    } else if (['có', 'đã đăng', 'true', '1', 'x', 'yes'].includes(rawFb)) {
      if (!currentFb) {
        payload.fbPosted = true;
        diff.current.fbPosted = false;
        diff.new.fbPosted = true;
        if (status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
      }
    } else if (['chưa', 'không', 'false', '0', 'no'].includes(rawFb)) {
      if (currentFb) {
        payload.fbPosted = false;
        diff.current.fbPosted = true;
        diff.new.fbPosted = false;
        if (status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
      }
    } else {
      messages.push(`Giá trị Đã đăng FB không hợp lệ: ${rawFb}`);
      status = ImportRowStatus.ERROR;
    }
  }

  // Link bài Facebook
  const fbUrlCol = columnMapping['fbPostUrl'];
  const fbUrlHeader = ['Link bài FB', 'Link Facebook', 'FB Post URL'].find((lbl) => row[lbl] !== undefined);
  if ((fbUrlCol && row[fbUrlCol] !== undefined) || fbUrlHeader) {
    const rawUrl = String(
      (fbUrlCol ? row[fbUrlCol] : undefined) ?? (fbUrlHeader ? row[fbUrlHeader] : '')
    ).trim();
    const currentUrl = String((idea as any).fbPostUrl || '');
    if (rawUrl === '') {
      if (currentUrl !== '') {
        payload.fbPostUrl = '';
        diff.current.fbPostUrl = currentUrl;
        diff.new.fbPostUrl = '';
        if (status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
      }
    } else {
      let validUrl = false;
      try {
        const u = new URL(rawUrl);
        validUrl = u.protocol === 'http:' || u.protocol === 'https:';
      } catch {
        validUrl = false;
      }
      if (!validUrl) {
        messages.push(`Link bài Facebook không hợp lệ (chỉ chấp nhận http/https): ${rawUrl}`);
        status = ImportRowStatus.ERROR;
      } else if (rawUrl !== currentUrl) {
        payload.fbPostUrl = rawUrl;
        diff.current.fbPostUrl = currentUrl;
        diff.new.fbPostUrl = rawUrl;
        if (status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
      }
    }
  }

  // Never silently truncate malformed money (for example, "123abc" to 123).
  for (const field of ['benefitValue', 'rewardAmount']) {
    const column = columnMapping[field];
    if (!column || row[column] === undefined) continue;
    // Numeric cells already have a precise value. Only normalize grouping
    // separators in text cells (including vi-VN strings from old exports).
    const value = row[column];
    const raw = String(value ?? '').trim();
    if (raw === '') {
      payload[field] = null;
    } else {
      const amount = typeof value === 'number' ? value : parseSheetNumber(raw);
      if (amount === null || !Number.isFinite(amount) || amount < 0 ||
          amount > Number.MAX_SAFE_INTEGER || (field === 'rewardAmount' && !isValidVnd(amount))) {
        status = ImportRowStatus.ERROR;
        messages.push(`Số tiền không hợp lệ ở cột ${column}`);
        continue;
      }
      payload[field] = amount;
    }
    diff.current[field] = (idea as any)[field] ?? null;
    diff.new[field] = payload[field];
    if (payload[field] !== diff.current[field] && status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
  }

  const methodColumn = columnMapping.rewardCalculationMethod;
  if (methodColumn && row[methodColumn] !== undefined) {
    const raw = String(row[methodColumn] ?? '').trim();
    const labels: Record<string, RewardCalculationMethod> = {
      'Tính được 20%': RewardCalculationMethod.PERCENT_20,
      'Tính bằng công cụ': RewardCalculationMethod.TOOL_BASED,
    };
    const method = labels[raw] || raw;
    if (raw && !Object.values(RewardCalculationMethod).includes(method as RewardCalculationMethod)) {
      status = ImportRowStatus.ERROR;
      messages.push('Phương thức tính thưởng không hợp lệ');
    } else {
      payload.rewardCalculationMethod = method || null;
      diff.current.rewardCalculationMethod = idea.rewardCalculationMethod || null;
      diff.new.rewardCalculationMethod = payload.rewardCalculationMethod;
      if (diff.current.rewardCalculationMethod !== diff.new.rewardCalculationMethod && status === ImportRowStatus.OK) status = ImportRowStatus.WARNING;
    }
  }

  // Ngày gửi là thời điểm hệ thống cấp; không cho Excel ghi đè khi cập nhật.
  for (const field of ['rewardApprovalDate', 'expectedCompletionDate', 'signedDate', 'fbPostedDate'] as const) {
    const column = columnMapping[field];
    if (!column || row[column] === undefined) continue;
    const raw = row[column];
    const blank = raw == null || String(raw).trim() === '';
    const current = idea[field] ?? null;
    const approval = field === 'rewardApprovalDate';
    const parsed = blank ? null : parseExcelDate(raw, approval, current);
    if (!blank && !parsed) {
      status = ImportRowStatus.ERROR;
      messages.push(`Ngày không hợp lệ ở cột ${column}`);
      continue;
    }
    const same = approval
      ? current?.getTime() === parsed?.getTime()
      : vietnamDay(current) === vietnamDay(parsed);
    if (!same) {
      payload[field] = parsed;
      diff.current[field] = current;
      diff.new[field] = parsed;
    }
  }

  // No-op fields must not reappear in the commit payload after a later web edit.
  for (const field of Object.keys(diff.new)) {
    const current = diff.current[field];
    const next = diff.new[field];
    // Match the trimmed Excel input without writing that normalization back.
    const sameText = typeof current === 'string' && typeof next === 'string' && current.trim() === next.trim();
    if (sameText || sameFieldValue(field, current, next)) {
      delete diff.current[field];
      delete diff.new[field];
      delete payload[field];
    }
  }
  const changed = Object.keys(diff.new).length > 0;
  if (status !== ImportRowStatus.ERROR) status = changed ? ImportRowStatus.WARNING : ImportRowStatus.OK;
  if (!changed && status === ImportRowStatus.OK) messages.push('Không có thay đổi');

  return {
    rowIndex,
    ideaId: String(idea._id),
    ideaCode: ideaCode.toString().trim(),
    payload,
    diff: changed ? diff : undefined,
    status,
    messages,
    selected: status === ImportRowStatus.OK
  };
}

// Normalize status string to IdeaStatus enum
function normalizeStatus(statusStr: string): IdeaStatus | null {
  if (!statusStr) return null;
  
  const trimmed = statusStr.trim();
  
  // Nếu đã là enum value hợp lệ, trả về luôn
  if (Object.values(IdeaStatus).includes(trimmed as IdeaStatus)) {
    return trimmed as IdeaStatus;
  }
  
  const normalized = trimmed.toUpperCase();
  const statusMap: Record<string, IdeaStatus> = {
    'ĐỀ NGHỊ MỚI': IdeaStatus.DE_NGHI_MOI,
    'DE NGHI MOI': IdeaStatus.DE_NGHI_MOI,
    'XEM XÉT': IdeaStatus.XEM_XET,
    'XEM XET': IdeaStatus.XEM_XET,
    'CHỜ PHÊ DUYỆT': IdeaStatus.CHO_PHE_DUYET,
    'CHO PHE DUYET': IdeaStatus.CHO_PHE_DUYET,
    'TRIỂN KHAI': IdeaStatus.TRIEN_KHAI,
    'TRIEN KHAI': IdeaStatus.TRIEN_KHAI,
    'KHÔNG PHÙ HỢP': IdeaStatus.KHONG_PHU_HOP,
    'KHONG PHU HOP': IdeaStatus.KHONG_PHU_HOP,
    'LƯU Ý TƯỞNG': IdeaStatus.LUU_Y_TUONG,
    'LUU Y TUONG': IdeaStatus.LUU_Y_TUONG,
    'BÁO CÁO A3': IdeaStatus.BAO_CAO_A3,
    'BAO CAO A3': IdeaStatus.BAO_CAO_A3,
    'KHEN THƯỞNG': IdeaStatus.KHEN_THUONG,
    'KHEN THUONG': IdeaStatus.KHEN_THUONG,
    'HOÀN THÀNH': IdeaStatus.DONE,
    'HOAN THANH': IdeaStatus.DONE,
    'DONE': IdeaStatus.DONE,
    'KHÔNG THÀNH CÔNG': IdeaStatus.REJECTED,
    'KHONG THANH CONG': IdeaStatus.REJECTED,
    'REJECTED': IdeaStatus.REJECTED,
    // Thêm các enum values trực tiếp
    'DE_NGHI_MOI': IdeaStatus.DE_NGHI_MOI,
    'XEM_XET': IdeaStatus.XEM_XET,
    'CHO_PHE_DUYET': IdeaStatus.CHO_PHE_DUYET,
    'TRIEN_KHAI': IdeaStatus.TRIEN_KHAI,
    'KHONG_PHU_HOP': IdeaStatus.KHONG_PHU_HOP,
    'LUU_Y_TUONG': IdeaStatus.LUU_Y_TUONG,
    'BAO_CAO_A3': IdeaStatus.BAO_CAO_A3,
    'KHEN_THUONG': IdeaStatus.KHEN_THUONG
  };
  return statusMap[normalized] || null;
}

// Parse reward statuses từ string
function parseRewardStatuses(value: string): RewardStatus[] {
  const statuses: RewardStatus[] = [];
  const parts = value.split(/[,;|]/).map(s => s.trim());
  
  const statusMap: Record<string, RewardStatus> = {
    'Chờ khen thưởng 50.000đ': RewardStatus.CHO_KHEN_THUONG_50K,
    'CHO_KHEN_THUONG_50K': RewardStatus.CHO_KHEN_THUONG_50K,
    'Đã khen thưởng 50.000đ': RewardStatus.DA_KHEN_THUONG_50K,
    'DA_KHEN_THUONG_50K': RewardStatus.DA_KHEN_THUONG_50K,
    'Chờ khen thưởng 20%': RewardStatus.CHO_KHEN_THUONG_20,
    'CHO_KHEN_THUONG_20': RewardStatus.CHO_KHEN_THUONG_20,
    'Đã khen thưởng 20%': RewardStatus.DA_KHEN_THUONG_20,
    'DA_KHEN_THUONG_20': RewardStatus.DA_KHEN_THUONG_20
  };

  parts.forEach(part => {
    const normalized = part.trim();
    // Nếu đã là enum value hợp lệ, thêm trực tiếp
    if (Object.values(RewardStatus).includes(normalized as RewardStatus)) {
      statuses.push(normalized as RewardStatus);
    } else if (statusMap[normalized]) {
      statuses.push(statusMap[normalized]);
    }
  });

  // A partially recognized list must not discard the unrecognized items.
  if (statuses.length !== parts.filter(Boolean).length) return [];
  return statuses;
}

// POST /api/imports/preview
export const previewImport = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Không có file được upload' });
    }

    let rows: any[];
    try { rows = await parseExcel(req.file.buffer); }
    catch (error) { return res.status(400).json({ message: error instanceof Error ? error.message : 'Tệp Excel không hợp lệ' }); }

    if (rows.length === 0) {
      return res.status(400).json({ message: 'File Excel không có dữ liệu' });
    }

    // Detect column mapping từ header
    const firstRow = rows[0];
    const columnMapping: Record<string, string> = {};
    
    // Auto-detect mapping từ header (chuẩn hóa khoảng trắng/NBSP, cột đầu tiên thắng)
    Object.keys(firstRow).forEach(excelCol => {
      const normalized = excelCol.replace(/\u00A0/g, ' ').trim();
      const mapped = DEFAULT_COLUMN_MAPPING[normalized];
      if (mapped && !columnMapping[mapped]) {
        columnMapping[mapped] = excelCol;
      }
    });

    const importRows: IImportRow[] = [];
    const firstByCode = new Map<string, IImportRow>();
    for (let i = 0; i < rows.length; i++) {
      const source = Object.fromEntries(
        Object.entries(rows[i]).map(([key, value]) => [key, unescapeSpreadsheetFormula(value)])
      );
      const row = await validateAndParseRow(source, i + 2, columnMapping);
      importRows.push(row);
      if (!row.ideaCode) continue;
      const first = firstByCode.get(row.ideaCode);
      if (!first) {
        firstByCode.set(row.ideaCode, row);
      } else {
        const message = `Trùng mã ý tưởng ${row.ideaCode} trong file`;
        for (const duplicate of [first, row]) {
          duplicate.status = ImportRowStatus.ERROR;
          duplicate.selected = false;
          if (!duplicate.messages.includes(message)) duplicate.messages.push(message);
        }
      }
    }

    // Tính summary
    const summary = {
      total: importRows.length,
      ok: importRows.filter(r => r.status === ImportRowStatus.OK).length,
      warn: importRows.filter(r => r.status === ImportRowStatus.WARNING).length,
      error: importRows.filter(r => r.status === ImportRowStatus.ERROR).length
    };

    // Lưu vào ImportSession
    const importSession = new ImportSession({
      fileName: req.file.originalname,
      uploadedBy: (req as any).user.userId,
      mappingConfig: columnMapping,
      summary,
      rows: importRows
    });

    await importSession.save();

    res.json({
      importSessionId: importSession._id,
      summary,
      message: 'Parse và validate thành công'
    });
  } catch (error: any) {
    console.error('Import preview error:', error);
    res.status(500).json({ message: error.message || 'Lỗi khi xử lý file import' });
  }
};

// GET /api/imports/:id
export const getImportSession = async (req: Request, res: Response) => {
  try {
    const session = await ImportSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Không tìm thấy session import' });
    }
    res.json(session);
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Lỗi khi lấy dữ liệu import' });
  }
};

// POST /api/imports/:id/commit
export const commitImport = async (req: AuthRequest, res: Response) => {
  try {
    const { selectedRowIndices, mode = 'patch' } = req.body; // mode: 'patch' | 'overwrite'

    // Validate input trước khi dùng: thiếu field này sẽ ném TypeError và trả 500
    if (!Array.isArray(selectedRowIndices)) {
      return res.status(400).json({ message: 'Thiếu danh sách dòng cần import (selectedRowIndices)' });
    }
    if (mode !== 'patch' && mode !== 'overwrite') {
      return res.status(400).json({ message: 'Giá trị mode không hợp lệ (chỉ nhận patch hoặc overwrite)' });
    }

    const selectedSet = new Set(
      selectedRowIndices.filter((i: unknown): i is number => Number.isInteger(i))
    );
    if (selectedSet.size === 0) {
      return res.status(400).json({ message: 'Không có dòng nào được chọn để import' });
    }

    const session = await ImportSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Không tìm thấy session import' });
    }

    // Lọc các row được chọn và có status OK hoặc WARNING
    const rowsToImport = session.rows.filter((row, index) =>
      selectedSet.has(index) &&
      (row.status === ImportRowStatus.OK || row.status === ImportRowStatus.WARNING)
    );

    if (rowsToImport.length === 0) {
      return res.status(400).json({ message: 'Không có dòng nào được chọn để import' });
    }

    let successCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    const errors: string[] = [];
    const actor = buildActorFromRequest(req, { username: 'admin', role: 'system' });
    const historyEntries: RecordIdeaHistoryInput[] = [];
    const ideasToPush: Array<Record<string, any>> = [];

    // Update từng idea
    for (const row of rowsToImport) {
      try {
        const idea = await Idea.findOne({ ideaCode: row.ideaCode });
        if (!idea) {
          errorCount++;
          errors.push(`Dòng ${row.rowIndex}: Không tìm thấy ý tưởng ${row.ideaCode}`);
          continue;
        }

        const beforeObj = idea.toObject();
        // Only apply edits this preview actually showed. Old sessions cannot
        // safely authorize a write against a replaced record with the same code.
        if (row.ideaId !== String(idea._id)) {
          throw new Error(`Vui lòng xem trước lại mã ${row.ideaCode} trước khi nhập`);
        }
        const updateData: Record<string, any> = {};
        const unsetFields: Record<string, 1> = {};
        for (const [key, value] of Object.entries(row.payload || {})) {
          const blank = value == null || value === '' || (Array.isArray(value) && !value.length);
          if (mode === 'patch' && blank) continue;
          if ((key === 'idea' || key === 'department') && blank) {
            throw new Error('Không được xóa nội dung ý tưởng hoặc đơn vị');
          }
          const actual = idea.get(key);
          const previous = row.diff?.current?.[key];
          if (sameFieldValue(key, actual, value)) continue;
          if (!sameFieldValue(key, actual, previous)) {
            throw new Error(`Mã ${row.ideaCode} đã thay đổi sau khi xem trước. Vui lòng tải lại file.`);
          }
          if (key === 'rewardCalculationMethod' && blank) {
            unsetFields.rewardCalculationMethod = 1;
          } else {
            updateData[key] = key === 'fbPosted' && value === null ? false : value;
          }
        }

        // Xử lý rewardStatuses đặc biệt (merge hoặc replace)
        if (updateData.rewardStatuses) {
          if (req.body.rewardStatusesMode === 'merge') {
            const current = (idea.rewardStatuses || []) as RewardStatus[];
            const newStatuses = updateData.rewardStatuses as RewardStatus[];
            const merged = [...new Set([...current, ...newStatuses])];
            if (hasRewardConflict(merged)) throw new Error('Tình trạng khen thưởng sau khi gộp bị mâu thuẫn');
            updateData.rewardStatuses = merged;
          }
          // Nếu không phải merge thì replace (mặc định)
        }

        const previewAfter: Record<string, any> = { ...beforeObj, ...updateData };
        for (const unsetKey of Object.keys(unsetFields)) {
          delete previewAfter[unsetKey];
        }
        const changes = diffIdeaChanges(beforeObj, previewAfter);
        if (!changes.length) {
          skippedCount++;
          continue;
        }
        const mongoUpdate: Record<string, any> = {
          $set: { ...updateData, updatedAt: new Date(), updatedBy: actor.username },
          $inc: { __v: 1 },
        };
        if (Object.keys(unsetFields).length > 0) {
          mongoUpdate.$unset = unsetFields;
        }
        const updatedIdea = await Idea.findOneAndUpdate(
          { _id: idea._id, ...versionFilter(idea.__v ?? 0) },
          mongoUpdate,
          { new: true, runValidators: true }
        );
        if (!updatedIdea) throw new Error(`Mã ${row.ideaCode} vừa thay đổi. Vui lòng xem trước lại.`);
        ideasToPush.push(updatedIdea);
        historyEntries.push({
          ideaId: idea._id,
          ideaCode: idea.ideaCode,
          action: 'import_update',
          source: 'excel_import',
          actor,
          changes,
          metadata: {
            fileName: session.fileName,
            importSessionId: String(session._id),
            importMode: mode,
          },
        });
        successCount++;
      } catch (error: any) {
        errorCount++;
        errors.push(`Dòng ${row.rowIndex}: ${error.message}`);
      }
    }

    await recordIdeaHistoryBulk(historyEntries);
    // Đẩy sang Sheet một lượt cho cả file import (đọc Sheet 1 lần, ghi gộp)
    await enqueueIdeasPushToSheet(ideasToPush);

    res.json({
      success: true,
      summary: {
        total: rowsToImport.length,
        success: successCount,
        skipped: skippedCount,
        error: errorCount
      },
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Lỗi khi commit import' });
  }
};

// GET /api/imports/:id/export-errors
export const exportErrors = async (req: Request, res: Response) => {
  try {
    const session = await ImportSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Không tìm thấy session import' });
    }

    const errorRows = session.rows.filter(r => r.status === ImportRowStatus.ERROR);
    
    // Tạo Excel với các dòng lỗi (chặn công thức thật nhưng giữ text tiếng Việt)
    const wsData = errorRows.map(row => ({
      'Dòng': row.rowIndex,
      'Mã ý tưởng': escapeSpreadsheetFormula(row.ideaCode),
      'Lỗi': escapeSpreadsheetFormula(row.messages.join('; '))
    }));

    const ws = XLSX.utils.json_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lỗi');
    
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="import_errors_${session._id}.xlsx"`);
    res.send(buffer);
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Lỗi khi export lỗi' });
  }
};

