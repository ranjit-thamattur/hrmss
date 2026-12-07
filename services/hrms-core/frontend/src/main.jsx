import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './workflows.css';
import './onboarding.css';
import './brain.css';
import './platform.css';
import './groupWorkspace.css';
import './tenantLogin.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
