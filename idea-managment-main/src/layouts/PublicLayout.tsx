import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  AppBar,
  Toolbar,
  Typography,
  Button,
  IconButton,
  Container,
  useMediaQuery,
  useTheme,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  Divider,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Close as CloseIcon,
  AssessmentOutlined as AssessmentIcon,
  LockOutlined as AdminIcon,
  HomeOutlined as HomeIcon,
  EmojiEventsOutlined as TrophyIcon,
} from '@mui/icons-material';

interface PublicLayoutProps {
  children: React.ReactNode;
}

const PublicLayout: React.FC<PublicLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: 'Đường đua Kaizen', path: '/race-view', icon: <TrophyIcon sx={{ fontSize: 18 }} /> },
    { label: 'Thống kê', path: '/statistics-view', icon: <AssessmentIcon sx={{ fontSize: 18 }} /> },
    { label: 'Quản trị', path: '/login', icon: <AdminIcon sx={{ fontSize: 17 }} /> },
  ];

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#F4F6F9' }}>
      <AppBar
        className="public-layout-header"
        position="sticky"
        elevation={0}
        sx={{
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid #E2E8F0',
          color: '#0F172A',
        }}
      >
        <Container maxWidth="lg">
          <Toolbar
            disableGutters
            sx={{ minHeight: { xs: 56, md: 60 }, justifyContent: 'space-between' }}
          >
            {/* Brand */}
            <Box
              onClick={() => navigate('/')}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                cursor: 'pointer',
              }}
            >
              <Box
                component="img"
                src="/vico-logo.png"
                alt="VICO"
                sx={{
                  height: 28,
                  width: 'auto',
                  maxWidth: 68,
                  objectFit: 'contain',
                }}
              />
              <Divider orientation="vertical" flexItem sx={{ height: 20, alignSelf: 'center', borderColor: '#E2E8F0' }} />
              <Box>
                <Typography
                  sx={{
                    fontWeight: 600,
                    fontSize: { xs: '0.875rem', sm: '0.9375rem' },
                    color: '#0F172A',
                    letterSpacing: '-0.01em',
                    lineHeight: 1.2,
                  }}
                >
                  Cổng Sáng Kiến Kaizen
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    display: { xs: 'none', sm: 'block' },
                    color: '#64748B',
                    fontSize: '0.75rem',
                    lineHeight: 1.25,
                  }}
                >
                  Hệ thống tiếp nhận & cải tiến liên tục
                </Typography>
              </Box>
            </Box>

            {/* Desktop Nav */}
            {!isMobile ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Button
                  onClick={() => navigate('/race-view')}
                  variant="text"
                  size="small"
                  startIcon={
                    <TrophyIcon
                      sx={{
                        fontSize: 17,
                        color: location.pathname === '/race-view' ? '#B45309' : '#64748B',
                      }}
                    />
                  }
                  sx={{
                    height: 34,
                    px: 1.5,
                    borderRadius: '8px',
                    backgroundColor: location.pathname === '/race-view' ? '#FEF3C7' : 'transparent',
                    color: location.pathname === '/race-view' ? '#92400E' : '#334155',
                    fontWeight: location.pathname === '/race-view' ? 600 : 500,
                    fontSize: '0.84375rem',
                    '&:hover': {
                      backgroundColor: location.pathname === '/race-view' ? '#FDE68A' : '#F1F5F9',
                      color: '#0F172A',
                    },
                  }}
                >
                  Đường đua Kaizen
                </Button>
                <Button
                  onClick={() => navigate('/statistics-view')}
                  variant="text"
                  size="small"
                  startIcon={<AssessmentIcon sx={{ fontSize: 17, color: '#64748B' }} />}
                  sx={{
                    height: 34,
                    px: 1.5,
                    borderRadius: '8px',
                    color: '#334155',
                    fontWeight: 500,
                    fontSize: '0.84375rem',
                    '&:hover': { backgroundColor: '#F1F5F9', color: '#0F172A' },
                  }}
                >
                  Thống kê
                </Button>
                <Button
                  onClick={() => navigate('/login')}
                  variant="outlined"
                  size="small"
                  startIcon={<AdminIcon sx={{ fontSize: 16, color: '#64748B' }} />}
                  sx={{
                    height: 34,
                    px: 1.5,
                    borderRadius: '8px',
                    borderColor: '#CBD5E1',
                    color: '#0F172A',
                    fontWeight: 500,
                    fontSize: '0.84375rem',
                    backgroundColor: '#FFFFFF',
                    '&:hover': { backgroundColor: '#F8FAFC', borderColor: '#94A3B8' },
                  }}
                >
                  Đăng nhập Quản trị
                </Button>
              </Box>
            ) : (
              <IconButton
                aria-label="Mở menu điều hướng"
                onClick={() => setMobileMenuOpen(true)}
                size="small"
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  color: '#0F172A',
                }}
              >
                <MenuIcon sx={{ fontSize: 20 }} />
              </IconButton>
            )}
          </Toolbar>
        </Container>
      </AppBar>

      {/* Mobile Drawer */}
      <Drawer
        anchor="right"
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        PaperProps={{
          sx: {
            width: 260,
            borderLeft: '1px solid #E2E8F0',
          },
        }}
      >
        <Box sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography sx={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0F172A' }}>
              Điều hướng
            </Typography>
            <IconButton aria-label="Đóng menu" size="small" onClick={() => setMobileMenuOpen(false)}>
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Box>
          <Divider sx={{ mb: 1.5 }} />
          <List disablePadding>
            <ListItem disablePadding sx={{ mb: 0.5 }}>
              <ListItemButton
                onClick={() => {
                  navigate('/');
                  setMobileMenuOpen(false);
                }}
                sx={{
                  borderRadius: '8px',
                  backgroundColor: location.pathname === '/' ? '#EFF6FF' : 'transparent',
                }}
              >
                <ListItemIcon sx={{ color: location.pathname === '/' ? '#1D4ED8' : '#64748B', minWidth: 34 }}>
                  <HomeIcon sx={{ fontSize: 18 }} />
                </ListItemIcon>
                <ListItemText
                  primary="Gửi ý tưởng"
                  primaryTypographyProps={{
                    fontWeight: location.pathname === '/' ? 600 : 500,
                    fontSize: '0.875rem',
                    color: location.pathname === '/' ? '#1E40AF' : '#0F172A',
                  }}
                />
              </ListItemButton>
            </ListItem>
            {navItems.map((item) => (
              <ListItem key={item.path} disablePadding sx={{ mb: 0.5 }}>
                <ListItemButton
                  onClick={() => {
                    navigate(item.path);
                    setMobileMenuOpen(false);
                  }}
                  sx={{
                    borderRadius: '8px',
                    backgroundColor: location.pathname === item.path ? '#EFF6FF' : 'transparent',
                  }}
                >
                  <ListItemIcon sx={{ color: location.pathname === item.path ? '#1D4ED8' : '#64748B', minWidth: 34 }}>
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{
                      fontWeight: location.pathname === item.path ? 600 : 500,
                      fontSize: '0.875rem',
                      color: location.pathname === item.path ? '#1E40AF' : '#0F172A',
                    }}
                  />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Box>
      </Drawer>

      {/* Main Content */}
      <Box component="main" sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {children}
      </Box>

      {/* Footer */}
      <Box
        className="public-layout-footer"
        component="footer"
        sx={{
          py: 2.5,
          px: 2,
          textAlign: 'center',
          borderTop: '1px solid #E2E8F0',
          backgroundColor: '#FFFFFF',
        }}
      >
        <Typography variant="caption" sx={{ color: '#64748B' }}>
          © {new Date().getFullYear()} VICO – Hệ thống Quản lý Ý tưởng Cải tiến (Kaizen) · Phòng Cải tiến
        </Typography>
      </Box>
    </Box>
  );
};

export default PublicLayout;
