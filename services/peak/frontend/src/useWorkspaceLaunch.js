import { useEffect, useRef } from 'react';
import { DEFAULT_TENANT_URL, DEMO_PROTOCOL, demoLaunchUrl, demoUrl, matchesDemoMessage, projectDemoTenant, resolveDemoFrontendUrl } from './demoWorkspaceProtocol.js';
import { tenantPreviewUrl } from './runtimeConfig.js';


export function useWorkspaceLaunch(notify) {
  const pending = useRef(new Map());
  useEffect(() => {
    const receive = event => {
      const entry = pending.current.get(event.data?.requestId);
      if (!entry) return;
      const expected = { origin: entry.origin, source: entry.window, requestId: entry.requestId, tenantId: entry.client.id };
      if (matchesDemoMessage(event, { ...expected, type: 'request' })) {
        entry.window.postMessage({ protocol: DEMO_PROTOCOL, type: 'configuration', requestId: entry.requestId, tenantId: entry.client.id, client: entry.client }, entry.origin);
      } else if (matchesDemoMessage(event, { ...expected, type: 'opened' })) {
        clearTimeout(entry.timer); pending.current.delete(entry.requestId);
        notify(`${entry.client.name} opened in the tenant frontend. This is a local role preview, not a real sign-in.`);
      }
    };
    window.addEventListener('message', receive);
    return () => { window.removeEventListener('message', receive); for (const entry of pending.current.values()) clearTimeout(entry.timer); pending.current.clear(); };
  }, [notify]);
  return tenant => {
    if (tenant.deploymentStatus !== 'Ready') { notify('Mark this demo deployment Ready before opening its workspace. No server will be provisioned.'); return; }
    try {
      const client = projectDemoTenant(tenant), requestId = crypto.randomUUID();
      const tenantBase = resolveDemoFrontendUrl(tenantPreviewUrl, DEFAULT_TENANT_URL, window.location.href, 'tenantPreviewUrl (admin config.js)').href;
      const url = demoLaunchUrl(client, requestId, tenantBase);
      const popup = window.open(url, '_blank');
      if (!popup) { notify('The browser blocked the workspace tab. Allow pop-ups for this local portal, then choose Open workspace again.'); return; }
      const timer = setTimeout(() => { pending.current.delete(requestId); notify('The tenant frontend did not confirm opening. Keep this portal tab open and check the tenant URL and its trusted adminPortalUrl, then retry Open workspace.'); }, 20000);
      pending.current.set(requestId, { client, requestId, window: popup, origin: demoUrl(tenantBase, DEFAULT_TENANT_URL).origin, timer });
      notify(`Opening ${client.name} in the tenant frontend…`);
    } catch (problem) { notify(problem.message || 'Could not open the tenant demo. Check the configured frontend URL.'); }
  };
}
