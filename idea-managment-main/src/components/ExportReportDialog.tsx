import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Alert,
  Checkbox,
  Typography,
  Chip,
  IconButton,
  CircularProgress,
} from '@mui/material';
import {
  Tune as TuneIcon,
  Close as CloseIcon,
  PictureAsPdfOutlined,
  DescriptionOutlined,
} from '@mui/icons-material';
import { Idea, IdeaStatus } from '../types';
import A3LayoutEditor from './A3LayoutEditor';
import { parseCleanIdeaPreview, formatCleanIdeaDetailText } from '../utils/ideaTextParser';
import { safeImageSource } from '../utils/safeHtml';

interface ExportReportDialogProps {
  open: boolean;
  onClose: () => void;
  ideas: Idea[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function resolveIdeaImageUrl(idea: any, key: 'beforeImage' | 'afterImage'): string {
  const raw = idea[key];
  const urlField = idea[`${key}Url`];
  const pathField = idea[`${key}Path`];
  if (typeof raw === 'string' && raw.startsWith('data:image')) return safeImageSource(raw);
  if (typeof urlField === 'string' && urlField) return safeImageSource(urlField);
  if (typeof pathField === 'string' && pathField) return safeImageSource(`${window.location.origin}${pathField}`);
  if (typeof raw === 'string' && raw) return safeImageSource(raw);
  return '';
}

function buildOffscreenA3Node(idea: Idea): HTMLDivElement {
  const parsed = parseCleanIdeaPreview(idea.idea);
  const cleanBody = formatCleanIdeaDetailText(idea.idea) || idea.idea || 'Chưa cập nhật';
  const beforeImg = resolveIdeaImageUrl(idea, 'beforeImage');
  const afterImg = resolveIdeaImageUrl(idea, 'afterImage');
  const benefitVal = idea.benefitValue
    ? `${Number(idea.benefitValue).toLocaleString('vi-VN')} đ`
    : '—';
  const rewardVal = idea.rewardAmount
    ? `${Number(idea.rewardAmount).toLocaleString('vi-VN')} đ`
    : '—';

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = '1480px';
  wrapper.style.height = '1046px';
  wrapper.style.backgroundColor = '#ffffff';
  wrapper.style.color = '#0f172a';
  wrapper.style.fontFamily = 'Arial, Helvetica, sans-serif';
  wrapper.style.border = '2px solid #0f172a';
  wrapper.style.boxSizing = 'border-box';
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';

  const sectionBox = (num: string, title: string, contentHtml: string, flex = '1') => `
    <div style="flex:${flex};border:1px solid #0f172a;display:flex;flex-direction:column;overflow:hidden;background:#ffffff;">
      <div style="padding:6px 10px;background:#dbeafe;border-bottom:1px solid #0f172a;font-weight:700;font-size:13px;color:#0f172a;">
        ${num}. ${escapeHtml(title)}
      </div>
      <div style="padding:10px 12px;font-size:13px;line-height:1.5;white-space:pre-wrap;word-break:break-word;flex:1;overflow:hidden;">
        ${contentHtml}
      </div>
    </div>
  `;

  const imgBox = (label: string, src: string) =>
    src
      ? `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid #cbd5e1;border-radius:4px;padding:6px;overflow:hidden;">
          <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:4px;">${escapeHtml(label)}</div>
          <img src="${escapeHtml(src)}" crossorigin="anonymous" style="max-width:100%;max-height:175px;object-fit:contain;" />
        </div>`
      : `<div style="flex:1;display:flex;align-items:center;justify-content:center;border:1px dashed #cbd5e1;border-radius:4px;color:#94a3b8;font-size:12px;">${escapeHtml(label)}: Không có ảnh</div>`;

  wrapper.innerHTML = `
    <div style="height:112px;display:grid;grid-template-columns:160px 1fr 360px;border-bottom:2px solid #0f172a;">
      <div style="border-right:1px solid #0f172a;display:flex;align-items:center;justify-content:center;padding:10px;">
        <img src="/vico-logo.png" crossorigin="anonymous" style="max-width:125px;max-height:84px;object-fit:contain;" />
      </div>
      <div style="border-right:1px solid #0f172a;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8px 20px;">
        <div style="font-weight:800;font-size:20px;color:#0f172a;">CÔNG TY TNHH THẮNG LỢI (VICO)</div>
        <div style="font-weight:900;font-size:26px;color:#1d4ed8;margin-top:2px;">BÁO CÁO CẢI TIẾN KAIZEN A3</div>
        <div style="font-weight:700;font-size:14px;color:#334155;margin-top:4px;max-height:38px;overflow:hidden;">${escapeHtml(parsed.title || idea.ideaCode || '')}</div>
      </div>
      <div style="display:grid;grid-template-rows:repeat(4, 1fr);font-size:12px;">
        <div style="padding:0 10px;display:flex;align-items:center;border-bottom:1px solid #0f172a;"><b>Mã ý tưởng:</b>&nbsp;${escapeHtml(idea.ideaCode || 'N/A')}</div>
        <div style="padding:0 10px;display:flex;align-items:center;border-bottom:1px solid #0f172a;"><b>Người đề xuất:</b>&nbsp;${escapeHtml(idea.fullName || 'N/A')}</div>
        <div style="padding:0 10px;display:flex;align-items:center;border-bottom:1px solid #0f172a;"><b>Đơn vị:</b>&nbsp;${escapeHtml(idea.department || 'N/A')}</div>
        <div style="padding:0 10px;display:flex;align-items:center;"><b>Ngày xuất:</b>&nbsp;${escapeHtml(new Date().toLocaleDateString('vi-VN'))}</div>
      </div>
    </div>
    <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:10px;background:#f8fafc;overflow:hidden;">
      <div style="display:flex;flex-direction:column;gap:10px;overflow:hidden;">
        ${sectionBox('1', 'Thực trạng & Vấn đề', escapeHtml(idea.solution || 'Theo mô tả tại mục Nội dung ý tưởng'), '1')}
        ${sectionBox('2', 'Nội dung đề xuất cải tiến', escapeHtml(cleanBody), '1.4')}
        ${sectionBox('3', 'Giải pháp thực hiện', escapeHtml(idea.benefit || 'Triển khai theo đề xuất cải tiến'), '1')}
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;overflow:hidden;">
        <div style="flex:1.25;border:1px solid #0f172a;display:flex;flex-direction:column;background:#ffffff;overflow:hidden;">
          <div style="padding:6px 10px;background:#dbeafe;border-bottom:1px solid #0f172a;font-weight:700;font-size:13px;">4. Hình ảnh Trước & Sau cải tiến</div>
          <div style="flex:1;display:flex;gap:10px;padding:10px;overflow:hidden;">
            ${imgBox('Trước cải tiến', beforeImg)}
            ${imgBox('Sau cải tiến', afterImg)}
          </div>
        </div>
        ${sectionBox(
    '5',
    'Hiệu quả & Giá trị làm lợi',
    `<div><b>Lợi ích mang lại:</b> ${escapeHtml((idea as any).benefitOutcome || 'Nâng cao năng suất, chất lượng & an toàn vận hành')}</div>` +
    `<div style="margin-top:6px;"><b>Giá trị làm lợi:</b> ${escapeHtml(benefitVal)} &nbsp;|&nbsp; <b>Tiền thưởng:</b> ${escapeHtml(rewardVal)}</div>` +
    `<div style="margin-top:6px;"><b>Nguồn lực & Cách tính:</b> ${escapeHtml([(idea as any).resourcesUsed, (idea as any).calculationDescription].filter(Boolean).join(' · ') || '—')}</div>`,
    '1'
  )}
        ${sectionBox(
    '6',
    'Duy trì & Cơ hội nhân rộng',
    `<div><b>Đơn vị triển khai:</b> ${escapeHtml(idea.implementationDepartment || idea.department || '—')}</div>` +
    `<div style="margin-top:6px;"><b>Cơ hội nhân rộng:</b> ${escapeHtml((idea as any).scalingOpportunity || (idea as any).netReserveStatus || 'Tiếp tục theo dõi và nhân rộng tại các phân xưởng liên quan')}</div>`,
    '0.85'
  )}
      </div>
    </div>
  `;

  return wrapper;
}

const ExportReportDialog: React.FC<ExportReportDialogProps> = ({
  open,
  onClose,
  ideas,
}) => {
  const [selectedIdeas, setSelectedIdeas] = useState<string[]>([]);
  const [layoutEditorIdea, setLayoutEditorIdea] = useState<Idea | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const filteredIdeas = ideas.filter(idea => {
    const status = idea.status;
    if (!Object.values(IdeaStatus).includes(status as IdeaStatus)) {
      return (idea as any).implementationStatus === 'Lập báo cáo A3';
    }
    return status === IdeaStatus.BAO_CAO_A3;
  });

  useEffect(() => {
    if (open) {
      setSelectedIdeas([]);
      setLayoutEditorIdea(null);
      setExportError('');
      setExporting(false);
    }
  }, [open]);

  const handleSelectAll = () => {
    if (selectedIdeas.length === filteredIdeas.length) {
      setSelectedIdeas([]);
    } else {
      setSelectedIdeas(filteredIdeas.map(idea => idea._id));
    }
  };

  const handleToggleIdea = (id: string) => {
    setSelectedIdeas(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleDirectExportPdf = async () => {
    const targets = filteredIdeas.filter(idea => selectedIdeas.includes(idea._id));
    if (targets.length === 0) return;

    setExporting(true);
    setExportError('');
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf')
      ]);
      const pdf = new jsPDF('l', 'mm', 'a3');
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 5;

      for (let i = 0; i < targets.length; i++) {
        const node = buildOffscreenA3Node(targets[i]);
        document.body.appendChild(node);
        try {
          const canvas = await html2canvas(node, {
            scale: 1.5,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false,
          });
          if (i > 0) pdf.addPage('a3', 'l');
          const availW = pageWidth - margin * 2;
          const availH = pageHeight - margin * 2;
          const ratio = Math.min(availW / canvas.width, availH / canvas.height);
          const w = canvas.width * ratio;
          const h = canvas.height * ratio;
          pdf.addImage(
            canvas.toDataURL('image/jpeg', 0.92),
            'JPEG',
            (pageWidth - w) / 2,
            (pageHeight - h) / 2,
            w,
            h,
            undefined,
            'FAST'
          );
        } finally {
          node.remove();
        }
      }

      const fileLabel =
        targets.length === 1
          ? `Bao_cao_A3_${targets[0].ideaCode || targets[0]._id}.pdf`
          : `Bao_cao_A3_VICO_${new Date().toISOString().slice(0, 10)}.pdf`;
      pdf.save(fileLabel);
      onClose();
    } catch (err: any) {
      console.error('Direct A3 PDF export failed:', err);
      setExportError(err?.message || 'Không thể xuất file PDF A3. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={exporting ? undefined : onClose}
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
            <DescriptionOutlined sx={{ color: '#1D4ED8', fontSize: 22 }} />
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A', lineHeight: 1.25 }}>
                Export Báo Cáo Cải Tiến A3
              </Typography>
              <Typography variant="caption" sx={{ color: '#64748B' }}>
                Xuất nhanh nhiều hồ sơ A3 ra PDF hoặc mở trình căn chỉnh bố cục chi tiết
              </Typography>
            </Box>
          </Box>
          <IconButton onClick={onClose} disabled={exporting} size="small" aria-label="Đóng hộp thoại" sx={{ color: '#64748B' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ px: 3, pt: '20px !important', pb: 2.5 }}>
          {exportError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setExportError('')}>
              {exportError}
            </Alert>
          )}

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 1,
              mb: 1.5,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Button
                variant="outlined"
                size="small"
                onClick={handleSelectAll}
                disabled={filteredIdeas.length === 0 || exporting}
                sx={{ minWidth: 120 }}
              >
                {selectedIdeas.length === filteredIdeas.length && filteredIdeas.length > 0
                  ? 'Bỏ chọn tất cả'
                  : 'Chọn tất cả'}
              </Button>
              <Chip
                label={`Đã chọn: ${selectedIdeas.length}/${filteredIdeas.length}`}
                size="small"
                sx={{
                  fontWeight: 600,
                  bgcolor: selectedIdeas.length > 0 ? '#EFF6FF' : '#F1F5F9',
                  color: selectedIdeas.length > 0 ? '#1D4ED8' : '#475569',
                  border: `1px solid ${selectedIdeas.length > 0 ? '#BFDBFE' : '#E2E8F0'}`,
                }}
              />
            </Box>
            <Typography variant="caption" sx={{ color: '#64748B' }}>
              Hiển thị ý tưởng trạng thái &ldquo;Báo cáo A3&rdquo; ({filteredIdeas.length} hồ sơ)
            </Typography>
          </Box>

          {filteredIdeas.length === 0 ? (
            <Alert severity="info" sx={{ borderRadius: '8px' }}>
              Hiện chưa có ý tưởng nào ở trạng thái &ldquo;Báo cáo A3&rdquo; để xuất báo cáo.
            </Alert>
          ) : (
            <Box
              sx={{
                maxHeight: 340,
                overflowY: 'auto',
                border: '1px solid #E2E8F0',
                borderRadius: '10px',
                bgcolor: '#FFFFFF',
              }}
            >
              {filteredIdeas.map((idea, index) => {
                const checked = selectedIdeas.includes(idea._id);
                const preview = parseCleanIdeaPreview(idea.idea);
                return (
                  <Box
                    key={idea._id}
                    onClick={() => !exporting && handleToggleIdea(idea._id)}
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 1.25,
                      px: 2,
                      py: 1.25,
                      cursor: exporting ? 'default' : 'pointer',
                      bgcolor: checked ? '#EFF6FF' : '#FFFFFF',
                      borderBottom: index < filteredIdeas.length - 1 ? '1px solid #F1F5F9' : 'none',
                      transition: 'background-color 0.12s ease',
                      '&:hover': {
                        bgcolor: checked ? '#EFF6FF' : '#F8FAFC',
                      },
                    }}
                  >
                    <Checkbox
                      size="small"
                      checked={checked}
                      onChange={() => handleToggleIdea(idea._id)}
                      onClick={e => e.stopPropagation()}
                      sx={{ mt: -0.25 }}
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.25 }}>
                        <Box
                          component="span"
                          sx={{
                            fontFamily: '"JetBrains Mono", monospace',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            px: 0.85,
                            py: 0.15,
                            borderRadius: '5px',
                            bgcolor: '#F1F5F9',
                            color: '#0F172A',
                            border: '1px solid #E2E8F0',
                          }}
                        >
                          {idea.ideaCode || 'N/A'}
                        </Box>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                          {idea.fullName || 'Chưa cung cấp tên'}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          · {idea.department || 'N/A'}
                        </Typography>
                      </Box>
                      <Typography
                        variant="body2"
                        sx={{
                          color: '#475569',
                          fontSize: '0.8125rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {preview.title || idea.idea || 'N/A'}
                      </Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}

          {selectedIdeas.length > 1 && (
            <Typography variant="caption" sx={{ display: 'block', mt: 1.25, color: '#64748B' }}>
              Mẹo: Nút &ldquo;Export PDF A3&rdquo; xuất gộp tất cả {selectedIdeas.length} hồ sơ đã chọn. Để mở trình kéo căn chỉnh bố cục, hãy chọn đúng 1 hồ sơ.
            </Typography>
          )}
        </DialogContent>

        <DialogActions
          sx={{
            px: 3,
            py: 1.75,
            borderTop: '1px solid #E2E8F0',
            bgcolor: '#F8FAFC',
            gap: 1,
            flexWrap: 'wrap',
          }}
        >
          <Button
            onClick={onClose}
            disabled={exporting}
            variant="outlined"
            sx={{ color: '#475569', borderColor: '#CBD5E1', mr: 'auto' }}
          >
            Hủy
          </Button>
          <Button
            onClick={() => {
              const selectedIdea = filteredIdeas.find(idea => idea._id === selectedIdeas[0]);
              if (selectedIdea) setLayoutEditorIdea(selectedIdea);
            }}
            variant="outlined"
            color="primary"
            disabled={selectedIdeas.length !== 1 || exporting}
            startIcon={<TuneIcon fontSize="small" />}
          >
            Xem trước & căn chỉnh
          </Button>
          <Button
            onClick={handleDirectExportPdf}
            variant="contained"
            color="primary"
            disabled={selectedIdeas.length === 0 || exporting}
            startIcon={exporting ? <CircularProgress size={16} color="inherit" /> : <PictureAsPdfOutlined fontSize="small" />}
          >
            Export PDF A3
          </Button>
        </DialogActions>
      </Dialog>

      {layoutEditorIdea && (
        <A3LayoutEditor
          open={Boolean(layoutEditorIdea)}
          idea={layoutEditorIdea}
          filename={undefined}
          onClose={() => setLayoutEditorIdea(null)}
        />
      )}
    </>
  );
};

export default ExportReportDialog;
