import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDemoFrontendUrl } from '../src/demoWorkspaceProtocol.js';

test('local pages retain local defaults while hosted pages require explicit peer configuration', () => {
  assert.equal(resolveDemoFrontendUrl('', 'http://127.0.0.1:5173/', 'http://127.0.0.1:5174/', 'tenantPreviewUrl').origin, 'http://127.0.0.1:5173');
  assert.throws(() => resolveDemoFrontendUrl('', 'http://127.0.0.1:5173/', 'https://admin.example/', 'tenantPreviewUrl'), /Set tenantPreviewUrl/);
  assert.equal(resolveDemoFrontendUrl('https://tenant.example/hrms/', '', 'https://admin.example/', 'tenantPreviewUrl').href, 'https://tenant.example/hrms/');
  assert.equal(resolveDemoFrontendUrl('https://admin.example/', '', 'http://127.0.0.1:5173/', 'adminPortalUrl').origin, 'https://admin.example');
  // A hosted-to-local preview remains possible only with explicit URLs on both sides.
  assert.equal(resolveDemoFrontendUrl('http://127.0.0.1:5173/', '', 'https://admin.example/', 'tenantPreviewUrl').origin, 'http://127.0.0.1:5173');
});

test('peer URLs reject nonlocal HTTP, credentials, queries, fragments and invalid schemes', () => {
  for (const url of ['http://tenant.example/', 'https://user:secret@tenant.example/', 'https://tenant.example/?token=x', 'https://tenant.example/#x', 'javascript:alert(1)', '/relative']) {
    assert.throws(() => resolveDemoFrontendUrl(url, '', 'https://admin.example/', 'peerUrl'));
  }
});

import { configuredAdminPortalUrl } from '../src/runtimeConfig.js';
test('tenant deployment-time admin URL overrides build-time config, without deriving trust from a launch link', () => {
  assert.equal(configuredAdminPortalUrl({ adminPortalUrl: ' https://admin.example/ ' }, { VITE_ADMIN_PORTAL_URL: 'http://127.0.0.1:5174/' }), 'https://admin.example/');
  assert.equal(configuredAdminPortalUrl({}, { VITE_ADMIN_PORTAL_URL: 'http://127.0.0.1:5174/' }), 'http://127.0.0.1:5174/');
  assert.equal(configuredAdminPortalUrl({}, {}), '');
});
