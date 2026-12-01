import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyReduceMotionClass, loadSettings } from './lib/settings';
import './index.css';

applyReduceMotionClass(loadSettings().reduceMotion);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
