import { useEffect, useState } from 'react';
import { defaultScreen, requestedScreen, screenUrl } from './tenantAccess.js';

export function useTenantScreen(role, modules) {
  const home = defaultScreen(role, modules);
  const [page, setPage] = useState(() => requestedScreen(window.location.href) || home);
  useEffect(() => {
    const changed = () => setPage(requestedScreen(window.location.href) || home);
    window.addEventListener('popstate', changed);
    window.addEventListener('hashchange', changed);
    return () => { window.removeEventListener('popstate', changed); window.removeEventListener('hashchange', changed); };
  }, [home]);
  const navigate = screen => {
    if (screen !== page) window.history.pushState(null, '', screenUrl(window.location.href, screen));
    setPage(screen);
  };
  return { page, navigate, home };
}
