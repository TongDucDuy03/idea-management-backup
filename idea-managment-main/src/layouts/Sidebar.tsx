import api, { logout } from '../api/config';
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  IconButton,
  Divider,
  Avatar,
  Tooltip,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Dashboard as DashboardIcon,
  Assessment as AssessmentIcon,
  Logout as LogoutIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  Menu as MenuIcon,
  Home as HomeIcon,
  EmojiEvents as EmojiEventsIcon,
} from '@mui/icons-material';

const SIDEBAR_WIDTH = 220;
const SIDEBAR_COLLAPSED_WIDTH = 68;

interface SidebarProps {
  isViewOnly?: boolean;
}

const Sidebar: React.FC<SidebarProps> = ({ isViewOnly = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hasSession, setHasSession] = useState(!isViewOnly);

  useEffect(() => {
    if (!isViewOnly) {
      setHasSession(true);
      return;
    }
    let active = true;
    api
      .get('/auth/session')
      .then((res) => {
        if (active) setHasSession(Boolean(res.data?.user));
      })
      .catch(() => {
        if (active) setHasSession(false);
      });
    return () => {
      active = false;
    };
  }, [isViewOnly]);

  const menuItems = [
    {
      label: 'Tổng quan',
      icon: <DashboardIcon />,
      path: isViewOnly ? '/admin-view' : '/admin',
    },
    {
      label: 'Thống kê',
      icon: <AssessmentIcon />,
      path: isViewOnly ? '/statistics-view' : '/statistics',
    },
    {
      label: 'Đường đua Kaizen',
      icon: <EmojiEventsIcon />,
      path: '/race-view',
    },
  ];

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = async () => {
    try {
      await logout();
      if (isMobile) setMobileOpen(false);
      navigate('/login');
    } catch {
      window.alert('Đăng xuất chưa thành công. Vui lòng thử lại.');
    }
  };

  const sidebarContent = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: '#0B1120',
        color: '#F8FAFC',
        overflow: 'hidden',
        borderRight: '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      {/* Logo Area */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
          px: collapsed && !isMobile ? 1 : 1.5,
          py: 1.5,
          minHeight: 56,
          gap: 1,
        }}
      >
        {(!collapsed || isMobile) && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
            <Box
              component="img"
              src="/vico-logo.png"
              alt="VICO"
              sx={{
                height: 24,
                width: 'auto',
                maxWidth: 54,
                objectFit: 'contain',
                backgroundColor: '#FFFFFF',
                borderRadius: '6px',
                px: 0.625,
                py: 0.25,
                flexShrink: 0,
              }}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  letterSpacing: '-0.01em',
                  lineHeight: 1.25,
                  color: '#F8FAFC',
                  whiteSpace: 'nowrap',
                }}
              >
                Quản lý Kaizen
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: '#94A3B8',
                  fontSize: '0.6875rem',
                  lineHeight: 1.25,
                  display: 'block',
                  whiteSpace: 'nowrap',
                }}
              >
                Ý tưởng cải tiến
              </Typography>
            </Box>
          </Box>
        )}
        {!isMobile && (
          <IconButton
            size="small"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            sx={{
              width: 24,
              height: 24,
              p: 0.25,
              color: '#94A3B8',
              borderRadius: '6px',
              flexShrink: 0,
              transition: 'background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
              '&:hover': { color: '#F8FAFC', backgroundColor: 'rgba(255, 255, 255, 0.08)' },
            }}
          >
            {collapsed ? <ChevronRightIcon sx={{ fontSize: 17 }} /> : <ChevronLeftIcon sx={{ fontSize: 17 }} />}
          </IconButton>
        )}
      </Box>

      <Divider sx={{ borderColor: 'rgba(255, 255, 255, 0.08)', mx: 1.5 }} />

      {/* Navigation */}
      <List sx={{ flex: 1, px: 1.25, py: 1.75 }}>
        {/* Home link */}
        <ListItem disablePadding sx={{ mb: 0.5 }}>
          <Tooltip
            title={collapsed && !isMobile ? 'Trang chủ' : ''}
            disableHoverListener={!(collapsed && !isMobile)}
            disableFocusListener={!(collapsed && !isMobile)}
            disableTouchListener={!(collapsed && !isMobile)}
            placement="right"
            arrow
          >
            <ListItemButton
              aria-current={isActive('/') ? 'page' : undefined}
              onClick={() => {
                navigate('/');
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                borderRadius: '8px',
                minHeight: 36,
                justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                px: collapsed && !isMobile ? 1 : 1.25,
                py: 0.5,
                color: '#94A3B8',
                transition: 'background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
                '&:hover': {
                  backgroundColor: 'rgba(255, 255, 255, 0.06)',
                  color: '#F8FAFC',
                },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: collapsed && !isMobile ? 0 : 30,
                  color: 'inherit',
                  justifyContent: 'center',
                }}
              >
                <HomeIcon sx={{ fontSize: 18 }} />
              </ListItemIcon>
              {(!collapsed || isMobile) && (
                <ListItemText
                  primary="Trang chủ"
                  primaryTypographyProps={{
                    fontSize: '0.875rem',
                    fontWeight: 500,
                  }}
                />
              )}
            </ListItemButton>
          </Tooltip>
        </ListItem>

        {(!collapsed || isMobile) && (
          <Typography
            variant="caption"
            sx={{
              px: 1.25,
              mt: 2,
              mb: 0.75,
              display: 'block',
              color: '#94A3B8',
              fontSize: '0.75rem',
              fontWeight: 500,
            }}
          >
            Quản lý
          </Typography>
        )}

        {menuItems.map((item) => {
          const active = isActive(item.path);
          return (
            <ListItem key={item.path} disablePadding sx={{ mb: 0.5 }}>
              <Tooltip
                title={collapsed && !isMobile ? item.label : ''}
                disableHoverListener={!(collapsed && !isMobile)}
                disableFocusListener={!(collapsed && !isMobile)}
                disableTouchListener={!(collapsed && !isMobile)}
                placement="right"
                arrow
              >
                <ListItemButton
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    navigate(item.path);
                    if (isMobile) setMobileOpen(false);
                  }}
                  sx={{
                    position: 'relative',
                    borderRadius: '8px',
                    minHeight: 38,
                    justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                    px: collapsed && !isMobile ? 1 : 1.25,
                    py: 0.625,
                    backgroundColor: active ? 'rgba(37, 99, 235, 0.22)' : 'transparent',
                    color: active ? '#FFFFFF' : '#94A3B8',
                    transition: 'background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
                    '&:hover': {
                      backgroundColor: active ? 'rgba(37, 99, 235, 0.28)' : 'rgba(255, 255, 255, 0.06)',
                      color: '#FFFFFF',
                    },
                    ...(active && {
                      '&::before': {
                        content: '""',
                        position: 'absolute',
                        left: 0,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: 3,
                        height: 20,
                        borderRadius: '0 3px 3px 0',
                        backgroundColor: '#60A5FA',
                      },
                    }),
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: collapsed && !isMobile ? 0 : 30,
                      color: active ? '#60A5FA' : 'inherit',
                      justifyContent: 'center',
                      '& .MuiSvgIcon-root': { fontSize: 19 },
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  {(!collapsed || isMobile) && (
                    <ListItemText
                      primary={item.label}
                      primaryTypographyProps={{
                        fontSize: '0.875rem',
                        fontWeight: active ? 600 : 500,
                      }}
                    />
                  )}
                </ListItemButton>
              </Tooltip>
            </ListItem>
          );
        })}
      </List>

      {/* Footer / Logout */}
      <Box sx={{ px: 1.25, pb: 1.75 }}>
        <Divider sx={{ borderColor: 'rgba(255, 255, 255, 0.08)', mb: 1.25 }} />
        {(!isViewOnly || hasSession) && (
          <Tooltip
            title={collapsed && !isMobile ? 'Đăng xuất' : ''}
            disableHoverListener={!(collapsed && !isMobile)}
            disableFocusListener={!(collapsed && !isMobile)}
            disableTouchListener={!(collapsed && !isMobile)}
            placement="right"
            arrow
          >
            <ListItemButton
              onClick={handleLogout}
              sx={{
                borderRadius: '8px',
                minHeight: 36,
                justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                px: collapsed && !isMobile ? 1 : 1.25,
                py: 0.5,
                color: '#94A3B8',
                transition: 'background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
                '&:hover': {
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  color: '#F87171',
                },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: collapsed && !isMobile ? 0 : 30,
                  color: 'inherit',
                  justifyContent: 'center',
                }}
              >
                <LogoutIcon sx={{ fontSize: 18 }} />
              </ListItemIcon>
              {(!collapsed || isMobile) && (
                <ListItemText
                  primary="Đăng xuất"
                  primaryTypographyProps={{
                    fontSize: '0.875rem',
                    fontWeight: 500,
                  }}
                />
              )}
            </ListItemButton>
          </Tooltip>
        )}

        {/* User role badge */}
        {(!collapsed || isMobile) && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 1.25,
              py: 0.875,
              mt: 1,
              borderRadius: '8px',
              backgroundColor: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <Avatar
              sx={{
                width: 28,
                height: 28,
                backgroundColor: '#1E293B',
                color: '#F8FAFC',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >
              {isViewOnly ? 'V' : 'A'}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="body2"
                sx={{ color: '#F8FAFC', fontWeight: 500, fontSize: '0.8125rem', lineHeight: 1.2 }}
              >
                {isViewOnly ? 'Chỉ xem' : 'Admin'}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: '#94A3B8', fontSize: '0.75rem', lineHeight: 1.25, display: 'block' }}
              >
                {isViewOnly ? 'Chế độ xem' : 'Quản trị viên'}
              </Typography>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );

  // Mobile: compact hamburger menu button scrolling naturally with page header
  const mobileMenuButton = isMobile ? (
    <IconButton
      onClick={() => setMobileOpen(true)}
      aria-label="Mở menu điều hướng"
      sx={{
        width: 40,
        height: 40,
        position: 'absolute',
        top: 8,
        left: 12,
        zIndex: 1200,
        backgroundColor: '#0B1120',
        color: '#F8FAFC',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '8px',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.16)',
        '&:hover': {
          backgroundColor: '#1E293B',
        },
      }}
    >
      <MenuIcon sx={{ fontSize: 20 }} />
    </IconButton>
  ) : null;

  const sidebarWidth = collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH;

  return (
    <>
      {mobileMenuButton}

      {/* Desktop Sidebar */}
      {!isMobile && (
        <Box
          component="nav"
          aria-label="Menu điều hướng chính"
          sx={{
            width: sidebarWidth,
            flexShrink: 0,
            transition: 'width 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <Drawer
            variant="permanent"
            sx={{
              width: sidebarWidth,
              '& .MuiDrawer-paper': {
                width: sidebarWidth,
                boxSizing: 'border-box',
                transition: 'width 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                overflow: 'hidden',
                borderRight: 'none',
              },
            }}
          >
            {sidebarContent}
          </Drawer>
        </Box>
      )}

      {/* Mobile Drawer */}
      {isMobile && (
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          sx={{
            '& .MuiDrawer-paper': {
              width: SIDEBAR_WIDTH,
              boxSizing: 'border-box',
            },
          }}
        >
          {sidebarContent}
        </Drawer>
      )}
    </>
  );
};

export { SIDEBAR_WIDTH, SIDEBAR_COLLAPSED_WIDTH };
export default Sidebar;
