// Duplicated in the independent admin service; contract tests prevent drift.
// This protocol transports demo configuration only. It never grants authentication.
export const DEMO_PROTOCOL = 'peak.workspace-demo.v1';
export const DEFAULT_PORTAL_URL = 'http://127.0.0.1:5174/';
export const DEFAULT_TENANT_URL = 'http://127.0.0.1:5173/';
const text = (value, fallback = '', limit = 200) => typeof value === 'string' ? value.trim().slice(0, limit) : fallback;
const modules = ['People', 'Attendance', 'Payroll', 'Performance', 'Communications', 'Reports'];

export function demoUrl(value, fallback) {
  const url = new URL(value || fallback);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Use an HTTP(S) demo base URL without credentials, query or fragment.');
  return url;
}

export function projectDemoTenant(source) {
  if (!source || typeof source !== 'object' || !/^[a-zA-Z0-9_-]{1,100}$/.test(source.id || '') || !text(source.name) || !/^[a-zA-Z0-9_-]{1,32}$/.test(source.code || '')) throw new Error('Invalid tenant demo configuration.');
  const entities = (Array.isArray(source.entities) ? source.entities : []).map((item, index) => {
    if (!item || !text(item.name) || !/^[a-zA-Z0-9_-]{1,32}$/.test(item.code || '')) throw new Error('Invalid company in tenant demo configuration.');
    return { id: `${source.id}-company-${index}`, name: text(item.name), code: item.code };
  });
  if (new Set(entities.map(item => item.code)).size !== entities.length) throw new Error('Duplicate company codes in tenant demo configuration.');
  const logo = typeof source.logo === 'string' && source.logo.length <= 3000000 && /^data:image\/(png|jpeg|jpg|svg\+xml);base64,[a-zA-Z0-9+/=\r\n]+$/.test(source.logo) ? source.logo : '';
  return {
    id: source.id, name: text(source.name), code: source.code, industry: text(source.industry), domain: text(source.domain),
    city: text(source.city), country: text(source.country, 'India'), admin: text(source.admin, 'Demo administrator'), email: text(source.email),
    appName: text(source.appName, 'Peak'), accent: /^#[\da-f]{6}$/i.test(source.accent || '') ? source.accent : '#47745d', logo,
    navigation: source.navigation === 'Light' ? 'Light' : 'Charcoal', density: source.density === 'Compact' ? 'Compact' : 'Comfortable',
    welcome: text(source.welcome, 'Your people, connected.'), currency: /^[A-Z]{3}$/.test(source.currency || '') ? source.currency : 'INR',
    timezone: text(source.timezone, 'Asia/Kolkata'), fiscal: text(source.fiscal, 'April'), language: text(source.language, 'English'),
    modules: [...new Set((Array.isArray(source.modules) ? source.modules : []).filter(item => modules.includes(item)))],
    entities, status: 'Live', employees: 0,
  };
}

export function demoLaunchUrl(tenant, requestId, base = DEFAULT_TENANT_URL) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) throw new Error('Invalid demo request ID.');
  const url = demoUrl(base, DEFAULT_TENANT_URL);
  const safe = projectDemoTenant(tenant);
  url.hash = new URLSearchParams({ 'workspace-demo': requestId, tenant: safe.id }).toString();
  return url.href;
}

export function demoLaunchFromHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (!params.has('workspace-demo')) return null;
  const requestId = params.get('workspace-demo'), tenantId = params.get('tenant');
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(requestId || '') || !/^[a-zA-Z0-9_-]{1,100}$/.test(tenantId || '')) throw new Error('This demo workspace link is invalid. Reopen it from the Peak admin portal.');
  return { requestId, tenantId };
}

export function matchesDemoMessage(event, { origin, source, type, requestId, tenantId }) {
  const message = event.data;
  return Boolean(source && event.origin === origin && event.source === source && message?.protocol === DEMO_PROTOCOL &&
    message.type === type && message.requestId === requestId && message.tenantId === tenantId);
}

// Local defaults are for local pages only. A hosted preview must declare its peer URL.
export function resolveDemoFrontendUrl(configured, localDefault, pageUrl, setting) {
  const local = hostname => ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  const value = typeof configured === 'string' ? configured.trim() : '';
  if (!value && !local(new URL(pageUrl).hostname)) {
    throw new Error(`Workspace preview is not configured. Set ${setting} to the other frontend's URL, then reopen the workspace.`);
  }
  let url;
  try { url = demoUrl(value || localDefault); }
  catch { throw new Error(`Invalid ${setting}. Use an absolute HTTP(S) frontend URL without credentials, query or fragment.`); }
  if (url.protocol !== 'https:' && !local(url.hostname)) {
    throw new Error(`Use HTTPS for ${setting}; HTTP is supported only for a local preview.`);
  }
  return url;
}
