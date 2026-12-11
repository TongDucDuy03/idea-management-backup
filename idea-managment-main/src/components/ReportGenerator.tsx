import { escapeHtml } from '../utils/safeHtml';
import React, { useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  IconButton,
} from '@mui/material';
import {
  FileDownload as FileDownloadIcon,
  PictureAsPdfOutlined as PdfIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { Idea, IdeaStatus, IdeaStatusLabels } from '../types';
import { parseCleanIdeaPreview } from '../utils/ideaTextParser';
import {
  computeSuccessRate,
  filterIdeasByVnCriteria,
  isApprovedForImplementation,
  isFailedOutcome,
  isInOrPastImplementation,
  isSuccessfulOutcome,
  normalizeProposerName,
} from '../utils/statisticsMetrics';

interface ReportGeneratorProps {
  ideas: Idea[];
  timeRange: string;
  departmentFilter: string;
  dateFrom?: string;
  dateTo?: string;
}

const ReportGenerator: React.FC<ReportGeneratorProps> = ({
  ideas,
  timeRange,
  departmentFilter,
  dateFrom,
  dateTo,
}) => {
  const [open, setOpen] = useState(false);
  const [reportType, setReportType] = useState('summary');
  const [generating, setGenerating] = useState(false);

  const getTimeRangeLabel = () => {
    if (dateFrom || dateTo) {
      const fromText = dateFrom ? new Date(dateFrom).toLocaleDateString('vi-VN') : 'Từ đầu';
      const toText = dateTo ? new Date(dateTo).toLocaleDateString('vi-VN') : 'Hiện tại';
      return `${fromText} – ${toText}`;
    }
    switch (timeRange) {
      case 'week':
        return '7 ngày qua';
      case 'month':
        return '30 ngày qua';
      case 'quarter':
        return '3 tháng qua';
      case 'year':
        return '1 năm qua';
      default:
        return 'Tất cả thời gian';
    }
  };

  const filteredIdeas = filterIdeasByVnCriteria(ideas, {
    dateFrom,
    dateTo,
    timeRange,
    departmentFilter,
    dateField: 'submissionDate',
  });

  const totalIdeas = filteredIdeas.length;
  const newIdeas = filteredIdeas.filter(
    idea =>
      idea.status === IdeaStatus.DE_NGHI_MOI ||
      (idea as any).implementationStatus === 'Đề xuất mới'
  ).length;
  const approvedIdeas = filteredIdeas.filter(isApprovedForImplementation).length;
  const failedIdeas = filteredIdeas.filter(isFailedOutcome).length;
  const approvalRate = totalIdeas > 0 ? ((approvedIdeas / totalIdeas) * 100).toFixed(1) : '0.0';

  const implementedCount = filteredIdeas.filter(isInOrPastImplementation).length;
  const implementationSuccessRate = computeSuccessRate(filteredIdeas).toFixed(1);

  const totalBenefitValue = filteredIdeas.reduce(
    (sum, idea) => sum + (Number((idea as any).benefitValue) || 0),
    0
  );
  const totalRewardAmount = filteredIdeas.reduce(
    (sum, idea) => sum + (Number((idea as any).rewardAmount) || 0),
    0
  );

  const departmentImplementationStats = filteredIdeas.reduce(
    (acc, idea) => {
      const dept = idea.department || 'Khác';
      if (!acc[dept]) {
        acc[dept] = {
          total: 0,
          implemented: 0,
          successful: 0,
          successRate: 0,
          benefitValue: 0,
          rewardAmount: 0,
        };
      }
      acc[dept].total++;
      if (isInOrPastImplementation(idea)) acc[dept].implemented++;
      if (isSuccessfulOutcome(idea)) acc[dept].successful++;
      acc[dept].benefitValue += Number((idea as any).benefitValue) || 0;
      acc[dept].rewardAmount += Number((idea as any).rewardAmount) || 0;
      return acc;
    },
    {} as Record<
      string,
      {
        total: number;
        implemented: number;
        successful: number;
        successRate: number;
        benefitValue: number;
        rewardAmount: number;
      }
    >
  );

  Object.keys(departmentImplementationStats).forEach(dept => {
    const deptIdeas = filteredIdeas.filter(i => (i.department || 'Khác') === dept);
    departmentImplementationStats[dept].successRate = computeSuccessRate(deptIdeas);
  });

  const topDeptByBenefit = Object.entries(departmentImplementationStats)
    .filter(([, stats]) => stats.benefitValue > 0)
    .sort(([, a], [, b]) => b.benefitValue - a.benefitValue)
    .slice(0, 5);

  const topDeptByReward = Object.entries(departmentImplementationStats)
    .filter(([, stats]) => stats.rewardAmount > 0)
    .sort(([, a], [, b]) => b.rewardAmount - a.rewardAmount)
    .slice(0, 5);

  const userRewardStats = filteredIdeas.reduce(
    (acc, idea) => {
      const user = normalizeProposerName(idea.fullName);
      if (!acc[user]) {
        acc[user] = {
          name: user,
          department: idea.department || 'Khác',
          totalReward: 0,
          totalBenefit: 0,
          ideaCount: 0,
        };
      }
      acc[user].totalReward += Number((idea as any).rewardAmount) || 0;
      acc[user].totalBenefit += Number((idea as any).benefitValue) || 0;
      acc[user].ideaCount++;
      return acc;
    },
    {} as Record<
      string,
      {
        name: string;
        department: string;
        totalReward: number;
        totalBenefit: number;
        ideaCount: number;
      }
    >
  );

  const topUsersByReward = Object.values(userRewardStats)
    .filter(u => u.totalReward > 0 || u.ideaCount > 0)
    .sort((a, b) => b.totalReward - a.totalReward || b.ideaCount - a.ideaCount)
    .slice(0, 5);

  /** Tạo từng khối HTML độc lập để khi ghép vào trang A4 không bao giờ cắt đôi dòng chữ hoặc card giữa 2 trang. */
  const buildPdfBlocks = (): string[] => {
    const blocks: string[] = [];

    blocks.push(`
      <div style="font-family: Arial, sans-serif; color: #0f172a; padding-bottom: 12px;">
        <div style="border-bottom: 2px solid #1d4ed8; padding-bottom: 10px; margin-bottom: 16px;">
          <div style="font-size: 11px; font-weight: bold; color: #64748b;">CÔNG TY TNHH THẮNG LỢI (VICO)</div>
          <h1 style="font-size: 20px; font-weight: bold; margin: 4px 0 0; color: #0f172a;">BÁO CÁO THỐNG KÊ Ý TƯỞNG CẢI TIẾN KAIZEN</h1>
        </div>
        <div style="margin-bottom: 16px; font-size: 12px; background: #f8fafc; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 6px;">
          <p style="margin: 2px 0;"><strong>Ngày xuất báo cáo:</strong> ${new Date().toLocaleDateString('vi-VN')}</p>
          <p style="margin: 2px 0;"><strong>Kỳ thống kê:</strong> ${escapeHtml(getTimeRangeLabel())}</p>
          <p style="margin: 2px 0;"><strong>Đơn vị lọc:</strong> ${escapeHtml(departmentFilter === 'all' ? 'Toàn công ty' : departmentFilter)}</p>
        </div>
        <h2 style="font-size: 15px; font-weight: bold; color: #1d4ed8; margin: 0 0 8px;">1. TỔNG QUAN VẬN HÀNH &amp; GIÁ TRỊ</h2>
        <div style="font-size: 12px; line-height: 1.6;">
          <p style="margin: 3px 0;">• Tổng số ý tưởng ghi nhận: <strong>${totalIdeas}</strong></p>
          <p style="margin: 3px 0;">• Ý tưởng được duyệt triển khai (lũy kế): <strong>${approvedIdeas}</strong> &nbsp;|&nbsp; Tỷ lệ phê duyệt: <strong>${approvalRate}%</strong></p>
          <p style="margin: 3px 0;">• Đang / đã triển khai: <strong>${implementedCount}</strong> &nbsp;|&nbsp; Tỷ lệ triển khai thành công: <strong>${implementationSuccessRate}%</strong></p>
          <p style="margin: 3px 0;">• Đề xuất mới chờ xét: <strong>${newIdeas}</strong> &nbsp;|&nbsp; Không đạt: <strong>${failedIdeas}</strong></p>
          <p style="margin: 3px 0;">• Tổng giá trị làm lợi: <strong>${totalBenefitValue.toLocaleString('vi-VN')} VNĐ</strong></p>
          <p style="margin: 3px 0;">• Tổng kinh phí thưởng: <strong>${totalRewardAmount.toLocaleString('vi-VN')} VNĐ</strong></p>
        </div>
      </div>
    `);

    const deptEntries = Object.entries(departmentImplementationStats);
    if (deptEntries.length > 0) {
      blocks.push(`
        <div style="font-family: Arial, sans-serif; color: #0f172a; padding: 8px 0 6px;">
          <h2 style="font-size: 15px; font-weight: bold; color: #1d4ed8; margin: 0;">2. THỐNG KÊ THEO PHÒNG BAN / PHÂN XƯỞNG</h2>
        </div>
      `);
      deptEntries.forEach(([dept, stats]) => {
        blocks.push(`
          <div style="font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin-bottom: 6px; padding: 8px 10px; background-color: #f8fafc; border-left: 3px solid #1d4ed8;">
            <p style="font-weight: bold; margin: 0;">${escapeHtml(dept)}</p>
            <p style="margin: 2px 0;">Tổng: ${stats.total} | Triển khai: ${stats.implemented} | Nghiệm thu thành công: ${stats.successful} (${stats.successRate.toFixed(1)}%)</p>
            <p style="margin: 2px 0;">Làm lợi: ${stats.benefitValue.toLocaleString('vi-VN')} VNĐ | Tiền thưởng: ${stats.rewardAmount.toLocaleString('vi-VN')} VNĐ</p>
          </div>
        `);
      });
    }

    if (topDeptByBenefit.length > 0 || topDeptByReward.length > 0 || topUsersByReward.length > 0) {
      blocks.push(`
        <div style="font-family: Arial, sans-serif; color: #0f172a; padding: 8px 0;">
          ${
            topDeptByBenefit.length > 0
              ? `<div style="margin-bottom: 14px;">
                  <h2 style="font-size: 15px; font-weight: bold; color: #1d4ed8; margin: 0 0 6px;">3. ĐƠN VỊ DẪN ĐẦU GIÁ TRỊ LÀM LỢI</h2>
                  <div style="font-size: 12px;">
                    ${topDeptByBenefit
                      .map(
                        ([dept, stats], idx) =>
                          `<p style="margin: 3px 0;">${idx + 1}. ${escapeHtml(dept)}: <strong>${stats.benefitValue.toLocaleString('vi-VN')} VNĐ</strong></p>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
          ${
            topDeptByReward.length > 0
              ? `<div style="margin-bottom: 14px;">
                  <h2 style="font-size: 15px; font-weight: bold; color: #1d4ed8; margin: 0 0 6px;">4. ĐƠN VỊ DẪN ĐẦU KHEN THƯỞNG</h2>
                  <div style="font-size: 12px;">
                    ${topDeptByReward
                      .map(
                        ([dept, stats], idx) =>
                          `<p style="margin: 3px 0;">${idx + 1}. ${escapeHtml(dept)}: <strong>${stats.rewardAmount.toLocaleString('vi-VN')} VNĐ</strong></p>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
          ${
            topUsersByReward.length > 0
              ? `<div>
                  <h2 style="font-size: 15px; font-weight: bold; color: #1d4ed8; margin: 0 0 6px;">5. CÁ NHÂN TIÊU BIỂU</h2>
                  <div style="font-size: 12px;">
                    ${topUsersByReward
                      .map(
                        (user, idx) => `
                      <div style="margin-bottom: 6px; padding: 6px 10px; background-color: #f1f5f9; border-radius: 4px;">
                        <p style="margin: 0; font-weight: bold;">${idx + 1}. ${escapeHtml(user.name)} (${escapeHtml(user.department)})</p>
                        <p style="margin: 2px 0; font-size: 11px;">Số ý tưởng: ${user.ideaCount} | Làm lợi: ${user.totalBenefit.toLocaleString('vi-VN')} VNĐ | Thưởng: ${user.totalReward.toLocaleString('vi-VN')} VNĐ</p>
                      </div>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>
      `);
    }

    if (reportType === 'detailed' && filteredIdeas.length > 0) {
      blocks.push(`
        <div style="font-family: Arial, sans-serif; color: #0f172a; padding: 10px 0 6px;">
          <h2 style="font-size: 15px; font-weight: bold; color: #1d4ed8; margin: 0; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px;">6. DANH SÁCH CHI TIẾT Ý TƯỞNG (${filteredIdeas.length} HỒ SƠ)</h2>
        </div>
      `);

      filteredIdeas.forEach((idea, index) => {
        const statusLabel = IdeaStatusLabels[idea.status as IdeaStatus] || String(idea.status || '');
        const cleanTitle = parseCleanIdeaPreview(idea.idea).title || idea.idea || '';
        blocks.push(`
          <div style="font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; line-height: 1.5; margin-bottom: 8px; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 4px; background-color: #ffffff;">
            <p style="margin: 0; font-weight: bold;">${index + 1}. [${escapeHtml(idea.ideaCode)}] ${escapeHtml(normalizeProposerName(idea.fullName))} – ${escapeHtml(idea.department)}</p>
            <p style="margin: 2px 0;"><strong>Trạng thái:</strong> ${escapeHtml(statusLabel)} | <strong>Triển khai:</strong> ${escapeHtml((idea as any).implementationStatus || 'Đề xuất mới')} | <strong>Ngày nộp:</strong> ${new Date(idea.submissionDate).toLocaleDateString('vi-VN')}</p>
            <p style="margin: 2px 0;"><strong>Làm lợi:</strong> ${(Number((idea as any).benefitValue) || 0).toLocaleString('vi-VN')} VNĐ | <strong>Thưởng:</strong> ${(Number((idea as any).rewardAmount) || 0).toLocaleString('vi-VN')} VNĐ</p>
            <p style="margin: 2px 0;"><strong>Nội dung:</strong> ${escapeHtml(cleanTitle.substring(0, 180))}${cleanTitle.length > 180 ? '...' : ''}</p>
          </div>
        `);
      });
    }

    return blocks;
  };

  const generatePDF = async () => {
    setGenerating(true);
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

      const blocks = buildPdfBlocks();
      const canvases: HTMLCanvasElement[] = [];

      const host = document.createElement('div');
      host.style.cssText = `
        width: 750px;
        position: fixed;
        left: -9999px;
        top: 0;
        background-color: #ffffff;
        padding: 4px 8px;
        font-family: Arial, sans-serif;
        color: #0f172a;
      `;
      document.body.appendChild(host);

      try {
        for (const blockHtml of blocks) {
          host.innerHTML = blockHtml;
          await new Promise(resolve => requestAnimationFrame(() => resolve(null)));

          const canvas = await html2canvas(host, {
            scale: 1.5,
            useCORS: true,
            allowTaint: false,
            backgroundColor: '#ffffff',
            width: 750,
            height: host.scrollHeight,
            logging: false,
          });
          canvases.push(canvas);
        }
      } finally {
        document.body.removeChild(host);
      }

      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const marginX = 10;
      const marginY = 10;
      const printableW = pageWidth - marginX * 2;
      const maxY = pageHeight - marginY;
      let cursorY = marginY;

      for (const canvas of canvases) {
        const blockHeightMm = (canvas.height * printableW) / canvas.width;
        if (cursorY > marginY && cursorY + blockHeightMm > maxY) {
          pdf.addPage();
          cursorY = marginY;
        }

        pdf.addImage(
          canvas.toDataURL('image/jpeg', 0.92),
          'JPEG',
          marginX,
          cursorY,
          printableW,
          blockHeightMm
        );
        cursorY += blockHeightMm + 1.5;
      }

      const fileName = `bao_cao_thong_ke_${new Date().toISOString().split('T')[0]}.pdf`;
      pdf.save(fileName);
      setOpen(false);
    } catch (error) {
      console.error('PDF generation error:', error);
      alert('Có lỗi xảy ra khi tạo PDF: ' + (error as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const summaryItems = [
    { label: 'Kỳ thống kê', value: getTimeRangeLabel() },
    { label: 'Đơn vị lọc', value: departmentFilter === 'all' ? 'Toàn công ty' : departmentFilter },
    { label: 'Tổng ý tưởng', value: `${totalIdeas} hồ sơ` },
    { label: 'Duyệt triển khai (lũy kế)', value: `${approvedIdeas} hồ sơ` },
    { label: 'Tỷ lệ thành công', value: `${implementationSuccessRate}%` },
    { label: 'Tỷ lệ phê duyệt', value: `${approvalRate}%` },
    { label: 'Tổng giá trị làm lợi', value: `${totalBenefitValue.toLocaleString('vi-VN')} đ`, highlight: '#047857' },
    { label: 'Tổng tiền thưởng', value: `${totalRewardAmount.toLocaleString('vi-VN')} đ`, highlight: '#1D4ED8' },
  ];

  return (
    <>
      <Button
        variant="contained"
        size="small"
        startIcon={<PdfIcon fontSize="small" />}
        onClick={() => setOpen(true)}
        sx={{ px: 2, minHeight: { xs: 40, md: 36 } }}
      >
        Xuất Báo cáo PDF
      </Button>

      <Dialog
        open={open}
        onClose={generating ? undefined : () => setOpen(false)}
        maxWidth="sm"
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
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A' }}>
              Xuất Báo cáo Thống kê PDF
            </Typography>
            <Typography variant="caption" sx={{ color: '#64748B' }}>
              Định dạng trang A4 chuẩn in ấn dành cho họp giao ban Kaizen
            </Typography>
          </Box>
          <IconButton
            onClick={() => setOpen(false)}
            disabled={generating}
            size="small"
            aria-label="Đóng hộp thoại"
            sx={{ color: '#64748B' }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ px: 3, pt: '20px !important', pb: 2.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="report-type-select-label">Loại báo cáo</InputLabel>
              <Select
                labelId="report-type-select-label"
                value={reportType}
                onChange={e => setReportType(e.target.value)}
                label="Loại báo cáo"
              >
                <MenuItem value="summary">Báo cáo tóm tắt điều hành</MenuItem>
                <MenuItem value="detailed">Báo cáo kèm danh sách chi tiết</MenuItem>
              </Select>
            </FormControl>

            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                border: '1px solid #E2E8F0',
                bgcolor: '#F8FAFC',
              }}
            >
              <Typography
                variant="caption"
                sx={{ fontWeight: 600, color: '#475569', display: 'block', mb: 1.25 }}
              >
                Dữ liệu đưa vào báo cáo
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 1.25,
                }}
              >
                {summaryItems.map(item => (
                  <Box
                    key={item.label}
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: '8px',
                      bgcolor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
                      {item.label}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 600,
                        color: item.highlight || '#0F172A',
                        fontVariantNumeric: 'tabular-nums',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.value}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>

            {generating && (
              <Alert
                severity="info"
                icon={<CircularProgress size={18} />}
                sx={{ borderRadius: '8px' }}
              >
                Đang kết xuất báo cáo PDF A4...
              </Alert>
            )}
          </Box>
        </DialogContent>

        <DialogActions
          sx={{
            px: 3,
            py: 1.75,
            borderTop: '1px solid #E2E8F0',
            bgcolor: '#F8FAFC',
          }}
        >
          <Button
            onClick={() => setOpen(false)}
            disabled={generating}
            variant="outlined"
            sx={{ color: '#475569', borderColor: '#CBD5E1' }}
          >
            Hủy
          </Button>
          <Button
            onClick={generatePDF}
            variant="contained"
            startIcon={<FileDownloadIcon fontSize="small" />}
            disabled={generating}
          >
            {generating ? 'Đang tạo...' : 'Tạo PDF'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default ReportGenerator;
