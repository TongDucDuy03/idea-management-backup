import React, { Component, ReactNode, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Box, Button, CircularProgress, Paper, Typography } from '@mui/material';
import MainPageWithTabs from './components/MainPageWithTabs';
import Login from './components/Login';
import PrivateRoute from './components/PrivateRoute';
import PublicLayout from './layouts/PublicLayout';
import MainLayout from './layouts/MainLayout';

/**
 * Hai trang quản trị kéo theo phần lớn dung lượng bundle (biểu đồ, DataGrid,
 * xuất Excel/PDF). Tải động để người dùng trang gửi ý tưởng công khai không
 * phải tải số code đó.
 */
const CHUNK_RETRY_PREFIX = 'idea-mgmt-chunk-retry:';

function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'ChunkLoadError' ||
    /Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
      error.message
    )
  );
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  chunkKey: string
) {
  return lazy(async () => {
    const storageKey = `${CHUNK_RETRY_PREFIX}${chunkKey}`;
    try {
      const loaded = await importer();
      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {
        // Ignore sessionStorage restrictions
      }
      return loaded;
    } catch (error) {
      try {
        const alreadyRetried = window.sessionStorage.getItem(storageKey) === '1';
        if (!alreadyRetried && isChunkLoadError(error)) {
          window.sessionStorage.setItem(storageKey, '1');
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      } catch {
        // Ignore sessionStorage restrictions
      }
      throw error;
    }
  });
}

const AdminDashboard = lazyWithRetry(() => import('./components/AdminDashboard'), 'admin-dashboard');
const StatisticsDashboard = lazyWithRetry(() => import('./components/StatisticsDashboard'), 'statistics-dashboard');
const KaizenRacePage = lazyWithRetry(() => import('./components/KaizenRacePage'), 'kaizen-race');

const PageLoader = () => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
    <CircularProgress />
  </Box>
);

interface ChunkErrorBoundaryState {
  hasError: boolean;
}

class ChunkErrorBoundary extends Component<{ children: ReactNode }, ChunkErrorBoundaryState> {
  state: ChunkErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ChunkErrorBoundaryState {
    return { hasError: true };
  }

  handleReload = () => {
    try {
      for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith(CHUNK_RETRY_PREFIX)) {
          window.sessionStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', p: 3 }}>
          <Paper variant="outlined" sx={{ maxWidth: 460, p: 3, textAlign: 'center' }}>
            <Typography variant="h6" fontWeight={700} gutterBottom>
              Không thể tải dữ liệu trang
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              Phiên bản ứng dụng vừa được cập nhật hoặc kết nối tải tài nguyên bị gián đoạn. Vui lòng tải lại trang để tiếp tục.
            </Typography>
            <Button variant="contained" onClick={this.handleReload}>
              Tải lại trang
            </Button>
          </Paper>
        </Box>
      );
    }

    return this.props.children;
  }
}

function App() {
  return (
    <Router>
      <ChunkErrorBoundary>
        <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public pages with glass navbar */}
          <Route
            path="/"
            element={
              <PublicLayout>
                <MainPageWithTabs />
              </PublicLayout>
            }
          />
          <Route
            path="/race-view"
            element={
              <PublicLayout>
                <KaizenRacePage />
              </PublicLayout>
            }
          />
          <Route
            path="/login"
            element={<Login />}
          />

          {/* Admin pages with sidebar layout */}
          <Route
            path="/admin"
            element={
              <PrivateRoute>
                <MainLayout>
                  <AdminDashboard />
                </MainLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/admin-view"
            element={
              <MainLayout isViewOnly={true}>
                <AdminDashboard isViewOnly={true} />
              </MainLayout>
            }
          />
          <Route
            path="/statistics"
            element={
              <PrivateRoute>
                <MainLayout>
                  <StatisticsDashboard />
                </MainLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/statistics-view"
            element={
              <MainLayout isViewOnly={true}>
                <StatisticsDashboard isViewOnly={true} />
              </MainLayout>
            }
          />
        </Routes>
        </Suspense>
      </ChunkErrorBoundary>
    </Router>
  );
}

export default App;
