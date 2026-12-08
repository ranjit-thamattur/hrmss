import test from 'node:test';
import assert from 'node:assert/strict';
import { uploadConfiguration } from '../src/configurationUpload.js';
import { configurationSnapshot, sampleTenants } from '../src/portalModel.js';

const snapshot = configurationSnapshot(sampleTenants[0], '2026-12-07T13:21:08.416Z');
const grant = { method: 'POST', url: 'https://peak-config.s3.amazonaws.com/', key: `configurations/${snapshot.groupId}/configuration.json`,
  fields: { key: `configurations/${snapshot.groupId}/configuration.json`, 'Content-Type': 'application/json', Policy: 'cG9saWN5', 'X-Amz-Signature': 'sig' } };
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function fakeFetch(responses) {
  const calls = [];
  return { calls, fetchImpl: async (url, init) => { calls.push({ url, init }); return responses.shift(); } };
}

test('asks for a pre-signed POST, then posts the JSON to S3 with the signed fields and the file last', async () => {
  const { calls, fetchImpl } = fakeFetch([json(200, grant), { ok: true, status: 204 }]);
  const result = await uploadConfiguration(snapshot, { endpoint: '/api/configuration-uploads', fetchImpl });
  assert.equal(result.key, grant.key);
  assert.equal(calls[0].url, '/api/configuration-uploads');
  assert.deepEqual(JSON.parse(calls[0].init.body), { groupId: snapshot.groupId, groupCode: 'HV' });
  assert.equal(calls[1].url, grant.url);
  const form = calls[1].init.body;
  const names = [...form.keys()];
  assert.deepEqual(names, [...Object.keys(grant.fields), 'file']);
  const file = form.get('file');
  assert.equal(file.type, 'application/json');
  assert.deepEqual(JSON.parse(await file.text()), snapshot);
});

test('accepts a readable key chosen by Lambda without changing the tenant ID, JSON or signed fields', async () => {
  const tenant = {
    ...snapshot,
    groupId: 'd39df473-d312-4da2-ab5a-f4820e0e0bf7',
    steps: { ...snapshot.steps, groupProfile: { ...snapshot.steps.groupProfile, name: 'S3 Demo test - niraj', code: ' demo ' } },
  };
  const before = JSON.stringify(tenant);
  const key = `configurations/demo/${tenant.groupId}/configuration.json`;
  const readableGrant = { ...grant, key, fields: { ...grant.fields, key } };
  const { calls, fetchImpl } = fakeFetch([json(200, readableGrant), { ok: true, status: 204 }]);
  const result = await uploadConfiguration(tenant, { endpoint: '/api/configuration-uploads', fetchImpl });
  assert.deepEqual(JSON.parse(calls[0].init.body), { groupId: tenant.groupId, groupCode: 'DEMO' });
  assert.equal(result.key, key);
  assert.equal(calls[1].init.body.get('key'), readableGrant.fields.key);
  assert.equal(calls[1].init.body.get('Policy'), readableGrant.fields.Policy);
  assert.deepEqual(JSON.parse(await calls[1].init.body.get('file').text()), tenant);
  assert.equal(JSON.stringify(tenant), before, 'naming metadata must not mutate the exported configuration');
});

test('keeps legacy uploads working when readable code metadata is absent or invalid', async () => {
  const tenants = [
    { groupId: snapshot.groupId },
    ...[undefined, '', ' ', null, 42, '../DEMO', 'ABC/DEMO', 'TOO-LONG-CODE', 'A'].map(code => ({
      ...snapshot,
      steps: { ...snapshot.steps, groupProfile: { ...snapshot.steps.groupProfile, code } },
    })),
  ];
  for (const tenant of tenants) {
    const { calls, fetchImpl } = fakeFetch([json(200, grant), { ok: true, status: 204 }]);
    const result = await uploadConfiguration(tenant, { endpoint: '/api/configuration-uploads', fetchImpl });
    assert.deepEqual(JSON.parse(calls[0].init.body), { groupId: snapshot.groupId });
    assert.equal(result.key, grant.key, 'the frontend must keep using the legacy key returned by the current Lambda');
    assert.equal(calls[1].init.body.get('key'), grant.fields.key);
  }
});

test('reports the service error, a bad grant, or an S3 refusal', async () => {
  let f = fakeFetch([json(400, { error: 'groupId must be 8-64 letters, digits or dashes.' })]);
  await assert.rejects(uploadConfiguration(snapshot, { endpoint: '/x', fetchImpl: f.fetchImpl }), /groupId must be/);
  f = fakeFetch([json(429, {})]);
  await assert.rejects(uploadConfiguration(snapshot, { endpoint: '/x', fetchImpl: f.fetchImpl }), /HTTP 429/);
  f = fakeFetch([json(200, { ...grant, url: 'http://evil.example/' })]);
  await assert.rejects(uploadConfiguration(snapshot, { endpoint: '/x', fetchImpl: f.fetchImpl }), /unexpected response/);
  f = fakeFetch([json(200, grant), { ok: false, status: 403 }]);
  await assert.rejects(uploadConfiguration(snapshot, { endpoint: '/x', fetchImpl: f.fetchImpl }), /S3 refused the upload \(HTTP 403\)/);
});

test('does nothing without an endpoint or group ID', async () => {
  const f = fakeFetch([]);
  await assert.rejects(uploadConfiguration(snapshot, { endpoint: '', fetchImpl: f.fetchImpl }), /not configured/);
  await assert.rejects(uploadConfiguration({ ...snapshot, groupId: '' }, { endpoint: '/x', fetchImpl: f.fetchImpl }), /no group ID/);
  assert.equal(f.calls.length, 0);
});
