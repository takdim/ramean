import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { Route, Routes, StaticRouter } from 'react-router';
import { LandingPage } from './pages/LandingPage';
import { GamesPage } from './pages/GamesPage';
import { CaraMainPage } from './pages/CaraMainPage';
import { FaqPage } from './pages/FaqPage';
import { PrivasiPage } from './pages/PrivasiPage';
import { MabarPage } from './pages/MabarPage';
import { NotFoundPage } from './pages/NotFoundPage';
import {
  PRERENDER_ROUTES,
  ROUTE_SEO,
  buildCanonicalUrl,
  buildJsonLd,
  getPublicBaseUrl,
  getSeoForPath,
} from './lib/seo';

export { PRERENDER_ROUTES, ROUTE_SEO, getPublicBaseUrl };

export function renderRoute(pathname: string, baseUrlOverride?: string) {
  const baseUrl = getPublicBaseUrl(baseUrlOverride);
  const meta = getSeoForPath(pathname);
  const canonical = buildCanonicalUrl(meta.path, baseUrl);
  const jsonLd = buildJsonLd(meta.path, baseUrl);

  const appHtml = renderToString(
    <StrictMode>
      <StaticRouter location={pathname}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/cara-main" element={<CaraMainPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/privasi" element={<PrivasiPage />} />
          <Route path="/mabar" element={<MabarPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </StaticRouter>
    </StrictMode>,
  );

  return {
    appHtml,
    meta,
    canonical,
    baseUrl,
    ogImage: `${baseUrl}/og-image.png`,
    jsonLd,
  };
}
