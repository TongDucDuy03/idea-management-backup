import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  TextField,
  Button,
  Typography,
  Alert,
  InputAdornment,
  IconButton,
  CircularProgress,
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  LockOutlined,
  PersonOutline,
  ArrowBack as ArrowBackIcon,
} from '@mui/icons-material';
import api, { setSession } from '../api/config';

const Login: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await api.post('/auth/login', {
        username,
        password,
      });
      setSession(response.data);
      navigate(response.data.user.role === 'admin' ? '/admin' : '/admin-view');
    } catch (error: any) {
      setError(error.response?.data?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setLoading(false);
    }
  };

  const workflowSteps = [
    {
      step: '01',
      title: 'Tiếp nhận & cấp mã tự động',
      desc: 'Ghi nhận đề xuất từ hơn 20 phòng ban, phân xưởng sản xuất theo thời gian thực.',
    },
    {
      step: '02',
      title: 'Thẩm định & phân công triển khai',
      desc: 'Theo dõi tiến độ thực hiện, đơn vị chủ trì và hạn hoàn thành minh bạch.',
    },
    {
      step: '03',
      title: 'Báo cáo A3 & xét duyệt khen thưởng',
      desc: 'Chuẩn hóa hồ sơ cải tiến khổ A3, tổng hợp giá trị làm lợi và chi thưởng.',
    },
  ];

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', backgroundColor: '#FFFFFF' }}>
      {/* Left Panel – Industrial Enterprise Brand */}
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          flex: '1 1 52%',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0B1120',
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          color: '#F8FAFC',
          p: { md: 5, lg: 7 },
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box
            component="img"
            src="/vico-logo.png"
            alt="VICO"
            sx={{
              height: 30,
              width: 'auto',
              maxWidth: 72,
              objectFit: 'contain',
              backgroundColor: '#FFFFFF',
              borderRadius: '6px',
              px: 1,
              py: 0.375,
            }}
          />
          <Typography sx={{ fontWeight: 600, fontSize: '0.9375rem', color: '#F8FAFC' }}>
            Hệ thống Kaizen VICO
          </Typography>
        </Box>

        <Box sx={{ maxWidth: 460, my: 'auto', py: 4 }}>
          <Typography
            variant="h2"
            sx={{
              fontWeight: 600,
              fontSize: { md: '1.875rem', lg: '2.125rem' },
              lineHeight: 1.25,
              letterSpacing: '-0.02em',
              color: '#F8FAFC',
              mb: 1.5,
            }}
          >
            Trung tâm điều phối và thẩm định ý tưởng cải tiến
          </Typography>
          <Typography sx={{ color: '#94A3B8', fontSize: '0.9375rem', lineHeight: 1.6, mb: 4 }}>
            Nền tảng quản trị tập trung dành cho Hội đồng Kaizen, Phòng Cải tiến và lãnh đạo các đơn vị trực thuộc VICO.
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {workflowSteps.map((item) => (
              <Box
                key={item.step}
                sx={{
                  display: 'flex',
                  gap: 1.75,
                  p: 1.75,
                  borderRadius: '10px',
                  backgroundColor: '#131C31',
                  border: '1px solid rgba(255, 255, 255, 0.07)',
                }}
              >
                <Typography
                  sx={{
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#60A5FA',
                    backgroundColor: 'rgba(37, 99, 235, 0.16)',
                    border: '1px solid rgba(96, 165, 250, 0.25)',
                    borderRadius: '6px',
                    px: 1,
                    py: 0.375,
                    height: 'fit-content',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {item.step}
                </Typography>
                <Box>
                  <Typography sx={{ fontWeight: 600, fontSize: '0.875rem', color: '#F8FAFC', mb: 0.25 }}>
                    {item.title}
                  </Typography>
                  <Typography sx={{ fontSize: '0.8125rem', color: '#94A3B8', lineHeight: 1.5 }}>
                    {item.desc}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Typography variant="caption" sx={{ color: '#64748B' }}>
          © {new Date().getFullYear()} VICO – Quản trị nội bộ
        </Typography>
      </Box>

      {/* Right Panel – Auth Form */}
      <Box
        sx={{
          flex: { xs: 1, md: '0 0 460px', lg: '0 0 500px' },
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          px: { xs: 3, sm: 6 },
          py: 4,
          backgroundColor: '#FFFFFF',
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 370 }}>
          {/* Mobile Brand */}
          <Box
            sx={{
              display: { xs: 'flex', md: 'none' },
              alignItems: 'center',
              gap: 1.25,
              mb: 3.5,
            }}
          >
            <Box
              component="img"
              src="/vico-logo.png"
              alt="VICO"
              sx={{ height: 28, width: 'auto', maxWidth: 68, objectFit: 'contain' }}
            />
            <Typography sx={{ fontWeight: 600, fontSize: '1rem', color: '#0F172A' }}>
              Quản trị Kaizen VICO
            </Typography>
          </Box>

          <Box sx={{ mb: 3.5 }}>
            <Typography
              component="h1"
              sx={{
                fontWeight: 600,
                fontSize: '1.5rem',
                letterSpacing: '-0.015em',
                color: '#0F172A',
                mb: 0.75,
              }}
            >
              Đăng nhập hệ thống
            </Typography>
            <Typography variant="body2" sx={{ color: '#475569' }}>
              Nhập tài khoản quản trị hoặc tài khoản xem báo cáo để tiếp tục.
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2.5 }} onClose={() => setError('')}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Tên đăng nhập"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
              autoComplete="username"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <PersonOutline sx={{ fontSize: 19, color: '#64748B' }} />
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 2.25 }}
            />

            <TextField
              fullWidth
              label="Mật khẩu"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <LockOutlined sx={{ fontSize: 19, color: '#64748B' }} />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={showPassword ? 'Ẩn ký tự' : 'Hiện ký tự'}
                      onClick={() => setShowPassword(!showPassword)}
                      edge="end"
                      size="small"
                      sx={{ color: '#64748B' }}
                    >
                      {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 3 }}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={loading || !username || !password}
              sx={{
                height: 44,
                fontSize: '0.9375rem',
                fontWeight: 600,
                borderRadius: '8px',
                backgroundColor: '#1D4ED8',
                '&:hover': { backgroundColor: '#1E40AF' },
              }}
            >
              {loading ? <CircularProgress size={20} sx={{ color: '#FFFFFF' }} /> : 'Đăng nhập'}
            </Button>
          </Box>

          <Button
            onClick={() => navigate('/')}
            startIcon={<ArrowBackIcon sx={{ fontSize: 16 }} />}
            sx={{
              mt: 2.5,
              px: 1,
              color: '#475569',
              fontSize: '0.84375rem',
              fontWeight: 500,
              '&:hover': { color: '#0F172A', backgroundColor: '#F1F5F9' },
            }}
          >
            Quay lại cổng gửi ý tưởng
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default Login;
