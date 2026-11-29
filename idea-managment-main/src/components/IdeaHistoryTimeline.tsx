import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  History as HistoryIcon,
  PersonOutline as PersonOutlineIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import api from '../api/config';
import {
  IdeaHistoryEntry,
  IdeaHistoryResponse,
  IdeaHistorySource,
  IdeaStatus,
  IdeaStatusLabels,
  RewardCalculationMethod,
  RewardCalculationMethodLabels,
  RewardStatus,
  RewardStatusLabels,
} from '../types';

interface IdeaHistoryTimelineProps {
  ideaId: string;
  active: boolean;
  refreshKey?: number;
  onTotalChange?: (total: number) => void;
}

const SOURCE_META: Record<
  IdeaHistorySource,
  { label: string; color: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info' }
> = {
  public_submit: { label: 'Nộp công khai', color: 'info' },
  admin_create: { label: 'Admin tạo', color: 'info' },
  admin_edit: { label: 'Sửa tay', color: 'primary' },
  payment_toggle: { label: 'Thanh toán', color: 'success' },
  excel_import: { label: 'Import Excel', color: 'secondary' },
  odoo_sync: { label: 'Đồng bộ Odoo', color: 'warning' },
  a3_report: { label: 'Báo cáo A3', color: 'primary' },
  admin_delete: { label: 'Xóa', color: 'error' },
};

const CURRENCY_FIELDS = new Set(['benefitValue', 'rewardAmount']);
const DATE_FIELDS = new Set([
  'rewardApprovalDate',
  'expectedCompletionDate',
  'implementationDate',
  'completionDate',
  'submissionDate',
]);

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatChangeValue(field: string, value: any): string {
  if (value === null || value === undefined || value === '') return '—';

  if (field === 'isPaid') {
    return value ? 'Đã thanh toán' : 'Chưa thanh toán';
  }

  if (field === 'status') {
    return IdeaStatusLabels[value as IdeaStatus] || String(value);
  }

  if (field === 'rewardCalculationMethod') {
    return RewardCalculationMethodLabels[value as RewardCalculationMethod] || String(value);
  }

  if (field === 'rewardStatuses') {
    if (!Array.isArray(value) || value.length === 0) return '—';
    return value
      .map((item) => RewardStatusLabels[item as RewardStatus] || String(item))
      .join(', ');
  }

  if (CURRENCY_FIELDS.has(field)) {
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value);
    return `${num.toLocaleString('vi-VN')} đ`;
  }

  if (DATE_FIELDS.has(field)) {
    const str = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split('-');
      return `${d}/${m}/${y}`;
    }
    const parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? str : parsed.toLocaleDateString('vi-VN');
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : '—';
  }

  return String(value);
}

const IdeaHistoryTimeline: React.FC<IdeaHistoryTimelineProps> = ({
  ideaId,
  active,
  refreshKey = 0,
  onTotalChange,
}) => {
  const [items, setItems] = useState<IdeaHistoryEntry[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [loadedKey, setLoadedKey] = useState<string>('');

  const currentKey = `${ideaId}:${refreshKey}`;

  const fetchHistory = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!ideaId) return;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const response = await api.get<IdeaHistoryResponse>(
          `/ideas/${encodeURIComponent(ideaId)}/history`,
          { params: { page: targetPage, limit: 20 } }
        );
        const data = response.data;
        setItems((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
        setTotal(data.total || 0);
        setPage(data.page || targetPage);
        setLoadedKey(currentKey);
        if (onTotalChange) {
          onTotalChange(data.total || 0);
        }
      } catch (err: any) {
        setError(
          err?.response?.data?.message || 'Không thể tải lịch sử chỉnh sửa. Vui lòng thử lại.'
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [ideaId, currentKey, onTotalChange]
  );

  useEffect(() => {
    if (!active || !ideaId) return;
    if (loadedKey === currentKey) return;
    fetchHistory(1, false);
  }, [active, ideaId, currentKey, loadedKey, fetchHistory]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 6, gap: 1.5 }}>
        <CircularProgress size={28} />
        <Typography variant="body2" color="text.secondary">
          Đang tải lịch sử chỉnh sửa...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" startIcon={<RefreshIcon />} onClick={() => fetchHistory(1, false)}>
            Thử lại
          </Button>
        }
      >
        {error}
      </Alert>
    );
  }

  if (items.length === 0) {
    return (
      <Box sx={{ textAlign: 'center', py: 6, px: 2 }}>
        <HistoryIcon sx={{ fontSize: 40, color: '#cbd5e1', mb: 1 }} />
        <Typography variant="body2" color="text.secondary">
          Chưa có lịch sử chỉnh sửa nào được ghi nhận cho ý tưởng này.
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          Các thay đổi mới từ lúc bật tính năng sẽ tự động hiển thị tại đây.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="caption" color="text.secondary">
          Hiển thị {items.length} / {total} mốc chỉnh sửa (mới nhất trên cùng)
        </Typography>
        <Button
          size="small"
          startIcon={<RefreshIcon fontSize="small" />}
          onClick={() => fetchHistory(1, false)}
        >
          Làm mới
        </Button>
      </Box>

      {items.map((entry) => {
        const sourceMeta = SOURCE_META[entry.source] || { label: entry.source, color: 'default' as const };
        return (
          <Paper
            key={entry._id}
            variant="outlined"
            sx={{
              p: 2,
              backgroundColor: '#fff',
              borderColor: '#e2e8f0',
              borderRadius: 2,
            }}
          >
            {/* Header row */}
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1,
                mb: 1,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Chip
                  size="small"
                  label={sourceMeta.label}
                  color={sourceMeta.color}
                  variant="outlined"
                  sx={{ fontWeight: 600, height: 22 }}
                />
                <Tooltip title={entry.actor.ip ? `IP: ${entry.actor.ip}` : ''}>
                  <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                    <PersonOutlineIcon sx={{ fontSize: 16, color: '#64748b' }} />
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                      {entry.actor.username}
                    </Typography>
                  </Box>
                </Tooltip>
              </Box>
              <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 500 }}>
                {formatDateTime(entry.createdAt)}
              </Typography>
            </Box>

            {/* Summary */}
            <Typography variant="body2" sx={{ color: '#334155', mb: entry.changes?.length ? 1.25 : 0 }}>
              {entry.summary}
            </Typography>

            {/* Extra metadata */}
            {(entry.metadata?.fileName || entry.metadata?.voucherName) && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: entry.changes?.length ? 1.25 : 0 }}>
                {entry.metadata?.fileName && (
                  <Chip
                    size="small"
                    label={`File: ${entry.metadata.fileName}${entry.metadata.importMode ? ` (${entry.metadata.importMode})` : ''}`}
                    sx={{ fontSize: '0.72rem', backgroundColor: '#f1f5f9' }}
                  />
                )}
                {entry.metadata?.voucherName && (
                  <Chip
                    size="small"
                    label={`Chứng từ: ${entry.metadata.voucherName}`}
                    sx={{ fontSize: '0.72rem', backgroundColor: '#fef3c7', color: '#92400e' }}
                  />
                )}
              </Box>
            )}

            {/* Diff list */}
            {entry.changes && entry.changes.length > 0 && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.75,
                  pt: 1,
                  borderTop: '1px dashed #e2e8f0',
                }}
              >
                {entry.changes.map((change, idx) => (
                  <Box
                    key={`${entry._id}-${change.field}-${idx}`}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: '150px 1fr' },
                      gap: 0.75,
                      alignItems: 'baseline',
                      fontSize: '0.82rem',
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#475569' }}>
                      {change.label}
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75 }}>
                      {entry.action !== 'create' && (
                        <>
                          <Box
                            component="span"
                            sx={{
                              px: 0.85,
                              py: 0.25,
                              borderRadius: 1,
                              backgroundColor: '#fef2f2',
                              color: '#991b1b',
                              textDecoration: 'line-through',
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                              fontSize: '0.78rem',
                            }}
                          >
                            {formatChangeValue(change.field, change.oldValue)}
                          </Box>
                          <Typography component="span" variant="caption" color="text.secondary">
                            →
                          </Typography>
                        </>
                      )}
                      <Box
                        component="span"
                        sx={{
                          px: 0.85,
                          py: 0.25,
                          borderRadius: 1,
                          backgroundColor: '#f0fdf4',
                          color: '#166534',
                          fontWeight: 600,
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          fontSize: '0.78rem',
                        }}
                      >
                        {formatChangeValue(change.field, change.newValue)}
                      </Box>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
          </Paper>
        );
      })}

      {items.length < total && (
        <Box sx={{ textAlign: 'center', pt: 0.5 }}>
          <Button
            variant="outlined"
            size="small"
            disabled={loadingMore}
            onClick={() => fetchHistory(page + 1, true)}
          >
            {loadingMore ? 'Đang tải thêm...' : `Tải thêm (${total - items.length} mốc còn lại)`}
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default IdeaHistoryTimeline;
