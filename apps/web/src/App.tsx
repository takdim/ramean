import { useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { AppRoutes } from './AppRoutes';
import { applyClientRouteSeo } from './lib/seo';

function RouteSeoSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    applyClientRouteSeo(pathname);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <RouteSeoSync />
      <AppRoutes />
    </BrowserRouter>
  );
}
