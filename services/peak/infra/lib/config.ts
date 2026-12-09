// Public settings written into config.js for the portal (window.__PEAK_CONFIG__). They are visible to every browser,
// so only public URLs belong here.

export interface PortalSettings {
  tenantPreviewUrl: string;
  portalMetricsUrl: string;
}

export function checkUrl(name: string, value: string): void {
  if (value === '') return;
  if (!/^https?:\/\//.test(value)) throw new Error(`${name} must start with http:// or https://`);
  if (/["'\\<>\s`$]/.test(value)) throw new Error(`${name} contains characters not allowed in a URL`);
  new URL(value); // throws on anything else that is not a URL
}

/** Empty tenantPreviewUrl = use the demo tenant site deployed with the portal. */
export function portalSettings(tenantPreviewUrl = '', portalMetricsUrl = ''): PortalSettings {
  const settings = { tenantPreviewUrl: tenantPreviewUrl.trim(), portalMetricsUrl: portalMetricsUrl.trim() };
  checkUrl('tenantPreviewUrl', settings.tenantPreviewUrl);
  checkUrl('portalMetricsUrl', settings.portalMetricsUrl);
  return settings;
}

/** Same-origin path CloudFront routes to the upload API; written into config.js by the stack. */
export const CONFIG_UPLOAD_PATH = '/api/configuration-uploads';

export function configJs(settings: PortalSettings, extra: { configUploadUrl?: string } = {}): string {
  return `window.__PEAK_CONFIG__ = ${JSON.stringify({ ...settings, ...extra })};\n`;
}

/** config.js for the tenant HRMS frontend: the only admin portal origin it accepts Open workspace configuration from. */
export function tenantConfigJs(adminPortalUrl: string): string {
  return `window.__PEAK_TENANT_CONFIG__ = ${JSON.stringify({ adminPortalUrl })};\n`;
}
