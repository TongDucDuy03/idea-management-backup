import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Button,
  Container,
  Typography,
  TextField,
  Alert,
  Grid,
  Card,
  CardContent,
  Divider,
  CircularProgress
} from '@mui/material';
import {
  FileDownload as FileDownloadIcon,
  CheckCircle as CheckCircleIcon,
  Tune as TuneIcon,
} from '@mui/icons-material';
import api from '../api/config';
import { Idea } from '../types';
import { buildIdeaSubmitPayload } from '../utils/ideaSubmitPayload';
import A3LayoutEditor from './A3LayoutEditor';

interface A3ReportFormProps {
  idea: Idea | null;
  onClose: () => void;
}

function resolveIdeaImage(doc: Partial<Idea>, kind: 'before' | 'after'): string {
  const anyDoc = doc as any;
  const rawKey = kind === 'before' ? 'beforeImage' : 'afterImage';
  const urlKey = kind === 'before' ? 'beforeImageUrl' : 'afterImageUrl';
  const pathKey = kind === 'before' ? 'beforeImagePath' : 'afterImagePath';
  const raw = anyDoc[rawKey];
  if (typeof raw === 'string' && raw.startsWith('data:image')) return raw;
  return (
    anyDoc[urlKey] ||
    (anyDoc[pathKey] ? `${window.location.origin}${anyDoc[pathKey]}` : '') ||
    raw ||
    ''
  );
}

const A3ReportForm: React.FC<A3ReportFormProps> = ({ idea, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [layoutEditorOpen, setLayoutEditorOpen] = useState(false);
  const [reportData, setReportData] = useState<Partial<Idea>>(idea || {});
  const originalRef = useRef<Partial<Idea> | undefined>(idea || undefined);
  const closeTimerRef = useRef<number | null>(null);
  const latestDataRef = useRef(reportData);
  latestDataRef.current = reportData;

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Style cố định cho TextField để không bị thu nhỏ
  const textFieldStyle = {
    '& .MuiInputBase-input': { 
      fontSize: '16px !important',
      minHeight: '1.4375em !important',
      padding: '16.5px 14px !important'
    },
    '& .MuiInputLabel-root': {
      fontSize: '16px !important'
    },
    '& .MuiOutlinedInput-root': {
      minHeight: '56px !important'
    }
  };

  useEffect(() => {
    const fetchByCode = async () => {
      if (!idea?.ideaCode) return;
      try {
        const { data } = await api.get(`/ideas/detail/code/${encodeURIComponent(idea.ideaCode)}`);
        const normalized: Partial<Idea> = {
          ...data,
          beforeImage: resolveIdeaImage(data, 'before'),
          afterImage: resolveIdeaImage(data, 'after'),
        };
        originalRef.current = normalized;
        setReportData(normalized);
      } catch {
        const fallback: Partial<Idea> = {
          ...idea,
          beforeImage: resolveIdeaImage(idea, 'before'),
          afterImage: resolveIdeaImage(idea, 'after'),
        };
        originalRef.current = fallback;
        setReportData(fallback);
      }
    };
    if (idea) {
      fetchByCode();
    }
  }, [idea]);


  // Người dùng sửa tiếp sau khi lưu: không tự đóng form nữa để khỏi mất nội dung.
  const cancelAutoClose = () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  };

  const handleInputChange = (field: keyof Idea, value: string) => {
    cancelAutoClose();
    setReportData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Hàm tối ưu hóa hình ảnh với compression mạnh hơn, có onerror & revokeObjectURL
  const optimizeImage = (file: File, maxWidth: number = 800, maxHeight: number = 600, quality: number = 0.6): Promise<string> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const canvas = document.createElement('canvas');
      const img = new Image();
      const cleanup = () => {
        img.onload = null;
        img.onerror = null;
        URL.revokeObjectURL(objectUrl);
        canvas.width = 0;
        canvas.height = 0;
      };

      img.onerror = () => {
        cleanup();
        reject(new Error('Tệp ảnh bị hỏng hoặc không đúng định dạng ảnh.'));
      };

      img.onload = () => {
        try {
          const ctx = canvas.getContext('2d');
          let { width, height } = img;
          if (!ctx || !width || !height) {
            cleanup();
            reject(new Error('Không thể đọc kích thước hình ảnh.'));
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

          cleanup();
          resolve(optimizedDataUrl);
        } catch (err) {
          cleanup();
          reject(err);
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
    cancelAutoClose();

    if (file.size > 15 * 1024 * 1024) {
      setError(`File ${field} quá lớn. Vui lòng chọn file nhỏ hơn 15MB.`);
      inputEl.value = '';
      return;
    }

    try {
      const optimizedDataUrl = await optimizeImage(file);
      setReportData(prev => ({ ...prev, [field]: optimizedDataUrl }));
      setError('');
    } catch (err: any) {
      setError(err?.message || `Lỗi khi xử lý hình ảnh ${field}. Vui lòng thử lại.`);
    } finally {
      inputEl.value = '';
    }
  };

  const handleSave = async (autoClose = true): Promise<boolean> => {
    if (!idea) return false;

    cancelAutoClose();
    setSaving(true);
    setError('');
    setSuccess('');
    const submitted = reportData;
    let hasNewerEdits = false;

    try {
      const patch = buildIdeaSubmitPayload(submitted, originalRef.current);
      const { data } = await api.put(`/ideas/${idea._id}`, patch);
      if (data && data._id) {
        const synced: Partial<Idea> = {
          ...data,
          beforeImage: resolveIdeaImage(data, 'before'),
          afterImage: resolveIdeaImage(data, 'after'),
        };
        originalRef.current = synced;
        // Giữ lại những trường người dùng sửa thêm trong lúc chờ máy chủ.
        const newerEdits = Object.fromEntries(
          Object.entries(latestDataRef.current)
            .filter(([key, value]) => value !== (submitted as Record<string, unknown>)[key])
        );
        hasNewerEdits = Object.keys(newerEdits).length > 0;
        setReportData({ ...synced, ...newerEdits });
      }

      setSuccess(hasNewerEdits
        ? 'Đã lưu báo cáo A3. Phần bạn sửa thêm trong lúc lưu chưa được lưu, hãy bấm lưu lần nữa.'
        : 'Báo cáo A3 đã được lưu thành công!');
      if (autoClose && !hasNewerEdits) {
        closeTimerRef.current = window.setTimeout(() => {
          onClose();
        }, 2000);
      }
      return true;
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Không thể lưu báo cáo A3. Vui lòng thử lại.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndExport = async () => {
    const ok = await handleSave(false);
    if (ok) {
      setLayoutEditorOpen(true);
    }
  };

  if (!idea) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">
          Không tìm thấy thông tin ý tưởng
        </Alert>
      </Container>
    );
  }

  return (
    <>
    <Container maxWidth="xl" sx={{ py: 4, minHeight: '100vh' }}>
      <Card elevation={3} sx={{ borderRadius: 2, minHeight: 'fit-content', width: '100%' }}>
        <CardContent sx={{ p: 3, width: '100%' }}>
          <Typography variant="h4" component="h1" gutterBottom align="center" sx={{ color: '#1976d2', fontWeight: 'bold' }}>
            Báo cáo A3 - {idea.ideaCode}
          </Typography>
          <Divider sx={{ my: 2 }} />
          
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          
          {success && (
            <Alert severity="success" sx={{ mb: 2 }}>
              {success}
            </Alert>
          )}

          <Grid container spacing={3} sx={{ width: '100%' }}>
            {/* Hình ảnh trước/sau */}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom sx={{ color: '#1976d2', fontWeight: 'bold' }}>
                Hình ảnh minh họa
              </Typography>
            </Grid>
            <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', minHeight: 'fit-content' }}>
              <Button variant="outlined" component="label" fullWidth sx={{ minHeight: '56px' }}>
                Tải lên Hình ảnh Trước
                <input type="file" accept="image/*" hidden onChange={(e) => handleImageChange(e, 'beforeImage')} />
              </Button>
              <Box sx={{ mt: 0.5, color: '#777', fontSize: 12 }}>
                Gợi ý: ảnh ngang ~800×600px, dung lượng nhỏ hơn 15MB (sẽ được tối ưu hóa tự động)
              </Box>
              {(reportData as any).beforeImage && (
                <Box sx={{ mt: 1, width: '100%', flex: '0 0 auto' }}>
                  <img 
                    src={(reportData as any).beforeImage} 
                    alt="Hình ảnh trước" 
                    style={{ 
                      width: '100%', 
                      height: 'auto', 
                      maxHeight: '300px',
                      objectFit: 'contain',
                      borderRadius: 8,
                      border: '1px solid #e0e0e0'
                    }} 
                  />
                </Box>
              )}
            </Grid>
            <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', minHeight: 'fit-content' }}>
              <Button variant="outlined" component="label" fullWidth sx={{ minHeight: '56px' }}>
                Tải lên Hình ảnh Sau
                <input type="file" accept="image/*" hidden onChange={(e) => handleImageChange(e, 'afterImage')} />
              </Button>
              <Box sx={{ mt: 0.5, color: '#777', fontSize: 12 }}>
                Gợi ý: ảnh ngang ~800×600px, dung lượng nhỏ hơn 15MB (sẽ được tối ưu hóa tự động)
              </Box>
              {(reportData as any).afterImage && (
                <Box sx={{ mt: 1, width: '100%', flex: '0 0 auto' }}>
                  <img 
                    src={(reportData as any).afterImage} 
                    alt="Hình ảnh sau" 
                    style={{ 
                      width: '100%', 
                      height: 'auto', 
                      maxHeight: '300px',
                      objectFit: 'contain',
                      borderRadius: 8,
                      border: '1px solid #e0e0e0'
                    }} 
                  />
                </Box>
              )}
            </Grid>
            {/* Thông tin cơ bản */}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom sx={{ color: '#1976d2', fontWeight: 'bold' }}>
                Thông tin cơ bản
              </Typography>
            </Grid>
            
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Mã ý tưởng"
                value={reportData.ideaCode || ''}
                disabled
                variant="outlined"
                sx={textFieldStyle}
              />
            </Grid>
            
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Họ và tên"
                value={reportData.fullName || ''}
                disabled
                variant="outlined"
                sx={textFieldStyle}
              />
            </Grid>
            
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Đơn vị"
                value={reportData.department || ''}
                disabled
                variant="outlined"
                sx={textFieldStyle}
              />
            </Grid>

            {/* Các trường chính cho báo cáo A3 */}
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom sx={{ color: '#1976d2', fontWeight: 'bold', mt: 2 }}>
                Nội dung báo cáo A3
              </Typography>
            </Grid>
            
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Thực trạng (Solution)"
                value={reportData.solution || ''}
                onChange={(e) => handleInputChange('solution', e.target.value)}
                multiline
                rows={4}
                variant="outlined"
                placeholder="Mô tả thực trạng hiện tại..."
              />
            </Grid>
            
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Đối sách (Benefit)"
                value={reportData.benefit || ''}
                onChange={(e) => handleInputChange('benefit', e.target.value)}
                multiline
                rows={4}
                variant="outlined"
                placeholder="Đối sách đề xuất..."
              />
            </Grid>
            
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Lợi ích đạt được "
                value={reportData.benefitOutcome || ''}
                onChange={(e) => handleInputChange('benefitOutcome', e.target.value)}
                multiline
                rows={3}
                variant="outlined"
                placeholder="Lợi ích đạt được..."
              />
            </Grid>
            
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Cơ hội nhân rộng "
                value={reportData.scalingOpportunity || ''}
                onChange={(e) => handleInputChange('scalingOpportunity', e.target.value)}
                multiline
                rows={3}
                variant="outlined"
                placeholder="Cơ hội nhân rộng..."
              />
            </Grid>
            
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Nguồn lực sử dụng "
                value={reportData.resourcesUsed || ''}
                onChange={(e) => handleInputChange('resourcesUsed', e.target.value)}
                multiline
                rows={3}
                variant="outlined"
                placeholder="Nguồn lực sử dụng..."
              />
            </Grid>
            
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Mô tả tính toán "
                value={reportData.calculationDescription || ''}
                onChange={(e) => handleInputChange('calculationDescription', e.target.value)}
                multiline
                rows={3}
                variant="outlined"
                placeholder="Mô tả tính toán khen thưởng..."
              />
            </Grid>
          </Grid>

          {/* Nút hành động */}
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap', mt: 4 }}>
            <Button
              variant="outlined"
              onClick={onClose}
              sx={{ minWidth: 120 }}
            >
              Đóng
            </Button>
            
            <Button
              variant="contained"
              color="primary"
              onClick={() => handleSave(true)}
              disabled={saving}
              startIcon={saving ? <CircularProgress size={20} /> : <CheckCircleIcon />}
              sx={{ minWidth: 150 }}
            >
              {saving ? 'Đang lưu...' : 'Lưu báo cáo'}
            </Button>
            
            <Button
              variant="contained"
              color="success"
              onClick={() => setLayoutEditorOpen(true)}
              disabled={saving}
              startIcon={<TuneIcon />}
              sx={{ minWidth: 200 }}
            >
              Xem trước & căn chỉnh
            </Button>

            <Button
              variant="contained"
              color="info"
              onClick={handleSaveAndExport}
              disabled={saving}
              startIcon={saving ? <CircularProgress size={20} /> : <FileDownloadIcon />}
              sx={{ minWidth: 200 }}
            >
              {saving ? 'Đang xử lý...' : 'Lưu và xuất PDF'}
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Container>
      <A3LayoutEditor
        open={layoutEditorOpen}
        idea={{ ...idea, ...reportData } as Idea}
        filename={undefined}
        onClose={() => setLayoutEditorOpen(false)}
      />
    </>
  );
};

export default A3ReportForm;
