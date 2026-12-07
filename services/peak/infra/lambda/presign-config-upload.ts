// POST /api/configuration-uploads  {"groupId": "..."}  →  a pre-signed S3 POST for that group's configuration JSON.
// The browser then uploads the file straight to S3. S3 itself enforces the key, the JSON content type and the size limit
// written into the signed policy, so this function never sees the file. The signing credentials stay in Lambda.
import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';

const GROUP_ID = /^[A-Za-z0-9][A-Za-z0-9-]{7,63}$/; // UUIDs and the portal's draft-<number> ids
export const EXPIRES_SECONDS = 300;
export const MAX_BYTES = 256 * 1024;

const s3 = new S3Client({});

const reply = (statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});

export function configurationKey(groupId: string): string {
  return `configurations/${groupId}/configuration.json`;
}

export const handler = (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => presignUpload(event, s3);

export async function presignUpload(event: APIGatewayProxyEventV2, client: S3Client): Promise<APIGatewayProxyStructuredResultV2> {
  const bucket = process.env.CONFIG_BUCKET;
  if (!bucket) return reply(500, { error: 'Upload storage is not configured.' });

  let groupId: unknown;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : event.body ?? '';
    if (raw.length > 1024) return reply(413, { error: 'Request too large.' });
    groupId = (JSON.parse(raw) as { groupId?: unknown }).groupId;
  } catch {
    return reply(400, { error: 'Send JSON like {"groupId": "..."}.' });
  }
  if (typeof groupId !== 'string' || !GROUP_ID.test(groupId)) {
    return reply(400, { error: 'groupId must be 8-64 letters, digits or dashes.' });
  }

  const key = configurationKey(groupId);
  const { url, fields } = await createPresignedPost(client, {
    Bucket: bucket,
    Key: key,
    Conditions: [
      ['eq', '$Content-Type', 'application/json'],
      ['content-length-range', 2, MAX_BYTES],
    ],
    Fields: { 'Content-Type': 'application/json' },
    Expires: EXPIRES_SECONDS,
  });
  const expiresAt = new Date(Date.now() + EXPIRES_SECONDS * 1000).toISOString();
  console.log(JSON.stringify({ event: 'presigned-configuration-upload', key, expiresAt }));
  return reply(200, { method: 'POST', url, fields, key, expiresAt, maxBytes: MAX_BYTES });
}
