import React from 'react';
import { Box } from '@mui/material';
import Sidebar from './Sidebar';

interface MainLayoutProps {
  children: React.ReactNode;
  isViewOnly?: boolean;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children, isViewOnly = false }) => {
  return (
    <Box
      sx={{
        position: 'relative',
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: 'background.default',
      }}
    >
      <Sidebar isViewOnly={isViewOnly} />
      <Box
        component="main"
        sx={{
          position: 'relative',
          flexGrow: 1,
          minWidth: 0,
          minHeight: '100vh',
          overflow: 'auto',
        }}
      >
        <Box
          className="animate-fadeIn"
          sx={{
            px: { xs: 1.5, sm: 2, md: 2.5, xl: 3 },
            py: { xs: 1.25, md: 2 },
            width: '100%',
            maxWidth: 1600,
            mx: 'auto',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
};

export default MainLayout;
