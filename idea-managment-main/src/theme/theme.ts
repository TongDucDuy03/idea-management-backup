import { createTheme, alpha } from '@mui/material/styles';

// ==========================================
// VICO Enterprise Design System
// ==========================================

const COLORS = {
  // Primary palette
  navy: {
    50: '#f0f4ff',
    100: '#dbe4ff',
    200: '#bac8ff',
    300: '#91a7ff',
    400: '#748ffc',
    500: '#5c7cfa',
    600: '#4c6ef5',
    700: '#4263eb',
    800: '#3b5bdb',
    900: '#364fc7',
    main: '#0F172A',
  },
  // Accent
  blue: {
    50: '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3B82F6',
    600: '#2563eb',
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
  },
  // Semantic
  emerald: {
    50: '#ecfdf5',
    100: '#d1fae5',
    400: '#34d399',
    500: '#10B981',
    600: '#059669',
    700: '#047857',
  },
  amber: {
    50: '#fffbeb',
    100: '#fef3c7',
    400: '#fbbf24',
    500: '#F59E0B',
    600: '#d97706',
  },
  red: {
    50: '#fef2f2',
    100: '#fee2e2',
    400: '#f87171',
    500: '#EF4444',
    600: '#dc2626',
  },
  // Neutrals
  slate: {
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    500: '#64748b',
    600: '#475569',
    700: '#334155',
    800: '#1e293b',
    900: '#0f172a',
  },
};

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#1D4ED8',
      light: '#2563EB',
      dark: '#1E40AF',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#0f172a',
      light: '#475569',
      dark: '#0f0f10',
      contrastText: '#ffffff',
    },
    success: {
      main: COLORS.emerald[600],
      light: COLORS.emerald[400],
      dark: COLORS.emerald[700],
    },
    warning: {
      main: COLORS.amber[600],
      light: COLORS.amber[400],
      dark: COLORS.amber[600],
    },
    error: {
      main: COLORS.red[600],
      light: COLORS.red[400],
      dark: COLORS.red[600],
    },
    background: {
      default: '#F4F6F9',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#0F172A',
      secondary: '#475569',
    },
    divider: '#E2E8F0',
  },

  typography: {
    fontFamily: '"Inter Variable", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    h1: {
      fontWeight: 600,
      fontSize: '2.5rem',
      lineHeight: 1.2,
      letterSpacing: '-0.02em',
    },
    h2: {
      fontWeight: 600,
      fontSize: '2rem',
      lineHeight: 1.25,
      letterSpacing: '-0.015em',
    },
    h3: {
      fontWeight: 600,
      fontSize: '1.5rem',
      lineHeight: 1.3,
      letterSpacing: '-0.01em',
    },
    h4: {
      fontWeight: 600,
      fontSize: '1.25rem',
      lineHeight: 1.35,
    },
    h5: {
      fontWeight: 500,
      fontSize: '1.1rem',
      lineHeight: 1.4,
    },
    h6: {
      fontWeight: 500,
      fontSize: '1rem',
      lineHeight: 1.45,
    },
    subtitle1: {
      fontWeight: 500,
      fontSize: '1rem',
      lineHeight: 1.5,
      color: '#475569',
    },
    subtitle2: {
      fontWeight: 500,
      fontSize: '0.875rem',
      lineHeight: 1.5,
      color: '#475569',
    },
    body1: {
      fontSize: '0.938rem',
      lineHeight: 1.6,
    },
    body2: {
      fontSize: '0.875rem',
      lineHeight: 1.55,
    },
    caption: {
      fontSize: '0.75rem',
      lineHeight: 1.5,
      color: '#64748B',
    },
    button: {
      fontWeight: 500,
      textTransform: 'none' as const,
      letterSpacing: 0,
    },
  },

  shape: {
    borderRadius: 12,
  },

  shadows: [
    'none',
    '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
    '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)',
    '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
    '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
    '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
    '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
    // Rest filled with a standard shadow
    ...Array(18).fill('0 25px 50px -12px rgba(0, 0, 0, 0.25)'),
  ] as any,

  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          scrollbarWidth: 'thin',
          scrollbarColor: `${COLORS.slate[300]} transparent`,
          '&::-webkit-scrollbar': {
            width: 8,
            height: 8,
          },
          '&::-webkit-scrollbar-track': {
            background: 'transparent',
          },
          '&::-webkit-scrollbar-thumb': {
            background: COLORS.slate[300],
            borderRadius: 4,
            '&:hover': {
              background: COLORS.slate[400],
            },
          },
          '::selection': {
            background: alpha(COLORS.blue[500], 0.2),
            color: COLORS.blue[900],
          },
          '*:focus-visible': {
            outline: '2px solid #2563EB',
            outlineOffset: '2px',
          },
        },
      },
    },

    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 8,
          padding: '8px 16px',
          fontSize: '0.875rem',
          fontWeight: 500,
          transition:
            'background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
          '&.Mui-focusVisible': {
            outline: '2px solid #2563EB',
            outlineOffset: '2px',
          },
        },
        contained: {
          boxShadow: 'none',
          '&:hover': {
            boxShadow: 'none',
          },
          '&:active': {
            transform: 'scale(0.98)',
          },
        },
        outlined: {
          borderWidth: '1px',
          '&:hover': {
            borderWidth: '1px',
            backgroundColor: '#f1f5f9',
          },
        },
        sizeLarge: {
          padding: '10px 24px',
          fontSize: '0.938rem',
          borderRadius: 10,
        },
        sizeSmall: {
          padding: '6px 12px',
          fontSize: '0.8125rem',
          borderRadius: 6,
        },
      },
    },

    MuiIconButton: {
      styleOverrides: {
        root: {
          '&.Mui-focusVisible': {
            outline: '2px solid #2563EB',
            outlineOffset: '2px',
          },
        },
      },
    },

    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: '1px solid #E2E8F0',
          transition: 'border-color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
        },
        elevation1: {
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
        },
        elevation3: {
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.06)',
        },
      },
    },

    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: 12,
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          transition: 'border-color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
        },
      },
    },

    MuiTextField: {
      defaultProps: {
        variant: 'outlined',
      },
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 8,
            backgroundColor: '#ffffff',
            transition: 'border-color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: '#94a3b8',
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderWidth: '1.5px',
              borderColor: '#1D4ED8',
            },
          },
          '& .MuiInputLabel-root.Mui-focused': {
            color: '#1D4ED8',
          },
        },
      },
    },

    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 6,
          fontWeight: 500,
          fontSize: '0.8125rem',
        },
        filled: {
          '&.MuiChip-colorSuccess': {
            backgroundColor: COLORS.emerald[50],
            color: COLORS.emerald[700],
          },
          '&.MuiChip-colorWarning': {
            backgroundColor: COLORS.amber[50],
            color: COLORS.amber[600],
          },
          '&.MuiChip-colorError': {
            backgroundColor: COLORS.red[50],
            color: COLORS.red[600],
          },
        },
      },
    },

    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 500,
          fontSize: '0.875rem',
          minHeight: 44,
          padding: '10px 16px',
          borderRadius: '8px 8px 0 0',
          transition: 'color 150ms cubic-bezier(0.22, 1, 0.36, 1)',
          '&.Mui-selected': {
            color: '#1D4ED8',
          },
        },
      },
    },

    MuiTabs: {
      styleOverrides: {
        indicator: {
          height: 2,
          borderRadius: '2px 2px 0 0',
          backgroundColor: '#1D4ED8',
        },
      },
    },

    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 14,
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
        },
      },
    },

    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          fontWeight: 500,
        },
        standardSuccess: {
          backgroundColor: COLORS.emerald[50],
          color: COLORS.emerald[700],
          '& .MuiAlert-icon': {
            color: COLORS.emerald[600],
          },
        },
        standardError: {
          backgroundColor: COLORS.red[50],
          color: COLORS.red[600],
          '& .MuiAlert-icon': {
            color: COLORS.red[600],
          },
        },
        standardWarning: {
          backgroundColor: COLORS.amber[50],
          color: COLORS.amber[600],
          '& .MuiAlert-icon': {
            color: COLORS.amber[600],
          },
        },
        standardInfo: {
          backgroundColor: COLORS.blue[50],
          color: COLORS.blue[700],
          '& .MuiAlert-icon': {
            color: COLORS.blue[600],
          },
        },
      },
    },

    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: '#0f172a',
          borderRadius: 6,
          fontSize: '0.75rem',
          fontWeight: 500,
          padding: '6px 10px',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.12)',
        },
        arrow: {
          color: '#0f172a',
        },
      },
    },

    MuiSelect: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          backgroundColor: '#ffffff',
        },
      },
    },

    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: '#E2E8F0',
        },
      },
    },

    MuiDrawer: {
      styleOverrides: {
        paper: {
          border: 'none',
        },
      },
    },
  },
});

export { COLORS };
export default theme;
