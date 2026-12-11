import React from 'react';
import { Box, Typography, Button, Container, Grid } from '@mui/material';
import { ArrowDownward as ArrowDownwardIcon } from '@mui/icons-material';

interface LandingHeroProps {
  onScrollToForm: () => void;
  totalIdeas?: number;
  approvedIdeas?: number;
  rewardedIdeas?: number;
}

const LandingHero: React.FC<LandingHeroProps> = ({
  onScrollToForm,
  totalIdeas = 0,
  approvedIdeas = 0,
  rewardedIdeas = 0,
}) => {
  const metrics = [
    { label: 'Đã tiếp nhận', value: totalIdeas, color: '#F8FAFC' },
    { label: 'Đang triển khai', value: approvedIdeas, color: '#38BDF8' },
    { label: 'Được khen thưởng', value: rewardedIdeas, color: '#34D399' },
  ];

  return (
    <Box
      sx={{
        backgroundColor: '#0B1120',
        backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
        color: '#F8FAFC',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        py: { xs: 2.5, sm: 3.5, md: 4.25 },
      }}
    >
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 } }}>
        <Grid container spacing={{ xs: 2, md: 4 }} alignItems="center">
          <Grid item xs={12} md={7}>
            <Box>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.75,
                  px: 1.25,
                  py: 0.375,
                  borderRadius: '6px',
                  backgroundColor: 'rgba(37, 99, 235, 0.16)',
                  border: '1px solid rgba(96, 165, 250, 0.28)',
                  mb: 1.25,
                }}
              >
                <Box
                  component="span"
                  sx={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    backgroundColor: '#3B82F6',
                  }}
                />
                <Typography
                  variant="caption"
                  sx={{
                    color: '#93C5FD',
                    fontWeight: 500,
                    fontSize: '0.75rem',
                    lineHeight: 1.2,
                  }}
                >
                  Chương trình Cải tiến Liên tục VICO
                </Typography>
              </Box>

              <Typography
                component="h1"
                sx={{
                  fontWeight: 600,
                  fontSize: { xs: '1.375rem', sm: '1.75rem', md: '2.05rem' },
                  lineHeight: 1.25,
                  letterSpacing: '-0.02em',
                  color: '#F8FAFC',
                  mb: 1,
                }}
              >
                Đóng góp sáng kiến, cải tiến công việc mỗi ngày
              </Typography>

              <Typography
                variant="body2"
                sx={{
                  color: '#CBD5E1',
                  fontSize: { xs: '0.84375rem', sm: '0.9375rem' },
                  lineHeight: 1.55,
                  maxWidth: 520,
                  mb: { xs: 0, sm: 2 },
                }}
              >
                Gửi đề xuất trực tiếp trên điện thoại trong 2 phút và nhận mã số theo dõi tiến độ xét duyệt, khen thưởng minh bạch.
              </Typography>

              <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: 1.5 }}>
                <Button
                  variant="contained"
                  size="small"
                  endIcon={<ArrowDownwardIcon sx={{ fontSize: 16 }} />}
                  onClick={onScrollToForm}
                  sx={{
                    height: 36,
                    px: 2,
                    borderRadius: '8px',
                    backgroundColor: '#1D4ED8',
                    fontWeight: 500,
                    fontSize: '0.84375rem',
                    '&:hover': { backgroundColor: '#1E40AF' },
                  }}
                >
                  Bắt đầu gửi đề xuất
                </Button>
              </Box>
            </Box>
          </Grid>

          <Grid item xs={12} md={5}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                backgroundColor: '#131C31',
                border: '1px solid rgba(255, 255, 255, 0.09)',
                borderRadius: '10px',
                overflow: 'hidden',
              }}
            >
              {metrics.map((m, idx) => (
                <Box
                  key={m.label}
                  sx={{
                    px: { xs: 1.25, sm: 2 },
                    py: { xs: 1.25, sm: 1.75 },
                    borderRight: idx < metrics.length - 1 ? '1px solid rgba(255, 255, 255, 0.08)' : 'none',
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: { xs: '1.1875rem', sm: '1.4375rem' },
                      fontWeight: 600,
                      color: m.color,
                      lineHeight: 1.2,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {m.value.toLocaleString('vi-VN')}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      display: 'block',
                      color: '#94A3B8',
                      fontSize: { xs: '0.6875rem', sm: '0.75rem' },
                      mt: 0.25,
                      lineHeight: 1.3,
                    }}
                  >
                    {m.label}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
};

export default LandingHero;
