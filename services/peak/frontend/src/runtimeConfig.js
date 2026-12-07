// Public settings, read when the page loads. When deployed they come from /config.js, which the CDK deploy writes
// per environment, so one build serves every stage. In `npm run dev` they fall back to the VITE_* values.
const runtime = (typeof window !== 'undefined' && window.__PEAK_CONFIG__) || {};
const value = (runtimeValue, buildValue) => (typeof runtimeValue === 'string' && runtimeValue.trim()) || buildValue || '';

export const tenantPreviewUrl = value(runtime.tenantPreviewUrl, import.meta.env.VITE_TENANT_PREVIEW_URL);
export const portalMetricsUrl = value(runtime.portalMetricsUrl, import.meta.env.VITE_PORTAL_METRICS_URL);
// Where to ask for a pre-signed S3 upload when a configuration is saved. Empty (local dev) = save in this browser only.
export const configUploadUrl = value(runtime.configUploadUrl, import.meta.env.VITE_CONFIG_UPLOAD_URL);
