import { useEffect, useState } from 'react';
import { DEFAULT_PORTAL_URL, DEMO_PROTOCOL, demoLaunchFromHash, matchesDemoMessage, projectDemoTenant, resolveDemoFrontendUrl } from './demoWorkspaceProtocol.js';

import { adminPortalUrl } from './runtimeConfig.js';
const storageKey = 'peak-tenant-demo-handoff-v1';

export function useDemoWorkspace() {
  const [state, setState] = useState({ client: null, loading: true, error: '' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let launch;
    try { launch = demoLaunchFromHash(window.location.hash); }
    catch (problem) { setState({ client: null, loading: false, error: problem.message }); return; }
    if (!launch) {
      setState({ client: null, loading: false, error: window.location.hash.startsWith('#admin-setup=') ? 'This old administrator invitation preview has moved to the Peak admin portal. Open the current invitation preview there.' : '' });
      return;
    }
    try {
      const cached = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if (cached?.requestId === launch.requestId && cached?.tenantId === launch.tenantId) {
        const client = projectDemoTenant(cached.client);
        if (client.id === launch.tenantId) { setState({ client, loading: false, error: '' }); return; }
      }
    } catch { /* A bad cache must never substitute another group's configuration. */ }
    if (!window.opener) { setState({ client: null, loading: false, error: 'This demo link needs its originating admin portal tab. Open the portal and choose Open workspace again.' }); return; }
    setState({ client: null, loading: true, error: '' });
    let origin;
    try { origin = resolveDemoFrontendUrl(adminPortalUrl, DEFAULT_PORTAL_URL, window.location.href, 'adminPortalUrl (tenant config.js)').origin; }
    catch (problem) { setState({ client: null, loading: false, error: problem.message }); return; }
    const source = window.opener;
    let finished = false, interval, timeout;
    const stop = () => { clearInterval(interval); clearTimeout(timeout); };
    const request = () => source.postMessage({ protocol: DEMO_PROTOCOL, type: 'request', ...launch }, origin);
    const receive = event => {
      if (finished || !matchesDemoMessage(event, { origin, source, type: 'configuration', ...launch })) return;
      try {
        const client = projectDemoTenant(event.data.client);
        if (client.id !== launch.tenantId) throw new Error('The portal sent a different tenant. Reopen the workspace.');
        finished = true; stop();
        let warning = '';
        try { sessionStorage.setItem(storageKey, JSON.stringify({ ...launch, client })); }
        catch { warning = 'Demo configuration could not be saved for reload. Reopen from the portal after refreshing.'; }
        setState({ client, loading: false, error: warning });
        source.postMessage({ protocol: DEMO_PROTOCOL, type: 'opened', ...launch }, origin);
      } catch (problem) { finished = true; stop(); setState({ client: null, loading: false, error: problem.message }); }
    };
    window.addEventListener('message', receive); request();
    interval = setInterval(() => { if (!finished) request(); }, 400);
    timeout = setTimeout(() => { if (!finished) { finished = true; stop(); setState({ client: null, loading: false, error: 'The admin portal did not complete the demo handoff. Keep its tab open, check that tenant adminPortalUrl matches the portal address exactly, and try Open workspace again.' }); } }, 15000);
    return () => { stop(); window.removeEventListener('message', receive); };
  }, [attempt]);
  return { ...state, retry: () => setAttempt(value => value + 1) };
}
