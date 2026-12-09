// Public frontend settings only; runtime config.js takes precedence over build-time VITE_* values.
const runtime = (typeof window !== 'undefined' && window.__PEAK_TENANT_CONFIG__) || {};
export function configuredAdminPortalUrl(runtimeSettings = {}, buildSettings = {}) {
  return (typeof runtimeSettings.adminPortalUrl === 'string' && runtimeSettings.adminPortalUrl.trim()) || buildSettings.VITE_ADMIN_PORTAL_URL || '';
}
export const adminPortalUrl = configuredAdminPortalUrl(runtime, import.meta.env || {});
