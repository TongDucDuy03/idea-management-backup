import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Checkbox,
  FormControlLabel,
  Box,
  Typography,
  Chip,
  IconButton,
} from '@mui/material';
import { Close as CloseIcon, EmojiEventsOutlined } from '@mui/icons-material';
import { IdeaStatus, IdeaStatusLabels, RewardStatus, RewardStatusLabels } from '../types';

interface RewardStatusDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (selectedStatuses: RewardStatus[]) => void;
  currentStatuses?: RewardStatus[];
  targetStatus: string;
}

const RewardStatusDialog: React.FC<RewardStatusDialogProps> = ({
  open,
  onClose,
  onConfirm,
  currentStatuses = [],
  targetStatus
}) => {
  const [selectedStatuses, setSelectedStatuses] = useState<RewardStatus[]>(currentStatuses);

  useEffect(() => {
    setSelectedStatuses(currentStatuses);
  }, [currentStatuses, open]);

  const statusesAllowing20Percent = [
    'BAO_CAO_A3',
    'KHEN_THUONG',
    'DONE',
    'REJECTED'
  ];

  const show20Percent = statusesAllowing20Percent.includes(targetStatus);

  const handleToggle = (status: RewardStatus) => {
    setSelectedStatuses(prev => {
      if (status === RewardStatus.CHO_KHEN_THUONG_50K) {
        return prev.filter(s => s !== RewardStatus.DA_KHEN_THUONG_50K).includes(status)
          ? prev.filter(s => s !== status)
          : [...prev.filter(s => s !== RewardStatus.DA_KHEN_THUONG_50K), status];
      }
      if (status === RewardStatus.DA_KHEN_THUONG_50K) {
        return prev.filter(s => s !== RewardStatus.CHO_KHEN_THUONG_50K).includes(status)
          ? prev.filter(s => s !== status)
          : [...prev.filter(s => s !== RewardStatus.CHO_KHEN_THUONG_50K), status];
      }
      if (status === RewardStatus.CHO_KHEN_THUONG_20) {
        return prev.filter(s => s !== RewardStatus.DA_KHEN_THUONG_20).includes(status)
          ? prev.filter(s => s !== status)
          : [...prev.filter(s => s !== RewardStatus.DA_KHEN_THUONG_20), status];
      }
      if (status === RewardStatus.DA_KHEN_THUONG_20) {
        return prev.filter(s => s !== RewardStatus.CHO_KHEN_THUONG_20).includes(status)
          ? prev.filter(s => s !== status)
          : [...prev.filter(s => s !== RewardStatus.CHO_KHEN_THUONG_20), status];
      }
      return prev.includes(status)
        ? prev.filter(s => s !== status)
        : [...prev, status];
    });
  };

  const handleConfirm = () => {
    onConfirm(selectedStatuses);
    onClose();
  };

  const targetLabel = IdeaStatusLabels[targetStatus as IdeaStatus] || targetStatus;
  const is50kChecked = selectedStatuses.includes(RewardStatus.CHO_KHEN_THUONG_50K);
  const is20Checked = selectedStatuses.includes(RewardStatus.CHO_KHEN_THUONG_20);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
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
          px: 2.5,
          py: 2,
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <EmojiEventsOutlined sx={{ fontSize: 20, color: '#1D4ED8' }} />
          <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#0F172A' }}>
            Xét khen thưởng
          </Typography>
        </Box>
        <IconButton onClick={onClose} size="small" aria-label="Đóng hộp thoại" sx={{ color: '#64748B' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: 2.5, pt: '20px !important', pb: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <Typography variant="body2" sx={{ color: '#475569' }}>
            Trạng thái chuyển đến:
          </Typography>
          <Chip
            size="small"
            label={targetLabel}
            sx={{
              height: 24,
              fontWeight: 600,
              fontSize: '0.75rem',
              bgcolor: '#EFF6FF',
              color: '#1D4ED8',
              border: '1px solid #BFDBFE',
            }}
          />
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          <Box
            sx={{
              p: 1.5,
              borderRadius: '10px',
              border: is50kChecked ? '1.5px solid #1D4ED8' : '1px solid #E2E8F0',
              bgcolor: is50kChecked ? '#EFF6FF' : '#FFFFFF',
              transition: 'all 0.15s ease',
            }}
          >
            <FormControlLabel
              sx={{ m: 0, width: '100%' }}
              control={
                <Checkbox
                  size="small"
                  checked={is50kChecked}
                  onChange={() => handleToggle(RewardStatus.CHO_KHEN_THUONG_50K)}
                  sx={{ mr: 0.75 }}
                />
              }
              label={
                <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                  {RewardStatusLabels[RewardStatus.CHO_KHEN_THUONG_50K]}
                </Typography>
              }
            />
            <Typography variant="caption" sx={{ color: '#64748B', display: 'block', pl: 4 }}>
              Thưởng khuyến khích ý tưởng mới được ghi nhận hợp lệ
            </Typography>
          </Box>

          {show20Percent && (
            <Box
              sx={{
                p: 1.5,
                borderRadius: '10px',
                border: is20Checked ? '1.5px solid #1D4ED8' : '1px solid #E2E8F0',
                bgcolor: is20Checked ? '#EFF6FF' : '#FFFFFF',
                transition: 'all 0.15s ease',
              }}
            >
              <FormControlLabel
                sx={{ m: 0, width: '100%' }}
                control={
                  <Checkbox
                    size="small"
                    checked={is20Checked}
                    onChange={() => handleToggle(RewardStatus.CHO_KHEN_THUONG_20)}
                    sx={{ mr: 0.75 }}
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#0F172A' }}>
                    {RewardStatusLabels[RewardStatus.CHO_KHEN_THUONG_20]}
                  </Typography>
                }
              />
              <Typography variant="caption" sx={{ color: '#64748B', display: 'block', pl: 4 }}>
                Thưởng theo tỷ lệ giá trị làm lợi sau khi nghiệm thu A3
              </Typography>
            </Box>
          )}

          {selectedStatuses.length === 0 && (
            <Typography variant="caption" sx={{ color: '#64748B', mt: 0.5 }}>
              Có thể xác nhận chuyển trạng thái mà chưa gắn cờ khen thưởng.
            </Typography>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.75, borderTop: '1px solid #E2E8F0', bgcolor: '#F8FAFC' }}>
        <Button onClick={onClose} variant="outlined" sx={{ color: '#475569', borderColor: '#CBD5E1' }}>
          Hủy
        </Button>
        <Button onClick={handleConfirm} variant="contained" color="primary">
          Xác nhận
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default RewardStatusDialog;
