import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App';
import { applyDocumentPreferences, loadSettings } from './lib/settings';
import { normalizeRoutePath } from './lib/seo';
import './index.css';

applyDocumentPreferences(loadSettings());

const rootEl = document.getElementById('root')!;
const currentPath = normalizeRoutePath(window.location.pathname);
const isPrerenderedForRoute =
  rootEl.dataset.prerendered === 'true' &&
  rootEl.dataset.route === currentPath &&
  rootEl.hasChildNodes();

const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

if (isPrerenderedForRoute) {
  hydrateRoot(rootEl, app);
} else {
  createRoot(rootEl).render(app);
}
