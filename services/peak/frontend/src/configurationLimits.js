// Keep the existing upload service contract: the entire UTF-8 JSON is limited to 256 KiB.
export const MAX_CONFIGURATION_BYTES = 256 * 1024;
// Logos are embedded as base64. 128 KiB leaves room for that expansion and configuration fields.
export const MAX_LOGO_BYTES = 128 * 1024;
export function logoUploadError(file) {
  if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) return 'Choose a PNG, JPG or SVG logo.';
  if (file.size > MAX_LOGO_BYTES) return 'Choose a logo up to 128 KB. The complete configuration must fit within the 256 KB upload limit.';
  return '';
}
export function configurationSizeError(snapshot) {
  return new Blob([JSON.stringify(snapshot, null, 2)]).size > MAX_CONFIGURATION_BYTES
    ? 'This configuration is larger than the 256 KB upload limit. Remove or reduce the logo, or reduce the configuration before saving again.' : '';
}
