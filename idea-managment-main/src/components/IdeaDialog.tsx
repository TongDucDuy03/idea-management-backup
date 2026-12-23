import React, { useState, useEffect, useRef } from 'react';
import {
  formatVietnamDate,
  formatVietnamDateTime,
  parseVietnamDateTimeLocal,
  toVietnamDateStr,
  toVietnamDateTimeLocalValue,
} from '../utils/ideaTextParser';
import { buildIdeaSubmitPayload } from '../utils/ideaSubmitPayload';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  TextField,
  Button,
  Box,
  Alert,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  SelectChangeEvent,
  Tabs,
  Tab,
  Typography,
  Paper,
  Chip,
  Grid,
  IconButton,
  Divider,
  FormControlLabel,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  FormHelperText,
} from '@mui/material';
import { Close as CloseIcon, CloudUploadOutlined, WarningAmber as WarningAmberIcon } from '@mui/icons-material';
import {
  Idea,
  IdeaStatus,
  IdeaStatusLabels,
  RewardCalculationMethod,
  RewardCalculationMethodLabels,
  RewardStatus,
  RewardStatusLabels,
} from '../types';
import ImageLightbox from './ImageLightbox';
import { getDepartmentOptions, isRetiredDepartment } from '../constants/departments';

const IMPLEMENTATION_STATUS_OPTIONS = [
  'Đề xuất mới',
  'Xem xét',
  'Phản hồi phê duyệt',
  'Đang triển khai',
  'Lập báo cáo A3',
  'Phê duyệt khen thưởng',
  'Đã khen thưởng',
  'Không đạt',
  'Lưu ý tưởng',
];

const FIELD_LABELS: Record<string, string> = {
  fullName: 'Họ và tên',
  department: 'Phòng ban',
  laborType: 'Phân loại lao động',
  idea: 'Ý tưởng',
  solution: 'Thực trạng',
  benefit: 'Giải pháp',
  benefitOutcome: 'Lợi ích mang lại',
  resourcesUsed: 'Nguồn lực sử dụng',
  calculationDescription: 'Mô tả cách tính',
  scalingOpportunity: 'Cơ hội nhân rộng',
  beforeImage: 'Hình ảnh trước cải tiến',
  afterImage: 'Hình ảnh sau cải tiến',
  status: 'Trạng thái',
  implementationDepartment: 'Phòng ban triển khai',
  implementationStatus: 'Trạng thái triển khai',
  expectedCompletionDate: 'Hạn dự kiến hoàn thành',
  netReserveStatus: 'Trạng thái duy trì/mở rộng',
  reasonNote: 'Ghi chú lý do (Dừng/Hủy)',
  note: 'Ghi chú',
  rewardStatuses: 'Tình trạng khen thưởng',
  benefitValue: 'Giá trị làm lợi (VND)',
  rewardAmount: 'Tiền thưởng (VND)',
  rewardApprovalDate: 'Ngày duyệt khen thưởng',
  rewardCalculationMethod: 'Phương thức tính thưởng',
  signedDate: 'Ngày ký duyệt',
  fbPosted: 'Đã đăng Facebook',
  fbPostedDate: 'Ngày đăng Facebook',
  fbPostUrl: 'Link bài Facebook',
};

const FIELD_TAB_MAP: Record<string, number> = {
  fullName: 0,
  department: 0,
  laborType: 0,
  idea: 1,
  solution: 1,
  benefit: 1,
  benefitOutcome: 1,
  beforeImage: 2,
  afterImage: 2,
  status: 0,
  implementationDepartment: 3,
  implementationStatus: 3,
  expectedCompletionDate: 3,
  netReserveStatus: 3,
  reasonNote: 3,
  note: 0,
  rewardStatuses: 4,
  benefitValue: 4,
  rewardAmount: 4,
  rewardApprovalDate: 4,
  rewardCalculationMethod: 4,
  signedDate: 4,
  resourcesUsed: 5,
  calculationDescription: 5,
  scalingOpportunity: 5,
  fbPosted: 5,
  fbPostedDate: 5,
  fbPostUrl: 5,
};

const formatDiffValue = (field: string, value: unknown): string => {
  if (field === 'beforeImage' || field === 'afterImage') {
    if (typeof value === 'string' && value.startsWith('data:image')) return 'Ảnh mới đã chọn';
    return value ? 'Có ảnh' : 'Đã xóa ảnh';
  }
  if (value === null || value === undefined || value === '') return '— (trống)';
  if (field === 'status') return IdeaStatusLabels[value as IdeaStatus] || String(value);
  if (field === 'rewardCalculationMethod') {
    return RewardCalculationMethodLabels[value as RewardCalculationMethod] || String(value);
  }
  if (field === 'rewardStatuses') {
    return Array.isArray(value) && value.length > 0
      ? value.map((s) => RewardStatusLabels[s as RewardStatus] || String(s)).join(', ')
      : '— (trống)';
  }
  if (field === 'benefitValue' || field === 'rewardAmount') {
    const num = Number(value);
    return Number.isFinite(num) ? `${num.toLocaleString('vi-VN')}\u00A0đ` : String(value);
  }
  if (field === 'rewardApprovalDate') return formatVietnamDateTime(value);
  if (['expectedCompletionDate', 'signedDate', 'fbPostedDate'].includes(field)) {
    return formatVietnamDate(value);
  }
  if (field === 'fbPosted') return value ? 'Đã đăng' : 'Chưa đăng';
  const str = String(value);
  return str.length > 60 ? `${str.slice(0, 60)}…` : str;
};

const formatMoneyHelper = (val: unknown, isInteger: boolean, fallbackExample: string) => {
  const s = val === null || val === undefined ? '' : String(val).trim();
  if (s === '') return 'Để trống = chưa ghi nhận (khác 0 đ)';
  const re = isInteger ? /^\d+$/ : /^\d+(?:\.\d+)?$/;
  if (!re.test(s)) {
    return isInteger
      ? 'Tiền thưởng phải là số nguyên không âm'
      : 'Giá trị không hợp lệ (chỉ nhập số không âm)';
  }
  const num = Number(s);
  if (!Number.isFinite(num) || num < 0 || num > Number.MAX_SAFE_INTEGER) {
    return 'Giá trị không hợp lệ';
  }
  if (num === 0) return 'Đang ghi nhận: 0 đ';
  return `Định dạng: ${num.toLocaleString('vi-VN', { maximumFractionDigits: isInteger ? 0 : 4 })}\u00A0đ (${fallbackExample})`;
};

const isMoneyFieldInvalid = (val: unknown, isInteger: boolean): boolean => {
  const s = val === null || val === undefined ? '' : String(val).trim();
  if (s === '') return false;
  const re = isInteger ? /^\d+$/ : /^\d+(?:\.\d+)?$/;
  if (!re.test(s)) return true;
  const num = Number(s);
  return !Number.isFinite(num) || num < 0 || num > Number.MAX_SAFE_INTEGER;
};

function normalizeIdeaForDialog(src: Idea): Partial<Idea> {
  let statusValue = src.status || IdeaStatus.DE_NGHI_MOI;
  if (!Object.values(IdeaStatus).includes(statusValue as IdeaStatus)) {
    const oldStatus = statusValue as string;
    if (oldStatus === 'pending') statusValue = IdeaStatus.DE_NGHI_MOI;
    else if (oldStatus === 'rejected') statusValue = IdeaStatus.REJECTED;
    else if (oldStatus === 'noted') statusValue = IdeaStatus.LUU_Y_TUONG;
    else if (oldStatus === 'approved') statusValue = IdeaStatus.TRIEN_KHAI;
    else statusValue = IdeaStatus.DE_NGHI_MOI;
  }

  const anyIdea = src as any;
  const isBase64Before =
    typeof anyIdea.beforeImage === 'string' && anyIdea.beforeImage.startsWith('data:image');
  const isBase64After =
    typeof anyIdea.afterImage === 'string' && anyIdea.afterImage.startsWith('data:image');

  const beforeImageUrl =
    (isBase64Before ? anyIdea.beforeImage : null) ||
    anyIdea.beforeImageUrl ||
    (anyIdea.beforeImagePath ? `${window.location.origin}${anyIdea.beforeImagePath}` : null) ||
    anyIdea.beforeImage ||
    '';

  const afterImageUrl =
    (isBase64After ? anyIdea.afterImage : null) ||
    anyIdea.afterImageUrl ||
    (anyIdea.afterImagePath ? `${window.location.origin}${anyIdea.afterImagePath}` : null) ||
    anyIdea.afterImage ||
    '';

  return {
    ...src,
    idea: src.idea || '',
    solution: src.solution || '',
    benefit: src.benefit || '',
    implementationDepartment: src.implementationDepartment || '',
    note: src.note || '',
    status: statusValue as IdeaStatus,
    benefitValue: src.benefitValue != null ? (String(src.benefitValue) as any) : ('' as any),
    rewardAmount: src.rewardAmount != null ? (String(src.rewardAmount) as any) : ('' as any),
    rewardApprovalDate: anyIdea.rewardApprovalDate ? new Date(anyIdea.rewardApprovalDate) : undefined,
    rewardCalculationMethod: anyIdea.rewardCalculationMethod || undefined,
    benefitOutcome: anyIdea.benefitOutcome || '',
    resourcesUsed: anyIdea.resourcesUsed || '',
    calculationDescription: anyIdea.calculationDescription || '',
    scalingOpportunity: anyIdea.scalingOpportunity || '',
    beforeImage: beforeImageUrl,
    afterImage: afterImageUrl,
    implementationStatus: anyIdea.implementationStatus || '',
    expectedCompletionDate: anyIdea.expectedCompletionDate ? new Date(anyIdea.expectedCompletionDate) : undefined,
    netReserveStatus: anyIdea.netReserveStatus || '',
    reasonNote: anyIdea.reasonNote || '',
    laborType: anyIdea.laborType || '',
    signedDate: anyIdea.signedDate ? new Date(anyIdea.signedDate) : undefined,
    fbPosted: Boolean(anyIdea.fbPosted),
    fbPostedDate: anyIdea.fbPostedDate ? new Date(anyIdea.fbPostedDate) : undefined,
    fbPostUrl: anyIdea.fbPostUrl || '',
  };
}

interface IdeaDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (idea: Partial<Idea>) => Promise<void>;
  onFetchLatestByCode?: (ideaCode: string) => Promise<Idea | null>;
  idea?: Idea;
  isEdit?: boolean;
}

const EMPTY_DIALOG_STATE: Partial<Idea> = {
  ideaCode: '',
  fullName: '',
  department: '',
  idea: '',
  solution: '',
  benefit: '',
  implementationDepartment: '',
  note: '',
  status: IdeaStatus.DE_NGHI_MOI,
  benefitValue: '' as any,
  rewardAmount: '' as any,
  rewardApprovalDate: undefined,
  rewardCalculationMethod: undefined,
  rewardStatuses: [],
  benefitOutcome: '',
  resourcesUsed: '',
  calculationDescription: '',
  scalingOpportunity: '',
  beforeImage: '',
  afterImage: '',
  implementationStatus: '',
  expectedCompletionDate: undefined,
  netReserveStatus: '',
  reasonNote: '',
  laborType: '',
  signedDate: undefined,
  fbPosted: false,
  fbPostedDate: undefined,
  fbPostUrl: '',
};

const IdeaDialog: React.FC<IdeaDialogProps> = ({
  open,
  onClose,
  onSave,
  onFetchLatestByCode,
  idea,
  isEdit = false,
}) => {
  const [activeTab, setActiveTab] = useState(0);
  const [formData, setFormData] = useState<Partial<Idea>>(EMPTY_DIALOG_STATE);
  const original = useRef<Partial<Idea>>();
  const wasOpenRef = useRef(false);
  const loadedIdeaIdRef = useRef<string | undefined>(undefined);
  const discardTimerRef = useRef<number | null>(null);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [conflictLatest, setConflictLatest] = useState<Idea | null>(null);
  const [conflictDeleted, setConflictDeleted] = useState(false);
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false);
  const [imageBusy, setImageBusy] = useState<{ beforeImage: boolean; afterImage: boolean }>({
    beforeImage: false,
    afterImage: false,
  });
  const [imageError, setImageError] = useState<{ beforeImage?: string; afterImage?: string }>({});

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [lightboxTitle, setLightboxTitle] = useState<string>('');

  const handleImageClick = (imageUrl: string, title: string) => {
    setLightboxImage(imageUrl);
    setLightboxTitle(title);
    setLightboxOpen(true);
  };

  const handleCloseLightbox = () => {
    setLightboxOpen(false);
    setLightboxImage(null);
    setLightboxTitle('');
  };

  useEffect(() => {
    return () => {
      if (discardTimerRef.current) window.clearTimeout(discardTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const ideaIdChanged = open && idea?._id !== loadedIdeaIdRef.current;
    wasOpenRef.current = open;
    if (!open) {
      loadedIdeaIdRef.current = undefined;
      setConflictLatest(null);
      setConflictDeleted(false);
      setConfirmDiscardDraft(false);
      setInfoNotice('');
      setImageError({});
      setImageBusy({ beforeImage: false, afterImage: false });
      return;
    }
    if (!justOpened && !ideaIdChanged) return;
    loadedIdeaIdRef.current = idea?._id;

    setActiveTab(0);
    setError('');
    setInfoNotice('');
    setConflictLatest(null);
    setConflictDeleted(false);
    setConfirmDiscardDraft(false);
    setImageError({});
    setImageBusy({ beforeImage: false, afterImage: false });

    if (idea) {
      const initial = normalizeIdeaForDialog(idea);
      original.current = initial;
      setFormData(initial);
    } else {
      original.current = undefined;
      setFormData(EMPTY_DIALOG_STATE);
    }
  }, [idea, open]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSelectChange = (e: SelectChangeEvent) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'rewardCalculationMethod' && value === '' ? undefined : value,
    }));
  };

  const optimizeImage = (
    file: File,
    maxWidth: number = 800,
    maxHeight: number = 600,
    quality: number = 0.6
  ): Promise<string> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const canvas = document.createElement('canvas');
      const img = new Image();
      let settled = false;

      const cleanup = () => {
        window.clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        URL.revokeObjectURL(objectUrl);
        canvas.width = 0;
        canvas.height = 0;
      };

      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(message));
      };

      const timer = window.setTimeout(() => {
        fail('Quá thời gian xử lý hình ảnh. Vui lòng thử tệp khác.');
      }, 15000);

      img.onerror = () => {
        fail('Tệp ảnh bị hỏng hoặc không đúng định dạng ảnh (JPG, PNG, WebP).');
      };

      img.onload = () => {
        if (settled) return;
        try {
          const ctx = canvas.getContext('2d');
          let { width, height } = img;
          if (!ctx || !width || !height) {
            fail('Không thể đọc kích thước hình ảnh.');
            return;
          }

          if (width > height) {
            if (width > maxWidth) {
              height = (height * maxWidth) / width;
              width = maxWidth;
            }
          } else if (height > maxHeight) {
            width = (width * maxHeight) / height;
            height = maxHeight;
          }

          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);

          let optimizedDataUrl = canvas.toDataURL('image/jpeg', quality);
          if (optimizedDataUrl.length > 500000) {
            optimizedDataUrl = canvas.toDataURL('image/jpeg', 0.4);
          }
          if (optimizedDataUrl.length > 300000) {
            const smallerCanvas = document.createElement('canvas');
            const smallerCtx = smallerCanvas.getContext('2d');
            smallerCanvas.width = width * 0.8;
            smallerCanvas.height = height * 0.8;
            smallerCtx?.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
            optimizedDataUrl = smallerCanvas.toDataURL('image/jpeg', 0.3);
            smallerCanvas.width = 0;
            smallerCanvas.height = 0;
          }

          settled = true;
          cleanup();
          resolve(optimizedDataUrl);
        } catch {
          fail('Lỗi khi xử lý hình ảnh. Vui lòng thử tệp khác.');
        }
      };

      img.src = objectUrl;
    });
  };

  const handleImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'beforeImage' | 'afterImage'
  ) => {
    const inputEl = e.target;
    const file = inputEl.files && inputEl.files[0];
    if (!file) return;
    const label = field === 'beforeImage' ? 'ảnh trước cải tiến' : 'ảnh sau cải tiến';

    if (file.size > 15 * 1024 * 1024) {
      setImageError(prev => ({
        ...prev,
        [field]: `Tệp ${label} vượt quá 15MB. Vui lòng chọn tệp nhỏ hơn.`,
      }));
      inputEl.value = '';
      return;
    }

    setImageBusy(prev => ({ ...prev, [field]: true }));
    setImageError(prev => ({ ...prev, [field]: undefined }));
    try {
      const optimizedDataUrl = await optimizeImage(file);
      setFormData(prev => ({ ...prev, [field]: optimizedDataUrl }));
    } catch (err: any) {
      setImageError(prev => ({
        ...prev,
        [field]: err?.message || `Không thể xử lý ${label}. Vui lòng thử lại.`,
      }));
    } finally {
      setImageBusy(prev => ({ ...prev, [field]: false }));
      inputEl.value = '';
    }
  };

  const computeConflictDiff = (latest: Idea) => {
    const base = original.current || {};
    const normalizedLatest = normalizeIdeaForDialog(latest);
    const userPatch = buildIdeaSubmitPayload(formData, base);
    const serverPatch = buildIdeaSubmitPayload(normalizedLatest, base);
    const userChangedKeys = Object.keys(userPatch).filter((k) => k !== '__v');
    const serverChangedKeys = Object.keys(serverPatch).filter((k) => k !== '__v');
    const userSet = new Set(userChangedKeys);
    const serverSet = new Set(serverChangedKeys);
    for (const imgField of ['beforeImage', 'afterImage'] as const) {
      if (String((normalizedLatest as any)[imgField] || '') !== String((base as any)[imgField] || '')) {
        if (!serverSet.has(imgField)) {
          serverChangedKeys.push(imgField);
          serverSet.add(imgField);
        }
      }
      if (String((formData as any)[imgField] || '') !== String((base as any)[imgField] || '')) {
        if (!userSet.has(imgField)) {
          userChangedKeys.push(imgField);
          userSet.add(imgField);
        }
      }
    }
    const rows = serverChangedKeys.map((field) => ({
      field,
      label: FIELD_LABELS[field] || field,
      isOverlap: userSet.has(field),
      serverVal: normalizedLatest[field as keyof Idea],
      draftVal: formData[field as keyof Idea],
    }));
    rows.sort((a, b) => Number(b.isOverlap) - Number(a.isOverlap));
    return { normalizedLatest, userChangedKeys, rows };
  };

  const handleRebaseKeepDraft = () => {
    if (!conflictLatest) return;
    const { normalizedLatest, userChangedKeys } = computeConflictDiff(conflictLatest);
    const nextForm: Partial<Idea> = { ...normalizedLatest };
    for (const key of userChangedKeys) {
      (nextForm as any)[key] = (formData as any)[key];
    }
    original.current = normalizedLatest;
    setFormData(nextForm);
    setConflictLatest(null);
    setConfirmDiscardDraft(false);
    setError('');
    setInfoNotice(
      `Đã nạp bản mới (v${conflictLatest.__v ?? 0}) và giữ lại các trường bạn đã sửa. Vui lòng kiểm tra kỹ rồi bấm Lưu.`
    );
  };

  const handleReloadDiscardDraft = () => {
    if (!conflictLatest) return;
    if (!confirmDiscardDraft) {
      setConfirmDiscardDraft(true);
      if (discardTimerRef.current) window.clearTimeout(discardTimerRef.current);
      discardTimerRef.current = window.setTimeout(() => setConfirmDiscardDraft(false), 5000);
      return;
    }
    const normalizedLatest = normalizeIdeaForDialog(conflictLatest);
    original.current = normalizedLatest;
    setFormData(normalizedLatest);
    setConflictLatest(null);
    setConfirmDiscardDraft(false);
    setError('');
    setInfoNotice(`Đã nạp bản mới nhất (v${conflictLatest.__v ?? 0}).`);
  };

  // Đang lưu thì không cho đóng: kết quả trả về trễ sẽ rơi vào ý tưởng khác vừa mở.
  const handleClose = () => {
    if (!submitting) onClose();
  };

  /** Chỉ kiểm tra số tiền vừa sửa; số tiền cũ sai quy cách không được chặn việc sửa trường khác. */
  const isEditedMoneyInvalid = (field: 'benefitValue' | 'rewardAmount'): boolean =>
    String(formData[field] ?? '').trim() !== String(original.current?.[field] ?? '').trim() &&
    isMoneyFieldInvalid(formData[field], field === 'rewardAmount');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || conflictLatest || conflictDeleted || imageBusy.beforeImage || imageBusy.afterImage) {
      return;
    }
    try {
      if (!formData.department?.trim() || !formData.idea?.trim()) {
        setActiveTab(!formData.department?.trim() ? 0 : 1);
        setError('Vui lòng nhập phòng ban và nội dung ý tưởng');
        return;
      }
      if (isEditedMoneyInvalid('benefitValue') || isEditedMoneyInvalid('rewardAmount')) {
        setActiveTab(4);
        setError(
          isEditedMoneyInvalid('benefitValue')
            ? 'Giá trị làm lợi không hợp lệ (chỉ nhập số không âm).'
            : 'Tiền thưởng phải là số nguyên không âm.'
        );
        return;
      }

      setSubmitting(true);
      setError('');
      setInfoNotice('');
      const submitData = buildIdeaSubmitPayload(formData, original.current);
      await onSave(submitData);
      onClose();
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 409 || status === 404) {
        if (err?.response?.data?.deleted || status === 404) {
          setConflictDeleted(true);
          setConflictLatest(null);
          setError('');
          return;
        }
        let latest: Idea | null = err?.response?.data?.latest || null;
        if (!latest && onFetchLatestByCode && (formData.ideaCode || idea?.ideaCode)) {
          try {
            latest = await onFetchLatestByCode(String(formData.ideaCode || idea?.ideaCode));
          } catch {
            latest = null;
          }
        }
        if (latest) {
          setConflictLatest(latest);
          setConfirmDiscardDraft(false);
          setError('');
          return;
        }
      }
      setError(err?.response?.data?.message || 'Có lỗi xảy ra');
    } finally {
      setSubmitting(false);
    }
  };

  const currentImplStatus = (formData as any).implementationStatus || '';
  const implOptions =
    currentImplStatus && !IMPLEMENTATION_STATUS_OPTIONS.includes(currentImplStatus)
      ? [currentImplStatus, ...IMPLEMENTATION_STATUS_OPTIONS]
      : IMPLEMENTATION_STATUS_OPTIONS;

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.08)',
        },
      }}
    >
      <DialogTitle
        sx={{
          px: 3,
          py: 2,
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A' }}>
            {isEdit ? 'Sửa Ý tưởng' : 'Thêm Ý tưởng Mới'}
          </Typography>
          {isEdit && formData.ideaCode && (
            <Box
              component="span"
              sx={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: '0.75rem',
                fontWeight: 600,
                px: 1,
                py: 0.25,
                borderRadius: '6px',
                bgcolor: '#F1F5F9',
                color: '#334155',
                border: '1px solid #E2E8F0',
              }}
            >
              {formData.ideaCode}
            </Box>
          )}
        </Box>
        <IconButton onClick={handleClose} disabled={submitting} size="small" aria-label="Đóng hộp thoại" sx={{ color: '#64748B' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <form onSubmit={handleSubmit}>
        <DialogContent
          sx={{
            maxHeight: '80vh',
            overflowY: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            p: 0,
          }}
        >
          {error && (
            <Alert severity="error" sx={{ mx: 3, mt: 2, borderRadius: '8px', flexShrink: 0 }}>
              {error}
            </Alert>
          )}
          {infoNotice && (
            <Alert severity="info" sx={{ mx: 3, mt: 2, borderRadius: '8px', flexShrink: 0 }} onClose={() => setInfoNotice('')}>
              {infoNotice}
            </Alert>
          )}
          {conflictDeleted && (
            <Alert severity="error" sx={{ mx: 3, mt: 2, borderRadius: '10px', flexShrink: 0 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Bản ghi đã bị xóa bởi người dùng khác
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                Ý tưởng {formData.ideaCode || ''} không còn tồn tại trên hệ thống nên không thể lưu.
                Nội dung bạn đang nhập vẫn được giữ nguyên để bạn sao chép lại nếu cần.
              </Typography>
            </Alert>
          )}
          {conflictLatest && (() => {
            const { rows } = computeConflictDiff(conflictLatest);
            return (
              <Box
                sx={{
                  mx: 3,
                  mt: 2,
                  p: 1.75,
                  borderRadius: '10px',
                  bgcolor: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  flexShrink: 0,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <WarningAmberIcon sx={{ color: '#B45309', fontSize: 20 }} />
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#92400E' }}>
                    {`Xung đột phiên bản — Bản ghi đã được cập nhật lên v${conflictLatest.__v ?? 0} (bạn mở từ v${original.current?.__v ?? 0})`}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ color: '#78350F', display: 'block', mb: 1 }}>
                  Nội dung bạn đang nhập vẫn được giữ nguyên. Đối chiếu trước khi lưu:
                </Typography>
                {rows.length > 0 && (
                  <TableContainer sx={{ maxHeight: 150, bgcolor: '#FFFFFF', borderRadius: '6px', border: '1px solid #FDE68A', mb: 1.25 }}>
                    <Table size="small" stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Trường</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Bản mới trên hệ thống</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Nội dung bạn nhập</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.map((r) => (
                          <TableRow key={r.field} hover>
                            <TableCell
                              sx={{ fontSize: '0.75rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
                              onClick={() => setActiveTab(FIELD_TAB_MAP[r.field] ?? 0)}
                            >
                              <Chip
                                size="small"
                                label={r.isOverlap ? 'Trùng' : 'Mới'}
                                color={r.isOverlap ? 'error' : 'info'}
                                variant="outlined"
                                sx={{ mr: 0.75, height: 18, fontSize: '0.65rem' }}
                              />
                              {r.label}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.75rem', color: '#0F172A' }}>
                              {formatDiffValue(r.field, r.serverVal)}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.75rem', color: r.isOverlap ? '#B45309' : '#64748B' }}>
                              {r.isOverlap ? formatDiffValue(r.field, r.draftVal) : '(bạn không sửa)'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  <Button
                    type="button"
                    size="small"
                    variant="contained"
                    onClick={handleRebaseKeepDraft}
                    sx={{ bgcolor: '#B45309', '&:hover': { bgcolor: '#92400E' }, textTransform: 'none', fontWeight: 600 }}
                  >
                    Nạp bản mới & giữ nội dung tôi sửa để đối chiếu
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="outlined"
                    color={confirmDiscardDraft ? 'error' : 'inherit'}
                    onClick={handleReloadDiscardDraft}
                    sx={{
                      bgcolor: '#FFFFFF',
                      borderColor: confirmDiscardDraft ? '#DC2626' : '#CBD5E1',
                      color: confirmDiscardDraft ? '#DC2626' : '#475569',
                      textTransform: 'none',
                    }}
                  >
                    {confirmDiscardDraft ? 'Xác nhận bỏ nội dung tôi sửa?' : 'Nạp bản mới (bỏ sửa của tôi)'}
                  </Button>
                </Box>
              </Box>
            );
          })()}

          {/* Underline Tabs */}
          <Box sx={{ borderBottom: '1px solid #E2E8F0', bgcolor: '#F8FAFC', px: 2 }}>
            <Tabs
              value={activeTab}
              onChange={(_, newValue) => setActiveTab(newValue)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{
                minHeight: 44,
                '& .MuiTab-root': {
                  textTransform: 'none',
                  fontWeight: 500,
                  fontSize: '0.875rem',
                  minHeight: 44,
                  color: '#64748B',
                  px: 2,
                  '&.Mui-selected': {
                    fontWeight: 600,
                    color: '#1D4ED8',
                  },
                },
                '& .MuiTabs-indicator': {
                  height: 2,
                  bgcolor: '#1D4ED8',
                },
              }}
            >
              <Tab label="Thông tin cơ bản" />
              <Tab label="Nội dung ý tưởng" />
              <Tab label="Hình ảnh" />
              <Tab label="Triển khai" />
              <Tab label="Khen thưởng" />
              <Tab label="Bổ sung" />
            </Tabs>
          </Box>

          {/* Tab Panels */}
          <Box sx={{ flex: 1, overflowY: 'auto', p: 3 }}>
            {/* Tab 0: Thông tin cơ bản */}
            {activeTab === 0 && (
              <Grid container spacing={2.25}>
                <Grid item xs={12} sm={5}>
                  <TextField
                    name="ideaCode"
                    label="Mã ý tưởng"
                    value={formData.ideaCode || ''}
                    disabled
                    fullWidth
                    size="small"
                    helperText={isEdit ? 'Mã định danh cố định' : 'Hệ thống tự cấp mã khi lưu'}
                  />
                </Grid>
                <Grid item xs={12} sm={7}>
                  <TextField
                    name="fullName"
                    label="Họ và tên"
                    value={formData.fullName || ''}
                    onChange={handleTextChange}
                    required
                    fullWidth
                    size="small"
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth required size="small">
                    <InputLabel>Phòng ban</InputLabel>
                    <Select
                      name="department"
                      value={formData.department || ''}
                      onChange={handleSelectChange}
                      label="Phòng ban"
                    >
                      {(() => {
                        const opts = getDepartmentOptions(formData.department);
                        const list =
                          formData.department && !opts.includes(formData.department)
                            ? [...opts, formData.department]
                            : opts;
                        return list.map(dept => (
                          <MenuItem key={dept} value={dept} disabled={isRetiredDepartment(dept)}>
                            {dept}
                          </MenuItem>
                        ));
                      })()}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Trạng thái</InputLabel>
                    <Select
                      name="status"
                      value={formData.status || IdeaStatus.DE_NGHI_MOI}
                      onChange={handleSelectChange}
                      label="Trạng thái"
                    >
                      {Object.values(IdeaStatus).map(status => (
                        <MenuItem key={status} value={status}>
                          {IdeaStatusLabels[status]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Phân loại lao động</InputLabel>
                    <Select
                      name="laborType"
                      value={formData.laborType || ''}
                      onChange={handleSelectChange}
                      label="Phân loại lao động"
                    >
                      <MenuItem value="">Chưa phân loại</MenuItem>
                      <MenuItem value="Lao động trực tiếp">Lao động trực tiếp</MenuItem>
                      <MenuItem value="Lao động gián tiếp">Lao động gián tiếp</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    name="note"
                    label="Ghi chú"
                    value={formData.note || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={3}
                    placeholder="Ghi chú thẩm định hoặc lưu ý xử lý..."
                  />
                </Grid>
              </Grid>
            )}

            {/* Tab 1: Nội dung ý tưởng */}
            {activeTab === 1 && (
              <Grid container spacing={2.25}>
                <Grid item xs={12}>
                  <TextField
                    name="idea"
                    label="Ý tưởng"
                    value={formData.idea || ''}
                    onChange={handleTextChange}
                    required
                    fullWidth
                    multiline
                    rows={4}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    name="solution"
                    label="Thực trạng"
                    value={formData.solution || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={4}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    name="benefit"
                    label="Giải pháp"
                    value={formData.benefit || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={4}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    name="benefitOutcome"
                    label="Lợi ích mang lại"
                    value={(formData as any).benefitOutcome || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={3}
                  />
                </Grid>
              </Grid>
            )}

            {/* Tab 2: Hình ảnh */}
            {activeTab === 2 && (
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2.5 }}>
                {/* Trước cải tiến */}
                <Paper
                  variant="outlined"
                  sx={{
                    p: 2.25,
                    borderRadius: '10px',
                    borderColor: (formData as any).beforeImage ? '#93C5FD' : '#CBD5E1',
                    borderStyle: (formData as any).beforeImage ? 'solid' : 'dashed',
                    bgcolor: (formData as any).beforeImage ? '#FFFFFF' : '#F8FAFC',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 0.5 }}>
                    Hình ảnh trước cải tiến
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B', mb: 1.5 }}>
                    Ảnh hiện trạng (~800×600px, tối đa 15MB, tự động nén tối ưu)
                  </Typography>
                  <Button
                    variant="outlined"
                    component="label"
                    size="small"
                    disabled={imageBusy.beforeImage}
                    startIcon={imageBusy.beforeImage ? <CircularProgress size={14} /> : <CloudUploadOutlined fontSize="small" />}
                    sx={{ mb: 1.5 }}
                  >
                    {imageBusy.beforeImage ? 'Đang xử lý ảnh...' : 'Tải lên Hình ảnh Trước'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={e => handleImageChange(e, 'beforeImage')}
                    />
                  </Button>
                  {imageError.beforeImage && (
                    <Alert severity="error" sx={{ py: 0.25, mb: 1.5, fontSize: '0.75rem', borderRadius: '8px' }}>
                      {imageError.beforeImage}
                    </Alert>
                  )}
                  {(formData as any).beforeImage && (
                    <Box sx={{ mt: 'auto' }}>
                      <img
                        src={(formData as any).beforeImage}
                        alt="Hình ảnh trước"
                        onClick={() =>
                          handleImageClick((formData as any).beforeImage, 'Hình ảnh trước cải tiến')
                        }
                        style={{
                          width: '100%',
                          height: '200px',
                          objectFit: 'contain',
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          backgroundColor: '#F8FAFC',
                          cursor: 'pointer',
                        }}
                      />
                      <Button
                        size="small"
                        color="error"
                        fullWidth
                        sx={{ mt: 1 }}
                        onClick={() => setFormData(prev => ({ ...prev, beforeImage: '' }))}
                      >
                        Xóa hình ảnh
                      </Button>
                    </Box>
                  )}
                </Paper>

                {/* Sau cải tiến */}
                <Paper
                  variant="outlined"
                  sx={{
                    p: 2.25,
                    borderRadius: '10px',
                    borderColor: (formData as any).afterImage ? '#6EE7B7' : '#CBD5E1',
                    borderStyle: (formData as any).afterImage ? 'solid' : 'dashed',
                    bgcolor: (formData as any).afterImage ? '#FFFFFF' : '#F8FAFC',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#0F172A', mb: 0.5 }}>
                    Hình ảnh sau cải tiến
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B', mb: 1.5 }}>
                    Ảnh kết quả sau thực hiện (~800×600px, tối đa 15MB, tự động nén tối ưu)
                  </Typography>
                  <Button
                    variant="outlined"
                    component="label"
                    size="small"
                    disabled={imageBusy.afterImage}
                    startIcon={imageBusy.afterImage ? <CircularProgress size={14} /> : <CloudUploadOutlined fontSize="small" />}
                    sx={{ mb: 1.5 }}
                  >
                    {imageBusy.afterImage ? 'Đang xử lý ảnh...' : 'Tải lên Hình ảnh Sau'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={e => handleImageChange(e, 'afterImage')}
                    />
                  </Button>
                  {imageError.afterImage && (
                    <Alert severity="error" sx={{ py: 0.25, mb: 1.5, fontSize: '0.75rem', borderRadius: '8px' }}>
                      {imageError.afterImage}
                    </Alert>
                  )}
                  {(formData as any).afterImage && (
                    <Box sx={{ mt: 'auto' }}>
                      <img
                        src={(formData as any).afterImage}
                        alt="Hình ảnh sau"
                        onClick={() =>
                          handleImageClick((formData as any).afterImage, 'Hình ảnh sau cải tiến')
                        }
                        style={{
                          width: '100%',
                          height: '200px',
                          objectFit: 'contain',
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          backgroundColor: '#F8FAFC',
                          cursor: 'pointer',
                        }}
                      />
                      <Button
                        size="small"
                        color="error"
                        fullWidth
                        sx={{ mt: 1 }}
                        onClick={() => setFormData(prev => ({ ...prev, afterImage: '' }))}
                      >
                        Xóa hình ảnh
                      </Button>
                    </Box>
                  )}
                </Paper>
              </Box>
            )}

            {/* Tab 3: Triển khai */}
            {activeTab === 3 && (
              <Grid container spacing={2.25}>
                <Grid item xs={12}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Phòng ban triển khai</InputLabel>
                    <Select
                      multiple
                      name="implementationDepartment"
                      value={
                        (formData.implementationDepartment
                          ? (formData.implementationDepartment as string)
                            .split(',')
                            .map(s => s.trim())
                            .filter(Boolean)
                          : []) as any
                      }
                      onChange={e => {
                        const value = e.target.value as string[] | string;
                        const valuesArray = (Array.isArray(value) ? value : [value]).filter(Boolean);
                        setFormData(prev => ({
                          ...prev,
                          implementationDepartment: valuesArray.join(', '),
                        }));
                      }}
                      renderValue={selected => {
                        const list = (Array.isArray(selected) ? selected : [selected]) as string[];
                        return (
                          <Box sx={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                            {list.join(', ')}
                          </Box>
                        );
                      }}
                      label="Phòng ban triển khai"
                    >
                      {getDepartmentOptions(
                        (formData.implementationDepartment
                          ? (formData.implementationDepartment as string)
                            .split(',')
                            .map(s => s.trim())
                            .filter(Boolean)
                          : []) as string[]
                      ).map(dept => (
                        <MenuItem key={dept} value={dept} disabled={isRetiredDepartment(dept)}>
                          {dept}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Trạng thái triển khai</InputLabel>
                    <Select
                      name="implementationStatus"
                      value={currentImplStatus}
                      onChange={e =>
                        setFormData(prev => ({
                          ...prev,
                          implementationStatus: e.target.value,
                        }))
                      }
                      label="Trạng thái triển khai"
                    >
                      <MenuItem value="">
                        <em>Chưa đặt trạng thái</em>
                      </MenuItem>
                      {implOptions.map(opt => (
                        <MenuItem key={opt} value={opt}>
                          {opt}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="expectedCompletionDate"
                    label="Hạn dự kiến hoàn thành"
                    type="date"
                    size="small"
                    value={toVietnamDateStr(formData.expectedCompletionDate)}
                    onChange={e => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        expectedCompletionDate: value ? new Date(value) : undefined,
                      }));
                    }}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="netReserveStatus"
                    label="Trạng thái duy trì/mở rộng"
                    value={(formData as any).netReserveStatus || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={2}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="reasonNote"
                    label="Ghi chú lý do (Dừng/Hủy)"
                    value={(formData as any).reasonNote || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={2}
                  />
                </Grid>
              </Grid>
            )}

            {/* Tab 4: Khen thưởng */}
            {activeTab === 4 && (
              <Grid container spacing={2.25}>
                <Grid item xs={12}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Tình trạng khen thưởng</InputLabel>
                    <Select
                      multiple
                      name="rewardStatuses"
                      value={(formData.rewardStatuses || []).map((s: any) => s)}
                      onChange={(e: any) => {
                        const value = e.target.value;
                        let newValue: string[] = [];
                        if (Array.isArray(value)) {
                          const selected50k = value.filter(
                            (v: string) =>
                              v === 'CHO_KHEN_THUONG_50K' || v === 'DA_KHEN_THUONG_50K'
                          );
                          const selected20 = value.filter(
                            (v: string) =>
                              v === 'CHO_KHEN_THUONG_20' || v === 'DA_KHEN_THUONG_20'
                          );
                          newValue = [...selected50k.slice(-1), ...selected20.slice(-1)];
                        }
                        setFormData(prev => ({
                          ...prev,
                          rewardStatuses: newValue as any,
                        }));
                      }}
                      label="Tình trạng khen thưởng"
                      renderValue={selected => (
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                          {((selected as string[]) || []).map(value => (
                            <Chip
                              key={value}
                              label={RewardStatusLabels[value as RewardStatus] || value}
                              size="small"
                              sx={{ height: 22, fontWeight: 600, fontSize: '0.75rem' }}
                            />
                          ))}
                        </Box>
                      )}
                    >
                      {Object.values(RewardStatus).map(status => (
                        <MenuItem key={status} value={status}>
                          {RewardStatusLabels[status]}
                        </MenuItem>
                      ))}
                    </Select>
                    <Typography variant="caption" sx={{ color: '#64748B', mt: 0.5 }}>
                      Mỗi nhóm thưởng (50.000đ và 20% A3) chỉ áp dụng một trạng thái tại một thời điểm.
                    </Typography>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="benefitValue"
                    label="Giá trị làm lợi (VND)"
                    type="text"
                    size="small"
                    value={formData.benefitValue ?? ''}
                    onChange={handleTextChange}
                    fullWidth
                    placeholder="Để trống nếu chưa ghi nhận"
                    error={isMoneyFieldInvalid(formData.benefitValue, false)}
                    inputProps={{ inputMode: 'decimal' }}
                    helperText={formatMoneyHelper(formData.benefitValue, false, 'có thể nhập phần lẻ')}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="rewardAmount"
                    label="Tiền thưởng (VND)"
                    type="text"
                    size="small"
                    value={formData.rewardAmount ?? ''}
                    onChange={handleTextChange}
                    fullWidth
                    placeholder="Để trống nếu chưa ghi nhận"
                    error={isMoneyFieldInvalid(formData.rewardAmount, true)}
                    inputProps={{ inputMode: 'numeric' }}
                    helperText={formatMoneyHelper(formData.rewardAmount, true, 'số nguyên không âm')}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="rewardApprovalDate"
                    label="Ngày duyệt khen thưởng"
                    type="datetime-local"
                    size="small"
                    value={toVietnamDateTimeLocalValue(formData.rewardApprovalDate)}
                    onChange={e => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        rewardApprovalDate: value ? parseVietnamDateTimeLocal(value) : undefined,
                      }));
                    }}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    helperText="Theo giờ Việt Nam (GMT+7)"
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="reward-calculation-method-label">Phương thức tính thưởng</InputLabel>
                    <Select
                      labelId="reward-calculation-method-label"
                      name="rewardCalculationMethod"
                      value={formData.rewardCalculationMethod || ''}
                      onChange={handleSelectChange}
                      label="Phương thức tính thưởng"
                    >
                      <MenuItem value="">
                        <em>— Chưa áp dụng (để trống) —</em>
                      </MenuItem>
                      {Object.values(RewardCalculationMethod).map(method => (
                        <MenuItem key={method} value={method}>
                          {RewardCalculationMethodLabels[method]}
                        </MenuItem>
                      ))}
                    </Select>
                    <FormHelperText>Chọn “Chưa áp dụng” để xóa phương thức tính thưởng hiện tại.</FormHelperText>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    name="signedDate"
                    label="Ngày ký duyệt"
                    type="date"
                    size="small"
                    value={toVietnamDateStr(formData.signedDate)}
                    onChange={e => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        signedDate: value ? new Date(value) : undefined,
                      }));
                    }}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
              </Grid>
            )}

            {/* Tab 5: Bổ sung */}
            {activeTab === 5 && (
              <Grid container spacing={2.25}>
                <Grid item xs={12}>
                  <TextField
                    name="resourcesUsed"
                    label="Nguồn lực sử dụng"
                    value={(formData as any).resourcesUsed || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={3}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    name="calculationDescription"
                    label="Mô tả cách tính"
                    value={(formData as any).calculationDescription || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={3}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    name="scalingOpportunity"
                    label="Cơ hội nhân rộng phát triển"
                    value={(formData as any).scalingOpportunity || ''}
                    onChange={handleTextChange}
                    fullWidth
                    multiline
                    rows={3}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Divider sx={{ my: 0.5 }} />
                  <Typography variant="subtitle2" fontWeight={700} color="#0F172A" sx={{ mt: 1.5, mb: 1 }}>
                    Truyền thông Facebook
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={4} sx={{ display: 'flex', alignItems: 'center' }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={Boolean(formData.fbPosted)}
                        onChange={e => {
                          const checked = e.target.checked;
                          setFormData(prev => ({
                            ...prev,
                            fbPosted: checked,
                            fbPostedDate:
                              checked && !prev.fbPostedDate ? new Date() : prev.fbPostedDate,
                          }));
                        }}
                      />
                    }
                    label="Đã đăng Facebook"
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    name="fbPostedDate"
                    label="Ngày đăng Facebook"
                    type="date"
                    size="small"
                    value={toVietnamDateStr(formData.fbPostedDate)}
                    onChange={e => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        fbPostedDate: value ? new Date(value) : undefined,
                      }));
                    }}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    name="fbPostUrl"
                    label="Link bài Facebook"
                    size="small"
                    placeholder="https://facebook.com/..."
                    value={formData.fbPostUrl || ''}
                    onChange={handleTextChange}
                    fullWidth
                  />
                </Grid>
              </Grid>
            )}
          </Box>

          {/* Sticky Footer */}
          <Box
            sx={{
              px: 3,
              py: 1.75,
              borderTop: '1px solid #E2E8F0',
              bgcolor: '#F8FAFC',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 1.5,
            }}
          >
            <Button
              onClick={handleClose}
              disabled={submitting}
              variant="outlined"
              sx={{ color: '#475569', borderColor: '#CBD5E1', px: 2.5 }}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="contained"
              color="primary"
              disabled={submitting || Boolean(conflictLatest) || conflictDeleted || imageBusy.beforeImage || imageBusy.afterImage}
              startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : undefined}
              sx={{ px: 3 }}
            >
              {conflictDeleted
                ? 'Không thể lưu (đã bị xóa)'
                : submitting
                  ? 'Đang lưu...'
                  : isEdit
                    ? infoNotice && original.current?.__v !== undefined
                      ? `Lưu với phiên bản v${original.current.__v}`
                      : 'Cập nhật'
                    : 'Thêm mới'}
            </Button>
          </Box>
        </DialogContent>
      </form>

      <ImageLightbox
        open={lightboxOpen}
        imageUrl={lightboxImage}
        title={lightboxTitle}
        onClose={handleCloseLightbox}
      />
    </Dialog>
  );
};

export default IdeaDialog;
