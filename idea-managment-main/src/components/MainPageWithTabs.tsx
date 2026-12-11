import React, { useState, useRef, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Divider,
} from '@mui/material';
import {
  EditNoteOutlined as EditNoteIcon,
  ManageSearchOutlined as SearchCodeIcon,
} from '@mui/icons-material';
import IdeaForm from './IdeaForm';
import LandingHero from './LandingHero';
import api from '../api/config';
import { IdeaStatus, IdeaStatusLabels } from '../types';

interface LookupResult {
  ideaCode: string;
  status: IdeaStatus | string;
  implementationStatus?: string;
  submissionDate?: string;
  expectedCompletionDate?: string;
}

const MainPageWithTabs: React.FC = () => {
  const formRef = useRef<HTMLDivElement>(null);
  const [stats, setStats] = useState({ total: 0, approved: 0, rewarded: 0 });
  const [mode, setMode] = useState<'submit' | 'lookup'>('submit');

  // Lookup state (chỉ mount khi người dùng chuyển sang tab Tra cứu để không sinh thêm input/combobox ở mặc định)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupData, setLookupData] = useState<LookupResult | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await api.get('/ideas/stats');
        const { total = 0, approved = 0, rewarded = 0 } = response.data || {};
        setStats({ total, approved, rewarded });
      } catch {
        // Giữ 0 nếu mạng chập chờn
      }
    };
    fetchStats();
  }, []);

  const scrollToForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = lookupCode.trim();
    if (!trimmed) {
      setLookupError('Vui lòng nhập mã ý tưởng cần tra cứu.');
      return;
    }
    setLookupLoading(true);
    setLookupError('');
    setLookupData(null);
    try {
      const res = await api.get(`/ideas/code/${encodeURIComponent(trimmed)}`);
      setLookupData(res.data);
    } catch (err: any) {
      setLookupError(err.response?.data?.message || 'Không tìm thấy ý tưởng với mã này.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, backgroundColor: '#F4F6F9' }}>
      <LandingHero
        onScrollToForm={scrollToForm}
        totalIdeas={stats.total}
        approvedIdeas={stats.approved}
        rewardedIdeas={stats.rewarded}
      />

      <Box ref={formRef} sx={{ scrollMarginTop: '72px' }}>
        <Container maxWidth="lg" sx={{ py: { xs: 2, sm: 3.5 }, px: { xs: 1.5, sm: 3 } }}>
          {/* Mode Switcher */}
          <Box
            sx={{
              display: 'inline-flex',
              backgroundColor: '#E2E8F0',
              p: '3px',
              borderRadius: '8px',
              mb: 2,
              gap: '2px',
            }}
          >
            <Box
              component="button"
              type="button"
              onClick={() => setMode('submit')}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                px: 1.75,
                py: 0.75,
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.84375rem',
                fontWeight: mode === 'submit' ? 600 : 500,
                backgroundColor: mode === 'submit' ? '#FFFFFF' : 'transparent',
                color: mode === 'submit' ? '#0F172A' : '#475569',
                boxShadow: mode === 'submit' ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
              }}
            >
              <EditNoteIcon sx={{ fontSize: 18, color: mode === 'submit' ? '#1D4ED8' : '#64748B' }} />
              Gửi đề xuất mới
            </Box>
            <Box
              component="button"
              type="button"
              onClick={() => setMode('lookup')}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                px: 1.75,
                py: 0.75,
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.84375rem',
                fontWeight: mode === 'lookup' ? 600 : 500,
                backgroundColor: mode === 'lookup' ? '#FFFFFF' : 'transparent',
                color: mode === 'lookup' ? '#0F172A' : '#475569',
                boxShadow: mode === 'lookup' ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
              }}
            >
              <SearchCodeIcon sx={{ fontSize: 18, color: mode === 'lookup' ? '#1D4ED8' : '#64748B' }} />
              Tra cứu mã ý tưởng
            </Box>
          </Box>

          <Card
            elevation={0}
            sx={{
              borderRadius: '12px',
              border: '1px solid #E2E8F0',
              backgroundColor: '#FFFFFF',
              boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
              overflow: 'visible',
            }}
          >
            <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
              {mode === 'submit' ? (
                <Box sx={{ px: { xs: 0.5, md: 2 }, py: { xs: 2, sm: 3 } }}>
                  <IdeaForm />
                </Box>
              ) : (
                <Box sx={{ p: { xs: 2.5, sm: 4 }, maxWidth: 580, mx: 'auto' }}>
                  <Typography sx={{ fontSize: '1.125rem', fontWeight: 600, color: '#0F172A', mb: 0.5 }}>
                    Tra cứu tiến độ ý tưởng
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#475569', mb: 2.5 }}>
                    Nhập mã số đã được cấp sau khi gửi đề xuất để xem trạng thái thẩm định và triển khai.
                  </Typography>

                  <Box component="form" onSubmit={handleLookup} sx={{ display: 'flex', gap: 1, mb: 2 }}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Nhập mã ý tưởng"
                      placeholder="Ví dụ: 20260825-299E03E87886"
                      value={lookupCode}
                      onChange={(e) => setLookupCode(e.target.value)}
                    />
                    <Button
                      type="submit"
                      variant="contained"
                      disabled={lookupLoading}
                      sx={{ minWidth: 110, whiteSpace: 'nowrap', backgroundColor: '#1D4ED8' }}
                    >
                      {lookupLoading ? <CircularProgress size={18} color="inherit" /> : 'Tra cứu'}
                    </Button>
                  </Box>

                  {lookupError && (
                    <Alert severity="error" sx={{ mt: 1.5 }}>
                      {lookupError}
                    </Alert>
                  )}

                  {lookupData && (
                    <Box
                      sx={{
                        mt: 2.5,
                        p: 2.5,
                        borderRadius: '10px',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                        <Typography
                          sx={{
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                            fontWeight: 600,
                            fontSize: '0.9375rem',
                            color: '#1D4ED8',
                          }}
                        >
                          {lookupData.ideaCode}
                        </Typography>
                        <Box
                          component="span"
                          sx={{
                            px: 1.25,
                            py: 0.375,
                            borderRadius: '999px',
                            backgroundColor: '#EFF6FF',
                            border: '1px solid #BFDBFE',
                            color: '#1E40AF',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                          }}
                        >
                          {IdeaStatusLabels[lookupData.status as IdeaStatus] || lookupData.status}
                        </Box>
                      </Box>
                      <Divider sx={{ my: 1.5 }} />
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                        <Box>
                          <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
                            Tiến độ triển khai
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 500, color: '#0F172A' }}>
                            {lookupData.implementationStatus || 'Đang chờ phân công'}
                          </Typography>
                        </Box>
                        <Box>
                          <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
                            Ngày tiếp nhận
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 500, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                            {lookupData.submissionDate ? new Date(lookupData.submissionDate).toLocaleDateString('vi-VN') : '—'}
                          </Typography>
                        </Box>
                        {lookupData.expectedCompletionDate && (
                          <Box>
                            <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
                              Hạn dự kiến hoàn thành
                            </Typography>
                            <Typography variant="body2" sx={{ fontWeight: 500, color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                              {new Date(lookupData.expectedCompletionDate).toLocaleDateString('vi-VN')}
                            </Typography>
                          </Box>
                        )}
                      </Box>
                    </Box>
                  )}
                </Box>
              )}
            </CardContent>
          </Card>
        </Container>
      </Box>
    </Box>
  );
};

export default MainPageWithTabs;
