import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  LinearProgress,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import { formatVietnamDateTime } from '../utils/ideaTextParser';
import {
  Close as CloseIcon,
  CloudDownload as PullIcon,
  CloudUpload as PushIcon,
  ContentCopy as CopyIcon,
  Preview as PreviewIcon,
  Sync as SyncIcon,
} from '@mui/icons-material';
import api from '../api/config';

interface SheetBatchSyncSummary {
  previewId?: string;
  dateOrder?: 'DMY' | 'MDY';
  source: 'sheets_api' | 'published_csv';
  dryRun: boolean;
  executedAt: string;
  totalRows: number;
  matched: number;
  updated: number;
  unchanged: number;
  notFoundInDb: number;
  skippedPendingPush?: number;
  pendingPushSample?: string[];
  skippedConflict?: number;
  conflictSample?: string[];
  warningCount: number;
  warningsSample: Array<{ ideaCode: string; warnings: string[] }>;
  changesSample: Array<{ ideaCode: string; fields: string[] }>;
}

interface SyncStatusResponse {
  webToSheetConfigured: boolean;
  sheetToWebSecretConfigured: boolean;
  csvConfigured: boolean;
  spreadsheetIdMasked: string;
  sheetName: string;
  pendingPushCount?: number;
  pendingDeleteCount?: number;
  runtime?: {
    lastBatchPull?: SheetBatchSyncSummary;
    lastPushAt?: string;
    lastPushIdeaCode?: string;
    lastPushError?: string;
    lastWebhookAt?: string;
    lastWebhookIdeaCode?: string;
  };
  appsScriptCode: string;
}

interface SheetSyncDialogProps {
  open: boolean;
  onClose: () => void;
  onSynced?: () => void;
}

const SheetSyncDialog: React.FC<SheetSyncDialogProps> = ({ open, onClose, onSynced }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [busyAction, setBusyAction] = useState<'preview' | 'pull' | 'push' | null>(null);
  const [statusData, setStatusData] = useState<SyncStatusResponse | null>(null);
  const [pullSummary, setPullSummary] = useState<SheetBatchSyncSummary | null>(null);
  // Kết quả "Xem trước" trong lần mở hộp thoại này: bắt buộc có trước khi kéo thật
  const [preview, setPreview] = useState<SheetBatchSyncSummary | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copied, setCopied] = useState(false);

  const loadStatus = useCallback(async (options?: { silent?: boolean; keepCurrentSummary?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (silent) {
      setRefreshingStatus(true);
    } else {
      setLoading(true);
      setError('');
    }
    try {
      const res = await api.get<SyncStatusResponse>('/sync/status');
      setStatusData(res.data);
      if (!options?.keepCurrentSummary && res.data.runtime?.lastBatchPull) {
        setPullSummary(res.data.runtime.lastBatchPull);
      }
    } catch (err: any) {
      if (!silent) {
        setError(err?.response?.data?.message || err?.message || 'Không thể tải trạng thái đồng bộ');
      }
    } finally {
      if (silent) setRefreshingStatus(false);
      else setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setActiveTab(0);
      setPreview(null);
      setSuccess('');
      setError('');
      loadStatus({ silent: false, keepCurrentSummary: false });
    }
  }, [open, loadStatus]);

  const handlePull = async (dryRun: boolean) => {
    if (!dryRun) {
      if (!preview?.previewId || preview.updated === 0) return;
      const skipped = preview.skippedPendingPush || 0;
      const ok = window.confirm(
        `Kéo dữ liệu từ Google Sheet sẽ ghi đè ${preview.updated} ý tưởng trên Web (theo kết quả xem trước).` +
          (skipped > 0
            ? `\n${skipped} ý tưởng có thay đổi trên Web chưa lên Sheet sẽ được bỏ qua để không bị ghi đè.`
            : '') +
          '\nBạn muốn tiếp tục?'
      );
      if (!ok) return;
    }
    setBusyAction(dryRun ? 'preview' : 'pull');
    setError('');
    setSuccess('');
    try {
      const payload = dryRun ? { dryRun: true } : { dryRun: false, previewId: preview!.previewId };
      const res = await api.post<{ message: string; summary: SheetBatchSyncSummary }>(
        '/sync/pull-from-sheet',
        payload
      );
      setPullSummary(res.data.summary);
      setPreview(dryRun ? res.data.summary : null);
      setSuccess(res.data.message);
      if (!dryRun) {
        loadStatus({ silent: true, keepCurrentSummary: true });
        if (onSynced) onSynced();
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không thể đồng bộ từ Google Sheet');
      setPreview(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePushAll = async () => {
    const ok = window.confirm(
      'Thao tác này sẽ ghi lại toàn bộ ý tưởng từ Web sang Google Sheet (dựa theo Mã ý tưởng) và giữ nguyên các cột công thức. Bạn muốn tiếp tục?'
    );
    if (!ok) return;
    setBusyAction('push');
    setError('');
    setSuccess('');
    try {
      const res = await api.post<{ message: string }>('/sync/push-all-to-sheet');
      setSuccess(res.data.message);
      loadStatus({ silent: true, keepCurrentSummary: true });
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không thể đẩy dữ liệu sang Google Sheet');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyScript = async () => {
    if (!statusData?.appsScriptCode) return;
    try {
      await navigator.clipboard.writeText(statusData.appsScriptCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Trình duyệt không hỗ trợ copy tự động. Vui lòng bôi đen đoạn mã để copy.');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{ sx: { borderRadius: '14px', border: '1px solid #E2E8F0' } }}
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
          <SyncIcon sx={{ color: '#0F766E' }} />
          <Box>
            <Typography variant="subtitle1" fontWeight={700} color="#0F172A">
              Đồng bộ 2 chiều Web ↔ Google Sheet
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Cập nhật tự động 2 chiều theo Mã ý tưởng, tự lọc dữ liệu sai định dạng và ghi vết lịch sử
            </Typography>
          </Box>
        </Box>
        <IconButton onClick={onClose} size="small" aria-label="Đóng hộp thoại đồng bộ">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column', minHeight: 420, maxHeight: '78vh' }}>
        {error && (
          <Alert severity="error" sx={{ mx: 3, mt: 2, borderRadius: '8px' }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" sx={{ mx: 3, mt: 2, borderRadius: '8px' }} onClose={() => setSuccess('')}>
            {success}
          </Alert>
        )}

        <Box sx={{ borderBottom: '1px solid #E2E8F0', bgcolor: '#F8FAFC', px: 2 }}>
          <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)}>
            <Tab label="Đồng bộ & Đối soát" sx={{ textTransform: 'none', fontWeight: 600 }} />
            <Tab label="Cài đặt & Mã Apps Script" sx={{ textTransform: 'none', fontWeight: 600 }} />
          </Tabs>
        </Box>
        {refreshingStatus && <LinearProgress sx={{ height: 2 }} />}

        <Box sx={{ flex: 1, overflowY: 'auto', p: 3 }}>
          {(!statusData && loading) || !statusData ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
              <CircularProgress size={30} />
            </Box>
          ) : activeTab === 0 ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px', bgcolor: '#F8FAFC' }}>
                <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                  Trạng thái kết nối 2 chiều
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                  <Chip
                    size="small"
                    color={statusData.webToSheetConfigured ? 'success' : 'warning'}
                    label={
                      statusData.webToSheetConfigured
                        ? `Web → Sheet: Sẵn sàng (${statusData.sheetName})`
                        : 'Web → Sheet: Chưa cấu hình Service Account'
                    }
                  />
                  <Chip
                    size="small"
                    color={statusData.sheetToWebSecretConfigured ? 'success' : 'warning'}
                    label={
                      statusData.sheetToWebSecretConfigured
                        ? 'Sheet → Web Webhook: Sẵn sàng'
                        : 'Sheet → Web Webhook: Chưa đặt GSHEET_SYNC_SECRET'
                    }
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    color={statusData.csvConfigured ? 'primary' : 'default'}
                    label={statusData.csvConfigured ? 'Có link CSV dự phòng' : 'Chưa gắn link CSV'}
                  />
                </Box>
                {statusData.runtime?.lastPushAt && (
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1.25 }}>
                    Lần đẩy Web → Sheet gần nhất: {formatVietnamDateTime(statusData.runtime.lastPushAt, { withSeconds: true })} (mã: {statusData.runtime.lastPushIdeaCode})
                  </Typography>
                )}
                {statusData.runtime?.lastWebhookAt && (
                  <Typography variant="caption" color="text.secondary" display="block">
                    Lần nhận Sheet → Web gần nhất: {formatVietnamDateTime(statusData.runtime.lastWebhookAt, { withSeconds: true })} (mã: {statusData.runtime.lastWebhookIdeaCode})
                  </Typography>
                )}
                {statusData.runtime?.lastPushError && (
                  <Alert severity="warning" sx={{ mt: 1 }}>
                    Lỗi đẩy gần nhất: {statusData.runtime.lastPushError}
                  </Alert>
                )}
                {(statusData.pendingPushCount || 0) > 0 && (
                  <Alert severity="warning" sx={{ mt: 1 }}>
                    {`Có ${statusData.pendingPushCount} ý tưởng thay đổi trên Web chưa lên được Google Sheet. `}
                    Khi kéo từ Sheet, các ý tưởng này sẽ được bỏ qua để không bị ghi đè bằng dữ liệu cũ.
                    Bấm <strong>Đẩy toàn bộ Web sang Sheet</strong> để đồng bộ lại.
                  </Alert>
                )}
                {(statusData.pendingDeleteCount || 0) > 0 && (
                  <Alert severity="warning" sx={{ mt: 1 }}>
                    {`Có ${statusData.pendingDeleteCount} ý tưởng đã xoá trên Web nhưng dòng trên Google Sheet chưa xoá được. `}
                    Hệ thống sẽ tự thử lại ở lần đồng bộ tiếp theo, hoặc bấm <strong>Đẩy toàn bộ Web sang Sheet</strong> để xoá ngay.
                  </Alert>
                )}
              </Paper>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
                <Button
                  variant="outlined"
                  startIcon={<PreviewIcon />}
                  disabled={busyAction !== null}
                  onClick={() => handlePull(true)}
                >
                  {busyAction === 'preview' ? 'Đang kiểm tra...' : 'Xem trước thay đổi từ Sheet'}
                </Button>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<PullIcon />}
                  disabled={busyAction !== null || !preview?.previewId || preview.updated === 0}
                  onClick={() => handlePull(false)}
                >
                  {busyAction === 'pull' ? 'Đang kéo về Web...' : 'Kéo cập nhật từ Sheet về Web'}
                </Button>
                <Button
                  variant="outlined"
                  color="secondary"
                  startIcon={<PushIcon />}
                  disabled={busyAction !== null || !statusData.webToSheetConfigured}
                  onClick={handlePushAll}
                >
                  {busyAction === 'push' ? 'Đang đẩy sang Sheet...' : 'Đẩy toàn bộ Web sang Sheet'}
                </Button>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ mt: -1.5 }}>
                {!preview
                  ? 'Bấm "Xem trước" để biết bao nhiêu ý tưởng sẽ bị thay đổi trước khi kéo dữ liệu từ Sheet về Web.'
                  : preview.updated === 0
                    ? 'Không có thay đổi nào cần kéo về Web.'
                    : `Đã xem trước: ${preview.updated} ý tưởng sẽ được cập nhật.`}
              </Typography>

              {pullSummary && (
                <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px' }}>
                  <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                    {pullSummary.dryRun ? 'Kết quả xem trước (chưa ghi vào DB)' : 'Kết quả đồng bộ gần nhất'}
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                    <Chip size="small" label={`Tổng dòng: ${pullSummary.totalRows}`} />
                    <Chip size="small" color="primary" label={`Khớp mã trên Web: ${pullSummary.matched}`} />
                    <Chip size="small" color="success" label={`Thay đổi: ${pullSummary.updated}`} />
                    <Chip size="small" label={`Giữ nguyên: ${pullSummary.unchanged}`} />
                    <Chip size="small" color="default" label={`Chưa có trên Web: ${pullSummary.notFoundInDb}`} />
                    {(pullSummary.skippedPendingPush || 0) > 0 && (
                      <Chip
                        size="small"
                        color="warning"
                        label={`Bỏ qua (Web chưa lên Sheet): ${pullSummary.skippedPendingPush}`}
                      />
                    )}
                    {pullSummary.warningCount > 0 && (
                      <Chip size="small" color="warning" label={`Cảnh báo định dạng: ${pullSummary.warningCount}`} />
                    )}
                  </Box>

                  {!!pullSummary.skippedConflict && (
                    <Alert severity="warning" sx={{ mb: 1 }}>
                      Bỏ qua {pullSummary.skippedConflict} ý tưởng vừa thay đổi trên Web
                      {pullSummary.conflictSample?.length ? `: ${pullSummary.conflictSample.join(', ')}` : ''}.
                      Hãy xem trước và đồng bộ lại.
                    </Alert>
                  )}
                  {pullSummary.dateOrder && (
                    <Typography variant="body2" color="text.secondary">
                      Ngày có thể hiểu theo hai cách (ví dụ 05/11/2026) được đọc theo{' '}
                      {pullSummary.dateOrder === 'DMY' ? 'ngày/tháng/năm (5 tháng 11)' : 'tháng/ngày/năm (11 tháng 5)'}.
                    </Typography>
                  )}
                  {pullSummary.changesSample.length > 0 && (
                    <TableContainer sx={{ maxHeight: 200, mb: 1.5 }}>
                      <Table size="small">
                        <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                          <TableRow>
                            <TableCell>Mã ý tưởng</TableCell>
                            <TableCell>Các trường thay đổi</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {pullSummary.changesSample.map((c) => (
                            <TableRow key={c.ideaCode}>
                              <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{c.ideaCode}</TableCell>
                              <TableCell>{c.fields.join(', ')}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}

                  {(pullSummary.pendingPushSample?.length || 0) > 0 && (
                    <Alert severity="info" sx={{ borderRadius: '8px', mb: 1.5 }}>
                      Không kéo về các mã có thay đổi trên Web chưa lên Sheet:{' '}
                      <strong>{pullSummary.pendingPushSample!.join(', ')}</strong>
                    </Alert>
                  )}

                  {pullSummary.warningsSample.length > 0 && (
                    <Alert severity="warning" sx={{ borderRadius: '8px' }}>
                      <Typography variant="caption" fontWeight={700} display="block" gutterBottom>
                        Các dòng có ô sai định dạng trên Sheet (đã bỏ qua để tránh làm hỏng dữ liệu Web):
                      </Typography>
                      {pullSummary.warningsSample.slice(0, 8).map((w) => (
                        <Typography key={w.ideaCode} variant="caption" display="block">
                          • <strong>{w.ideaCode}</strong>: {w.warnings.join('; ')}
                        </Typography>
                      ))}
                    </Alert>
                  )}
                </Paper>
              )}
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px', bgcolor: '#F8FAFC' }}>
                <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                  3 bước bật đồng bộ 2 chiều tức thì
                </Typography>
                <Typography variant="body2" paragraph sx={{ mb: 0.75 }}>
                  1. Tạo Google Service Account (miễn phí trên Google Cloud Console), bật <strong>Google Sheets API</strong> và <strong>Share quyền Editor</strong> file Google Sheet cho email Service Account đó.
                </Typography>
                <Typography variant="body2" paragraph sx={{ mb: 0.75 }}>
                  2. Khai báo trong file <code>backend/.env</code> trên server: <code>GSHEET_SYNC_SECRET</code>, <code>GSHEET_SYNC_SPREADSHEET_ID</code>, <code>GSHEET_SYNC_SHEET_NAME</code> và <code>GSHEET_SERVICE_ACCOUNT_JSON_PATH</code> (hoặc <code>EMAIL</code> + <code>PRIVATE_KEY</code>).
                </Typography>
                <Typography variant="body2">
                  3. Trên Google Sheet mở <strong>Tiện ích mở rộng → Apps Script</strong>, dán đoạn mã bên dưới, thêm <code>SYNC_ENDPOINT</code> và <code>SYNC_SECRET</code> vào <em>Project Settings → Script Properties</em> rồi bật trigger <strong>On edit</strong> cho hàm <code>onEditSync</code>.
                </Typography>
              </Paper>

              <Divider />

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  Mã Google Apps Script (dán trực tiếp vào Sheet)
                </Typography>
                <Button size="small" variant="outlined" startIcon={<CopyIcon />} onClick={handleCopyScript}>
                  {copied ? 'Đã copy!' : 'Copy mã Apps Script'}
                </Button>
              </Box>

              <Box
                component="pre"
                sx={{
                  m: 0,
                  p: 2,
                  borderRadius: '10px',
                  bgcolor: '#0F172A',
                  color: '#E2E8F0',
                  fontSize: '0.75rem',
                  fontFamily: '"JetBrains Mono", monospace',
                  overflowX: 'auto',
                  maxHeight: 280,
                }}
              >
                {statusData.appsScriptCode}
              </Box>
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid #E2E8F0' }}>
        <Button variant="outlined" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SheetSyncDialog;
