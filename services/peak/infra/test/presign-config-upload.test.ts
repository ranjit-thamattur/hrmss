import assert from 'node:assert/strict';
import test from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { MAX_BYTES, presignUpload } from '../lambda/presign-config-upload.js';

// Signing is local: fake credentials are enough, nothing is sent to AWS.
const client = new S3Client({ region: 'us-east-1', credentials: { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'secret', sessionToken: 'token' } });
const event = (body: string) => ({ body, isBase64Encoded: false }) as APIGatewayProxyEventV2;
const call = async (body: string) => {
  const res = await presignUpload(event(body), client);
  return { status: res.statusCode, body: JSON.parse(res.body as string) };
};

test.beforeEach(() => { process.env.CONFIG_BUCKET = 'peak-config-test'; });

test('returns a pre-signed POST for the group\'s key, limited to JSON and the size cap', async () => {
  const { status, body } = await call(JSON.stringify({ groupId: '9ecaa844-b527-49f7-912a-3214d83c5da3' }));
  assert.equal(status, 200);
  assert.equal(body.method, 'POST');
  assert.equal(body.key, 'configurations/9ecaa844-b527-49f7-912a-3214d83c5da3/configuration.json');
  assert.match(body.url, /^https:\/\/peak-config-test\.s3\.(us-east-1\.)?amazonaws\.com\/?$/);
  assert.equal(body.fields.key, body.key);
  assert.equal(body.fields['Content-Type'], 'application/json');
  assert.ok(body.fields['X-Amz-Signature'] && body.fields.Policy && body.fields['X-Amz-Security-Token'] === 'token');
  const policy = JSON.parse(Buffer.from(body.fields.Policy, 'base64').toString('utf8'));
  assert.deepEqual(policy.conditions.find((c: unknown) => Array.isArray(c) && c[0] === 'content-length-range'), ['content-length-range', 2, MAX_BYTES]);
  assert.ok(policy.conditions.some((c: unknown) => Array.isArray(c) && c[0] === 'eq' && c[1] === '$Content-Type' && c[2] === 'application/json'));
  assert.ok(policy.conditions.some((c: any) => c.key === body.key), 'key is fixed in the signed policy');
  const minutes = (Date.parse(policy.expiration) - Date.now()) / 60000;
  assert.ok(minutes > 4 && minutes <= 5, `expires in ${minutes} minutes`);
});

test('accepts the portal\'s draft ids', async () => {
  assert.equal((await call(JSON.stringify({ groupId: 'draft-1733577600000' }))).status, 200);
});

test('rejects bad requests without signing anything', async () => {
  for (const body of ['', 'not json', '{}', JSON.stringify({ groupId: '../../etc' }), JSON.stringify({ groupId: 'a/b-12345678' }), JSON.stringify({ groupId: 'short' }), JSON.stringify({ groupId: 12345678 })]) {
    const { status, body: out } = await call(body);
    assert.equal(status, 400, `body ${body}`);
    assert.equal(out.url, undefined);
  }
  assert.equal((await call(JSON.stringify({ groupId: 'x'.repeat(2000) }))).status, 413);
});

test('fails closed when the bucket is not configured', async () => {
  delete process.env.CONFIG_BUCKET;
  assert.equal((await call(JSON.stringify({ groupId: 'draft-1733577600000' }))).status, 500);
});
