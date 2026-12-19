import React, { useState, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Alert,
  Typography,
  CircularProgress,
  Stepper,
  Step,
  StepLabel,
  TextField,
  FormControlLabel,
  Checkbox,
  Tooltip,
  IconButton,
  Chip,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import {
  Upload as UploadIcon,
  CheckCircle,
  Warning,
  Error as ErrorIcon,
  Download,
  Visibility,
  VisibilityOff,
  Close as CloseIcon,
  FileUploadOutlined,
} from '@mui/icons-material';
import api from '../api/config';
import {
  ImportSession,
  ImportRow,
  ImportRowStatus,
  IdeaStatus,
  IdeaStatusLabels,
  RewardStatus,
  RewardStatusLabels,
} from '../types';

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const steps = ['Tải file Excel', 'Rà soát & đối chiếu', 'Kết quả Import'];

const ImportDialog: React.FC<ImportDialogProps> = ({ open, onClose, onSuccess }) => {
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [importSession, setImportSession] = useState<ImportSession | null>(null);
  const [selectedRowIndices, setSelectedRowIndices] = useState<number[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | 'ok' | 'warn' | 'error'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showDiff, setShowDiff] = useState(false);
  const [commitSummary, setCommitSummary] = useState<{ success: number; error: number; skipped?: number } | null>(null);
  const [importMode, setImportMode] = useState<'patch' | 'overwrite'>('patch');
  const [rewardStatusesMode, setRewardStatusesMode] = useState<'replace' | 'merge'>('replace');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File) => {
    if (!/\.xlsx?$/i.test(file.name)) {
      setError('Chỉ chấp nhận file Excel (.xlsx, .xls)');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await api.post('/imports/preview', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const sessionResponse = await api.get(`/imports/${response.data.importSessionId}`);
      setImportSession(sessionResponse.data);
      setSelectedRowIndices(
        sessionResponse.data.rows
          .map((row: ImportRow, index: number) => (row.status === ImportRowStatus.OK ? index : -1))
          .filter((idx: number) => idx !== -1)
      );
      setActiveStep(1);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Lỗi khi upload và parse file');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleExportErrors = async () => {
    if (!importSession) return;
    try {
      const response = await api.get(`/imports/${importSession._id}/export-errors`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `import_errors_${importSession._id}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setError('Lỗi khi export file lỗi');
    }
  };

  const handleCommit = async () => {
    if (!importSession || selectedRowIndices.length === 0) {
      setError('Vui lòng chọn ít nhất một dòng để import');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await api.post(`/imports/${importSession._id}/commit`, {
        selectedRowIndices,
        mode: importMode,
        rewardStatusesMode,
      });
      const summary = response.data.summary;
      setCommitSummary(summary);
      if (summary.error > 0) setError((response.data.errors || ['Có dòng import thất bại']).join('; '));
      if (summary.success > 0 || summary.error === 0) setActiveStep(2);
      if (summary.success > 0) onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Lỗi khi commit import');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAll = () => {
    if (!importSession) return;
    const selectableRows = importSession.rows
      .map((row, index) => (row.status !== ImportRowStatus.ERROR ? index : -1))
      .filter(idx => idx !== -1);
    setSelectedRowIndices(selectableRows);
  };

  const handleDeselectAll = () => {
    setSelectedRowIndices([]);
  };

  const handleToggleRow = (index: number) => {
    setSelectedRowIndices(prev =>
      prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index]
    );
  };

  const filteredRows =
    importSession?.rows
      .map((row, index) => ({ ...row, id: index, index }))
      .filter(row => {
        if (filterStatus !== 'all') {
          const statusMap: Record<string, ImportRowStatus> = {
            ok: ImportRowStatus.OK,
            warn: ImportRowStatus.WARNING,
            error: ImportRowStatus.ERROR,
          };
          if (row.status !== statusMap[filterStatus]) return false;
        }
        if (searchTerm && !row.ideaCode.toLowerCase().includes(searchTerm.toLowerCase())) return false;
        return true;
      }) || [];

  const getStatusBadge = (status: ImportRowStatus) => {
    switch (status) {
      case ImportRowStatus.OK:
        return (
          <Chip
            icon={<CheckCircle sx={{ fontSize: '14px !important', color: '#047857 !important' }} />}
            label="OK"
            size="small"
            sx={{
              height: 24,
              fontWeight: 600,
              fontSize: '0.75rem',
              bgcolor: '#ECFDF5',
              color: '#047857',
              border: '1px solid #A7F3D0',
            }}
          />
        );
      case ImportRowStatus.WARNING:
        return (
          <Chip
            icon={<Warning sx={{ fontSize: '14px !important', color: '#B45309 !important' }} />}
            label="Cảnh báo"
            size="small"
            sx={{
              height: 24,
              fontWeight: 600,
              fontSize: '0.75rem',
              bgcolor: '#FFFBEB',
              color: '#B45309',
              border: '1px solid #FDE68A',
            }}
          />
        );
      case ImportRowStatus.ERROR:
        return (
          <Chip
            icon={<ErrorIcon sx={{ fontSize: '14px !important', color: '#B91C1C !important' }} />}
            label="Lỗi"
            size="small"
            sx={{
              height: 24,
              fontWeight: 600,
              fontSize: '0.75rem',
              bgcolor: '#FEF2F2',
              color: '#B91C1C',
              border: '1px solid #FECACA',
            }}
          />
        );
      default:
        return null;
    }
  };

  const formatValue = (value: any): string => {
    if (value === null || value === undefined || value === '') return '—';
    if (Array.isArray(value)) {
      if (value.length === 0) return '—';
      if (value.every(v => Object.values(RewardStatus).includes(v))) {
        return value.map(v => RewardStatusLabels[v as RewardStatus]).join(', ');
      }
      return value.join(', ');
    }
    if (typeof value === 'object' && value instanceof Date) {
      return new Date(value).toLocaleString('vi-VN');
    }
    if (typeof value === 'object') return JSON.stringify(value);
    if (Object.values(IdeaStatus).includes(value as IdeaStatus)) {
      return IdeaStatusLabels[value as IdeaStatus];
    }
    if (typeof value === 'number') {
      return value.toLocaleString('vi-VN');
    }
    return String(value);
  };

  const columns: GridColDef[] = [
    {
      field: 'selected',
      headerName: '',
      width: 52,
      sortable: false,
      renderCell: params => (
        <Checkbox
          size="small"
          checked={selectedRowIndices.includes(params.row.index)}
          onChange={() => handleToggleRow(params.row.index)}
          disabled={params.row.status === ImportRowStatus.ERROR}
        />
      ),
    },
    {
      field: 'rowIndex',
      headerName: 'Dòng',
      width: 72,
      renderCell: params => (
        <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums', color: '#64748B' }}>
          #{params.row.rowIndex}
        </Typography>
      ),
    },
    {
      field: 'ideaCode',
      headerName: 'Mã ý tưởng',
      width: 155,
      renderCell: params => (
        <Box
          component="span"
          sx={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: '0.75rem',
            fontWeight: 600,
            px: 0.85,
            py: 0.25,
            borderRadius: '5px',
            bgcolor: '#F1F5F9',
            color: '#0F172A',
            border: '1px solid #E2E8F0',
          }}
        >
          {params.row.ideaCode || '—'}
        </Box>
      ),
    },
    {
      field: 'status',
      headerName: 'Kết quả',
      width: 130,
      renderCell: params => getStatusBadge(params.row.status),
    },
    {
      field: 'messages',
      headerName: 'Chi tiết kiểm tra',
      flex: 1,
      minWidth: 240,
      renderCell: params => (
        <Tooltip title={params.row.messages.join('; ')}>
          <Typography
            variant="body2"
            sx={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: '#334155',
              fontSize: '0.8125rem',
            }}
          >
            {params.row.messages.join('; ') || 'Hợp lệ, sẵn sàng cập nhật'}
          </Typography>
        </Tooltip>
      ),
    },
  ];

  if (showDiff && importSession) {
    const allChangedFields = new Set<string>();
    importSession.rows.forEach(row => {
      if (row.diff && row.diff.new) {
        Object.keys(row.diff.new).forEach(field => allChangedFields.add(field));
      }
    });

    const fieldLabels: Record<string, string> = {
      status: 'Trạng thái',
      rewardStatuses: 'Tình trạng khen thưởng',
      note: 'Ghi chú',
      implementationDepartment: 'Phòng ban triển khai',
      fullName: 'Họ và tên',
      department: 'Đơn vị',
      idea: 'Ý tưởng',
      solution: 'Thực trạng',
      benefit: 'Giải pháp',
      benefitOutcome: 'Lợi ích mang lại',
      resourcesUsed: 'Nguồn lực sử dụng',
      calculationDescription: 'Mô tả cách tính',
      scalingOpportunity: 'Cơ hội nhân rộng phát triển',
      benefitValue: 'Giá trị làm lợi (VND)',
      rewardAmount: 'Tiền thưởng (VND)',
      rewardApprovalDate: 'Ngày duyệt khen thưởng',
      rewardCalculationMethod: 'Phương thức tính thưởng',
      laborType: 'Phân loại lao động',
      signedDate: 'Ngày ký duyệt',
      fbPosted: 'Đã đăng FB',
      fbPostedDate: 'Ngày đăng FB',
      fbPostUrl: 'Link bài FB',
      expectedCompletionDate: 'Hạn dự kiến hoàn thành',
      implementationStatus: 'Trạng thái triển khai',
      netReserveStatus: 'Trạng thái duy trì/mở rộng',
      reasonNote: 'Ghi chú lý do (Dừng/Hủy)',
    };

    allChangedFields.forEach(field => {
      columns.push({
        field: `diff_${field}`,
        headerName: fieldLabels[field] || field,
        width: 250,
        renderCell: params => {
          const row = importSession.rows[params.row.index];
          if (!row.diff || !row.diff.new || !(field in row.diff.new)) {
            return <Typography variant="caption" sx={{ color: '#94A3B8' }}>—</Typography>;
          }
          const current = row.diff.current?.[field];
          const newVal = row.diff.new[field];
          return (
            <Box sx={{ py: 0.75, display: 'flex', flexDirection: 'column', gap: 0.35, width: '100%' }}>
              <Box
                component="span"
                sx={{
                  px: 0.75,
                  py: 0.15,
                  borderRadius: '4px',
                  bgcolor: '#FEF2F2',
                  color: '#991B1B',
                  fontSize: '0.75rem',
                  textDecoration: 'line-through',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {formatValue(current)}
              </Box>
              <Box
                component="span"
                sx={{
                  px: 0.75,
                  py: 0.15,
                  borderRadius: '4px',
                  bgcolor: '#ECFDF5',
                  color: '#065F46',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {formatValue(newVal)}
              </Box>
            </Box>
          );
        },
      });
    });
  }

  const handleClose = () => {
    setActiveStep(0);
    setImportSession(null);
    setCommitSummary(null);
    setSelectedRowIndices([]);
    setError('');
    setSearchTerm('');
    setFilterStatus('all');
    setShowDiff(false);
    setIsDragOver(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="lg"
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
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A', lineHeight: 1.25 }}>
            Import dữ liệu từ Excel
          </Typography>
          <Typography variant="caption" sx={{ color: '#64748B' }}>
            Kiểm tra hợp lệ, xem trước thay đổi (Diff) và cập nhật hàng loạt theo mã ý tưởng
          </Typography>
        </Box>
        <IconButton onClick={handleClose} size="small" aria-label="Đóng hộp thoại" sx={{ color: '#64748B' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: 3, pt: '20px !important', pb: 2.5 }}>
        <Stepper activeStep={activeStep} sx={{ mb: 2.5 }}>
          {steps.map(label => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {error && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: '8px' }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {activeStep === 0 && (
          <Box
            onDragOver={e => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            sx={{
              p: 5,
              textAlign: 'center',
              borderRadius: '12px',
              border: isDragOver ? '2px dashed #1D4ED8' : '1.5px dashed #CBD5E1',
              bgcolor: isDragOver ? '#EFF6FF' : '#F8FAFC',
              transition: 'all 0.15s ease',
            }}
          >
            <FileUploadOutlined sx={{ fontSize: 44, color: '#1D4ED8', mb: 1.5 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A', mb: 0.5 }}>
              Kéo thả file Excel vào đây hoặc bấm nút bên dưới
            </Typography>
            <Typography variant="body2" sx={{ color: '#64748B', mb: 2.5, maxWidth: 480, mx: 'auto' }}>
              Hỗ trợ định dạng <b>.xlsx</b>, <b>.xls</b>. Hệ thống sẽ đối chiếu theo cột &ldquo;Mã ý tưởng&rdquo; và cho phép rà soát từng dòng trước khi lưu.
              Ngày gửi và trạng thái thanh toán chỉ dùng để đối chiếu, không cập nhật từ Excel.
            </Typography>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileSelect}
              style={{ display: 'none' }}
            />
            <Button
              variant="contained"
              startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <UploadIcon />}
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              sx={{ px: 3 }}
            >
              {loading ? 'Đang xử lý...' : 'Chọn file Excel'}
            </Button>
          </Box>
        )}

        {activeStep === 1 && importSession && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
            {/* Summary Strip + Filter Toolbar */}
            <Box
              sx={{
                p: 1.5,
                borderRadius: '10px',
                border: '1px solid #E2E8F0',
                bgcolor: '#F8FAFC',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <TextField
                size="small"
                placeholder="Tìm theo mã ý tưởng..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                sx={{ minWidth: 210, bgcolor: '#FFFFFF', borderRadius: '8px' }}
              />

              <Button
                size="small"
                variant={filterStatus === 'all' ? 'contained' : 'outlined'}
                onClick={() => setFilterStatus('all')}
              >
                Tất cả
              </Button>
              <Button
                size="small"
                variant={filterStatus === 'ok' ? 'contained' : 'outlined'}
                color="success"
                onClick={() => setFilterStatus('ok')}
              >
                OK
              </Button>
              <Button
                size="small"
                variant={filterStatus === 'warn' ? 'contained' : 'outlined'}
                color="warning"
                onClick={() => setFilterStatus('warn')}
              >
                Cảnh báo
              </Button>
              <Button
                size="small"
                variant={filterStatus === 'error' ? 'contained' : 'outlined'}
                color="error"
                onClick={() => setFilterStatus('error')}
              >
                Lỗi
              </Button>

              <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="caption" sx={{ color: '#475569', fontWeight: 500, mr: 0.5 }}>
                  Tổng {importSession.summary.total} · OK {importSession.summary.ok} · Cảnh báo {importSession.summary.warn} · Lỗi {importSession.summary.error}
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={showDiff ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                  onClick={() => setShowDiff(!showDiff)}
                >
                  {showDiff ? 'Ẩn Diff' : 'Hiện Diff'}
                </Button>
                {importSession.summary.error > 0 && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    startIcon={<Download fontSize="small" />}
                    onClick={handleExportErrors}
                  >
                    Export lỗi
                  </Button>
                )}
              </Box>
            </Box>

            {/* Selection Bar */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="outlined" onClick={handleSelectAll}>
                  Chọn tất cả
                </Button>
                <Button size="small" variant="outlined" onClick={handleDeselectAll}>
                  Bỏ chọn tất cả
                </Button>
              </Box>
              <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 500 }}>
                Đã chọn <b>{selectedRowIndices.length}</b> dòng hợp lệ để cập nhật
              </Typography>
            </Box>

            <Box sx={{ height: 400, width: '100%' }}>
              <DataGrid
                rows={filteredRows}
                columns={columns}
                getRowHeight={() => (showDiff ? 'auto' : 44)}
                columnHeaderHeight={40}
                pageSizeOptions={[10, 25, 50]}
                disableRowSelectionOnClick
                sx={{
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  bgcolor: '#FFFFFF',
                  '& .MuiDataGrid-columnHeaders': {
                    bgcolor: '#F8FAFC',
                    borderBottom: '1px solid #E2E8F0',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#475569',
                  },
                  '& .MuiDataGrid-cell': {
                    display: 'flex',
                    alignItems: 'center',
                    borderBottom: '1px solid #F1F5F9',
                  },
                }}
              />
            </Box>
          </Box>
        )}

        {activeStep === 2 && (
          <Box
            sx={{
              p: 4,
              borderRadius: '12px',
              border: '1px solid #E2E8F0',
              bgcolor: '#F8FAFC',
              textAlign: 'center',
            }}
          >
            <CheckCircle
              sx={{
                fontSize: 44,
                color: commitSummary?.error ? '#D97706' : '#059669',
                mb: 1,
              }}
            />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#0F172A', mb: 0.75 }}>
              {commitSummary?.error ? 'Import hoàn tất (có dòng lỗi)' : 'Import dữ liệu thành công'}
            </Typography>
            <Typography variant="body2" sx={{ color: '#334155' }}>
              Đã import {commitSummary?.success || 0} dòng thành công; {commitSummary?.error || 0} dòng thất bại.
              {commitSummary?.skipped ? ` Bỏ qua ${commitSummary.skipped} dòng không thay đổi.` : ''}
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          py: 1.75,
          borderTop: '1px solid #E2E8F0',
          bgcolor: '#F8FAFC',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        {activeStep === 1 && (
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mr: 'auto', flexWrap: 'wrap' }}>
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={importMode === 'patch'}
                  onChange={e => setImportMode(e.target.checked ? 'patch' : 'overwrite')}
                />
              }
              label={<Typography variant="body2" sx={{ color: '#334155' }}>Chỉ cập nhật ô có dữ liệu (Patch)</Typography>}
            />
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={rewardStatusesMode === 'merge'}
                  onChange={e => setRewardStatusesMode(e.target.checked ? 'merge' : 'replace')}
                />
              }
              label={<Typography variant="body2" sx={{ color: '#334155' }}>Gộp trạng thái thưởng (Merge)</Typography>}
            />
          </Box>
        )}
        <Button onClick={handleClose} variant="outlined" sx={{ color: '#475569', borderColor: '#CBD5E1' }}>
          {activeStep === 2 ? 'Đóng' : 'Hủy'}
        </Button>
        {activeStep === 1 && (
          <Button
            variant="contained"
            onClick={handleCommit}
            disabled={selectedRowIndices.length === 0 || loading}
          >
            {loading ? <CircularProgress size={18} color="inherit" /> : `Import ${selectedRowIndices.length} dòng`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ImportDialog;
