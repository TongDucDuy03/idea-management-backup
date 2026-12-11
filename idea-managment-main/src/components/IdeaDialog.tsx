import React, { useState, useEffect } from 'react';
import { buildIdeaSubmitPayload } from '../utils/ideaSubmitPayload';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  TextField,
  Button,
  Box,
  Alert,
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
} from '@mui/material';
import { Close as CloseIcon, CloudUploadOutlined } from '@mui/icons-material';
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

const parseFieldFromIdea = (
  ideaText: string | undefined,
  key: 'Giải pháp' | 'Lợi ích'
) => {
  if (!ideaText) return '';
  const lines = ideaText.split(/\n+/);
  const line =
    lines.find(l => l.trim().toLowerCase().startsWith(key.toLowerCase())) || '';
  return line.replace(/^.*?:\s*/, '').trim();
};

const getPureIdeaText = (ideaText: string | undefined) => {
  if (!ideaText) return '';
  const lines = ideaText.split(/\n+/);
  const filtered = lines.filter(l => {
    const t = l.trim().toLowerCase();
    return !(t.startsWith('giải pháp:') || t.startsWith('lợi ích:'));
  });
  return filtered.join('\n').trim();
};

const formatVndHelper = (val: any, fallbackExample: string) => {
  const num = Number(val);
  if (Number.isFinite(num) && num > 0) {
    return `Định dạng: ${num.toLocaleString('vi-VN')}\u00A0đ`;
  }
  return fallbackExample;
};

interface IdeaDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (idea: Partial<Idea>) => Promise<void>;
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
  benefitValue: 0,
  rewardAmount: 0,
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
  idea,
  isEdit = false,
}) => {
  const [activeTab, setActiveTab] = useState(0);
  const [formData, setFormData] = useState<Partial<Idea>>(EMPTY_DIALOG_STATE);
  const [error, setError] = useState('');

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
    if (!open) return;
    setActiveTab(0);
    setError('');

    if (idea) {
      let statusValue = idea.status || IdeaStatus.DE_NGHI_MOI;
      if (!Object.values(IdeaStatus).includes(statusValue as IdeaStatus)) {
        const oldStatus = statusValue as string;
        if (oldStatus === 'pending') {
          statusValue = IdeaStatus.DE_NGHI_MOI;
        } else if (oldStatus === 'rejected') {
          statusValue = IdeaStatus.REJECTED;
        } else if (oldStatus === 'noted') {
          statusValue = IdeaStatus.LUU_Y_TUONG;
        } else if (oldStatus === 'approved') {
          statusValue = IdeaStatus.TRIEN_KHAI;
        } else {
          statusValue = IdeaStatus.DE_NGHI_MOI;
        }
      }

      const anyIdea = idea as any;
      const isBase64Before =
        typeof anyIdea.beforeImage === 'string' &&
        anyIdea.beforeImage.startsWith('data:image');
      const isBase64After =
        typeof anyIdea.afterImage === 'string' &&
        anyIdea.afterImage.startsWith('data:image');

      const beforeImageUrl =
        (isBase64Before ? anyIdea.beforeImage : null) ||
        anyIdea.beforeImageUrl ||
        (anyIdea.beforeImagePath
          ? `${window.location.origin}${anyIdea.beforeImagePath}`
          : null) ||
        anyIdea.beforeImage ||
        '';

      const afterImageUrl =
        (isBase64After ? anyIdea.afterImage : null) ||
        anyIdea.afterImageUrl ||
        (anyIdea.afterImagePath
          ? `${window.location.origin}${anyIdea.afterImagePath}`
          : null) ||
        anyIdea.afterImage ||
        '';

      setFormData({
        ...idea,
        idea: getPureIdeaText(idea.idea),
        solution: idea.solution || '',
        benefit: idea.benefit || parseFieldFromIdea(idea.idea, 'Giải pháp'),
        implementationDepartment: idea.implementationDepartment || '',
        note: idea.note || '',
        status: statusValue as IdeaStatus,
        benefitValue: idea.benefitValue ?? 0,
        rewardAmount: idea.rewardAmount ?? 0,
        rewardApprovalDate: anyIdea.rewardApprovalDate
          ? new Date(anyIdea.rewardApprovalDate)
          : undefined,
        rewardCalculationMethod: anyIdea.rewardCalculationMethod || undefined,
        benefitOutcome:
          anyIdea.benefitOutcome || parseFieldFromIdea(idea.idea, 'Lợi ích') || '',
        resourcesUsed: anyIdea.resourcesUsed || '',
        calculationDescription: anyIdea.calculationDescription || '',
        scalingOpportunity: anyIdea.scalingOpportunity || '',
        beforeImage: beforeImageUrl,
        afterImage: afterImageUrl,
        implementationStatus: anyIdea.implementationStatus || '',
        expectedCompletionDate: anyIdea.expectedCompletionDate
          ? new Date(anyIdea.expectedCompletionDate)
          : undefined,
        netReserveStatus: anyIdea.netReserveStatus || '',
        reasonNote: anyIdea.reasonNote || '',
        laborType: anyIdea.laborType || '',
        signedDate: anyIdea.signedDate ? new Date(anyIdea.signedDate) : undefined,
        fbPosted: Boolean(anyIdea.fbPosted),
        fbPostedDate: anyIdea.fbPostedDate ? new Date(anyIdea.fbPostedDate) : undefined,
        fbPostUrl: anyIdea.fbPostUrl || '',
      });
    } else {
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
      [name]: value === '' ? undefined : value,
    }));
  };

  const optimizeImage = (
    file: File,
    maxWidth: number = 800,
    maxHeight: number = 600,
    quality: number = 0.6
  ): Promise<string> => {
    return new Promise(resolve => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        let { width, height } = img;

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
        ctx?.drawImage(img, 0, 0, width, height);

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
        }

        resolve(optimizedDataUrl);
      };

      img.src = URL.createObjectURL(file);
    });
  };

  const handleImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'beforeImage' | 'afterImage'
  ) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setError(`File ${field} quá lớn. Vui lòng chọn file nhỏ hơn 15MB.`);
      return;
    }

    try {
      const optimizedDataUrl = await optimizeImage(file);
      setFormData(prev => ({ ...prev, [field]: optimizedDataUrl }));
      setError('');
    } catch (err) {
      console.error(`Error processing ${field} image:`, err);
      setError(`Lỗi khi xử lý hình ảnh ${field}. Vui lòng thử lại.`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const submitData = buildIdeaSubmitPayload(formData);

      await onSave(submitData);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Có lỗi xảy ra');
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
      onClose={onClose}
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
        <IconButton onClick={onClose} size="small" aria-label="Đóng hộp thoại" sx={{ color: '#64748B' }}>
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
            <Alert severity="error" sx={{ mx: 3, mt: 2, borderRadius: '8px' }}>
              {error}
            </Alert>
          )}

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
                    onChange={handleTextChange}
                    disabled={isEdit}
                    fullWidth
                    size="small"
                    helperText={isEdit ? 'Mã định danh cố định' : 'Để trống để hệ thống tự cấp mã'}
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
                    startIcon={<CloudUploadOutlined fontSize="small" />}
                    sx={{ mb: 1.5 }}
                  >
                    Tải lên Hình ảnh Trước
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={e => handleImageChange(e, 'beforeImage')}
                    />
                  </Button>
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
                    startIcon={<CloudUploadOutlined fontSize="small" />}
                    sx={{ mb: 1.5 }}
                  >
                    Tải lên Hình ảnh Sau
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={e => handleImageChange(e, 'afterImage')}
                    />
                  </Button>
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
                    value={
                      (formData as any).expectedCompletionDate
                        ? (() => {
                          const raw = (formData as any).expectedCompletionDate;
                          const date = raw instanceof Date ? new Date(raw) : new Date(String(raw));
                          if (Number.isNaN(date.getTime())) return '';
                          const year = date.getFullYear();
                          const month = String(date.getMonth() + 1).padStart(2, '0');
                          const day = String(date.getDate()).padStart(2, '0');
                          return `${year}-${month}-${day}`;
                        })()
                        : ''
                    }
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
                    type="number"
                    size="small"
                    value={formData.benefitValue ?? 0}
                    onChange={handleTextChange}
                    fullWidth
                    inputProps={{ min: 0, step: 1 }}
                    helperText={formatVndHelper(formData.benefitValue, 'Ví dụ: 5.000.000')}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="rewardAmount"
                    label="Tiền thưởng (VND)"
                    type="number"
                    size="small"
                    value={formData.rewardAmount ?? 0}
                    onChange={handleTextChange}
                    fullWidth
                    inputProps={{ min: 0, step: 1 }}
                    helperText={formatVndHelper(formData.rewardAmount, 'Ví dụ: 1.000.000')}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    name="rewardApprovalDate"
                    label="Ngày duyệt khen thưởng"
                    type="datetime-local"
                    size="small"
                    value={
                      formData.rewardApprovalDate
                        ? (() => {
                          const raw = formData.rewardApprovalDate;
                          const date = raw instanceof Date ? new Date(raw) : new Date(String(raw));
                          if (Number.isNaN(date.getTime())) return '';
                          const year = date.getFullYear();
                          const month = String(date.getMonth() + 1).padStart(2, '0');
                          const day = String(date.getDate()).padStart(2, '0');
                          const hours = String(date.getHours()).padStart(2, '0');
                          const minutes = String(date.getMinutes()).padStart(2, '0');
                          return `${year}-${month}-${day}T${hours}:${minutes}`;
                        })()
                        : ''
                    }
                    onChange={e => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        rewardApprovalDate: value ? new Date(value) : undefined,
                      }));
                    }}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Phương thức tính thưởng</InputLabel>
                    <Select
                      name="rewardCalculationMethod"
                      value={formData.rewardCalculationMethod || ''}
                      onChange={handleSelectChange}
                      label="Phương thức tính thưởng"
                    >
                      <MenuItem value="">
                        <em>Chọn phương thức (để trống)</em>
                      </MenuItem>
                      {Object.values(RewardCalculationMethod).map(method => (
                        <MenuItem key={method} value={method}>
                          {RewardCalculationMethodLabels[method]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    name="signedDate"
                    label="Ngày ký duyệt"
                    type="date"
                    size="small"
                    value={
                      formData.signedDate
                        ? (() => {
                            const raw = formData.signedDate;
                            const date = raw instanceof Date ? new Date(raw) : new Date(String(raw));
                            if (Number.isNaN(date.getTime())) return '';
                            const year = date.getFullYear();
                            const month = String(date.getMonth() + 1).padStart(2, '0');
                            const day = String(date.getDate()).padStart(2, '0');
                            return `${year}-${month}-${day}`;
                          })()
                        : ''
                    }
                    onChange={e => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        signedDate: value ? new Date(`${value}T00:00:00`) : undefined,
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
                    value={
                      formData.fbPostedDate
                        ? (() => {
                            const raw = formData.fbPostedDate;
                            const date = raw instanceof Date ? new Date(raw) : new Date(String(raw));
                            if (Number.isNaN(date.getTime())) return '';
                            const year = date.getFullYear();
                            const month = String(date.getMonth() + 1).padStart(2, '0');
                            const day = String(date.getDate()).padStart(2, '0');
                            return `${year}-${month}-${day}`;
                          })()
                        : ''
                    }
                    onChange={e => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        fbPostedDate: value ? new Date(`${value}T00:00:00`) : undefined,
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
              onClick={onClose}
              variant="outlined"
              sx={{ color: '#475569', borderColor: '#CBD5E1', px: 2.5 }}
            >
              Hủy
            </Button>
            <Button type="submit" variant="contained" color="primary" sx={{ px: 3 }}>
              {isEdit ? 'Cập nhật' : 'Thêm mới'}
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
