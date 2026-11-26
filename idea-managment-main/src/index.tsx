import React from 'react';
import '@fontsource-variable/inter';
import ReactDOM from 'react-dom';
import { ThemeProvider } from '@mui/material';
import CssBaseline from '@mui/material/CssBaseline';
import GlobalStyles from './theme/globalStyles';
import theme from './theme/theme';
import App from './App';
import { showSelfXssWarning } from './utils/consoleWarning';

showSelfXssWarning();

ReactDOM.render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GlobalStyles />
      <App />
    </ThemeProvider>
  </React.StrictMode>,
  document.getElementById('root')
);
