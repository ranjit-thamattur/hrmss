import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CONFIGURATION_BYTES, MAX_LOGO_BYTES, configurationSizeError, logoUploadError } from '../src/configurationLimits.js';
import { uploadConfiguration } from '../src/configurationUpload.js';
import { configurationSnapshot, sampleTenants } from '../src/portalModel.js';

test('128 KiB logo boundary allows supported files and rejects oversized or unsupported files', () => {
  for (const type of ['image/png','image/jpeg','image/svg+xml']) assert.equal(logoUploadError({ type, size: MAX_LOGO_BYTES }), '');
  assert.match(logoUploadError({ type: 'image/png', size: MAX_LOGO_BYTES + 1 }), /128 KB/);
  assert.match(logoUploadError({ type: 'text/html', size: 100 }), /PNG, JPG or SVG/);
});

test('base64 expansion of a maximum-size logo leaves room in a normal configuration', () => {
  const logo = 'data:image/png;base64,' + 'A'.repeat(4 * Math.ceil(MAX_LOGO_BYTES / 3));
  const snapshot = configurationSnapshot({ ...sampleTenants[0], logo });
  assert.equal(configurationSizeError(snapshot), '');
  const noLogo = configurationSnapshot(sampleTenants[0]);
  assert.equal(configurationSizeError(noLogo), '');
});

test('complete UTF-8 JSON size is checked, including non-ASCII text, before any network request', async () => {
  const overhead = new Blob([JSON.stringify({ data: '' }, null, 2)]).size;
  assert.equal(configurationSizeError({ data: 'x'.repeat(MAX_CONFIGURATION_BYTES - overhead) }), '');
  assert.match(configurationSizeError({ data: 'x'.repeat(MAX_CONFIGURATION_BYTES - overhead + 1) }), /256 KB/);
  const oversized = { groupId: 'demo-tenant-123', data: '界'.repeat(100000) };
  assert.match(configurationSizeError(oversized), /Remove or reduce the logo/);
  let called = false;
  await assert.rejects(uploadConfiguration(oversized, { endpoint: '/api/configuration-uploads', fetchImpl: async () => { called = true; } }), /256 KB/);
  assert.equal(called, false);
});
