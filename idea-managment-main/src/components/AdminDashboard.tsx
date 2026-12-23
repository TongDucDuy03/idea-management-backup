import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Button,
  Typography,
  Paper,
  TextField,
  IconButton,
  Alert,
  Grid,
  Card,
  CardContent,
  Divider,
  Tooltip,
  Menu,
  MenuItem,
  Select,
  SelectChangeEvent,
  Checkbox,
  ListItemText,
  FormControlLabel,
  DialogContent,
  DialogActions,
  ToggleButton,
  ToggleButtonGroup,
  useMediaQuery,
  useTheme,
  Drawer,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Collapse,
  Tabs,
  Tab,
  InputAdornment,
  Chip,
  Snackbar,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import {
  ViewList as ViewListIcon,
  ViewModule as ViewModuleIcon,
  FilterList as FilterListIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Close as CloseIcon,
  VisibilityOutlined as VisibilityOutlinedIcon,
  EditOutlined as EditOutlinedIcon,
  DeleteOutline as DeleteOutlineIcon,
  FileDownload as FileDownloadIcon,
  Upload as UploadIcon,
  Add as AddIcon,
  History as HistoryIcon,
  MoreHoriz as MoreHorizIcon,
  OpenInNew as OpenInNewIcon,
  ViewColumn as ViewColumnIcon,
  Search as SearchIcon,
  KeyboardArrowDown as KeyboardArrowDownIcon,
  KeyboardArrowUp as KeyboardArrowUpIcon,
  EmojiEvents as EmojiEventsIcon,
  Sync as SyncIcon,
} from '@mui/icons-material';
import {
  Idea,
  IdeaStatus,
  IdeaStatusLabels,
  RewardStatus,
  RewardStatusLabels,
  RewardCalculationMethod,
  RewardCalculationMethodLabels,
} from '../types';
import IdeaDialog from './IdeaDialog';
import IdeaHistoryTimeline from './IdeaHistoryTimeline';
import ExportReportDialog from './ExportReportDialog';
import ImageLightbox from './ImageLightbox';
import RewardStatusDialog from './RewardStatusDialog';
import ImportDialog from './ImportDialog';
import RaceConfigDialog from './RaceConfigDialog';
import SheetSyncDialog from './SheetSyncDialog';
import api, { clearSession } from '../api/config';
import { loadDashboardIdeas } from '../utils/dashboardIdeas';
import {
  parseCleanIdeaPreview,
  formatCleanIdeaDetailText,
  formatVietnamDate,
  formatVietnamDateTime,
  toVietnamDateStr,
} from '../utils/ideaTextParser';
import { formatNullableVnd, hasNumericValue } from '../utils/excelExport';

// ==========================================
// Module-level Constants & Pure Helpers
// ==========================================

interface AdminDashboardProps {
  isViewOnly?: boolean;
}

type TableViewPreset = 'overview' | 'implementation' | 'reward' | 'all' | 'custom';

export type ImplementationStatusValue =
  | ''
  | 'Đề xuất mới'
  | 'Xem xét'
  | 'Phê duyệt'
  | 'Phản hồi phê duyệt'
  | 'Đang triển khai'
  | 'Lập báo cáo A3'
  | 'Phê duyệt khen thưởng'
  | 'Đã khen thưởng'
  | 'Không đạt';

const IMPLEMENTATION_STATUS_OPTIONS: Exclude<ImplementationStatusValue, ''>[] = [
  'Đề xuất mới',
  'Xem xét',
  'Phê duyệt',
  'Phản hồi phê duyệt',
  'Đang triển khai',
  'Lập báo cáo A3',
  'Phê duyệt khen thưởng',
  'Đã khen thưởng',
  'Không đạt',
];

const EMPTY_REWARD_STATUSES: RewardStatus[] = [];

const REWARD_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLScTqJZj1hTAM8WfUBgDOpeRjeowezkSnkM6PZB3l8MxmIidIw/viewform';
const REWARD_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1rRjAAa-mq4txuOYFD3rbTDB-eMJx4wJcpop0uG0OtN8/edit?gid=1257837877#gid=1257837877';

const ALL_COLUMN_FIELDS = [
  'ideaCode',
  'fullName',
  'department',
  'idea',
  'solution',
  'benefit',
  'benefitOutcome',
  'resourcesUsed',
  'calculationDescription',
  'scalingOpportunity',
  'beforeImage',
  'afterImage',
  'status',
  'rewardStatuses',
  'submissionDate',
  'implementationDepartment',
  'note',
  'benefitValue',
  'rewardAmount',
  'rewardApprovalDate',
  'rewardCalculationMethod',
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
  'actions',
] as const;

const GROUPED_COLUMN_FIELDS = [
  'submitterSummary',
  'ideaSummary',
  'implementationSummary',
  'valueSummary',
] as const;

const ALL_GRID_COLUMN_FIELDS = [...ALL_COLUMN_FIELDS, ...GROUPED_COLUMN_FIELDS];

const VIEW_ONLY_FIELDS = new Set<string>([
  'ideaCode',
  'fullName',
  'department',
  'idea',
  'status',
  'rewardStatuses',
  'rewardCalculationMethod',
  'beforeImage',
  'afterImage',
  'note',
]);

const COLUMN_MENU_LABELS: Record<string, string> = {
  ideaCode: 'Mã ý tưởng',
  fullName: 'Họ và tên',
  department: 'Đơn vị',
  idea: 'Ý tưởng',
  solution: 'Thực trạng',
  benefit: 'Giải pháp',
  benefitOutcome: 'Lợi ích mang lại',
  resourcesUsed: 'Nguồn lực sử dụng',
  calculationDescription: 'Mô tả cách tính',
  scalingOpportunity: 'Cơ hội nhân rộng phát triển',
  beforeImage: 'Hình ảnh trước',
  afterImage: 'Hình ảnh sau',
  status: 'Trạng thái',
  rewardStatuses: 'Tình trạng khen thưởng',
  submissionDate: 'Thời gian nộp',
  implementationDepartment: 'Phòng ban triển khai',
  note: 'Ghi chú',
  benefitValue: 'Giá trị làm lợi (VND)',
  rewardAmount: 'Tiền thưởng (VND)',
  rewardApprovalDate: 'Ngày duyệt khen thưởng',
  rewardCalculationMethod: 'Phương thức tính thưởng',
  implementationStatus: 'Trạng thái triển khai',
  expectedCompletionDate: 'Hạn dự kiến hoàn thành',
  netReserveStatus: 'Trạng thái duy trì/mở rộng',
  reasonNote: 'Ghi chú lý do (Dừng/Hủy)',
  laborType: 'Phân loại lao động',
  signedDate: 'Ngày ký duyệt',
  fbPosted: 'Đã đăng FB',
  fbPostedDate: 'Ngày đăng FB',
  fbPostUrl: 'Link bài FB',
  isPaid: 'Đã thanh toán',
  actions: 'Thao tác',
};

const ADMIN_TRACKING_COLUMNS: GridColDef[] = [
  { field: 'laborType', headerName: COLUMN_MENU_LABELS.laborType, width: 180 },
  { field: 'signedDate', headerName: COLUMN_MENU_LABELS.signedDate, width: 145,
    valueGetter: ({ value }) => toVietnamDateStr(value) },
  { field: 'fbPosted', headerName: COLUMN_MENU_LABELS.fbPosted, width: 125,
    valueGetter: ({ value }) => value ? 'Có' : 'Không' },
  { field: 'fbPostedDate', headerName: COLUMN_MENU_LABELS.fbPostedDate, width: 145,
    valueGetter: ({ value }) => toVietnamDateStr(value) },
  { field: 'fbPostUrl', headerName: COLUMN_MENU_LABELS.fbPostUrl, width: 240 },
  { field: 'isPaid', headerName: COLUMN_MENU_LABELS.isPaid, width: 145,
    valueGetter: ({ value }) => value ? 'Có' : 'Không' },
];

interface BadgeTone {
  dot: string;
  bg: string;
  text: string;
  border: string;
}

// 6 Semantic Status Tone Groups (VICO Precision Design System)
const SEMANTIC_TONES = {
  inbox: { dot: '#2563EB', bg: '#EFF6FF', text: '#1E40AF', border: '#BFDBFE' },
  review: { dot: '#D97706', bg: '#FFFBEB', text: '#92400E', border: '#FDE68A' },
  execution: { dot: '#0284C7', bg: '#F0F9FF', text: '#075985', border: '#BAE6FD' },
  success: { dot: '#059669', bg: '#ECFDF5', text: '#065F46', border: '#A7F3D0' },
  archived: { dot: '#64748B', bg: '#F8FAFC', text: '#334155', border: '#CBD5E1' },
  rejected: { dot: '#DC2626', bg: '#FEF2F2', text: '#991B1B', border: '#FECACA' },
} as const;

const STATUS_TONES: Record<IdeaStatus, BadgeTone> = {
  [IdeaStatus.DE_NGHI_MOI]: SEMANTIC_TONES.inbox,
  [IdeaStatus.XEM_XET]: SEMANTIC_TONES.review,
  [IdeaStatus.CHO_PHE_DUYET]: SEMANTIC_TONES.review,
  [IdeaStatus.TRIEN_KHAI]: SEMANTIC_TONES.execution,
  [IdeaStatus.BAO_CAO_A3]: SEMANTIC_TONES.execution,
  [IdeaStatus.KHEN_THUONG]: SEMANTIC_TONES.success,
  [IdeaStatus.DONE]: SEMANTIC_TONES.success,
  [IdeaStatus.LUU_Y_TUONG]: SEMANTIC_TONES.archived,
  [IdeaStatus.KHONG_PHU_HOP]: SEMANTIC_TONES.rejected,
  [IdeaStatus.REJECTED]: SEMANTIC_TONES.rejected,
};

const getImplementationStatusTone = (status: string): BadgeTone => {
  switch (status) {
    case 'Đề xuất mới':
      return SEMANTIC_TONES.inbox;
    case 'Xem xét':
    case 'Phản hồi phê duyệt':
      return SEMANTIC_TONES.review;
    case 'Phê duyệt':
    case 'Đang triển khai':
    case 'Lập báo cáo A3':
      return SEMANTIC_TONES.execution;
    case 'Phê duyệt khen thưởng':
    case 'Đã khen thưởng':
      return SEMANTIC_TONES.success;
    case 'Không đạt':
      return SEMANTIC_TONES.rejected;
    default:
      return SEMANTIC_TONES.archived;
  }
};

const normalizeIdeaStatus = (rawStatus: unknown): IdeaStatus => {
  if (Object.values(IdeaStatus).includes(rawStatus as IdeaStatus)) {
    return rawStatus as IdeaStatus;
  }
  const statusStr = String(rawStatus || '');
  if (statusStr === 'pending') return IdeaStatus.DE_NGHI_MOI;
  if (statusStr === 'rejected') return IdeaStatus.REJECTED;
  if (statusStr === 'noted') return IdeaStatus.LUU_Y_TUONG;
  if (statusStr === 'approved') return IdeaStatus.TRIEN_KHAI;
  return IdeaStatus.DE_NGHI_MOI;
};

const normalizeSearchText = (text: string): string =>
  (text || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const parseFieldFromIdea = (ideaText: string | undefined, key: 'Giải pháp' | 'Lợi ích'): string => {
  if (!ideaText) return '';
  const lines = ideaText.split(/\n+/);
  const line = lines.find((l) => l.trim().toLowerCase().startsWith(key.toLowerCase())) || '';
  return line.replace(/^.*?:\s*/, '').trim();
};

const getPureIdeaText = (ideaText: string | undefined): string => {
  if (!ideaText) return '';
  const lines = ideaText.split(/\n+/);
  const filtered = lines.filter((l) => {
    const t = l.trim().toLowerCase();
    return !(t.startsWith('giải pháp:') || t.startsWith('lợi ích:'));
  });
  return filtered.join('\n').trim();
};

const truncateTextToMaxLines = (text: string | undefined, maxLines = 4, maxChars = 280): string => {
  if (!text) return '';
  const lines = text.split('\n');
  if (lines.length > maxLines) {
    return lines.slice(0, maxLines).join('\n') + '...';
  }
  if (text.length > maxChars) {
    return text.slice(0, maxChars) + '...';
  }
  return text;
};

const formatCurrency = (value: unknown): string => {
  const numericValue = Number(value) || 0;
  return numericValue > 0 ? `${numericValue.toLocaleString('vi-VN')}\u00A0đ` : '—';
};

const resolveImageUrl = (
  rawField: unknown,
  urlField: unknown,
  pathField: unknown
): string | null => {
  const isBase64 = typeof rawField === 'string' && rawField.startsWith('data:image');
  const resolved =
    (isBase64 ? rawField : null) ||
    (typeof urlField === 'string' && urlField ? urlField : null) ||
    (typeof pathField === 'string' && pathField ? `${window.location.origin}${pathField}` : null) ||
    (typeof rawField === 'string' && rawField ? rawField : null);
  return resolved || null;
};

const ideaCodeBadgeSx = {
  display: 'block',
  fontVariantNumeric: 'tabular-nums',
  fontSize: '0.72rem',
  fontWeight: 600,
  color: '#1D4ED8',
  lineHeight: 1.4,
  whiteSpace: 'normal',
  wordBreak: 'normal',
  overflowWrap: 'anywhere',
  textAlign: 'left',
} as const;

const staticFilterLabelSx = {
  display: 'block',
  fontSize: '0.71875rem',
  fontWeight: 500,
  color: '#475569',
  lineHeight: 1.3,
  mb: 0.5,
} as const;

const compactInputSx = {
  '& .MuiOutlinedInput-root': {
    height: 34,
    fontSize: '0.8125rem',
    backgroundColor: '#FFFFFF',
  },
  '& .MuiOutlinedInput-input': {
    py: 0.5,
  },
} as const;

// ==========================================
// Module-level Memoized Cell Components
// ==========================================

const renderLozengePill = (
  label: string,
  tone: BadgeTone,
  onClick?: (e: React.MouseEvent<HTMLElement>) => void
) => (
  <Box
    component={onClick ? 'button' : 'span'}
    type={onClick ? 'button' : undefined}
    title={label}
    onClick={onClick}
    sx={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 0.625,
      height: 24,
      px: 1,
      maxWidth: '100%',
      borderRadius: '999px',
      backgroundColor: tone.bg,
      color: tone.text,
      border: `1px solid ${tone.border}`,
      fontFamily: 'inherit',
      fontSize: '0.75rem',
      fontWeight: 600,
      lineHeight: 1,
      textAlign: 'left',
      cursor: onClick ? 'pointer' : 'default',
      transition: 'filter 120ms ease, border-color 120ms ease',
      ...(onClick && {
        '&:hover': {
          filter: 'brightness(0.96)',
        },
        '&:focus-visible': {
          outline: '2px solid #2563EB',
          outlineOffset: '2px',
        },
      }),
    }}
  >
    <Box
      component="span"
      sx={{
        width: 6,
        height: 6,
        borderRadius: '50%',
        backgroundColor: tone.dot,
        flexShrink: 0,
      }}
    />
    <Box
      component="span"
      sx={{
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </Box>
  </Box>
);

interface StatusCellProps {
  row: Idea;
  isViewOnly: boolean;
  onStatusChange: (id: string, status: IdeaStatus) => void;
}

const StatusCell = React.memo<StatusCellProps>(({ row, isViewOnly, onStatusChange }) => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const normalizedStatus = normalizeIdeaStatus(row.status);
  const tone = STATUS_TONES[normalizedStatus] || SEMANTIC_TONES.archived;

  const handleOpen = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    setAnchorEl(e.currentTarget);
  };

  const handleClose = () => setAnchorEl(null);

  const selectStatus = (status: IdeaStatus) => {
    onStatusChange(row._id, status);
    handleClose();
  };

  if (isViewOnly) {
    return renderLozengePill(IdeaStatusLabels[normalizedStatus], tone);
  }

  return (
    <>
      {renderLozengePill(IdeaStatusLabels[normalizedStatus], tone, handleOpen)}
      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        onClick={(e) => e.stopPropagation()}
      >
        {Object.values(IdeaStatus).map((status) => (
          <MenuItem
            key={status}
            selected={status === normalizedStatus}
            onClick={() => selectStatus(status)}
            sx={{ fontSize: '0.8125rem' }}
          >
            {IdeaStatusLabels[status]}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
});
StatusCell.displayName = 'StatusCell';

interface ImplementationStatusCellProps {
  row: Idea;
  isViewOnly: boolean;
  onImplementationStatusChange: (id: string, status: ImplementationStatusValue) => void;
}

const ImplementationStatusCell = React.memo<ImplementationStatusCellProps>(
  ({ row, isViewOnly, onImplementationStatusChange }) => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);

    const current = ((row as any).implementationStatus as string) || '';
    const tone = getImplementationStatusTone(current);

    const handleOpen = (e: React.MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      setAnchorEl(e.currentTarget);
    };

    const handleClose = () => setAnchorEl(null);

    const selectImplementationStatus = (status: ImplementationStatusValue) => {
      onImplementationStatusChange(row._id, status);
      handleClose();
    };

    if (isViewOnly) {
      if (!current) {
        return (
          <Typography variant="caption" sx={{ color: '#64748B' }}>
            —
          </Typography>
        );
      }
      return (
        <Box
          component="span"
          title={current}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.75,
            maxWidth: '100%',
            fontSize: '0.75rem',
            fontWeight: 500,
            color: '#1E293B',
          }}
        >
          <Box
            component="span"
            sx={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              backgroundColor: tone.dot,
              flexShrink: 0,
            }}
          />
          <Box
            component="span"
            sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {current}
          </Box>
        </Box>
      );
    }

    return (
      <>
        <Box
          component="button"
          type="button"
          title={current || undefined}
          onClick={handleOpen}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.625,
            height: 24,
            px: current ? 0.75 : 0.875,
            mx: current ? -0.75 : 0,
            maxWidth: '100%',
            borderRadius: '6px',
            backgroundColor: 'transparent',
            border: current ? '1px solid transparent' : '1px dashed #CBD5E1',
            color: current ? '#1E293B' : '#64748B',
            fontFamily: 'inherit',
            fontSize: '0.75rem',
            fontWeight: 500,
            lineHeight: 1.2,
            cursor: 'pointer',
            textAlign: 'left',
            transition: 'background-color 120ms ease, border-color 120ms ease',
            '&:hover': {
              backgroundColor: '#F1F5F9',
              borderColor: '#CBD5E1',
            },
            '&:focus-visible': {
              outline: '2px solid #2563EB',
              outlineOffset: '2px',
            },
          }}
        >
          {current && (
            <Box
              component="span"
              sx={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: tone.dot,
                flexShrink: 0,
              }}
            />
          )}
          <Box
            component="span"
            sx={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {current || 'Chọn trạng thái'}
          </Box>
          <KeyboardArrowDownIcon
            aria-hidden="true"
            sx={{ fontSize: 14, color: '#64748B', flexShrink: 0 }}
          />
        </Box>
        <Menu
          anchorEl={anchorEl}
          open={open}
          onClose={handleClose}
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem
            onClick={() => selectImplementationStatus('')}
            sx={{ color: '#64748B', fontSize: '0.8125rem' }}
          >
            Xóa / Để trống
          </MenuItem>
          {IMPLEMENTATION_STATUS_OPTIONS.map((opt) => (
            <MenuItem
              key={opt}
              selected={opt === current}
              onClick={() => selectImplementationStatus(opt)}
              sx={{ fontSize: '0.8125rem' }}
            >
              {opt}
            </MenuItem>
          ))}
        </Menu>
      </>
    );
  }
);
ImplementationStatusCell.displayName = 'ImplementationStatusCell';

interface RewardStatusCellProps {
  row: Idea;
  isViewOnly: boolean;
  onRewardStatusesChange: (id: string, statuses: RewardStatus[]) => void;
}

const RewardStatusCell = React.memo<RewardStatusCellProps>(
  ({ row, isViewOnly, onRewardStatusesChange }) => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);
    const rewardStatuses: RewardStatus[] = (row as any).rewardStatuses || EMPTY_REWARD_STATUSES;
    const [selectedStatuses, setSelectedStatuses] = useState<RewardStatus[]>(rewardStatuses);

    useEffect(() => {
      setSelectedStatuses(rewardStatuses);
    }, [rewardStatuses]);

    const handleOpen = (e: React.MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      if (isViewOnly) return;
      setAnchorEl(e.currentTarget);
      setSelectedStatuses(rewardStatuses);
    };

    const handleClose = () => setAnchorEl(null);

    const handleToggleStatus = (status: RewardStatus) => {
      setSelectedStatuses((prev) => {
        if (prev.includes(status)) {
          return prev.filter((s) => s !== status);
        }
        let next = [...prev, status];
        if (status === RewardStatus.CHO_KHEN_THUONG_50K) {
          next = next.filter((s) => s !== RewardStatus.DA_KHEN_THUONG_50K);
        } else if (status === RewardStatus.DA_KHEN_THUONG_50K) {
          next = next.filter((s) => s !== RewardStatus.CHO_KHEN_THUONG_50K);
        } else if (status === RewardStatus.CHO_KHEN_THUONG_20) {
          next = next.filter((s) => s !== RewardStatus.DA_KHEN_THUONG_20);
        } else if (status === RewardStatus.DA_KHEN_THUONG_20) {
          next = next.filter((s) => s !== RewardStatus.CHO_KHEN_THUONG_20);
        }
        return next;
      });
    };

    const handleConfirm = () => {
      onRewardStatusesChange(row._id, selectedStatuses);
      handleClose();
    };

    const getRewardTone = (status: RewardStatus): BadgeTone =>
      status === RewardStatus.CHO_KHEN_THUONG_50K || status === RewardStatus.CHO_KHEN_THUONG_20
        ? SEMANTIC_TONES.review
        : SEMANTIC_TONES.success;

    if (isViewOnly) {
      if (rewardStatuses.length === 0) {
        return (
          <Typography variant="body2" sx={{ color: '#64748B' }}>
            —
          </Typography>
        );
      }
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
          {rewardStatuses.map((status) => (
            <React.Fragment key={status}>
              {renderLozengePill(RewardStatusLabels[status], getRewardTone(status))}
            </React.Fragment>
          ))}
        </Box>
      );
    }

    return (
      <>
        <Box
          component="button"
          type="button"
          onClick={handleOpen}
          sx={{
            width: '100%',
            alignSelf: 'stretch',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            justifyContent: 'flex-start',
            gap: 0.5,
            p: 0,
            m: 0,
            background: 'transparent',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontFamily: 'inherit',
            textAlign: 'left',
            '&:hover': {
              opacity: 0.9,
            },
            '&:focus-visible': {
              outline: '2px solid #2563EB',
              outlineOffset: '2px',
            },
          }}
        >
          {rewardStatuses.length === 0 ? (
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                height: 24,
                px: 0.875,
                borderRadius: '6px',
                border: '1px dashed #CBD5E1',
                color: '#64748B',
                fontSize: '0.75rem',
                fontWeight: 500,
              }}
            >
              —
            </Box>
          ) : (
            rewardStatuses.map((status) => (
              <React.Fragment key={status}>
                {renderLozengePill(RewardStatusLabels[status], getRewardTone(status))}
              </React.Fragment>
            ))
          )}
        </Box>
        <Menu
          anchorEl={anchorEl}
          open={open}
          onClose={handleClose}
          onClick={(e) => e.stopPropagation()}
          PaperProps={{ sx: { minWidth: 250 } }}
        >
          <Box sx={{ p: 1.5 }}>
            {Object.values(RewardStatus).map((status) => (
              <FormControlLabel
                key={status}
                control={
                  <Checkbox
                    size="small"
                    checked={selectedStatuses.includes(status)}
                    onChange={() => handleToggleStatus(status)}
                  />
                }
                label={RewardStatusLabels[status]}
                sx={{ display: 'block', mb: 0.5 }}
              />
            ))}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1.5 }}>
              <Button size="small" onClick={handleClose}>
                Hủy
              </Button>
              <Button size="small" variant="contained" onClick={handleConfirm}>
                Xác nhận
              </Button>
            </Box>
          </Box>
        </Menu>
      </>
    );
  }
);
RewardStatusCell.displayName = 'RewardStatusCell';

interface RewardCalculationMethodCellProps {
  row: Idea;
  isViewOnly: boolean;
  onMethodChange: (id: string, method: RewardCalculationMethod | undefined) => void;
}

const RewardCalculationMethodCell = React.memo<RewardCalculationMethodCellProps>(
  ({ row, isViewOnly, onMethodChange }) => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);
    const currentMethod = (row as any).rewardCalculationMethod as
      | RewardCalculationMethod
      | undefined;

    const handleOpen = (e: React.MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      if (isViewOnly) return;
      setAnchorEl(e.currentTarget);
    };

    const handleClose = () => setAnchorEl(null);

    const handleSelectMethod = (method: RewardCalculationMethod | '') => {
      onMethodChange(row._id, method || undefined);
      handleClose();
    };

    const methodTone: BadgeTone = currentMethod
      ? currentMethod === RewardCalculationMethod.PERCENT_20
        ? SEMANTIC_TONES.review
        : SEMANTIC_TONES.inbox
      : SEMANTIC_TONES.archived;

    if (isViewOnly) {
      if (!currentMethod) {
        return (
          <Typography variant="body2" sx={{ color: '#64748B' }}>
            —
          </Typography>
        );
      }
      return renderLozengePill(RewardCalculationMethodLabels[currentMethod], methodTone);
    }

    return (
      <>
        {currentMethod ? (
          renderLozengePill(RewardCalculationMethodLabels[currentMethod], methodTone, handleOpen)
        ) : (
          <Box
            component="button"
            type="button"
            onClick={handleOpen}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.5,
              height: 24,
              px: 0.875,
              borderRadius: '6px',
              border: '1px dashed #CBD5E1',
              backgroundColor: 'transparent',
              color: '#64748B',
              fontFamily: 'inherit',
              fontSize: '0.75rem',
              fontWeight: 500,
              cursor: 'pointer',
              '&:hover': {
                backgroundColor: '#F1F5F9',
                borderColor: '#94A3B8',
              },
              '&:focus-visible': {
                outline: '2px solid #2563EB',
                outlineOffset: '2px',
              },
            }}
          >
            <span>—</span>
            <KeyboardArrowDownIcon aria-hidden="true" sx={{ fontSize: 14 }} />
          </Box>
        )}
        <Menu
          anchorEl={anchorEl}
          open={open}
          onClose={handleClose}
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem
            onClick={() => handleSelectMethod('')}
            sx={{ color: '#64748B', fontSize: '0.8125rem' }}
          >
            Xóa (để trống)
          </MenuItem>
          {Object.values(RewardCalculationMethod).map((method) => (
            <MenuItem
              key={method}
              selected={method === currentMethod}
              onClick={() => handleSelectMethod(method)}
              sx={{ fontSize: '0.8125rem' }}
            >
              {RewardCalculationMethodLabels[method]}
            </MenuItem>
          ))}
        </Menu>
      </>
    );
  }
);
RewardCalculationMethodCell.displayName = 'RewardCalculationMethodCell';

// ==========================================
// Main AdminDashboard Component
// ==========================================

const AdminDashboard: React.FC<AdminDashboardProps> = ({ isViewOnly = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isSmallMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const [mobileViewMode, setMobileViewMode] = useState<'cards' | 'table'>('cards');

  // Detail Drawer state
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedIdeaForDetail, setSelectedIdeaForDetail] = useState<Idea | null>(null);
  const [detailTab, setDetailTab] = useState<'detail' | 'history'>('detail');
  const [detailHistoryTotal, setDetailHistoryTotal] = useState<number | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [isRaceConfigOpen, setIsRaceConfigOpen] = useState(false);
  const [isSheetSyncOpen, setIsSheetSyncOpen] = useState(false);

  const [tableViewPreset, setTableViewPreset] = useState<TableViewPreset>(() => {
    if (isViewOnly) return 'overview';
    const savedPreset = localStorage.getItem('admin_table_view_preset') as TableViewPreset | null;
    return savedPreset &&
      ['overview', 'implementation', 'reward', 'all', 'custom'].includes(savedPreset)
      ? savedPreset
      : 'overview';
  });

  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const [ideas, setIdeas] = useState<Idea[]>([]);
  const ideasRef = useRef<Idea[]>(ideas);
  ideasRef.current = ideas;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  // Filter states
  const [statusFilter, setStatusFilter] = useState<IdeaStatus[]>([]);
  const [departmentFilter, setDepartmentFilter] = useState<string[]>([]);
  const [implementationDepartmentFilter, setImplementationDepartmentFilter] = useState<string[]>(
    []
  );
  const [rewardStatusesFilter, setRewardStatusesFilter] = useState<RewardStatus[]>([]);
  const [implementationStatusFilter, setImplementationStatusFilter] = useState<string>('');
  const [rewardCalculationMethodFilter, setRewardCalculationMethodFilter] = useState<
    RewardCalculationMethod | ''
  >('');
  const [ideaCodeFilter, setIdeaCodeFilter] = useState('');
  const [fullNameFilter, setFullNameFilter] = useState('');
  const [ideaTextFilter, setIdeaTextFilter] = useState('');
  const [submissionDateFromFilter, setSubmissionDateFromFilter] = useState('');
  const [submissionDateToFilter, setSubmissionDateToFilter] = useState('');
  const [rewardApprovalDateFromFilter, setRewardApprovalDateFromFilter] = useState('');
  const [rewardApprovalDateToFilter, setRewardApprovalDateToFilter] = useState('');

  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);

  // Lightbox state
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [lightboxTitle, setLightboxTitle] = useState<string>('');

  // Reward status transition dialog state
  const [isRewardStatusDialogOpen, setIsRewardStatusDialogOpen] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    ideaId: string;
    newStatus: IdeaStatus;
    oldStatus: IdeaStatus;
  } | null>(null);

  const [paginationModel, setPaginationModel] = useState({
    pageSize: 10,
    page: 0,
  });

  const [mobilePage, setMobilePage] = useState(0);
  const mobilePageSize = 10;

  const topScrollRef = useRef<HTMLDivElement>(null);
  const dataGridRef = useRef<HTMLDivElement>(null);

  const presetFields = useMemo<Record<Exclude<TableViewPreset, 'custom'>, Set<string>>>(
    () => ({
      overview: new Set(
        isViewOnly
          ? ['ideaCode', 'submitterSummary', 'ideaSummary', 'status', 'rewardStatuses']
          : [
            'ideaCode',
            'submitterSummary',
            'ideaSummary',
            'status',
            'implementationSummary',
            'valueSummary',
            'actions',
          ]
      ),
      implementation: new Set([
        'ideaCode',
        'submitterSummary',
        'ideaSummary',
        'status',
        'implementationSummary',
        'note',
        'actions',
      ]),
      reward: new Set([
        'ideaCode',
        'submitterSummary',
        'status',
        'rewardStatuses',
        'valueSummary',
        'rewardCalculationMethod',
        'rewardApprovalDate',
        'actions',
      ]),
      all: new Set(isViewOnly ? Array.from(VIEW_ONLY_FIELDS) : Array.from(ALL_COLUMN_FIELDS)),
    }),
    [isViewOnly]
  );

  const buildVisibilityModel = useCallback(
    (preset: Exclude<TableViewPreset, 'custom'>) => {
      const visibleFields = presetFields[preset];
      const model: Record<string, boolean> = {};
      ALL_GRID_COLUMN_FIELDS.forEach((field) => {
        model[field] = visibleFields.has(field);
      });
      return model;
    },
    [presetFields]
  );

  const [columnVisibilityModel, setColumnVisibilityModel] = useState<Record<string, boolean>>(
    () => {
      if (!isViewOnly && tableViewPreset === 'custom') {
        try {
          const saved = localStorage.getItem('admin_column_visibility');
          if (saved) return JSON.parse(saved);
        } catch { }
      }
      const initialPreset = tableViewPreset === 'custom' ? 'overview' : tableViewPreset;
      const visibleFields = isViewOnly
        ? initialPreset === 'all'
          ? VIEW_ONLY_FIELDS
          : new Set(['ideaCode', 'submitterSummary', 'ideaSummary', 'status', 'rewardStatuses'])
        : initialPreset === 'implementation'
          ? new Set([
            'ideaCode',
            'submitterSummary',
            'ideaSummary',
            'status',
            'implementationSummary',
            'note',
            'actions',
          ])
          : initialPreset === 'reward'
            ? new Set([
              'ideaCode',
              'submitterSummary',
              'status',
              'rewardStatuses',
              'valueSummary',
              'rewardCalculationMethod',
              'rewardApprovalDate',
              'actions',
            ])
            : initialPreset === 'all'
              ? new Set<string>(Array.from(ALL_COLUMN_FIELDS))
              : new Set([
                'ideaCode',
                'submitterSummary',
                'ideaSummary',
                'status',
                'implementationSummary',
                'valueSummary',
                'actions',
              ]);
      const model: Record<string, boolean> = {};
      ALL_GRID_COLUMN_FIELDS.forEach((field) => {
        model[field] = visibleFields.has(field);
      });
      return model;
    }
  );

  useEffect(() => {
    if (isViewOnly) return;
    try {
      localStorage.setItem('admin_column_visibility', JSON.stringify(columnVisibilityModel));
      localStorage.setItem('admin_table_view_preset', tableViewPreset);
    } catch { }
  }, [columnVisibilityModel, tableViewPreset, isViewOnly]);

  const resetPages = useCallback(() => {
    setPaginationModel((prev) => (prev.page === 0 ? prev : { ...prev, page: 0 }));
    setMobilePage(0);
  }, []);

  const handleTableViewPresetChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextPreset: TableViewPreset | null
  ) => {
    if (!nextPreset || nextPreset === 'custom') return;
    setTableViewPreset(nextPreset);
    setColumnVisibilityModel(buildVisibilityModel(nextPreset));
    resetPages();
  };

  const [colMenuAnchor, setColMenuAnchor] = useState<null | HTMLElement>(null);
  const [toolsMenuAnchor, setToolsMenuAnchor] = useState<null | HTMLElement>(null);
  const [toast, setToast] = useState<{ open: boolean; severity: 'warning' | 'error' | 'success'; message: string }>({
    open: false,
    severity: 'warning',
    message: '',
  });
  const isColMenuOpen = Boolean(colMenuAnchor);

  const openColMenu = (e: React.MouseEvent<HTMLElement>) => {
    if (tableViewPreset !== 'all' && tableViewPreset !== 'custom') {
      setTableViewPreset('all');
      setColumnVisibilityModel(buildVisibilityModel('all'));
    }
    setColMenuAnchor(e.currentTarget);
  };
  const closeColMenu = () => setColMenuAnchor(null);

  const handleToggleColumn = (field: string) => {
    setTableViewPreset('custom');
    setColumnVisibilityModel((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const handleSelectAllColumns = () => {
    setTableViewPreset('custom');
    const allSelected = ALL_COLUMN_FIELDS.every((field) => columnVisibilityModel[field]);
    const newModel: Record<string, boolean> = {};
    ALL_COLUMN_FIELDS.forEach((field) => {
      newModel[field] = !allSelected;
    });
    setColumnVisibilityModel(newModel);
  };

  const allColumnsSelected = ALL_COLUMN_FIELDS.every((field) => columnVisibilityModel[field]);

  const listRequest = useRef<AbortController | null>(null);
  const fetchIdeas = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    try {
      const list = await loadDashboardIdeas(isViewOnly, controller.signal);
      if (controller.signal.aborted) return;
      setIdeas(list);
      setHistoryRefreshKey((prev) => prev + 1);
      setSelectedIdeaForDetail((prev) => {
        if (!prev) return prev;
        return list.find((item) => item._id === prev._id) || prev;
      });
    } catch (err: any) {
      if (controller.signal.aborted) return;
      if (err.response?.status === 401) navigate('/login');
      else setError('Không thể tải dữ liệu ý tưởng');
    } finally {
      if (!controller.signal.aborted) {
        listRequest.current = null;
        setLoading(false);
      }
    }
  }, [isViewOnly, navigate]);

  useEffect(() => {
    fetchIdeas();
    return () => listRequest.current?.abort();
  }, [fetchIdeas]);

  // Apply filters from URL query params (e.g., drill-down from /statistics)
  useEffect(() => {
    const params = new URLSearchParams(location.search);

    setStatusFilter([]);
    setDepartmentFilter([]);
    setImplementationDepartmentFilter([]);
    setRewardStatusesFilter([]);
    setRewardCalculationMethodFilter('');
    setImplementationStatusFilter('');
    setIdeaCodeFilter('');
    setFullNameFilter('');
    setIdeaTextFilter('');
    setSubmissionDateFromFilter('');
    setSubmissionDateToFilter('');
    setRewardApprovalDateFromFilter('');
    setRewardApprovalDateToFilter('');

    const dept = params.get('department');
    if (dept) {
      setDepartmentFilter([dept]);
    }

    const status = params.get('status');
    if (status) {
      const validStatuses = status
        .split(',')
        .map((s) => s.trim())
        .filter((s): s is IdeaStatus => Object.values(IdeaStatus).includes(s as IdeaStatus));
      if (validStatuses.length > 0) {
        setStatusFilter(validStatuses);
      }
    }

    const implementationStatus = params.get('implementationStatus');
    if (implementationStatus) {
      setImplementationStatusFilter(implementationStatus);
    }

    const rewardStatusesParam = params.get('rewardStatuses');
    if (
      rewardStatusesParam &&
      Object.values(RewardStatus).includes(rewardStatusesParam as RewardStatus)
    ) {
      setRewardStatusesFilter([rewardStatusesParam as RewardStatus]);
    }

    const dateFrom = params.get('dateFrom');
    const dateTo = params.get('dateTo');
    const filterType = params.get('filterType');

    if (dateFrom || dateTo) {
      if (filterType === 'reward') {
        if (dateFrom) setRewardApprovalDateFromFilter(dateFrom);
        if (dateTo) setRewardApprovalDateToFilter(dateTo);
      } else {
        if (dateFrom) setSubmissionDateFromFilter(dateFrom);
        if (dateTo) setSubmissionDateToFilter(dateTo);
      }
    }

    const fullName = params.get('fullName');
    if (fullName) setFullNameFilter(fullName);

    resetPages();
  }, [location.search, resetPages]);

  // ==========================================
  // Filter Handlers (all call resetPages)
  // ==========================================

  const handleStatusFilterChange = (event: SelectChangeEvent<IdeaStatus[]>) => {
    const value = event.target.value;
    setStatusFilter(typeof value === 'string' ? (value.split(',') as IdeaStatus[]) : value);
    resetPages();
  };

  const handleDepartmentFilterChange = (event: SelectChangeEvent<string[]>) => {
    const value = event.target.value;
    setDepartmentFilter(typeof value === 'string' ? value.split(',') : value);
    resetPages();
  };

  const handleImplementationDepartmentFilterChange = (event: SelectChangeEvent<string[]>) => {
    const value = event.target.value;
    setImplementationDepartmentFilter(typeof value === 'string' ? value.split(',') : value);
    resetPages();
  };

  const handleRewardStatusesFilterChange = (event: SelectChangeEvent<RewardStatus[]>) => {
    const value = event.target.value;
    setRewardStatusesFilter(
      typeof value === 'string' ? (value.split(',') as RewardStatus[]) : value
    );
    resetPages();
  };

  const handleRewardCalculationMethodFilterChange = (
    event: SelectChangeEvent<RewardCalculationMethod | ''>
  ) => {
    setRewardCalculationMethodFilter(event.target.value as RewardCalculationMethod | '');
    resetPages();
  };

  const handleImplementationStatusFilterChange = (event: SelectChangeEvent<string>) => {
    setImplementationStatusFilter(event.target.value);
    resetPages();
  };

  const handleIdeaCodeFilter = (event: React.ChangeEvent<HTMLInputElement>) => {
    setIdeaCodeFilter(event.target.value);
    resetPages();
  };

  const handleFullNameFilter = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFullNameFilter(event.target.value);
    resetPages();
  };

  const handleIdeaTextFilter = (event: React.ChangeEvent<HTMLInputElement>) => {
    setIdeaTextFilter(event.target.value);
    resetPages();
  };

  const handleSubmissionDateFromFilter = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSubmissionDateFromFilter(event.target.value);
    resetPages();
  };

  const handleSubmissionDateToFilter = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSubmissionDateToFilter(event.target.value);
    resetPages();
  };

  const handleRewardApprovalDateFromFilter = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRewardApprovalDateFromFilter(event.target.value);
    resetPages();
  };

  const handleRewardApprovalDateToFilter = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRewardApprovalDateToFilter(event.target.value);
    resetPages();
  };

  const handleClearAllFilters = useCallback(() => {
    setStatusFilter([]);
    setDepartmentFilter([]);
    setImplementationDepartmentFilter([]);
    setRewardStatusesFilter([]);
    setRewardCalculationMethodFilter('');
    setImplementationStatusFilter('');
    setIdeaCodeFilter('');
    setFullNameFilter('');
    setIdeaTextFilter('');
    setSubmissionDateFromFilter('');
    setSubmissionDateToFilter('');
    setRewardApprovalDateFromFilter('');
    setRewardApprovalDateToFilter('');
    resetPages();
  }, [resetPages]);

  // ==========================================
  // Mutation Handlers
  // ==========================================

  const updateInline = useCallback(async (id: string, patch: Record<string, unknown>) => {
    const original = ideasRef.current.find(row => row._id === id);
    const { data } = await api.put<Idea>(`/ideas/${id}`, { ...patch, __v: original?.__v ?? 0 })
      .catch(error => {
        if (error.response?.status === 409) void fetchIdeas();
        throw error;
      });
    // A parallel edit or a full reload may have overtaken this response.
    if (listRequest.current || data?._id !== id || ideasRef.current.find(row => row._id === id) !== original) {
      return fetchIdeas();
    }
    setIdeas(rows => rows.map(row => row._id === id ? data : row));
    setSelectedIdeaForDetail(row => row?._id === id ? data : row);
    setHistoryRefreshKey(key => key + 1);
    setError('');
  }, [fetchIdeas]);

  const showActionError = useCallback((err: any, fallback: string) => {
    const status = err?.response?.status;
    const message = err?.response?.data?.message || fallback;
    setToast({
      open: true,
      severity: status === 409 ? 'warning' : 'error',
      message,
    });
  }, []);

  const handleRewardCalculationMethodChange = useCallback(
    async (id: string, method: RewardCalculationMethod | undefined) => {
      if (isViewOnly) return;
      try {
        await updateInline(id, { rewardCalculationMethod: method || null });
      } catch (err: any) {
        if (err.response?.status === 401) {
          clearSession();
          navigate('/login');
        } else {
          showActionError(err, 'Không thể cập nhật phương thức tính thưởng');
        }
      }
    },
    [isViewOnly, updateInline, navigate, showActionError]
  );

  const updateStatus = useCallback(
    async (id: string, status: IdeaStatus, rewardStatuses?: RewardStatus[]) => {
      try {
        const updateData: Record<string, unknown> = { status };
        if (rewardStatuses !== undefined) {
          updateData.rewardStatuses = rewardStatuses;
        }
        await updateInline(id, updateData);
      } catch (err: any) {
        if (err.response?.status === 401) {
          clearSession();
          navigate('/login');
        } else {
          showActionError(err, 'Không thể cập nhật trạng thái');
        }
      }
    },
    [updateInline, navigate, showActionError]
  );

  const handleStatusChange = useCallback(
    async (id: string, status: IdeaStatus) => {
      if (isViewOnly) return;
      const currentIdea = ideasRef.current.find((i) => i._id === id);
      if (!currentIdea) return;

      const normalizedOldStatus = normalizeIdeaStatus(currentIdea.status);

      const earlyStageStatuses = [
        IdeaStatus.DE_NGHI_MOI,
        IdeaStatus.XEM_XET,
        IdeaStatus.CHO_PHE_DUYET,
      ];
      const laterStageStatuses = [
        IdeaStatus.TRIEN_KHAI,
        IdeaStatus.KHONG_PHU_HOP,
        IdeaStatus.LUU_Y_TUONG,
        IdeaStatus.BAO_CAO_A3,
        IdeaStatus.KHEN_THUONG,
        IdeaStatus.DONE,
        IdeaStatus.REJECTED,
      ];

      if (earlyStageStatuses.includes(normalizedOldStatus) && laterStageStatuses.includes(status)) {
        setPendingStatusChange({ ideaId: id, newStatus: status, oldStatus: normalizedOldStatus });
        setIsRewardStatusDialogOpen(true);
        return;
      }

      await updateStatus(id, status);
    },
    [isViewOnly, updateStatus]
  );

  const handleRewardStatusConfirm = async (selectedStatuses: RewardStatus[]) => {
    if (!pendingStatusChange) return;

    let validStatuses = [...selectedStatuses];
    if (
      validStatuses.includes(RewardStatus.CHO_KHEN_THUONG_50K) &&
      validStatuses.includes(RewardStatus.DA_KHEN_THUONG_50K)
    ) {
      validStatuses = validStatuses.filter((s) => s !== RewardStatus.DA_KHEN_THUONG_50K);
    }
    if (
      validStatuses.includes(RewardStatus.CHO_KHEN_THUONG_20) &&
      validStatuses.includes(RewardStatus.DA_KHEN_THUONG_20)
    ) {
      validStatuses = validStatuses.filter((s) => s !== RewardStatus.DA_KHEN_THUONG_20);
    }

    await updateStatus(pendingStatusChange.ideaId, pendingStatusChange.newStatus, validStatuses);
    setPendingStatusChange(null);
    setIsRewardStatusDialogOpen(false);
  };

  const handleRewardStatusDialogClose = () => {
    setPendingStatusChange(null);
    setIsRewardStatusDialogOpen(false);
  };

  const handleRewardStatusesChange = useCallback(
    async (id: string, rewardStatuses: RewardStatus[]) => {
      if (isViewOnly) return;
      try {
        let validStatuses = [...rewardStatuses];
        if (
          validStatuses.includes(RewardStatus.CHO_KHEN_THUONG_50K) &&
          validStatuses.includes(RewardStatus.DA_KHEN_THUONG_50K)
        ) {
          validStatuses = validStatuses.filter((s) => s !== RewardStatus.CHO_KHEN_THUONG_50K);
        }
        if (
          validStatuses.includes(RewardStatus.CHO_KHEN_THUONG_20) &&
          validStatuses.includes(RewardStatus.DA_KHEN_THUONG_20)
        ) {
          validStatuses = validStatuses.filter((s) => s !== RewardStatus.CHO_KHEN_THUONG_20);
        }

        await updateInline(id, { rewardStatuses: validStatuses });
      } catch (err: any) {
        if (err.response?.status === 401) {
          clearSession();
          navigate('/login');
        } else {
          showActionError(err, 'Không thể cập nhật tình trạng khen thưởng');
        }
      }
    },
    [isViewOnly, updateInline, navigate, showActionError]
  );

  const handleImplementationStatusChange = useCallback(
    async (id: string, implementationStatus: ImplementationStatusValue) => {
      if (isViewOnly) return;
      try {
        await updateInline(id, { implementationStatus });
      } catch (err: any) {
        if (err.response?.status === 401) {
          clearSession();
          navigate('/login');
        } else {
          showActionError(err, 'Không thể cập nhật trạng thái triển khai');
        }
      }
    },
    [isViewOnly, updateInline, navigate, showActionError]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (isViewOnly) return;
      if (window.confirm('Bạn có chắc chắn muốn xóa ý tưởng này?')) {
        try {
          const original = ideasRef.current.find(row => row._id === id);
          await api.delete(`/ideas/${id}`, { data: { __v: original?.__v ?? 0 } });
          fetchIdeas();
        } catch (err: any) {
          if (err.response?.status === 401) {
            clearSession();
            navigate('/login');
          } else {
            if (err.response?.status === 409) void fetchIdeas();
            showActionError(err, 'Không thể xóa ý tưởng');
          }
        }
      }
    },
    [isViewOnly, fetchIdeas, navigate, showActionError]
  );

  const handleEdit = useCallback(
    (idea: Idea) => {
      if (isViewOnly) return;
      setSelectedIdea(idea);
      setIsEditMode(true);
      setIsDialogOpen(true);
    },
    [isViewOnly]
  );

  const handleAdd = useCallback(() => {
    if (isViewOnly) return;
    setSelectedIdea(null);
    setIsEditMode(false);
    setIsDialogOpen(true);
  }, [isViewOnly]);

  const fetchLatestByCode = useCallback(async (ideaCode: string): Promise<Idea | null> => {
    try {
      const { data } = await api.get<Idea>(`/ideas/detail/code/${encodeURIComponent(ideaCode)}`);
      return data || null;
    } catch {
      return null;
    }
  }, []);

  const handleSave = async (ideaData: Partial<Idea>) => {
    if (isViewOnly) return;
    try {
      if (isEditMode && selectedIdea) {
        await api.put(`/ideas/${selectedIdea._id}`, ideaData);
      } else {
        await api.post('/ideas/admin', ideaData);
      }
      setError('');
      fetchIdeas();
      setIsDialogOpen(false);
    } catch (err: any) {
      if (err.response?.status === 401) {
        clearSession();
        navigate('/login');
      } else if (err.response?.status === 409 || err.response?.status === 404) {
        // Refresh table in background; IdeaDialog renders the conflict comparison directly.
        void fetchIdeas();
      } else {
        setError(err.response?.data?.message || 'Không thể lưu ý tưởng');
      }
      throw err;
    }
  };

  // ==========================================
  // Memoized Filter Options & Filtered Lists
  // ==========================================

  const uniqueDepartments = useMemo(
    () => Array.from(new Set(ideas.map((i) => i.department))).filter(Boolean).sort(),
    [ideas]
  );

  const uniqueImplementationDepartments = useMemo(
    () =>
      Array.from(
        new Set(
          ideas
            .map((i) => (i as any).implementationDepartment)
            .filter(Boolean)
            .flatMap((val: unknown) => {
              if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
              if (typeof val === 'string') {
                return val
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
              }
              return [];
            })
        )
      ).sort(),
    [ideas]
  );

  const uniqueImplementationStatuses = useMemo(() => {
    const extra = ideas
      .map((i) => (i as any).implementationStatus as string | undefined)
      .filter((s): s is string => Boolean(s && s.trim()));
    return Array.from(new Set<string>([...IMPLEMENTATION_STATUS_OPTIONS, ...extra]));
  }, [ideas]);

  // Base filtered ideas: applies ALL filters EXCEPT statusFilter (powers Pipeline Strip counts!)
  const baseFilteredIdeas = useMemo(() => {
    const normCode = normalizeSearchText(ideaCodeFilter.trim());
    const normName = normalizeSearchText(fullNameFilter.trim());
    const normText = normalizeSearchText(ideaTextFilter.trim());

    return ideas.filter((idea) => {
      const matchesIdeaCode =
        normCode === '' || normalizeSearchText((idea as any).ideaCode || '').includes(normCode);

      const effectiveFullName = String((idea as any).fullName || '').trim() || 'Chưa cung cấp tên';
      const matchesFullName =
        normName === '' || normalizeSearchText(effectiveFullName).includes(normName);

      const matchesIdeaText =
        normText === '' ||
        normalizeSearchText((idea as any).idea || '').includes(normText) ||
        normalizeSearchText((idea as any).solution || '').includes(normText) ||
        normalizeSearchText((idea as any).benefit || '').includes(normText) ||
        normalizeSearchText((idea as any).benefitOutcome || '').includes(normText);

      const matchesDepartment =
        departmentFilter.length === 0 || departmentFilter.includes((idea as any).department);

      let matchesImplementationDepartment = true;
      if (implementationDepartmentFilter.length > 0) {
        const rawImplDept = (idea as any).implementationDepartment;
        const ideaDepts: string[] = Array.isArray(rawImplDept)
          ? rawImplDept.map((s: unknown) => String(s).trim()).filter(Boolean)
          : typeof rawImplDept === 'string'
            ? rawImplDept
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
            : [];
        matchesImplementationDepartment = implementationDepartmentFilter.some((dep) =>
          ideaDepts.includes(dep)
        );
      }

      const matchesImplementationStatus =
        !implementationStatusFilter ||
        (idea as any).implementationStatus === implementationStatusFilter;

      let matchesRewardStatuses = true;
      if (rewardStatusesFilter.length > 0) {
        const ideaRewardStatuses: RewardStatus[] = (idea as any).rewardStatuses || [];
        matchesRewardStatuses = rewardStatusesFilter.some((filterStatus) =>
          ideaRewardStatuses.includes(filterStatus)
        );
      }

      let matchesRewardCalculationMethod = true;
      if (rewardCalculationMethodFilter) {
        const ideaMethod = (idea as any).rewardCalculationMethod;
        matchesRewardCalculationMethod =
          Boolean(ideaMethod) && ideaMethod === rewardCalculationMethodFilter;
      }

      let matchesSubmissionDate = true;
      if (submissionDateFromFilter || submissionDateToFilter) {
        const subDateStr = toVietnamDateStr(idea.submissionDate);
        if (!subDateStr) {
          matchesSubmissionDate = false;
        } else {
          if (submissionDateFromFilter && subDateStr < submissionDateFromFilter) {
            matchesSubmissionDate = false;
          }
          if (submissionDateToFilter && subDateStr > submissionDateToFilter) {
            matchesSubmissionDate = false;
          }
        }
      }

      let matchesRewardApprovalDate = true;
      if (rewardApprovalDateFromFilter || rewardApprovalDateToFilter) {
        const rewardDateStr = toVietnamDateStr((idea as any).rewardApprovalDate);
        if (!rewardDateStr) {
          matchesRewardApprovalDate = false;
        } else {
          if (rewardApprovalDateFromFilter && rewardDateStr < rewardApprovalDateFromFilter) {
            matchesRewardApprovalDate = false;
          }
          if (rewardApprovalDateToFilter && rewardDateStr > rewardApprovalDateToFilter) {
            matchesRewardApprovalDate = false;
          }
        }
      }

      return (
        matchesIdeaCode &&
        matchesFullName &&
        matchesIdeaText &&
        matchesDepartment &&
        matchesImplementationDepartment &&
        matchesImplementationStatus &&
        matchesRewardStatuses &&
        matchesRewardCalculationMethod &&
        matchesSubmissionDate &&
        matchesRewardApprovalDate
      );
    });
  }, [
    ideas,
    ideaCodeFilter,
    fullNameFilter,
    ideaTextFilter,
    departmentFilter,
    implementationDepartmentFilter,
    implementationStatusFilter,
    rewardStatusesFilter,
    rewardCalculationMethodFilter,
    submissionDateFromFilter,
    submissionDateToFilter,
    rewardApprovalDateFromFilter,
    rewardApprovalDateToFilter,
  ]);

  // Final filtered ideas: applies statusFilter on top of baseFilteredIdeas
  const filteredIdeas = useMemo(() => {
    if (statusFilter.length === 0) return baseFilteredIdeas;
    return baseFilteredIdeas.filter((idea) =>
      statusFilter.includes(normalizeIdeaStatus(idea.status))
    );
  }, [baseFilteredIdeas, statusFilter]);

  const pipelineCounts = useMemo(() => {
    let inbox = 0;
    let review = 0;
    let execution = 0;
    let completed = 0;

    for (let i = 0; i < baseFilteredIdeas.length; i += 1) {
      const st = normalizeIdeaStatus(baseFilteredIdeas[i].status);
      if (st === IdeaStatus.DE_NGHI_MOI) inbox += 1;
      else if (st === IdeaStatus.XEM_XET || st === IdeaStatus.CHO_PHE_DUYET) review += 1;
      else if (st === IdeaStatus.TRIEN_KHAI || st === IdeaStatus.BAO_CAO_A3) execution += 1;
      else if (st === IdeaStatus.DONE || st === IdeaStatus.KHEN_THUONG) completed += 1;
    }

    return {
      all: baseFilteredIdeas.length,
      inbox,
      review,
      execution,
      completed,
    };
  }, [baseFilteredIdeas]);

  const totalBenefitValue = useMemo(
    () =>
      filteredIdeas.reduce((sum, idea) => sum + (Number((idea as any).benefitValue) || 0), 0),
    [filteredIdeas]
  );

  // ==========================================
  // Lightbox & Detail Drawer Helpers
  // ==========================================

  const handleImageClick = useCallback((imageUrl: string, title: string) => {
    setLightboxImage(imageUrl);
    setLightboxTitle(title);
    setLightboxOpen(true);
  }, []);

  const handleCloseLightbox = useCallback(() => {
    setLightboxOpen(false);
    setLightboxImage(null);
    setLightboxTitle('');
  }, []);

  const openIdeaDetails = useCallback(
    (idea: Idea, initialTab: 'detail' | 'history' = 'detail') => {
      setSelectedIdeaForDetail(idea);
      setDetailTab(isViewOnly ? 'detail' : initialTab);
      setDetailHistoryTotal(null);
      setDetailModalOpen(true);
    },
    [isViewOnly]
  );

  const currentDetailIndex = useMemo(
    () =>
      selectedIdeaForDetail
        ? filteredIdeas.findIndex((item) => item._id === selectedIdeaForDetail._id)
        : -1,
    [selectedIdeaForDetail, filteredIdeas]
  );

  const handlePrevIdea = () => {
    if (currentDetailIndex > 0) {
      setSelectedIdeaForDetail(filteredIdeas[currentDetailIndex - 1]);
      setDetailHistoryTotal(null);
    }
  };

  const handleNextIdea = () => {
    if (currentDetailIndex >= 0 && currentDetailIndex < filteredIdeas.length - 1) {
      setSelectedIdeaForDetail(filteredIdeas[currentDetailIndex + 1]);
      setDetailHistoryTotal(null);
    }
  };

  // ==========================================
  // DataGrid Columns (968px Overview Budget)
  // ==========================================

  const todayVnStr = useMemo(() => toVietnamDateStr(new Date()), []);

  const columns = useMemo<GridColDef[]>(
    () => [
      {
        field: 'ideaCode',
        headerName: 'Mã ý tưởng',
        width: 112,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => <Box sx={ideaCodeBadgeSx}>{params.value || '—'}</Box>,
      },
      {
        field: 'submitterSummary',
        headerName: 'Người đề xuất',
        minWidth: 140,
        flex: 0.85,
        sortable: true,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) => {
          const d = (params.row as Idea).submissionDate;
          return d ? new Date(d).getTime() : 0;
        },
        renderCell: (params) => {
          const row = params.row as Idea;
          return (
            <Box sx={{ width: '100%', minWidth: 0, textAlign: 'left' }}>
              <Typography
                sx={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: '#0F172A',
                  lineHeight: 1.35,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.fullName || 'Chưa cung cấp tên'}
              </Typography>
              <Typography
                sx={{
                  display: 'block',
                  fontSize: '0.75rem',
                  color: '#475569',
                  lineHeight: 1.35,
                  mt: 0.25,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.department || 'Chưa có đơn vị'}
              </Typography>
              <Typography
                sx={{
                  display: 'block',
                  fontSize: '0.75rem',
                  color: '#64748B',
                  fontVariantNumeric: 'tabular-nums',
                  lineHeight: 1.35,
                  mt: 0.25,
                }}
              >
                {formatVietnamDate(row.submissionDate)}
              </Typography>
            </Box>
          );
        },
      },
      {
        field: 'ideaSummary',
        headerName: 'Ý tưởng',
        minWidth: 192,
        flex: 1.65,
        sortable: false,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => {
          const row = params.row as Idea;
          const { title, excerpt } = parseCleanIdeaPreview(row.idea, row.department, row.solution);
          return (
            <Box sx={{ width: '100%', minWidth: 0, textAlign: 'left' }}>
              <Typography
                sx={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: '#0F172A',
                  lineHeight: 1.4,
                  wordBreak: 'break-word',
                  overflowWrap: 'anywhere',
                  display: '-webkit-box',
                  WebkitLineClamp: excerpt ? 2 : 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {title}
              </Typography>
              {excerpt && (
                <Typography
                  sx={{
                    mt: 0.25,
                    fontSize: '0.78125rem',
                    color: '#475569',
                    lineHeight: 1.45,
                    wordBreak: 'break-word',
                    overflowWrap: 'anywhere',
                    display: '-webkit-box',
                    WebkitLineClamp: 1,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {excerpt}
                </Typography>
              )}
            </Box>
          );
        },
      },
      {
        field: 'status',
        headerName: 'Trạng thái',
        width: 148,
        align: 'left',
        headerAlign: 'left',
        sortable: true,
        renderCell: (params) => (
          <StatusCell
            row={params.row as Idea}
            isViewOnly={isViewOnly}
            onStatusChange={handleStatusChange}
          />
        ),
      },
      {
        field: 'implementationSummary',
        headerName: 'Triển khai',
        minWidth: 142,
        flex: 0.9,
        sortable: true,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) => {
          const d = (params.row as any).expectedCompletionDate;
          return d ? new Date(d).getTime() : 0;
        },
        renderCell: (params) => {
          const row = params.row as Idea;
          const implementationDepartment = (row as any).implementationDepartment as
            | string
            | undefined;
          const expectedDate = (row as any).expectedCompletionDate;
          const expectedDateStr = toVietnamDateStr(expectedDate);
          const normStatus = normalizeIdeaStatus(row.status);
          const isOverdue =
            Boolean(expectedDateStr) &&
            Boolean(todayVnStr) &&
            expectedDateStr < todayVnStr &&
            normStatus !== IdeaStatus.DONE &&
            normStatus !== IdeaStatus.REJECTED &&
            normStatus !== IdeaStatus.KHONG_PHU_HOP;

          return (
            <Box
              sx={{
                width: '100%',
                minWidth: 0,
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
              }}
            >
              <ImplementationStatusCell
                row={row}
                isViewOnly={isViewOnly}
                onImplementationStatusChange={handleImplementationStatusChange}
              />
              <Typography
                sx={{
                  display: 'block',
                  width: '100%',
                  fontSize: '0.75rem',
                  color: '#475569',
                  mt: 0.375,
                  lineHeight: 1.35,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  textAlign: 'left',
                }}
              >
                {implementationDepartment || 'Chưa phân công'}
              </Typography>
              <Typography
                sx={{
                  display: 'block',
                  fontSize: '0.75rem',
                  color: isOverdue ? '#DC2626' : '#64748B',
                  fontWeight: isOverdue ? 500 : 400,
                  mt: 0.25,
                  lineHeight: 1.35,
                  textAlign: 'left',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                Hạn:{' '}
                {expectedDate ? formatVietnamDate(expectedDate) : 'Chưa đặt'}
              </Typography>
            </Box>
          );
        },
      },
      {
        field: 'valueSummary',
        headerName: 'Hiệu quả',
        minWidth: 118,
        flex: 0.65,
        sortable: true,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) => Number((params.row as any).benefitValue) || 0,
        renderCell: (params) => {
          const row = params.row as any;
          const hasBenefit = Number(row.benefitValue) > 0;
          const hasReward = Number(row.rewardAmount) > 0;
          if (!hasBenefit && !hasReward) {
            return (
              <Typography
                variant="body2"
                sx={{ color: '#64748B', textAlign: 'left', width: '100%' }}
              >
                —
              </Typography>
            );
          }
          return (
            <Box sx={{ width: '100%', minWidth: 0, textAlign: 'left' }}>
              {hasBenefit && (
                <>
                  <Typography
                    sx={{
                      display: 'block',
                      fontSize: '0.6875rem',
                      color: '#64748B',
                      lineHeight: 1.25,
                      textAlign: 'left',
                    }}
                  >
                    Làm lợi
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: '#047857',
                      lineHeight: 1.35,
                      textAlign: 'left',
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatCurrency(row.benefitValue)}
                  </Typography>
                </>
              )}
              {hasReward && (
                <Typography
                  sx={{
                    display: 'block',
                    fontSize: '0.75rem',
                    color: '#64748B',
                    mt: hasBenefit ? 0.375 : 0,
                    lineHeight: 1.35,
                    textAlign: 'left',
                  }}
                >
                  Thưởng:{' '}
                  <Box
                    component="span"
                    sx={{
                      whiteSpace: 'nowrap',
                      fontWeight: 600,
                      color: '#0F172A',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatCurrency(row.rewardAmount)}
                  </Box>
                </Typography>
              )}
            </Box>
          );
        },
      },
      {
        field: 'beforeImage',
        headerName: 'Hình trước',
        width: 150,
        align: 'center',
        headerAlign: 'center',
        renderCell: (params) => {
          const row = params.row as any;
          const imageUrl = resolveImageUrl(
            row.beforeImage,
            row.beforeImageUrl,
            row.beforeImagePath
          );
          return (
            <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
              {imageUrl ? (
                <Box
                  component="img"
                  src={imageUrl}
                  alt="Trước"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleImageClick(imageUrl, `Hình trước - ${row.ideaCode || 'N/A'}`);
                  }}
                  sx={{
                    maxWidth: 130,
                    maxHeight: 76,
                    objectFit: 'contain',
                    borderRadius: '6px',
                    border: '1px solid #E2E8F0',
                    cursor: 'pointer',
                    '&:hover': { borderColor: '#94A3B8' },
                  }}
                />
              ) : (
                <Typography variant="body2" sx={{ color: '#64748B' }}>
                  —
                </Typography>
              )}
            </Box>
          );
        },
      },
      {
        field: 'afterImage',
        headerName: 'Hình sau',
        width: 150,
        align: 'center',
        headerAlign: 'center',
        renderCell: (params) => {
          const row = params.row as any;
          const imageUrl = resolveImageUrl(row.afterImage, row.afterImageUrl, row.afterImagePath);
          return (
            <Box sx={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
              {imageUrl ? (
                <Box
                  component="img"
                  src={imageUrl}
                  alt="Sau"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleImageClick(imageUrl, `Hình sau - ${row.ideaCode || 'N/A'}`);
                  }}
                  sx={{
                    maxWidth: 130,
                    maxHeight: 76,
                    objectFit: 'contain',
                    borderRadius: '6px',
                    border: '1px solid #E2E8F0',
                    cursor: 'pointer',
                    '&:hover': { borderColor: '#94A3B8' },
                  }}
                />
              ) : (
                <Typography variant="body2" sx={{ color: '#64748B' }}>
                  —
                </Typography>
              )}
            </Box>
          );
        },
      },
      {
        field: 'fullName',
        headerName: 'Họ và tên',
        width: 170,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              fontSize: '0.8125rem',
              fontWeight: 500,
              color: '#0F172A',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {params.value || '—'}
          </Typography>
        ),
      },
      {
        field: 'department',
        headerName: 'Đơn vị',
        width: 170,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              fontSize: '0.8125rem',
              color: '#334155',
              lineHeight: 1.4,
              wordBreak: 'break-word',
            }}
          >
            {params.value || '—'}
          </Typography>
        ),
      },
      {
        field: 'idea',
        headerName: 'Ý tưởng',
        width: 260,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) => getPureIdeaText((params.row as any).idea),
        renderCell: (params) => {
          const text = truncateTextToMaxLines(params.value, 4, 260);
          return (
            <Typography
              variant="body2"
              sx={{
                width: '100%',
                fontSize: '0.8125rem',
                color: '#0F172A',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.45,
              }}
            >
              {text || '—'}
            </Typography>
          );
        },
      },
      {
        field: 'solution',
        headerName: 'Thực trạng',
        width: 240,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) =>
          (params.row as any).solution || parseFieldFromIdea((params.row as any).idea, 'Giải pháp'),
        renderCell: (params) => {
          const text = truncateTextToMaxLines(params.value, 4, 240);
          return (
            <Typography
              variant="body2"
              sx={{
                width: '100%',
                fontSize: '0.8125rem',
                color: '#334155',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.45,
              }}
            >
              {text || '—'}
            </Typography>
          );
        },
      },
      {
        field: 'benefit',
        headerName: 'Giải pháp',
        width: 240,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) =>
          (params.row as any).benefit || parseFieldFromIdea((params.row as any).idea, 'Lợi ích'),
        renderCell: (params) => {
          const text = truncateTextToMaxLines(params.value, 4, 240);
          return (
            <Typography
              variant="body2"
              sx={{
                width: '100%',
                fontSize: '0.8125rem',
                color: '#334155',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.45,
              }}
            >
              {text || '—'}
            </Typography>
          );
        },
      },
      {
        field: 'benefitOutcome',
        headerName: 'Lợi ích mang lại',
        width: 220,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => {
          const text = truncateTextToMaxLines((params.row as any).benefitOutcome, 4, 220);
          return (
            <Typography
              variant="body2"
              sx={{
                width: '100%',
                fontSize: '0.8125rem',
                color: '#334155',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.45,
              }}
            >
              {text || '—'}
            </Typography>
          );
        },
      },
      {
        field: 'resourcesUsed',
        headerName: 'Nguồn lực sử dụng',
        width: 200,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => {
          const text = truncateTextToMaxLines((params.row as any).resourcesUsed, 4, 200);
          return (
            <Typography
              variant="body2"
              sx={{
                width: '100%',
                fontSize: '0.8125rem',
                color: '#334155',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.45,
              }}
            >
              {text || '—'}
            </Typography>
          );
        },
      },
      {
        field: 'calculationDescription',
        headerName: 'Mô tả cách tính',
        width: 220,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => {
          const text = truncateTextToMaxLines((params.row as any).calculationDescription, 4, 220);
          return (
            <Typography
              variant="body2"
              sx={{
                width: '100%',
                fontSize: '0.8125rem',
                color: '#334155',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.45,
              }}
            >
              {text || '—'}
            </Typography>
          );
        },
      },
      {
        field: 'scalingOpportunity',
        headerName: 'Cơ hội nhân rộng phát triển',
        width: 220,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => {
          const text = truncateTextToMaxLines((params.row as any).scalingOpportunity, 4, 220);
          return (
            <Typography
              variant="body2"
              sx={{
                width: '100%',
                fontSize: '0.8125rem',
                color: '#334155',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                display: '-webkit-box',
                WebkitLineClamp: 4,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.45,
              }}
            >
              {text || '—'}
            </Typography>
          );
        },
      },
      {
        field: 'rewardStatuses',
        headerName: 'Tình trạng khen thưởng',
        width: 210,
        align: 'left',
        headerAlign: 'left',
        sortable: false,
        renderCell: (params) => (
          <RewardStatusCell
            row={params.row as Idea}
            isViewOnly={isViewOnly}
            onRewardStatusesChange={handleRewardStatusesChange}
          />
        ),
      },
      {
        field: 'submissionDate',
        headerName: 'Thời gian nộp',
        width: 155,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) => {
          if (!params.value) return '';
          return formatVietnamDateTime(params.value, { withSeconds: true, fallback: '' });
        },
      },
      {
        field: 'implementationDepartment',
        headerName: 'Phòng ban triển khai',
        width: 180,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              fontSize: '0.8125rem',
              color: '#334155',
              lineHeight: 1.4,
              wordBreak: 'break-word',
            }}
          >
            {params.value || '—'}
          </Typography>
        ),
      },
      {
        field: 'note',
        headerName: 'Ghi chú',
        width: 190,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              fontSize: '0.8125rem',
              color: '#334155',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              display: '-webkit-box',
              WebkitLineClamp: 4,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.45,
            }}
          >
            {params.value || '—'}
          </Typography>
        ),
      },
      {
        field: 'benefitValue',
        headerName: 'Giá trị làm lợi (VND)',
        width: 160,
        align: 'right',
        headerAlign: 'right',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              textAlign: 'right',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: '#047857',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatNullableVnd(params.value)}
          </Typography>
        ),
      },
      {
        field: 'rewardAmount',
        headerName: 'Tiền thưởng (VND)',
        width: 150,
        align: 'right',
        headerAlign: 'right',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              textAlign: 'right',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: '#1D4ED8',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatNullableVnd(params.value)}
          </Typography>
        ),
      },
      {
        field: 'rewardApprovalDate',
        headerName: 'Ngày duyệt khen thưởng',
        width: 170,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) => {
          if (!params.value) return '';
          return new Date(params.value).toLocaleString('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
          });
        },
        renderCell: (params) => {
          const val = (params.row as any).rewardApprovalDate;
          return (
            <Typography
              variant="body2"
              sx={{
                fontSize: '0.8125rem',
                color: '#334155',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatVietnamDateTime(val, { withSeconds: true })}
            </Typography>
          );
        },
      },
      {
        field: 'rewardCalculationMethod',
        headerName: 'Phương thức tính thưởng',
        width: 185,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <RewardCalculationMethodCell
            row={params.row as Idea}
            isViewOnly={isViewOnly}
            onMethodChange={handleRewardCalculationMethodChange}
          />
        ),
      },
      {
        field: 'implementationStatus',
        headerName: 'Trạng thái triển khai',
        width: 175,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <ImplementationStatusCell
            row={params.row as Idea}
            isViewOnly={isViewOnly}
            onImplementationStatusChange={handleImplementationStatusChange}
          />
        ),
      },
      {
        field: 'expectedCompletionDate',
        headerName: 'Hạn dự kiến hoàn thành',
        width: 165,
        align: 'left',
        headerAlign: 'left',
        valueGetter: (params) => {
          if (!params.value) return '';
          return formatVietnamDate(params.value, '');
        },
        renderCell: (params) => {
          const val = (params.row as any).expectedCompletionDate;
          return (
            <Typography
              variant="body2"
              sx={{ fontSize: '0.8125rem', color: '#334155', fontVariantNumeric: 'tabular-nums' }}
            >
              {formatVietnamDate(val)}
            </Typography>
          );
        },
      },
      {
        field: 'netReserveStatus',
        headerName: 'Trạng thái duy trì/mở rộng',
        width: 180,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              fontSize: '0.8125rem',
              color: '#334155',
              wordBreak: 'break-word',
            }}
          >
            {(params.row as any).netReserveStatus || '—'}
          </Typography>
        ),
      },
      {
        field: 'reasonNote',
        headerName: 'Ghi chú lý do (Dừng/Hủy)',
        width: 190,
        align: 'left',
        headerAlign: 'left',
        renderCell: (params) => (
          <Typography
            variant="body2"
            sx={{
              width: '100%',
              fontSize: '0.8125rem',
              color: '#334155',
              wordBreak: 'break-word',
              display: '-webkit-box',
              WebkitLineClamp: 4,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {(params.row as any).reasonNote || '—'}
          </Typography>
        ),
      },
      ...(!isViewOnly ? ADMIN_TRACKING_COLUMNS : []),
      ...(!isViewOnly
        ? [
          {
            field: 'actions',
            headerName: 'Thao tác',
            width: 116,
            align: 'right',
            headerAlign: 'right',
            sortable: false,
            renderCell: (params: any) => (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.25 }}>
                <Tooltip title="Xem chi tiết">
                  <IconButton
                    aria-label="Xem chi tiết"
                    onClick={(event) => {
                      event.stopPropagation();
                      openIdeaDetails(params.row as Idea, 'detail');
                    }}
                    size="small"
                    sx={{
                      width: 26,
                      height: 26,
                      p: 0,
                      color: '#64748B',
                      borderRadius: '6px',
                      '&:hover': { color: '#0F172A', backgroundColor: '#F1F5F9' },
                    }}
                  >
                    <VisibilityOutlinedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Lịch sử chỉnh sửa">
                  <IconButton
                    aria-label="Xem lịch sử chỉnh sửa"
                    onClick={(event) => {
                      event.stopPropagation();
                      openIdeaDetails(params.row as Idea, 'history');
                    }}
                    size="small"
                    sx={{
                      width: 26,
                      height: 26,
                      p: 0,
                      color: '#64748B',
                      borderRadius: '6px',
                      '&:hover': { color: '#0F172A', backgroundColor: '#F1F5F9' },
                    }}
                  >
                    <HistoryIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Sửa">
                  <IconButton
                    aria-label="Sửa"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleEdit(params.row as Idea);
                    }}
                    size="small"
                    sx={{
                      width: 26,
                      height: 26,
                      p: 0,
                      color: '#64748B',
                      borderRadius: '6px',
                      '&:hover': { color: '#0F172A', backgroundColor: '#F1F5F9' },
                    }}
                  >
                    <EditOutlinedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Xóa">
                  <IconButton
                    aria-label="Xóa"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleDelete((params.row as Idea)._id);
                    }}
                    size="small"
                    sx={{
                      width: 26,
                      height: 26,
                      p: 0,
                      color: '#64748B',
                      borderRadius: '6px',
                      '&:hover': { color: '#DC2626', backgroundColor: '#FEF2F2' },
                    }}
                  >
                    <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            ),
          } as GridColDef,
        ]
        : []),
    ],
    [
      isViewOnly,
      todayVnStr,
      handleStatusChange,
      handleImplementationStatusChange,
      handleRewardStatusesChange,
      handleRewardCalculationMethodChange,
      handleImageClick,
      openIdeaDetails,
      handleEdit,
      handleDelete,
    ]
  );

  // ==========================================
  // Excel Export Handlers
  // ==========================================

  const handleExportExcel = async () => {
    const fieldDisplayNames: Record<string, string> = {
      ...COLUMN_MENU_LABELS,
      beforeImage: 'Hình trước',
      afterImage: 'Hình sau',
      submissionDate: 'Ngày gửi',
    };

    const visibleGridFields = columns
      .filter((col) => columnVisibilityModel[col.field] !== false)
      .map((col) => col.field);

    const summaryFieldMapping: Record<string, string[]> = {
      submitterSummary: ['fullName', 'department', 'submissionDate'],
      ideaSummary: ['idea'],
      implementationSummary: [
        'implementationStatus',
        'implementationDepartment',
        'expectedCompletionDate',
      ],
      valueSummary: ['benefitValue', 'rewardAmount'],
    };

    const visibleFields = Array.from(
      new Set(['ideaCode', ...visibleGridFields.flatMap((field) => summaryFieldMapping[field] || [field])])
    ).filter((field) => field !== 'actions');

    const exportData = filteredIdeas.map((idea) => {
      const row: Record<string, any> = {};

      visibleFields.forEach((field) => {
        const displayName = fieldDisplayNames[field] || field;

        if (field === 'beforeImage') {
          const hasImg =
            (idea as any).beforeImageUrl ||
            (idea as any).beforeImagePath ||
            (idea as any).beforeImage;
          row[displayName] = hasImg ? 'Có' : 'Không';
        } else if (field === 'afterImage') {
          const hasImg =
            (idea as any).afterImageUrl ||
            (idea as any).afterImagePath ||
            (idea as any).afterImage;
          row[displayName] = hasImg ? 'Có' : 'Không';
        } else if (field === 'rewardApprovalDate') {
          // Excel stores wall time, not a timezone. Keep the full Vietnamese
          // timestamp (including milliseconds) and format the cell separately.
          const date = idea.rewardApprovalDate;
          row[displayName] = date
            ? (new Date(date).getTime() + 7 * 3600000 - Date.UTC(1899, 11, 30)) / 86400000
            : '';
        } else if (['expectedCompletionDate', 'signedDate', 'fbPostedDate', 'submissionDate'].includes(field)) {
          row[displayName] = toVietnamDateStr((idea as any)[field]);
        } else if (field === 'fbPosted' || field === 'isPaid') {
          row[displayName] = (idea as any)[field] ? 'Có' : 'Không';
        } else if (field === 'status') {
          row[displayName] = IdeaStatusLabels[normalizeIdeaStatus(idea.status)];
        } else if (field === 'rewardStatuses') {
          const rewardStatuses: RewardStatus[] = (idea as any).rewardStatuses || [];
          row[displayName] =
            rewardStatuses.length > 0
              ? rewardStatuses.map((s) => RewardStatusLabels[s]).join(', ')
              : '';
        } else if (field === 'rewardCalculationMethod') {
          const method = (idea as any)[field] as RewardCalculationMethod | undefined;
          row[displayName] = method ? RewardCalculationMethodLabels[method] : '';
        } else {
          row[displayName] = (idea as any)[field] ?? '';
        }
      });

      return row;
    });

    const XLSX = await import('xlsx');
    // Chuỗi được ghi dạng chữ (không phải công thức) nên không cần thêm dấu ' phía trước.
    const ws = XLSX.utils.json_to_sheet(exportData);
    visibleFields.forEach((field, c) => {
      if (!['benefitValue', 'rewardAmount', 'rewardApprovalDate'].includes(field)) return;
      for (let r = 1; r <= exportData.length; r++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })];
        if (cell?.t !== 'n') continue;
        cell.z = field === 'rewardApprovalDate'
          ? 'dd/mm/yyyy hh:mm:ss'
          : Number.isInteger(cell.v) ? '#,##0' : '#,##0.00';
      }
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ý tưởng cải tiến');
    XLSX.writeFile(wb, 'danh_sach_y_tuong.xlsx');
  };

  const handleExportExcelViewOnly = async () => {
    const fieldDisplayNames: Record<string, string> = {
      ideaCode: 'Mã ý tưởng',
      fullName: 'Họ và tên',
      department: 'Đơn vị',
      idea: 'Ý tưởng',
      status: 'Trạng thái',
      rewardStatuses: 'Tình trạng khen thưởng',
      rewardCalculationMethod: 'Phương thức tính thưởng',
      beforeImage: 'Hình trước',
      afterImage: 'Hình sau',
      note: 'Ghi chú',
    };

    const visibleFields = Array.from(VIEW_ONLY_FIELDS).filter((field) => field !== 'actions');

    const exportData = filteredIdeas.map((idea) => {
      const row: Record<string, any> = {};

      visibleFields.forEach((field) => {
        const displayName = fieldDisplayNames[field] || field;

        if (field === 'beforeImage') {
          const hasImg =
            (idea as any).beforeImageUrl ||
            (idea as any).beforeImagePath ||
            (idea as any).beforeImage;
          row[displayName] = hasImg ? 'Có' : 'Không';
        } else if (field === 'afterImage') {
          const hasImg =
            (idea as any).afterImageUrl ||
            (idea as any).afterImagePath ||
            (idea as any).afterImage;
          row[displayName] = hasImg ? 'Có' : 'Không';
        } else if (field === 'status') {
          row[displayName] = IdeaStatusLabels[normalizeIdeaStatus(idea.status)];
        } else if (field === 'rewardStatuses') {
          const rewardStatuses: RewardStatus[] = (idea as any).rewardStatuses || [];
          row[displayName] =
            rewardStatuses.length > 0
              ? rewardStatuses.map((s) => RewardStatusLabels[s]).join(', ')
              : '';
        } else if (field === 'rewardCalculationMethod') {
          const method = (idea as any)[field] as RewardCalculationMethod | undefined;
          row[displayName] = method ? RewardCalculationMethodLabels[method] : '';
        } else {
          row[displayName] = (idea as any)[field] ?? '';
        }
      });

      return row;
    });

    const XLSX = await import('xlsx');
    // Chuỗi được ghi dạng chữ (không phải công thức) nên không cần thêm dấu ' phía trước.
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ý tưởng cải tiến');
    XLSX.writeFile(wb, 'danh_sach_y_tuong.xlsx');
  };

  // ==========================================
  // Scroll Sync & Row Height
  // ==========================================

  const showFullWidthTable = tableViewPreset === 'all' || tableViewPreset === 'custom';
  const getRowHeight = useCallback(() => 'auto' as const, []);

  useEffect(() => {
    if (!showFullWidthTable) return;
    const topScrollElement = topScrollRef.current;
    const dataGridElement = dataGridRef.current?.querySelector(
      '.MuiDataGrid-virtualScroller'
    ) as HTMLElement | null;

    if (!topScrollElement || !dataGridElement) return;

    const syncSpacerWidth = () => {
      const invisibleContent = topScrollElement.querySelector('div') as HTMLElement | null;
      if (invisibleContent) {
        const w = dataGridElement.scrollWidth || 4800;
        invisibleContent.style.width = `${w}px`;
      }
    };

    syncSpacerWidth();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncSpacerWidth);
      resizeObserver.observe(dataGridElement);
    }

    const handleTopScroll = () => {
      dataGridElement.scrollLeft = topScrollElement.scrollLeft;
    };

    const handleDataGridScroll = () => {
      topScrollElement.scrollLeft = dataGridElement.scrollLeft;
    };

    topScrollElement.addEventListener('scroll', handleTopScroll);
    dataGridElement.addEventListener('scroll', handleDataGridScroll);

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      topScrollElement.removeEventListener('scroll', handleTopScroll);
      dataGridElement.removeEventListener('scroll', handleDataGridScroll);
    };
  }, [filteredIdeas, showFullWidthTable, columnVisibilityModel]);

  // ==========================================
  // Filter Counts, Active Chips & Pipeline Items
  // ==========================================

  const activeFilterCount = [
    departmentFilter.length > 0,
    statusFilter.length > 0,
    rewardStatusesFilter.length > 0,
    Boolean(rewardCalculationMethodFilter),
    implementationDepartmentFilter.length > 0,
    Boolean(implementationStatusFilter),
    Boolean(submissionDateFromFilter || submissionDateToFilter),
    Boolean(rewardApprovalDateFromFilter || rewardApprovalDateToFilter),
  ].filter(Boolean).length;

  const hasAnyFilter =
    activeFilterCount > 0 ||
    Boolean(ideaCodeFilter.trim() || fullNameFilter.trim() || ideaTextFilter.trim());

  const pipelineItems = useMemo(
    () => [
      {
        id: 'all',
        label: 'Tất cả',
        statuses: [] as IdeaStatus[],
        count: pipelineCounts.all,
        dot: undefined as string | undefined,
      },
      {
        id: 'new',
        label: 'Đề nghị mới',
        statuses: [IdeaStatus.DE_NGHI_MOI],
        count: pipelineCounts.inbox,
        dot: '#2563EB',
      },
      {
        id: 'review',
        label: 'Đang xem xét',
        statuses: [IdeaStatus.XEM_XET, IdeaStatus.CHO_PHE_DUYET],
        count: pipelineCounts.review,
        dot: '#D97706',
      },
      {
        id: 'execution',
        label: 'Đang triển khai',
        statuses: [IdeaStatus.TRIEN_KHAI, IdeaStatus.BAO_CAO_A3],
        count: pipelineCounts.execution,
        dot: '#0284C7',
      },
      {
        id: 'done',
        label: 'Hoàn thành',
        statuses: [IdeaStatus.DONE, IdeaStatus.KHEN_THUONG],
        count: pipelineCounts.completed,
        dot: '#059669',
      },
    ],
    [pipelineCounts]
  );

  const isPipelineItemActive = (statuses: IdeaStatus[]): boolean => {
    if (statuses.length === 0) return statusFilter.length === 0;
    return (
      statusFilter.length === statuses.length && statuses.every((st) => statusFilter.includes(st))
    );
  };

  const handlePipelineClick = (statuses: IdeaStatus[]) => {
    if (statuses.length === 0) {
      setStatusFilter([]);
    } else if (isPipelineItemActive(statuses)) {
      setStatusFilter([]);
    } else {
      setStatusFilter(statuses);
    }
    resetPages();
  };

  const isToolsMenuOpen = Boolean(toolsMenuAnchor);
  const openToolsMenu = (e: React.MouseEvent<HTMLElement>) => setToolsMenuAnchor(e.currentTarget);
  const closeToolsMenu = () => setToolsMenuAnchor(null);

  const secondaryToolbarBtnSx = {
    height: 34,
    px: 1.25,
    fontSize: '0.8125rem',
    fontWeight: 500,
    color: '#334155',
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    whiteSpace: 'nowrap',
    '&:hover': {
      borderColor: '#94A3B8',
      backgroundColor: '#F8FAFC',
    },
  } as const;

  const ghostLinkBtnSx = {
    height: 34,
    px: 1,
    fontSize: '0.8125rem',
    fontWeight: 500,
    color: '#475569',
    whiteSpace: 'nowrap',
    '&:hover': {
      color: '#1D4ED8',
      backgroundColor: '#EFF6FF',
    },
  } as const;

  // Detail Drawer image availability check
  const detailImages = useMemo(() => {
    if (!selectedIdeaForDetail) return { before: null, after: null, hasAny: false };
    const row = selectedIdeaForDetail as any;
    const before = resolveImageUrl(row.beforeImage, row.beforeImageUrl, row.beforeImagePath);
    const after = resolveImageUrl(row.afterImage, row.afterImageUrl, row.afterImagePath);
    return { before, after, hasAny: Boolean(before || after) };
  }, [selectedIdeaForDetail]);

  // Mobile table visibility flags combining summary columns
  const showMobileCode = Boolean(columnVisibilityModel.ideaCode);
  const showMobileSubmitter = Boolean(
    columnVisibilityModel.fullName || columnVisibilityModel.submitterSummary
  );
  const showMobileDept = Boolean(
    columnVisibilityModel.department || columnVisibilityModel.submitterSummary
  );
  const showMobileIdea = Boolean(
    columnVisibilityModel.idea || columnVisibilityModel.ideaSummary
  );
  const showMobileStatus = Boolean(columnVisibilityModel.status);
  const showMobileImpl = Boolean(
    columnVisibilityModel.implementationStatus || columnVisibilityModel.implementationSummary
  );
  const showMobileBenefit = Boolean(
    columnVisibilityModel.benefitValue || columnVisibilityModel.valueSummary
  );
  const showMobileReward = Boolean(
    columnVisibilityModel.rewardAmount || columnVisibilityModel.valueSummary
  );

  // Active filter chips list (rendered when collapsed)
  const activeChips: { key: string; label: string; onDelete: () => void }[] = [];
  if (isMobile && fullNameFilter.trim()) {
    activeChips.push({
      key: 'fullName',
      label: `Họ tên: ${fullNameFilter.trim()}`,
      onDelete: () => {
        setFullNameFilter('');
        resetPages();
      },
    });
  }
  if (isMobile && ideaTextFilter.trim()) {
    activeChips.push({
      key: 'ideaText',
      label: `Nội dung: ${ideaTextFilter.trim()}`,
      onDelete: () => {
        setIdeaTextFilter('');
        resetPages();
      },
    });
  }
  departmentFilter.forEach((dep) => {
    activeChips.push({
      key: `dept-${dep}`,
      label: `Đơn vị: ${dep}`,
      onDelete: () => {
        setDepartmentFilter((prev) => prev.filter((d) => d !== dep));
        resetPages();
      },
    });
  });
  statusFilter.forEach((st) => {
    activeChips.push({
      key: `st-${st}`,
      label: `Trạng thái: ${IdeaStatusLabels[st]}`,
      onDelete: () => {
        setStatusFilter((prev) => prev.filter((s) => s !== st));
        resetPages();
      },
    });
  });
  rewardStatusesFilter.forEach((rs) => {
    activeChips.push({
      key: `rs-${rs}`,
      label: RewardStatusLabels[rs],
      onDelete: () => {
        setRewardStatusesFilter((prev) => prev.filter((r) => r !== rs));
        resetPages();
      },
    });
  });
  if (rewardCalculationMethodFilter) {
    activeChips.push({
      key: 'method',
      label: `Cách tính: ${RewardCalculationMethodLabels[rewardCalculationMethodFilter]}`,
      onDelete: () => {
        setRewardCalculationMethodFilter('');
        resetPages();
      },
    });
  }
  implementationDepartmentFilter.forEach((dep) => {
    activeChips.push({
      key: `impl-dept-${dep}`,
      label: `ĐV triển khai: ${dep}`,
      onDelete: () => {
        setImplementationDepartmentFilter((prev) => prev.filter((d) => d !== dep));
        resetPages();
      },
    });
  });
  if (implementationStatusFilter) {
    activeChips.push({
      key: 'impl-status',
      label: `Triển khai: ${implementationStatusFilter}`,
      onDelete: () => {
        setImplementationStatusFilter('');
        resetPages();
      },
    });
  }
  if (submissionDateFromFilter || submissionDateToFilter) {
    activeChips.push({
      key: 'sub-date',
      label: `Ngày nộp: ${submissionDateFromFilter || '...'} → ${submissionDateToFilter || '...'}`,
      onDelete: () => {
        setSubmissionDateFromFilter('');
        setSubmissionDateToFilter('');
        resetPages();
      },
    });
  }
  if (rewardApprovalDateFromFilter || rewardApprovalDateToFilter) {
    activeChips.push({
      key: 'reward-date',
      label: `Duyệt thưởng: ${rewardApprovalDateFromFilter || '...'} → ${rewardApprovalDateToFilter || '...'}`,
      onDelete: () => {
        setRewardApprovalDateFromFilter('');
        setRewardApprovalDateToFilter('');
        resetPages();
      },
    });
  }

  return (
    <Box sx={{ width: '100%' }}>
      {/* ==========================================
          1. Compact Single-Row Page Header
          ========================================== */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1,
          minHeight: 36,
          mb: 1.5,
        }}
      >
        {/* Left Cluster: Heading + Sibling Count Pill */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            pl: { xs: '44px', md: 0 },
            minWidth: 0,
          }}
        >
          <Typography
            component="h1"
            sx={{
              fontSize: { xs: '1.125rem', md: '1.375rem' },
              fontWeight: 700,
              color: '#0F172A',
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
            }}
          >
            Quản lý Ý tưởng
          </Typography>
          <Box
            component="span"
            sx={{
              display: { xs: 'none', sm: 'inline-flex' },
              alignItems: 'center',
              backgroundColor: '#E2E8F0',
              color: '#334155',
              fontSize: '0.75rem',
              fontWeight: 600,
              px: 1,
              py: 0.25,
              borderRadius: '999px',
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1.35,
              whiteSpace: 'nowrap',
            }}
          >
            {filteredIdeas.length === ideas.length
              ? `${ideas.length} ý tưởng`
              : `${filteredIdeas.length} / ${ideas.length}`}
          </Box>
        </Box>

        {/* Right Cluster: Quiet Enterprise Toolbar */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
          {!isViewOnly ? (
            !isMobile ? (
              <>
                <Button
                  component="a"
                  href={REWARD_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="small"
                  endIcon={
                    <OpenInNewIcon
                      aria-hidden="true"
                      sx={{ fontSize: '14px !important', color: '#64748B' }}
                    />
                  }
                  sx={ghostLinkBtnSx}
                >
                  Tính thưởng
                </Button>
                <Button
                  component="a"
                  href={REWARD_SHEET_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="small"
                  endIcon={
                    <OpenInNewIcon
                      aria-hidden="true"
                      sx={{ fontSize: '14px !important', color: '#64748B' }}
                    />
                  }
                  sx={ghostLinkBtnSx}
                >
                  Kết quả
                </Button>

                <Divider
                  orientation="vertical"
                  flexItem
                  sx={{ height: 18, alignSelf: 'center', mx: 0.25 }}
                />

                <Button
                  variant="outlined"
                  size="small"
                  startIcon={
                    <UploadIcon
                      aria-hidden="true"
                      sx={{ fontSize: '16px !important', color: '#64748B' }}
                    />
                  }
                  onClick={() => setIsImportDialogOpen(true)}
                  sx={secondaryToolbarBtnSx}
                >
                  Import
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={
                    <FileDownloadIcon
                      aria-hidden="true"
                      sx={{ fontSize: '16px !important', color: '#64748B' }}
                    />
                  }
                  onClick={handleExportExcel}
                  sx={secondaryToolbarBtnSx}
                >
                  Xuất Excel
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={
                    <FileDownloadIcon
                      aria-hidden="true"
                      sx={{ fontSize: '16px !important', color: '#64748B' }}
                    />
                  }
                  onClick={() => setIsExportDialogOpen(true)}
                  sx={secondaryToolbarBtnSx}
                >
                  Export Báo Cáo
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={
                    <EmojiEventsIcon
                      aria-hidden="true"
                      sx={{ fontSize: '16px !important', color: '#D97706' }}
                    />
                  }
                  onClick={() => setIsRaceConfigOpen(true)}
                  sx={secondaryToolbarBtnSx}
                >
                  Cấu hình Đường đua
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={
                    <SyncIcon
                      aria-hidden="true"
                      sx={{ fontSize: '16px !important', color: '#0F766E' }}
                    />
                  }
                  onClick={() => setIsSheetSyncOpen(true)}
                  sx={secondaryToolbarBtnSx}
                >
                  Đồng bộ Sheet
                </Button>
                <Button
                  variant="contained"
                  color="primary"
                  size="small"
                  startIcon={
                    <AddIcon aria-hidden="true" sx={{ fontSize: '17px !important' }} />
                  }
                  onClick={handleAdd}
                  sx={{
                    height: 34,
                    px: 1.75,
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    backgroundColor: '#1D4ED8',
                    whiteSpace: 'nowrap',
                    '&:hover': { backgroundColor: '#1E40AF' },
                  }}
                >
                  Thêm ý tưởng
                </Button>
              </>
            ) : (
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={<AddIcon aria-hidden="true" sx={{ fontSize: '16px !important' }} />}
                onClick={handleAdd}
                sx={{
                  height: 32,
                  px: 1.25,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  backgroundColor: '#1D4ED8',
                  whiteSpace: 'nowrap',
                  '&:hover': { backgroundColor: '#1E40AF' },
                }}
              >
                Thêm ý tưởng
              </Button>
            )
          ) : (
            <Button
              variant="outlined"
              size="small"
              startIcon={
                <FileDownloadIcon
                  aria-hidden="true"
                  sx={{ fontSize: '16px !important', color: '#64748B' }}
                />
              }
              onClick={handleExportExcelViewOnly}
              sx={{
                ...secondaryToolbarBtnSx,
                height: isMobile ? 32 : 34,
              }}
            >
              Xuất Excel
            </Button>
          )}
        </Box>
      </Box>

      {/* ==========================================
          2. Interactive Kaizen Pipeline Strip
          ========================================== */}
      <Paper
        elevation={0}
        sx={{
          mb: 1.5,
          borderRadius: '10px',
          border: '1px solid #E2E8F0',
          backgroundColor: '#FFFFFF',
          p: 0.75,
        }}
      >
        {isMobile ? (
          /* Mobile: 42px horizontal pill strip */
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              overflowX: 'auto',
              gap: 0.75,
              minHeight: 34,
              scrollbarWidth: 'none',
              '&::-webkit-scrollbar': { display: 'none' },
            }}
          >
            {pipelineItems.map((item) => {
              const active = isPipelineItemActive(item.statuses);
              return (
                <Box
                  key={item.id}
                  component="button"
                  type="button"
                  aria-pressed={active}
                  onClick={() => handlePipelineClick(item.statuses)}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.625,
                    height: 32,
                    px: 1.25,
                    borderRadius: '999px',
                    flexShrink: 0,
                    whiteSpace: 'nowrap',
                    fontFamily: 'inherit',
                    fontSize: '0.75rem',
                    fontWeight: active ? 600 : 500,
                    color: active ? '#1E40AF' : '#334155',
                    backgroundColor: active ? '#EFF6FF' : '#F8FAFC',
                    border: active ? '1px solid #93C5FD' : '1px solid #E2E8F0',
                    cursor: 'pointer',
                    transition: 'background-color 120ms ease, border-color 120ms ease',
                  }}
                >
                  {item.dot && (
                    <Box
                      component="span"
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        backgroundColor: item.dot,
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <span>{item.label}</span>
                  <Box
                    component="span"
                    sx={{
                      color: active ? '#1D4ED8' : '#64748B',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    ({item.count})
                  </Box>
                </Box>
              );
            })}
            {!isViewOnly && (
              <Box
                component="span"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  height: 32,
                  px: 1.25,
                  borderRadius: '999px',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  backgroundColor: '#ECFDF5',
                  color: '#047857',
                  border: '1px solid #A7F3D0',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {`Làm lợi: ${totalBenefitValue > 0 ? formatCurrency(totalBenefitValue) : '0\u00A0đ'
                  }`}
              </Box>
            )}
          </Box>
        ) : (
          /* Desktop: 1-row interactive strip + Benefit Summary */
          <Box sx={{ display: 'flex', alignItems: 'stretch', gap: 0.75 }}>
            {pipelineItems.map((item, idx) => {
              const active = isPipelineItemActive(item.statuses);
              return (
                <Box
                  key={item.id}
                  sx={{
                    flex: '1 1 0',
                    minWidth: 110,
                    display: 'flex',
                    pr: idx < pipelineItems.length - 1 ? 0.75 : 0,
                    borderRight:
                      idx < pipelineItems.length - 1 ? '1px solid #F1F5F9' : 'none',
                  }}
                >
                  <Box
                    component="button"
                    type="button"
                    aria-pressed={active}
                    onClick={() => handlePipelineClick(item.statuses)}
                    sx={{
                      width: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'flex-start',
                      px: 1.5,
                      py: 0.75,
                      borderRadius: '8px',
                      fontFamily: 'inherit',
                      textAlign: 'left',
                      cursor: 'pointer',
                      backgroundColor: active ? '#EFF6FF' : 'transparent',
                      border: active ? '1px solid #93C5FD' : '1px solid transparent',
                      transition: 'background-color 120ms ease, border-color 120ms ease',
                      '&:hover': {
                        backgroundColor: active ? '#EFF6FF' : '#F8FAFC',
                      },
                      '&:focus-visible': {
                        outline: '2px solid #2563EB',
                        outlineOffset: '1px',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.625, mb: 0.25 }}>
                      {item.dot && (
                        <Box
                          component="span"
                          sx={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            backgroundColor: item.dot,
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <Typography
                        component="span"
                        sx={{
                          fontSize: '0.75rem',
                          fontWeight: active ? 600 : 500,
                          color: active ? '#1E40AF' : '#64748B',
                          lineHeight: 1.25,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.label}
                      </Typography>
                    </Box>
                    <Typography
                      component="span"
                      sx={{
                        fontSize: '1.125rem',
                        fontWeight: 700,
                        color: active ? '#1E40AF' : '#0F172A',
                        lineHeight: 1.2,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {item.count.toLocaleString('vi-VN')}
                    </Typography>
                  </Box>
                </Box>
              );
            })}

            {!isViewOnly && (
              <Box
                sx={{
                  minWidth: 210,
                  flex: '1.35 1 210px',
                  borderLeft: '1px solid #E2E8F0',
                  px: 1.75,
                  py: 0.75,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}
              >
                <Typography
                  sx={{
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    color: '#64748B',
                    lineHeight: 1.25,
                    mb: 0.25,
                    whiteSpace: 'nowrap',
                  }}
                >
                  Tổng giá trị làm lợi
                </Typography>
                <Typography
                  sx={{
                    fontSize: '1.0625rem',
                    fontWeight: 700,
                    color: '#047857',
                    lineHeight: 1.2,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {`${totalBenefitValue.toLocaleString('vi-VN')}\u00A0đ`}
                </Typography>
              </Box>
            )}
          </Box>
        )}
      </Paper>

      {error && (
        <Alert severity="error" onClose={() => setError('')} sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      )}

      {/* ==========================================
          3. Unified Workspace Card
          ========================================== */}
      <Paper
        elevation={0}
        sx={{
          width: '100%',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          backgroundColor: '#FFFFFF',
          overflow: 'hidden',
          position: 'relative',
          '& .MuiDataGrid-root': {
            border: 'none',
          },
          '& .MuiDataGrid-cell, & .MuiDataGrid-cell--withRenderer': {
            borderColor: '#F1F5F9',
            whiteSpace: 'normal',
            lineHeight: 1.45,
            padding: '10px 8px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'flex-start',
            wordBreak: 'break-word',
          },
          '& .MuiDataGrid-cell--textRight, & .MuiDataGrid-cell--withRenderer.MuiDataGrid-cell--textRight': {
            justifyContent: 'flex-end',
            textAlign: 'right',
          },
          '& .MuiDataGrid-cell--textCenter, & .MuiDataGrid-cell--withRenderer.MuiDataGrid-cell--textCenter': {
            justifyContent: 'center',
            textAlign: 'center',
          },
          '& .MuiDataGrid-cell:focus, & .MuiDataGrid-columnHeader:focus': {
            outline: 'none',
          },
          '& .MuiDataGrid-cell:focus-visible, & .MuiDataGrid-columnHeader:focus-visible': {
            outline: '2px solid rgba(29, 78, 216, 0.35)',
            outlineOffset: '-2px',
          },
          '& .MuiDataGrid-columnHeaders': {
            backgroundColor: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
            minHeight: '38px !important',
            maxHeight: '38px !important',
          },
          '& .MuiDataGrid-columnHeader': {
            backgroundColor: '#F8FAFC',
            padding: '0 8px',
          },
          '& .MuiDataGrid-columnHeaderTitle': {
            fontSize: '0.78125rem',
            fontWeight: 600,
            color: '#475569',
            whiteSpace: 'nowrap',
          },
          '& .MuiDataGrid-row': {
            alignItems: 'stretch',
            cursor: 'pointer',
          },
          '& .MuiDataGrid-row:hover': {
            backgroundColor: '#F8FAFC',
          },
          '& .MuiDataGrid-row.vico-row-selected': {
            backgroundColor: '#EFF6FF',
            '&:hover': {
              backgroundColor: '#DBEAFE',
            },
          },
          ...(showFullWidthTable && {
            '& .MuiDataGrid-columnHeader[data-field="actions"]': {
              position: 'sticky',
              right: 0,
              zIndex: 4,
              backgroundColor: '#F8FAFC',
              borderLeft: '1px solid #E2E8F0',
            },
            '& .MuiDataGrid-cell[data-field="actions"]': {
              position: 'sticky',
              right: 0,
              zIndex: 3,
              backgroundColor: '#FFFFFF',
              borderLeft: '1px solid #E2E8F0',
            },
            '& .MuiDataGrid-row:hover .MuiDataGrid-cell[data-field="actions"]': {
              backgroundColor: '#F8FAFC',
            },
            '& .MuiDataGrid-row.vico-row-selected .MuiDataGrid-cell[data-field="actions"]': {
              backgroundColor: '#EFF6FF',
            },
          }),
        }}
      >
        {/* Row 3.1: Search & Filter Bar */}
        <Box
          sx={{
            px: { xs: 1.5, sm: 2 },
            py: 1,
            borderBottom: '1px solid #E2E8F0',
            backgroundColor: '#FFFFFF',
          }}
        >
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <TextField
              placeholder="Mã ý tưởng"
              size="small"
              value={ideaCodeFilter}
              onChange={handleIdeaCodeFilter}
              inputProps={{ 'aria-label': 'Mã ý tưởng' }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon aria-hidden="true" sx={{ fontSize: 16, color: '#94A3B8' }} />
                  </InputAdornment>
                ),
                endAdornment: ideaCodeFilter ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Xóa mã ý tưởng"
                      onClick={() => {
                        setIdeaCodeFilter('');
                        resetPages();
                      }}
                      sx={{ p: 0.25, color: '#64748B', '&:hover': { color: '#0F172A' } }}
                    >
                      <CloseIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              }}
              sx={{
                ...compactInputSx,
                width: isMobile ? 'auto' : 155,
                flex: isMobile ? '1 1 120px' : '0 0 155px',
              }}
            />

            {!isMobile && (
              <>
                <TextField
                  placeholder="Họ và tên"
                  size="small"
                  value={fullNameFilter}
                  onChange={handleFullNameFilter}
                  inputProps={{ 'aria-label': 'Họ và tên' }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon aria-hidden="true" sx={{ fontSize: 16, color: '#94A3B8' }} />
                      </InputAdornment>
                    ),
                    endAdornment: fullNameFilter ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label="Xóa họ và tên"
                          onClick={() => {
                            setFullNameFilter('');
                            resetPages();
                          }}
                          sx={{ p: 0.25, color: '#64748B', '&:hover': { color: '#0F172A' } }}
                        >
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </InputAdornment>
                    ) : undefined,
                  }}
                  sx={{ ...compactInputSx, width: 175, flex: '0 0 175px' }}
                />
                <TextField
                  placeholder="Nội dung ý tưởng"
                  size="small"
                  value={ideaTextFilter}
                  onChange={handleIdeaTextFilter}
                  inputProps={{ 'aria-label': 'Nội dung ý tưởng' }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon aria-hidden="true" sx={{ fontSize: 16, color: '#94A3B8' }} />
                      </InputAdornment>
                    ),
                    endAdornment: ideaTextFilter ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label="Xóa nội dung tìm kiếm"
                          onClick={() => {
                            setIdeaTextFilter('');
                            resetPages();
                          }}
                          sx={{ p: 0.25, color: '#64748B', '&:hover': { color: '#0F172A' } }}
                        >
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </InputAdornment>
                    ) : undefined,
                  }}
                  sx={{ ...compactInputSx, flex: '1 1 200px', minWidth: 200 }}
                />
              </>
            )}

            <Button
              variant="outlined"
              size="small"
              aria-expanded={filtersExpanded}
              onClick={() => setFiltersExpanded(!filtersExpanded)}
              startIcon={<FilterListIcon aria-hidden="true" sx={{ fontSize: 16 }} />}
              endIcon={
                filtersExpanded ? (
                  <ExpandLessIcon aria-hidden="true" sx={{ fontSize: 16 }} />
                ) : (
                  <ExpandMoreIcon aria-hidden="true" sx={{ fontSize: 16 }} />
                )
              }
              sx={{
                height: 34,
                px: 1.25,
                fontSize: '0.8125rem',
                fontWeight: 500,
                color: filtersExpanded || activeFilterCount > 0 ? '#1E40AF' : '#334155',
                borderColor: filtersExpanded || activeFilterCount > 0 ? '#93C5FD' : '#CBD5E1',
                backgroundColor: filtersExpanded || activeFilterCount > 0 ? '#EFF6FF' : '#FFFFFF',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                '&:hover': {
                  borderColor: '#94A3B8',
                  backgroundColor: '#F8FAFC',
                },
              }}
            >
              {activeFilterCount > 0 ? `Bộ lọc (${activeFilterCount})` : 'Bộ lọc'}
            </Button>

            {isMobile && !isViewOnly && (
              <>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<MoreHorizIcon aria-hidden="true" sx={{ fontSize: 16 }} />}
                  onClick={openToolsMenu}
                  aria-haspopup="menu"
                  aria-expanded={isToolsMenuOpen ? 'true' : undefined}
                  sx={{
                    height: 34,
                    px: 1,
                    fontSize: '0.8125rem',
                    color: '#334155',
                    borderColor: '#CBD5E1',
                    backgroundColor: '#FFFFFF',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Tiện ích
                </Button>
                <Menu
                  anchorEl={toolsMenuAnchor}
                  open={isToolsMenuOpen}
                  onClose={closeToolsMenu}
                  PaperProps={{ sx: { minWidth: 210, mt: 0.5 } }}
                >
                  <MenuItem
                    onClick={() => {
                      closeToolsMenu();
                      handleExportExcel();
                    }}
                    sx={{ gap: 1.25, fontSize: '0.875rem' }}
                  >
                    <FileDownloadIcon sx={{ fontSize: 18, color: '#475569' }} />
                    Xuất Excel
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeToolsMenu();
                      setIsExportDialogOpen(true);
                    }}
                    sx={{ gap: 1.25, fontSize: '0.875rem' }}
                  >
                    <FileDownloadIcon sx={{ fontSize: 18, color: '#475569' }} />
                    Export Báo Cáo
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      closeToolsMenu();
                      setIsImportDialogOpen(true);
                    }}
                    sx={{ gap: 1.25, fontSize: '0.875rem' }}
                  >
                    <UploadIcon sx={{ fontSize: 18, color: '#475569' }} />
                    Import
                  </MenuItem>
                  <Divider sx={{ my: 0.5 }} />
                  <MenuItem
                    component="a"
                    href={REWARD_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeToolsMenu}
                    sx={{ gap: 1.25, fontSize: '0.875rem', justifyContent: 'space-between' }}
                  >
                    <span>Tính thưởng</span>
                    <OpenInNewIcon sx={{ fontSize: 16, color: '#64748B' }} />
                  </MenuItem>
                  <MenuItem
                    component="a"
                    href={REWARD_SHEET_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeToolsMenu}
                    sx={{ gap: 1.25, fontSize: '0.875rem', justifyContent: 'space-between' }}
                  >
                    <span>Kết quả</span>
                    <OpenInNewIcon sx={{ fontSize: 16, color: '#64748B' }} />
                  </MenuItem>
                </Menu>
              </>
            )}

            {hasAnyFilter && (
              <Button
                variant="text"
                size="small"
                onClick={handleClearAllFilters}
                sx={{
                  height: 34,
                  px: 1,
                  fontSize: '0.8125rem',
                  color: '#64748B',
                  whiteSpace: 'nowrap',
                  '&:hover': {
                    color: '#DC2626',
                    backgroundColor: '#FEF2F2',
                  },
                }}
              >
                Xóa bộ lọc
              </Button>
            )}
          </Box>

          {/* Active Filter Chips Bar (when Advanced Filters collapsed) */}
          {!filtersExpanded && activeChips.length > 0 && (
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 0.75,
                mt: 1,
                pt: 0.75,
                borderTop: '1px dashed #E2E8F0',
              }}
            >
              {activeChips.map((chip) => (
                <Chip
                  key={chip.key}
                  label={chip.label}
                  size="small"
                  onDelete={chip.onDelete}
                  sx={{
                    height: 24,
                    fontSize: '0.75rem',
                    backgroundColor: '#EFF6FF',
                    color: '#1E40AF',
                    border: '1px solid #BFDBFE',
                    '& .MuiChip-deleteIcon': {
                      fontSize: 15,
                      color: '#60A5FA',
                      '&:hover': { color: '#1D4ED8' },
                    },
                  }}
                />
              ))}
            </Box>
          )}

          {/* Collapsible Advanced Filters with Static Labels */}
          <Collapse in={filtersExpanded}>
            <Box
              sx={{
                mt: 1.25,
                pt: 1.25,
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                flexDirection: 'column',
                gap: 1.5,
              }}
            >
              {isMobile && (
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr', gap: 1 }}>
                  <Box>
                    <Typography component="label" sx={staticFilterLabelSx}>
                      Họ và tên người đề xuất
                    </Typography>
                    <TextField
                      fullWidth
                      placeholder="Họ và tên"
                      size="small"
                      value={fullNameFilter}
                      onChange={handleFullNameFilter}
                      inputProps={{ 'aria-label': 'Họ và tên' }}
                      sx={compactInputSx}
                    />
                  </Box>
                  <Box>
                    <Typography component="label" sx={staticFilterLabelSx}>
                      Nội dung ý tưởng
                    </Typography>
                    <TextField
                      fullWidth
                      placeholder="Nội dung ý tưởng"
                      size="small"
                      value={ideaTextFilter}
                      onChange={handleIdeaTextFilter}
                      inputProps={{ 'aria-label': 'Nội dung ý tưởng' }}
                      sx={compactInputSx}
                    />
                  </Box>
                </Box>
              )}

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, 1fr)',
                    md: 'repeat(3, 1fr)',
                    lg: 'repeat(6, 1fr)',
                  },
                  gap: 1.25,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography component="label" sx={staticFilterLabelSx}>
                    Đơn vị đề xuất
                  </Typography>
                  <Select
                    fullWidth
                    multiple
                    displayEmpty
                    inputProps={{ 'aria-label': 'Đơn vị đề xuất' }}
                    value={departmentFilter}
                    onChange={handleDepartmentFilterChange}
                    renderValue={(selected) => {
                      if ((selected as string[]).length === 0) {
                        return <span style={{ color: '#64748B' }}>Tất cả đơn vị</span>;
                      }
                      return (selected as string[]).join(', ');
                    }}
                    size="small"
                    sx={{ height: 34, fontSize: '0.8125rem' }}
                  >
                    {uniqueDepartments.map((dep) => (
                      <MenuItem key={dep} value={dep}>
                        <Checkbox size="small" checked={departmentFilter.indexOf(dep) > -1} />
                        <ListItemText primary={dep} />
                      </MenuItem>
                    ))}
                  </Select>
                </Box>

                <Box sx={{ minWidth: 0 }}>
                  <Typography component="label" sx={staticFilterLabelSx}>
                    Trạng thái
                  </Typography>
                  <Select
                    fullWidth
                    multiple
                    displayEmpty
                    inputProps={{ 'aria-label': 'Lọc trạng thái ý tưởng' }}
                    value={statusFilter}
                    onChange={handleStatusFilterChange}
                    renderValue={(selected) => {
                      if ((selected as IdeaStatus[]).length === 0) {
                        return <span style={{ color: '#64748B' }}>Tất cả trạng thái</span>;
                      }
                      return (selected as IdeaStatus[])
                        .map((s) => IdeaStatusLabels[s])
                        .join(', ');
                    }}
                    size="small"
                    sx={{ height: 34, fontSize: '0.8125rem' }}
                  >
                    {Object.values(IdeaStatus).map((status) => (
                      <MenuItem key={status} value={status}>
                        <Checkbox size="small" checked={statusFilter.indexOf(status) > -1} />
                        <ListItemText primary={IdeaStatusLabels[status]} />
                      </MenuItem>
                    ))}
                  </Select>
                </Box>

                <Box sx={{ minWidth: 0 }}>
                  <Typography component="label" sx={staticFilterLabelSx}>
                    Tình trạng khen thưởng
                  </Typography>
                  <Select
                    fullWidth
                    multiple
                    displayEmpty
                    inputProps={{ 'aria-label': 'Tình trạng khen thưởng' }}
                    value={rewardStatusesFilter}
                    onChange={handleRewardStatusesFilterChange}
                    renderValue={(selected) => {
                      if ((selected as RewardStatus[]).length === 0) {
                        return <span style={{ color: '#64748B' }}>Tất cả</span>;
                      }
                      return (selected as RewardStatus[])
                        .map((s) => RewardStatusLabels[s])
                        .join(', ');
                    }}
                    size="small"
                    sx={{ height: 34, fontSize: '0.8125rem' }}
                  >
                    {Object.values(RewardStatus).map((status) => (
                      <MenuItem key={status} value={status}>
                        <Checkbox
                          size="small"
                          checked={rewardStatusesFilter.indexOf(status) > -1}
                        />
                        <ListItemText primary={RewardStatusLabels[status]} />
                      </MenuItem>
                    ))}
                  </Select>
                </Box>

                <Box sx={{ minWidth: 0 }}>
                  <Typography component="label" sx={staticFilterLabelSx}>
                    Cách tính thưởng
                  </Typography>
                  <Select
                    fullWidth
                    displayEmpty
                    inputProps={{ 'aria-label': 'Cách tính thưởng' }}
                    value={rewardCalculationMethodFilter}
                    onChange={handleRewardCalculationMethodFilterChange}
                    renderValue={(selected) => {
                      if (!selected) {
                        return <span style={{ color: '#64748B' }}>Tất cả</span>;
                      }
                      return RewardCalculationMethodLabels[selected as RewardCalculationMethod];
                    }}
                    size="small"
                    sx={{ height: 34, fontSize: '0.8125rem' }}
                  >
                    <MenuItem value="" sx={{ color: '#64748B' }}>
                      Tất cả
                    </MenuItem>
                    {Object.values(RewardCalculationMethod).map((method) => (
                      <MenuItem key={method} value={method}>
                        {RewardCalculationMethodLabels[method]}
                      </MenuItem>
                    ))}
                  </Select>
                </Box>

                <Box sx={{ minWidth: 0 }}>
                  <Typography component="label" sx={staticFilterLabelSx}>
                    Đơn vị triển khai
                  </Typography>
                  <Select
                    fullWidth
                    multiple
                    displayEmpty
                    inputProps={{ 'aria-label': 'Đơn vị triển khai' }}
                    value={implementationDepartmentFilter}
                    onChange={handleImplementationDepartmentFilterChange}
                    renderValue={(selected) => {
                      if ((selected as string[]).length === 0) {
                        return <span style={{ color: '#64748B' }}>Tất cả</span>;
                      }
                      return (selected as string[]).join(', ');
                    }}
                    size="small"
                    sx={{ height: 34, fontSize: '0.8125rem' }}
                  >
                    {uniqueImplementationDepartments.map((dep) => (
                      <MenuItem key={dep} value={dep}>
                        <Checkbox
                          size="small"
                          checked={implementationDepartmentFilter.indexOf(dep) > -1}
                        />
                        <ListItemText primary={dep} />
                      </MenuItem>
                    ))}
                  </Select>
                </Box>

                <Box sx={{ minWidth: 0 }}>
                  <Typography component="label" sx={staticFilterLabelSx}>
                    Trạng thái triển khai
                  </Typography>
                  <Select
                    fullWidth
                    displayEmpty
                    inputProps={{ 'aria-label': 'Trạng thái triển khai' }}
                    value={implementationStatusFilter}
                    onChange={handleImplementationStatusFilterChange}
                    renderValue={(selected) => {
                      if (!selected) {
                        return <span style={{ color: '#64748B' }}>Tất cả</span>;
                      }
                      return selected;
                    }}
                    size="small"
                    sx={{ height: 34, fontSize: '0.8125rem' }}
                  >
                    <MenuItem value="" sx={{ color: '#64748B' }}>
                      Tất cả
                    </MenuItem>
                    {uniqueImplementationStatuses.map((st) => (
                      <MenuItem key={st} value={st}>
                        {st}
                      </MenuItem>
                    ))}
                  </Select>
                </Box>
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
                  gap: 1.5,
                }}
              >
                <Box>
                  <Typography component="span" sx={staticFilterLabelSx}>
                    Ngày nộp (Từ ngày — Đến ngày)
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <TextField
                      type="date"
                      size="small"
                      value={submissionDateFromFilter}
                      onChange={handleSubmissionDateFromFilter}
                      inputProps={{ 'aria-label': 'Ngày nộp từ ngày' }}
                      sx={{ ...compactInputSx, flex: '1 1 130px', maxWidth: 165 }}
                    />
                    <Typography variant="caption" sx={{ color: '#64748B' }}>
                      —
                    </Typography>
                    <TextField
                      type="date"
                      size="small"
                      value={submissionDateToFilter}
                      onChange={handleSubmissionDateToFilter}
                      inputProps={{ 'aria-label': 'Ngày nộp đến ngày' }}
                      sx={{ ...compactInputSx, flex: '1 1 130px', maxWidth: 165 }}
                    />
                  </Box>
                </Box>

                <Box>
                  <Typography component="span" sx={staticFilterLabelSx}>
                    Ngày duyệt thưởng (Từ ngày — Đến ngày)
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <TextField
                      type="date"
                      size="small"
                      value={rewardApprovalDateFromFilter}
                      onChange={handleRewardApprovalDateFromFilter}
                      inputProps={{ 'aria-label': 'Ngày duyệt thưởng từ ngày' }}
                      sx={{ ...compactInputSx, flex: '1 1 130px', maxWidth: 165 }}
                    />
                    <Typography variant="caption" sx={{ color: '#64748B' }}>
                      —
                    </Typography>
                    <TextField
                      type="date"
                      size="small"
                      value={rewardApprovalDateToFilter}
                      onChange={handleRewardApprovalDateToFilter}
                      inputProps={{ 'aria-label': 'Ngày duyệt thưởng đến ngày' }}
                      sx={{ ...compactInputSx, flex: '1 1 130px', maxWidth: 165 }}
                    />
                  </Box>
                </Box>
              </Box>
            </Box>
          </Collapse>
        </Box>

        {/* Row 3.2: View Presets & Column Manager Row */}
        {(!isViewOnly || isMobile) && (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 1,
              px: { xs: 1.5, sm: 2 },
              py: 0.75,
              backgroundColor: '#F8FAFC',
              borderBottom: '1px solid #E2E8F0',
            }}
          >
            {!isMobile && !isViewOnly ? (
              <ToggleButtonGroup
                exclusive
                size="small"
                value={tableViewPreset}
                onChange={handleTableViewPresetChange}
                aria-label="Chế độ hiển thị bảng ý tưởng"
                sx={{
                  backgroundColor: '#E2E8F0',
                  p: '2px',
                  borderRadius: '8px',
                  '& .MuiToggleButtonGroup-grouped': {
                    border: 'none',
                    borderRadius: '6px !important',
                    margin: 0,
                    height: 26,
                    textTransform: 'none',
                    fontSize: '0.78125rem',
                    fontWeight: 500,
                    color: '#475569',
                    px: 1.25,
                    py: 0,
                    whiteSpace: 'nowrap',
                    '&:hover': {
                      color: '#0F172A',
                      backgroundColor: 'rgba(255,255,255,0.5)',
                    },
                    '&.Mui-selected': {
                      backgroundColor: '#FFFFFF',
                      color: '#0F172A',
                      fontWeight: 600,
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
                      '&:hover': {
                        backgroundColor: '#FFFFFF',
                      },
                    },
                  },
                }}
              >
                <ToggleButton value="overview">Tổng quan</ToggleButton>
                <ToggleButton value="implementation">Triển khai</ToggleButton>
                <ToggleButton value="reward">Khen thưởng</ToggleButton>
                <ToggleButton value="all">Toàn bộ</ToggleButton>
                {tableViewPreset === 'custom' && (
                  <ToggleButton value="custom" disabled>
                    Tùy chỉnh
                  </ToggleButton>
                )}
              </ToggleButtonGroup>
            ) : (
              <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 500 }}>
                Chế độ hiển thị
              </Typography>
            )}

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {isMobile && (
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={mobileViewMode}
                  onChange={(_e, val) => {
                    if (val) setMobileViewMode(val);
                  }}
                  aria-label="Kiểu hiển thị trên di động"
                  sx={{
                    backgroundColor: '#E2E8F0',
                    p: '2px',
                    borderRadius: '8px',
                    '& .MuiToggleButtonGroup-grouped': {
                      border: 'none',
                      borderRadius: '6px !important',
                      margin: 0,
                      height: 26,
                      textTransform: 'none',
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      color: '#475569',
                      px: 1,
                      py: 0,
                      gap: 0.5,
                      '&.Mui-selected': {
                        backgroundColor: '#FFFFFF',
                        color: '#0F172A',
                        fontWeight: 600,
                        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
                      },
                    },
                  }}
                >
                  <ToggleButton value="cards">
                    <ViewModuleIcon sx={{ fontSize: 15 }} />
                    Thẻ
                  </ToggleButton>
                  <ToggleButton value="table">
                    <ViewListIcon sx={{ fontSize: 15 }} />
                    Bảng
                  </ToggleButton>
                </ToggleButtonGroup>
              )}

              {!isViewOnly && !isMobile && (
                <>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={
                      <ViewColumnIcon
                        aria-hidden="true"
                        sx={{ fontSize: '15px !important', color: '#64748B' }}
                      />
                    }
                    onClick={openColMenu}
                    aria-haspopup="menu"
                    aria-expanded={isColMenuOpen ? 'true' : undefined}
                    sx={{
                      height: 28,
                      px: 1.25,
                      fontSize: '0.78125rem',
                      fontWeight: 500,
                      color: '#334155',
                      borderColor: '#CBD5E1',
                      backgroundColor: '#FFFFFF',
                      whiteSpace: 'nowrap',
                      '&:hover': {
                        borderColor: '#94A3B8',
                        backgroundColor: '#F8FAFC',
                      },
                    }}
                  >
                    Tùy chỉnh cột
                  </Button>
                  <Menu
                    anchorEl={colMenuAnchor}
                    open={isColMenuOpen}
                    onClose={closeColMenu}
                    PaperProps={{ sx: { maxHeight: 480 } }}
                  >
                    <MenuItem
                      onClick={handleSelectAllColumns}
                      sx={{ borderBottom: '1px solid #E2E8F0', fontWeight: 500 }}
                    >
                      <Checkbox
                        size="small"
                        checked={allColumnsSelected}
                        indeterminate={
                          !allColumnsSelected &&
                          ALL_COLUMN_FIELDS.some((field) => columnVisibilityModel[field])
                        }
                      />
                      <ListItemText primary="Chọn tất cả" />
                    </MenuItem>
                    <Divider />
                    {ALL_COLUMN_FIELDS.map((field) => (
                      <MenuItem key={field} onClick={() => handleToggleColumn(field)}>
                        <Checkbox size="small" checked={Boolean(columnVisibilityModel[field])} />
                        <ListItemText primary={COLUMN_MENU_LABELS[field]} />
                      </MenuItem>
                    ))}
                  </Menu>
                </>
              )}
            </Box>
          </Box>
        )}

        {/* Top horizontal scroll sync bar (only in full/custom table mode on desktop) */}
        {!isMobile && showFullWidthTable && (
          <Box
            ref={topScrollRef}
            sx={{
              position: 'sticky',
              top: 0,
              zIndex: 10,
              backgroundColor: 'transparent',
              borderBottom: '1px solid #E2E8F0',
              height: '10px',
              overflowX: 'auto',
              overflowY: 'hidden',
              '&::-webkit-scrollbar': { height: '8px' },
              '&::-webkit-scrollbar-track': { background: '#F1F5F9' },
              '&::-webkit-scrollbar-thumb': { background: '#CBD5E1', borderRadius: '4px' },
              '&::-webkit-scrollbar-thumb:hover': { background: '#94A3B8' },
            }}
          >
            <Box
              sx={{
                width: '100%',
                minWidth: 'max-content',
                height: '1px',
                visibility: 'hidden',
              }}
            />
          </Box>
        )}

        {/* Row 3.3: DataGrid (Desktop) or Compact Cards / Table (Mobile) */}
        <Box ref={dataGridRef} sx={{ width: '100%', overflow: 'auto' }}>
          {isMobile ? (
            <Box sx={{ p: 1.5 }}>
              {mobileViewMode === 'cards' ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                  {filteredIdeas.length === 0 ? (
                    <Box sx={{ py: 5, textAlign: 'center' }}>
                      <Typography variant="body2" sx={{ color: '#64748B', mb: 1 }}>
                        Không tìm thấy ý tưởng phù hợp
                      </Typography>
                      {hasAnyFilter && (
                        <Button size="small" variant="outlined" onClick={handleClearAllFilters}>
                          Xóa bộ lọc
                        </Button>
                      )}
                    </Box>
                  ) : (
                    filteredIdeas
                      .slice(mobilePage * mobilePageSize, (mobilePage + 1) * mobilePageSize)
                      .map((idea) => {
                        const preview = parseCleanIdeaPreview(
                          idea.idea,
                          idea.department,
                          idea.solution
                        );
                        const isSelectedCard =
                          detailModalOpen && selectedIdeaForDetail?._id === idea._id;

                        return (
                          <Card
                            key={idea._id}
                            elevation={0}
                            tabIndex={0}
                            role={isViewOnly ? 'button' : undefined}
                            onClick={() => openIdeaDetails(idea, 'detail')}
                            onKeyDown={(e) => {
                              if (
                                e.target === e.currentTarget &&
                                (e.key === 'Enter' || e.key === ' ')
                              ) {
                                e.preventDefault();
                                openIdeaDetails(idea, 'detail');
                              }
                            }}
                            sx={{
                              borderRadius: '10px',
                              border: isSelectedCard
                                ? '1px solid #93C5FD'
                                : '1px solid #E2E8F0',
                              backgroundColor: isSelectedCard ? '#EFF6FF' : '#FFFFFF',
                              cursor: 'pointer',
                              '&:hover': { borderColor: '#CBD5E1' },
                              '&:focus-visible': {
                                outline: '2px solid #2563EB',
                                outlineOffset: '2px',
                              },
                            }}
                          >
                            <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                              {/* Top Row: Code + Status */}
                              <Box
                                sx={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 1,
                                  mb: 0.75,
                                }}
                              >
                                <Box sx={ideaCodeBadgeSx}>{(idea as any).ideaCode || '—'}</Box>
                                <StatusCell
                                  row={idea}
                                  isViewOnly={isViewOnly}
                                  onStatusChange={handleStatusChange}
                                />
                              </Box>

                              {/* Clean Idea Title & Excerpt */}
                              <Typography
                                sx={{
                                  fontSize: '0.875rem',
                                  fontWeight: 600,
                                  color: '#0F172A',
                                  lineHeight: 1.35,
                                  display: '-webkit-box',
                                  WebkitLineClamp: preview.excerpt ? 2 : 3,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  mb: preview.excerpt ? 0.375 : 0.625,
                                }}
                              >
                                {preview.title}
                              </Typography>

                              {preview.excerpt && (
                                <Typography
                                  sx={{
                                    fontSize: '0.78125rem',
                                    color: '#475569',
                                    lineHeight: 1.4,
                                    display: '-webkit-box',
                                    WebkitLineClamp: 1,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    mb: 0.625,
                                  }}
                                >
                                  {preview.excerpt}
                                </Typography>
                              )}

                              {(!isViewOnly || idea.status === IdeaStatus.DONE) &&
                                (Number((idea as any).benefitValue) > 0 ||
                                  Number((idea as any).rewardAmount) > 0) && (
                                  <Typography
                                    sx={{
                                      fontSize: '0.75rem',
                                      fontWeight: 600,
                                      color: '#047857',
                                      fontVariantNumeric: 'tabular-nums',
                                      mb: 0.625,
                                      lineHeight: 1.35,
                                    }}
                                  >
                                    {Number((idea as any).benefitValue) > 0 &&
                                      `Làm lợi: ${formatCurrency((idea as any).benefitValue)}`}
                                    {Number((idea as any).benefitValue) > 0 &&
                                      Number((idea as any).rewardAmount) > 0 &&
                                      ' · '}
                                    {Number((idea as any).rewardAmount) > 0 && (
                                      <Box
                                        component="span"
                                        sx={{
                                          color: '#0F172A',
                                          fontWeight: 600,
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        {`Thưởng: ${formatCurrency((idea as any).rewardAmount)}`}
                                      </Box>
                                    )}
                                  </Typography>
                                )}

                              {/* Single-line Metadata + Actions */}
                              <Box
                                sx={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 1,
                                  pt: 0.75,
                                  borderTop: '1px solid #F1F5F9',
                                }}
                              >
                                <Typography
                                  sx={{
                                    fontSize: '0.75rem',
                                    color: '#475569',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    minWidth: 0,
                                    flex: 1,
                                  }}
                                >
                                  <Box component="span" sx={{ fontWeight: 600, color: '#0F172A' }}>
                                    {idea.fullName || 'Chưa rõ'}
                                  </Box>
                                  {' · '}
                                  {idea.department || 'Chưa rõ'}
                                  {' · '}
                                  <Box
                                    component="span"
                                    sx={{ color: '#64748B', fontVariantNumeric: 'tabular-nums' }}
                                  >
                                    {formatVietnamDate(idea.submissionDate)}
                                  </Box>
                                </Typography>

                                {!isViewOnly && (
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
                                    <IconButton
                                      size="small"
                                      aria-label="Xem chi tiết"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openIdeaDetails(idea, 'detail');
                                      }}
                                      sx={{ width: 28, height: 28, p: 0, color: '#64748B' }}
                                    >
                                      <VisibilityOutlinedIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                    <IconButton
                                      size="small"
                                      aria-label="Xem lịch sử chỉnh sửa"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openIdeaDetails(idea, 'history');
                                      }}
                                      sx={{ width: 28, height: 28, p: 0, color: '#64748B' }}
                                    >
                                      <HistoryIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                    <IconButton
                                      size="small"
                                      aria-label="Sửa"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleEdit(idea);
                                      }}
                                      sx={{ width: 28, height: 28, p: 0, color: '#64748B' }}
                                    >
                                      <EditOutlinedIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                    <IconButton
                                      size="small"
                                      aria-label="Xóa"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDelete(idea._id);
                                      }}
                                      sx={{
                                        width: 28,
                                        height: 28,
                                        p: 0,
                                        color: '#64748B',
                                        '&:hover': { color: '#DC2626' },
                                      }}
                                    >
                                      <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                  </Box>
                                )}
                              </Box>
                            </CardContent>
                          </Card>
                        );
                      })
                  )}
                </Box>
              ) : (
                /* Mobile Table View */
                <TableContainer
                  component={Paper}
                  elevation={0}
                  sx={{ border: '1px solid #E2E8F0', borderRadius: '8px', overflowX: 'auto' }}
                >
                  <Table size="small" sx={{ minWidth: 640 }}>
                    <TableHead>
                      <TableRow sx={{ backgroundColor: '#F8FAFC' }}>
                        {showMobileCode && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, whiteSpace: 'nowrap' }}
                          >
                            Mã
                          </TableCell>
                        )}
                        {showMobileSubmitter && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, minWidth: 140 }}
                          >
                            Người đề xuất
                          </TableCell>
                        )}
                        {showMobileDept && !showMobileSubmitter && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, minWidth: 120 }}
                          >
                            Đơn vị
                          </TableCell>
                        )}
                        {showMobileIdea && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, minWidth: 190 }}
                          >
                            Ý tưởng
                          </TableCell>
                        )}
                        {showMobileStatus && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, whiteSpace: 'nowrap' }}
                          >
                            Trạng thái
                          </TableCell>
                        )}
                        {showMobileImpl && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, whiteSpace: 'nowrap' }}
                          >
                            Triển khai
                          </TableCell>
                        )}
                        {showMobileBenefit && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, whiteSpace: 'nowrap' }}
                          >
                            Làm lợi
                          </TableCell>
                        )}
                        {showMobileReward && (
                          <TableCell
                            sx={{ fontWeight: 600, color: '#475569', py: 1, whiteSpace: 'nowrap' }}
                          >
                            Thưởng
                          </TableCell>
                        )}
                        {!isViewOnly && (
                          <TableCell
                            align="right"
                            sx={{ fontWeight: 600, color: '#475569', py: 1, whiteSpace: 'nowrap' }}
                          >
                            Thao tác
                          </TableCell>
                        )}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {filteredIdeas
                        .slice(mobilePage * mobilePageSize, (mobilePage + 1) * mobilePageSize)
                        .map((idea) => {
                          const preview = parseCleanIdeaPreview(
                            idea.idea,
                            idea.department,
                            idea.solution
                          );
                          return (
                            <TableRow
                              key={idea._id}
                              hover
                              sx={{ cursor: 'pointer', verticalAlign: 'top' }}
                              onClick={() => openIdeaDetails(idea, 'detail')}
                            >
                              {showMobileCode && (
                                <TableCell sx={{ py: 1, whiteSpace: 'nowrap' }}>
                                  <Box
                                    sx={{
                                      ...ideaCodeBadgeSx,
                                      whiteSpace: 'nowrap',
                                      wordBreak: 'normal',
                                      overflowWrap: 'normal',
                                    }}
                                  >
                                    {(idea as any).ideaCode || '—'}
                                  </Box>
                                </TableCell>
                              )}
                              {showMobileSubmitter && (
                                <TableCell sx={{ py: 1, minWidth: 140 }}>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontWeight: 600, color: '#0F172A', fontSize: '0.8125rem' }}
                                  >
                                    {idea.fullName || '—'}
                                  </Typography>
                                  {showMobileDept && (
                                    <Typography variant="caption" sx={{ color: '#475569' }}>
                                      {idea.department || '—'}
                                    </Typography>
                                  )}
                                </TableCell>
                              )}
                              {showMobileDept && !showMobileSubmitter && (
                                <TableCell sx={{ py: 1, minWidth: 120 }}>
                                  {idea.department || '—'}
                                </TableCell>
                              )}
                              {showMobileIdea && (
                                <TableCell sx={{ py: 1, minWidth: 190 }}>
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      fontSize: '0.8125rem',
                                      fontWeight: 500,
                                      color: '#0F172A',
                                      display: '-webkit-box',
                                      WebkitLineClamp: 2,
                                      WebkitBoxOrient: 'vertical',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    {preview.title}
                                  </Typography>
                                </TableCell>
                              )}
                              {showMobileStatus && (
                                <TableCell sx={{ py: 1, whiteSpace: 'nowrap' }}>
                                  <StatusCell
                                    row={idea}
                                    isViewOnly={isViewOnly}
                                    onStatusChange={handleStatusChange}
                                  />
                                </TableCell>
                              )}
                              {showMobileImpl && (
                                <TableCell sx={{ py: 1, whiteSpace: 'nowrap' }}>
                                  <ImplementationStatusCell
                                    row={idea}
                                    isViewOnly={isViewOnly}
                                    onImplementationStatusChange={handleImplementationStatusChange}
                                  />
                                </TableCell>
                              )}
                              {showMobileBenefit && (
                                <TableCell
                                  sx={{
                                    py: 1,
                                    fontVariantNumeric: 'tabular-nums',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {hasNumericValue((idea as any).benefitValue)
                                    ? formatNullableVnd((idea as any).benefitValue, true)
                                    : '—'}
                                </TableCell>
                              )}
                              {showMobileReward && (
                                <TableCell
                                  sx={{
                                    py: 1,
                                    fontVariantNumeric: 'tabular-nums',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {hasNumericValue((idea as any).rewardAmount)
                                    ? formatNullableVnd((idea as any).rewardAmount, true)
                                    : '—'}
                                </TableCell>
                              )}
                              {!isViewOnly && (
                                <TableCell align="right" sx={{ py: 1, whiteSpace: 'nowrap' }}>
                                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.25 }}>
                                    <IconButton
                                      size="small"
                                      aria-label="Sửa"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleEdit(idea);
                                      }}
                                      sx={{ color: '#64748B', '&:hover': { color: '#0F172A' } }}
                                    >
                                      <EditOutlinedIcon sx={{ fontSize: 17 }} />
                                    </IconButton>
                                    <IconButton
                                      size="small"
                                      aria-label="Xóa"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDelete(idea._id);
                                      }}
                                      sx={{ color: '#64748B', '&:hover': { color: '#DC2626' } }}
                                    >
                                      <DeleteOutlineIcon sx={{ fontSize: 17 }} />
                                    </IconButton>
                                  </Box>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}

              {/* Mobile Pagination */}
              {filteredIdeas.length > 0 && (
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    mt: 1.5,
                    gap: 1.5,
                  }}
                >
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => setMobilePage(Math.max(0, mobilePage - 1))}
                    disabled={mobilePage === 0}
                  >
                    Trước
                  </Button>
                  <Typography
                    variant="body2"
                    sx={{ color: '#475569', fontVariantNumeric: 'tabular-nums', fontSize: '0.8125rem' }}
                  >
                    Trang {mobilePage + 1} / {Math.ceil(filteredIdeas.length / mobilePageSize)}
                  </Typography>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() =>
                      setMobilePage(
                        Math.min(Math.ceil(filteredIdeas.length / mobilePageSize) - 1, mobilePage + 1)
                      )
                    }
                    disabled={mobilePage >= Math.ceil(filteredIdeas.length / mobilePageSize) - 1}
                  >
                    Sau
                  </Button>
                </Box>
              )}
            </Box>
          ) : (
            /* Desktop DataGrid */
            <DataGrid
              rows={filteredIdeas}
              columns={columns}
              columnHeaderHeight={38}
              columnVisibilityModel={columnVisibilityModel}
              onColumnVisibilityModelChange={(model) => {
                setTableViewPreset('custom');
                setColumnVisibilityModel(model);
              }}
              onRowClick={(params) => openIdeaDetails(params.row as Idea)}
              getRowId={(row) => row._id}
              getRowClassName={(params) =>
                detailModalOpen && selectedIdeaForDetail?._id === params.id
                  ? 'vico-row-selected'
                  : ''
              }
              paginationModel={paginationModel}
              onPaginationModelChange={setPaginationModel}
              pageSizeOptions={[10, 25, 50]}
              disableRowSelectionOnClick
              disableVirtualization={showFullWidthTable}
              columnBuffer={showFullWidthTable ? 30 : 3}
              loading={loading}
              getRowHeight={getRowHeight}
              getEstimatedRowHeight={() => 84}
              autoHeight
              sx={{
                width: '100%',
              }}
            />
          )}
        </Box>
      </Paper>

      {/* ==========================================
          4. Detail Drawer ("Hồ sơ ý tưởng")
          ========================================== */}
      <Drawer
        anchor="right"
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        PaperProps={{
          sx: {
            width: isSmallMobile ? '100%' : { sm: 620, md: 700 },
            maxWidth: '100vw',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#F8FAFC',
            borderLeft: '1px solid #E2E8F0',
          },
        }}
      >
        {/* Drawer Header with Prev / Next Navigation */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1.5,
            px: 2.5,
            py: 1.75,
            backgroundColor: '#FFFFFF',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#0F172A', lineHeight: 1.25 }}>
              Hồ sơ ý tưởng
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: '#64748B', fontVariantNumeric: 'tabular-nums' }}
            >
              {currentDetailIndex >= 0
                ? `Ý tưởng ${currentDetailIndex + 1} / ${filteredIdeas.length}`
                : 'Xem toàn bộ thông tin chi tiết của ý tưởng'}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            <Tooltip title="Ý tưởng trước">
              <span>
                <IconButton
                  aria-label="Ý tưởng trước"
                  size="small"
                  disabled={currentDetailIndex <= 0}
                  onClick={handlePrevIdea}
                  sx={{
                    color: '#475569',
                    border: '1px solid #E2E8F0',
                    borderRadius: '6px',
                    width: 30,
                    height: 30,
                  }}
                >
                  <KeyboardArrowUpIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Ý tưởng tiếp">
              <span>
                <IconButton
                  aria-label="Ý tưởng tiếp"
                  size="small"
                  disabled={
                    currentDetailIndex < 0 || currentDetailIndex >= filteredIdeas.length - 1
                  }
                  onClick={handleNextIdea}
                  sx={{
                    color: '#475569',
                    border: '1px solid #E2E8F0',
                    borderRadius: '6px',
                    width: 30,
                    height: 30,
                  }}
                >
                  <KeyboardArrowDownIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
            <IconButton
              aria-label="Đóng hồ sơ ý tưởng"
              onClick={() => setDetailModalOpen(false)}
              size="small"
              sx={{
                ml: 0.5,
                color: '#64748B',
                width: 30,
                height: 30,
                '&:hover': { color: '#0F172A', backgroundColor: '#F1F5F9' },
              }}
            >
              <CloseIcon sx={{ fontSize: 19 }} />
            </IconButton>
          </Box>
        </Box>

        {!isViewOnly && selectedIdeaForDetail && (
          <Box sx={{ backgroundColor: '#FFFFFF', borderBottom: '1px solid #E2E8F0', px: 2 }}>
            <Tabs
              value={detailTab}
              onChange={(_e, value) => setDetailTab(value)}
              variant="fullWidth"
            >
              <Tab
                value="detail"
                label="Thông tin chi tiết"
                sx={{ textTransform: 'none', fontWeight: 500 }}
              />
              <Tab
                value="history"
                label={
                  <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                    <HistoryIcon sx={{ fontSize: 17 }} />
                    <span>Lịch sử chỉnh sửa</span>
                    {detailHistoryTotal !== null && (
                      <Typography
                        component="span"
                        variant="caption"
                        sx={{
                          px: 0.75,
                          py: 0.125,
                          borderRadius: '4px',
                          backgroundColor: '#F1F5F9',
                          color: '#475569',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 600,
                        }}
                      >
                        {detailHistoryTotal}
                      </Typography>
                    )}
                  </Box>
                }
                sx={{ textTransform: 'none', fontWeight: 500 }}
              />
            </Tabs>
          </Box>
        )}

        <DialogContent dividers sx={{ flex: 1, px: { xs: 2, sm: 2.5 }, borderColor: '#E2E8F0' }}>
          {selectedIdeaForDetail &&
            (!isViewOnly && detailTab === 'history' ? (
              <IdeaHistoryTimeline
                ideaId={selectedIdeaForDetail._id}
                active={detailModalOpen && detailTab === 'history'}
                refreshKey={historyRefreshKey}
                onTotalChange={setDetailHistoryTotal}
              />
            ) : (
              <Box
                key={selectedIdeaForDetail._id}
                sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}
              >
                {/* Header Submitter Info */}
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 1.5,
                  }}
                >
                  <Box>
                    <Box sx={{ ...ideaCodeBadgeSx, fontSize: '0.8125rem', mb: 0.5 }}>
                      {(selectedIdeaForDetail as any).ideaCode || '—'}
                    </Box>
                    <Typography variant="h6" sx={{ fontWeight: 600, color: '#0F172A' }}>
                      {selectedIdeaForDetail.fullName || 'Chưa cung cấp tên'}
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#475569' }}>
                      {selectedIdeaForDetail.department || 'Chưa có đơn vị'}
                    </Typography>
                    {!isViewOnly &&
                      (selectedIdeaForDetail.updatedBy || selectedIdeaForDetail.updatedAt) && (
                        <Typography
                          variant="caption"
                          sx={{
                            color: '#64748B',
                            display: 'block',
                            mt: 0.5,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          Cập nhật gần nhất
                          {selectedIdeaForDetail.updatedBy
                            ? ` bởi ${selectedIdeaForDetail.updatedBy}`
                            : ''}
                          {selectedIdeaForDetail.updatedAt
                            ? ` lúc ${formatVietnamDateTime(selectedIdeaForDetail.updatedAt)}`
                            : ''}
                        </Typography>
                      )}
                  </Box>
                  <StatusCell
                    row={selectedIdeaForDetail}
                    isViewOnly={isViewOnly}
                    onStatusChange={handleStatusChange}
                  />
                </Box>

                <Divider />

                {/* 1. Nội dung ý tưởng (includes benefitOutcome, resourcesUsed, scalingOpportunity) */}
                <Accordion
                  defaultExpanded
                  elevation={0}
                  sx={{
                    border: '1px solid #E2E8F0',
                    borderRadius: '10px !important',
                    '&::before': { display: 'none' },
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon sx={{ fontSize: 18, color: '#64748B' }} />}
                  >
                    <Typography sx={{ fontWeight: 600, color: '#0F172A', fontSize: '0.938rem' }}>
                      Nội dung ý tưởng
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: '#0F172A' }}>
                      {formatCleanIdeaDetailText(
                        (selectedIdeaForDetail as any).idea,
                        selectedIdeaForDetail.department
                      )}
                    </Typography>

                    {(selectedIdeaForDetail as any).solution && (
                      <Box sx={{ mt: 2 }}>
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 600, color: '#1D4ED8', fontSize: '0.8125rem' }}
                        >
                          Thực trạng
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: '#0F172A', mt: 0.25, whiteSpace: 'pre-wrap' }}
                        >
                          {(selectedIdeaForDetail as any).solution}
                        </Typography>
                      </Box>
                    )}

                    {(selectedIdeaForDetail as any).benefit && (
                      <Box sx={{ mt: 2 }}>
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 600, color: '#059669', fontSize: '0.8125rem' }}
                        >
                          Giải pháp
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: '#0F172A', mt: 0.25, whiteSpace: 'pre-wrap' }}
                        >
                          {(selectedIdeaForDetail as any).benefit}
                        </Typography>
                      </Box>
                    )}

                    {(selectedIdeaForDetail as any).benefitOutcome && (
                      <Box sx={{ mt: 2 }}>
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 600, color: '#047857', fontSize: '0.8125rem' }}
                        >
                          Lợi ích mang lại
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: '#0F172A', mt: 0.25, whiteSpace: 'pre-wrap' }}
                        >
                          {(selectedIdeaForDetail as any).benefitOutcome}
                        </Typography>
                      </Box>
                    )}

                    {(selectedIdeaForDetail as any).resourcesUsed && (
                      <Box sx={{ mt: 2 }}>
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 600, color: '#475569', fontSize: '0.8125rem' }}
                        >
                          Nguồn lực sử dụng
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: '#0F172A', mt: 0.25, whiteSpace: 'pre-wrap' }}
                        >
                          {(selectedIdeaForDetail as any).resourcesUsed}
                        </Typography>
                      </Box>
                    )}

                    {(selectedIdeaForDetail as any).scalingOpportunity && (
                      <Box sx={{ mt: 2 }}>
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 600, color: '#0284C7', fontSize: '0.8125rem' }}
                        >
                          Cơ hội nhân rộng phát triển
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: '#0F172A', mt: 0.25, whiteSpace: 'pre-wrap' }}
                        >
                          {(selectedIdeaForDetail as any).scalingOpportunity}
                        </Typography>
                      </Box>
                    )}

                    <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid #E2E8F0' }}>
                      <Typography variant="caption" sx={{ color: '#64748B' }}>
                        Ngày nộp
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 500,
                          color: '#0F172A',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatVietnamDate(selectedIdeaForDetail.submissionDate)}
                      </Typography>
                    </Box>
                  </AccordionDetails>
                </Accordion>

                {/* 2. Hình ảnh (auto-expanded when images exist, side-by-side grid, keyboard focusable) */}
                <Accordion
                  defaultExpanded={detailImages.hasAny}
                  elevation={0}
                  sx={{
                    border: '1px solid #E2E8F0',
                    borderRadius: '10px !important',
                    '&::before': { display: 'none' },
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon sx={{ fontSize: 18, color: '#64748B' }} />}
                  >
                    <Typography sx={{ fontWeight: 600, color: '#0F172A', fontSize: '0.938rem' }}>
                      Hình ảnh
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    {!detailImages.hasAny ? (
                      <Typography variant="body2" sx={{ color: '#64748B' }}>
                        Không có hình ảnh
                      </Typography>
                    ) : (
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                          gap: 2,
                        }}
                      >
                        {detailImages.before && (
                          <Box sx={{ textAlign: 'center' }}>
                            <Typography
                              variant="caption"
                              sx={{
                                fontWeight: 600,
                                color: '#475569',
                                display: 'block',
                                mb: 0.75,
                              }}
                            >
                              Hình trước
                            </Typography>
                            <Box
                              component="button"
                              type="button"
                              onClick={() =>
                                handleImageClick(
                                  detailImages.before!,
                                  `Hình trước - ${(selectedIdeaForDetail as any).ideaCode || 'N/A'}`
                                )
                              }
                              sx={{
                                p: 0,
                                border: '1px solid #E2E8F0',
                                borderRadius: '8px',
                                background: '#FFFFFF',
                                cursor: 'pointer',
                                overflow: 'hidden',
                                display: 'inline-flex',
                                maxWidth: '100%',
                                '&:hover': { borderColor: '#94A3B8' },
                                '&:focus-visible': {
                                  outline: '2px solid #2563EB',
                                  outlineOffset: '2px',
                                },
                              }}
                            >
                              <Box
                                component="img"
                                src={detailImages.before}
                                alt="Hình trước"
                                sx={{
                                  maxWidth: '100%',
                                  maxHeight: 220,
                                  objectFit: 'contain',
                                  display: 'block',
                                }}
                              />
                            </Box>
                          </Box>
                        )}
                        {detailImages.after && (
                          <Box sx={{ textAlign: 'center' }}>
                            <Typography
                              variant="caption"
                              sx={{
                                fontWeight: 600,
                                color: '#475569',
                                display: 'block',
                                mb: 0.75,
                              }}
                            >
                              Hình sau
                            </Typography>
                            <Box
                              component="button"
                              type="button"
                              onClick={() =>
                                handleImageClick(
                                  detailImages.after!,
                                  `Hình sau - ${(selectedIdeaForDetail as any).ideaCode || 'N/A'}`
                                )
                              }
                              sx={{
                                p: 0,
                                border: '1px solid #E2E8F0',
                                borderRadius: '8px',
                                background: '#FFFFFF',
                                cursor: 'pointer',
                                overflow: 'hidden',
                                display: 'inline-flex',
                                maxWidth: '100%',
                                '&:hover': { borderColor: '#94A3B8' },
                                '&:focus-visible': {
                                  outline: '2px solid #2563EB',
                                  outlineOffset: '2px',
                                },
                              }}
                            >
                              <Box
                                component="img"
                                src={detailImages.after}
                                alt="Hình sau"
                                sx={{
                                  maxWidth: '100%',
                                  maxHeight: 220,
                                  objectFit: 'contain',
                                  display: 'block',
                                }}
                              />
                            </Box>
                          </Box>
                        )}
                      </Box>
                    )}
                  </AccordionDetails>
                </Accordion>

                {/* 3. Thông tin khen thưởng (Admin always sees benefitValue/rewardAmount + rewardApprovalDate & calculationDescription) */}
                <Accordion
                  elevation={0}
                  sx={{
                    border: '1px solid #E2E8F0',
                    borderRadius: '10px !important',
                    '&::before': { display: 'none' },
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon sx={{ fontSize: 18, color: '#64748B' }} />}
                  >
                    <Typography sx={{ fontWeight: 600, color: '#0F172A', fontSize: '0.938rem' }}>
                      Thông tin khen thưởng
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Grid container spacing={2}>
                      {/* Tiền làm lợi & tiền thưởng chỉ admin xem (API công khai không trả về) */}
                      {!isViewOnly && (
                        <>
                          <Grid item xs={6}>
                            <Typography variant="caption" sx={{ color: '#64748B' }}>
                              Giá trị làm lợi
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 600,
                                color: '#047857',
                                fontVariantNumeric: 'tabular-nums',
                                mt: 0.25,
                              }}
                            >
                              {formatNullableVnd((selectedIdeaForDetail as any).benefitValue, true)}
                            </Typography>
                          </Grid>
                          <Grid item xs={6}>
                            <Typography variant="caption" sx={{ color: '#64748B' }}>
                              Tiền thưởng
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 600,
                                color: '#0F172A',
                                fontVariantNumeric: 'tabular-nums',
                                mt: 0.25,
                              }}
                            >
                              {formatNullableVnd((selectedIdeaForDetail as any).rewardAmount, true)}
                            </Typography>
                          </Grid>
                        </>
                      )}

                      <Grid item xs={12} sm={6}>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          Tình trạng khen thưởng
                        </Typography>
                        <Box sx={{ mt: 0.5 }}>
                          <RewardStatusCell
                            row={selectedIdeaForDetail}
                            isViewOnly={isViewOnly}
                            onRewardStatusesChange={handleRewardStatusesChange}
                          />
                        </Box>
                      </Grid>

                      <Grid item xs={12} sm={6}>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          Phương thức tính thưởng
                        </Typography>
                        <Box sx={{ mt: 0.5 }}>
                          <RewardCalculationMethodCell
                            row={selectedIdeaForDetail}
                            isViewOnly={isViewOnly}
                            onMethodChange={handleRewardCalculationMethodChange}
                          />
                        </Box>
                      </Grid>

                      {!isViewOnly && (
                        <>
                          <Grid item xs={12} sm={6}>
                            <Typography variant="caption" sx={{ color: '#64748B' }}>
                              Ngày duyệt khen thưởng
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 500,
                                color: '#0F172A',
                                fontVariantNumeric: 'tabular-nums',
                                mt: 0.25,
                              }}
                            >
                              {(selectedIdeaForDetail as any).rewardApprovalDate
                                ? new Date(
                                  (selectedIdeaForDetail as any).rewardApprovalDate
                                ).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
                                : '—'}
                            </Typography>
                          </Grid>
                          <Grid item xs={12} sm={6}>
                            <Typography variant="caption" sx={{ color: '#64748B' }}>
                              Ngày ký duyệt
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 500,
                                color: '#0F172A',
                                fontVariantNumeric: 'tabular-nums',
                                mt: 0.25,
                              }}
                            >
                              {(selectedIdeaForDetail as any).signedDate
                                ? formatVietnamDate((selectedIdeaForDetail as any).signedDate)
                                : '—'}
                            </Typography>
                          </Grid>
                          <Grid item xs={12} sm={6}>
                            <Typography variant="caption" sx={{ color: '#64748B' }}>
                              Truyền thông Facebook
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{
                                fontWeight: 500,
                                color: (selectedIdeaForDetail as any).fbPosted ? '#047857' : '#64748B',
                                mt: 0.25,
                              }}
                            >
                              {(selectedIdeaForDetail as any).fbPosted ? 'Đã đăng Facebook' : 'Chưa đăng'}
                              {(selectedIdeaForDetail as any).fbPostedDate
                                ? ` (${formatVietnamDate((selectedIdeaForDetail as any).fbPostedDate)})`
                                : ''}
                              {typeof (selectedIdeaForDetail as any).fbPostUrl === 'string' &&
                              /^https?:\/\//i.test((selectedIdeaForDetail as any).fbPostUrl) && (
                                <Box
                                  component="a"
                                  href={(selectedIdeaForDetail as any).fbPostUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  sx={{ ml: 1, color: '#1D4ED8', fontWeight: 600 }}
                                >
                                  Xem bài
                                </Box>
                              )}
                            </Typography>
                          </Grid>
                          {(selectedIdeaForDetail as any).calculationDescription && (
                            <Grid item xs={12}>
                              <Typography variant="caption" sx={{ color: '#64748B' }}>
                                Mô tả cách tính
                              </Typography>
                              <Typography
                                variant="body2"
                                sx={{ color: '#0F172A', mt: 0.25, whiteSpace: 'pre-wrap' }}
                              >
                                {(selectedIdeaForDetail as any).calculationDescription}
                              </Typography>
                            </Grid>
                          )}
                        </>
                      )}
                    </Grid>
                  </AccordionDetails>
                </Accordion>

                {/* 4. Triển khai */}
                <Accordion
                  defaultExpanded
                  elevation={0}
                  sx={{
                    border: '1px solid #E2E8F0',
                    borderRadius: '10px !important',
                    '&::before': { display: 'none' },
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon sx={{ fontSize: 18, color: '#64748B' }} />}
                  >
                    <Typography sx={{ fontWeight: 600, color: '#0F172A', fontSize: '0.938rem' }}>
                      Triển khai
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          Trạng thái triển khai
                        </Typography>
                        <Box sx={{ mt: 0.5 }}>
                          <ImplementationStatusCell
                            row={selectedIdeaForDetail}
                            isViewOnly={isViewOnly}
                            onImplementationStatusChange={handleImplementationStatusChange}
                          />
                        </Box>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          Hạn dự kiến hoàn thành
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 500,
                            color: '#0F172A',
                            fontVariantNumeric: 'tabular-nums',
                            mt: 0.5,
                          }}
                        >
                          {(selectedIdeaForDetail as any).expectedCompletionDate
                            ? formatVietnamDate((selectedIdeaForDetail as any).expectedCompletionDate)
                            : '—'}
                        </Typography>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          Trạng thái duy trì/mở rộng
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 500, color: '#0F172A', mt: 0.5 }}
                        >
                          {(selectedIdeaForDetail as any).netReserveStatus || '—'}
                        </Typography>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          Phòng ban triển khai
                        </Typography>
                        <Typography variant="body2" sx={{ color: '#0F172A', mt: 0.5 }}>
                          {(selectedIdeaForDetail as any).implementationDepartment || '—'}
                        </Typography>
                      </Grid>
                      <Grid item xs={12}>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          Ghi chú lý do (Dừng/Hủy)
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 500,
                            color: '#0F172A',
                            mt: 0.5,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {(selectedIdeaForDetail as any).reasonNote || '—'}
                        </Typography>
                      </Grid>
                    </Grid>
                  </AccordionDetails>
                </Accordion>

                {/* 5. Ghi chú (MUST remain defaultExpanded={false} with exact heading "Ghi chú" for E2E) */}
                {(selectedIdeaForDetail as any).note && (
                  <Accordion
                    defaultExpanded={false}
                    elevation={0}
                    sx={{
                      border: '1px solid #E2E8F0',
                      borderRadius: '10px !important',
                      '&::before': { display: 'none' },
                    }}
                  >
                    <AccordionSummary
                      expandIcon={<ExpandMoreIcon sx={{ fontSize: 18, color: '#64748B' }} />}
                    >
                      <Typography sx={{ fontWeight: 600, color: '#0F172A', fontSize: '0.938rem' }}>
                        Ghi chú
                      </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Typography
                        variant="body2"
                        sx={{ whiteSpace: 'pre-wrap', color: '#0F172A' }}
                      >
                        {(selectedIdeaForDetail as any).note}
                      </Typography>
                    </AccordionDetails>
                  </Accordion>
                )}
              </Box>
            ))}
        </DialogContent>

        {!isViewOnly && (
          <DialogActions
            sx={{
              px: 2.5,
              py: 1.5,
              gap: 1,
              backgroundColor: '#FFFFFF',
              borderTop: '1px solid #E2E8F0',
            }}
          >
            <Button onClick={() => setDetailModalOpen(false)} variant="outlined" size="small">
              Đóng
            </Button>
            <Button
              onClick={() => {
                setDetailModalOpen(false);
                if (selectedIdeaForDetail) handleEdit(selectedIdeaForDetail);
              }}
              variant="contained"
              color="primary"
              size="small"
              startIcon={<EditOutlinedIcon sx={{ fontSize: 16 }} />}
            >
              Sửa
            </Button>
          </DialogActions>
        )}
      </Drawer>

      {/* Dialogs */}
      <IdeaDialog
        open={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSave={handleSave}
        onFetchLatestByCode={fetchLatestByCode}
        idea={selectedIdea || undefined}
        isEdit={isEditMode}
      />
      <Snackbar
        open={toast.open}
        autoHideDuration={toast.severity === 'warning' ? 8000 : 6000}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        sx={{ zIndex: (theme) => theme.zIndex.modal + 10 }}
      >
        <Alert
          severity={toast.severity}
          variant="filled"
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
          sx={{ width: '100%', maxWidth: 460 }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
      <ExportReportDialog
        open={isExportDialogOpen}
        onClose={() => setIsExportDialogOpen(false)}
        ideas={filteredIdeas}
      />
      <ImageLightbox
        open={lightboxOpen}
        imageUrl={lightboxImage}
        title={lightboxTitle}
        onClose={handleCloseLightbox}
      />
      <RewardStatusDialog
        open={isRewardStatusDialogOpen}
        onClose={handleRewardStatusDialogClose}
        onConfirm={handleRewardStatusConfirm}
        currentStatuses={
          (ideas.find((i) => i._id === pendingStatusChange?.ideaId) as any)?.rewardStatuses ||
          EMPTY_REWARD_STATUSES
        }
        targetStatus={pendingStatusChange?.newStatus || ''}
      />
      <ImportDialog
        open={isImportDialogOpen}
        onClose={() => setIsImportDialogOpen(false)}
        onSuccess={() => {
          fetchIdeas();
        }}
      />
      <RaceConfigDialog
        open={isRaceConfigOpen}
        onClose={() => setIsRaceConfigOpen(false)}
      />
      <SheetSyncDialog
        open={isSheetSyncOpen}
        onClose={() => setIsSheetSyncOpen(false)}
        onSynced={() => fetchIdeas()}
      />
    </Box>
  );
};

export default AdminDashboard;
