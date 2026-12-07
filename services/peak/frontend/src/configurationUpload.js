// Saves a group's configuration JSON to Peak's S3 bucket:
//   1. POST {groupId} to the upload endpoint (same origin: /api/configuration-uploads) → a pre-signed S3 POST
//   2. POST the JSON straight to S3 with the signed form fields. No AWS credentials ever reach the browser.
// S3 enforces the key, JSON content type and size limit that were signed, so a changed request is refused by S3.

const MAX_BYTES = 256 * 1024;

async function readError(response, fallback) {
  try { const body = await response.json(); if (body?.error) return body.error; } catch { /* not JSON */ }
  return fallback;
}

export async function uploadConfiguration(snapshot, { endpoint, fetchImpl = fetch, signal } = {}) {
  if (!endpoint) throw new Error('Configuration upload is not configured for this environment.');
  if (!snapshot?.groupId) throw new Error('This configuration has no group ID.');
  const json = JSON.stringify(snapshot, null, 2);
  if (new Blob([json]).size > MAX_BYTES) throw new Error('This configuration is larger than the 256 KB upload limit.');

  const ask = await fetchImpl(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ groupId: snapshot.groupId }), credentials: 'same-origin', cache: 'no-store', signal,
  });
  if (!ask.ok) throw new Error(await readError(ask, `Could not get an upload URL (HTTP ${ask.status}).`));
  const grant = await ask.json();
  if (grant?.method !== 'POST' || typeof grant.url !== 'string' || !/^https:\/\//.test(grant.url) || !grant.fields || typeof grant.key !== 'string') {
    throw new Error('The upload service returned an unexpected response.');
  }

  const form = new FormData();
  for (const [name, value] of Object.entries(grant.fields)) form.append(name, value);
  form.append('file', new Blob([json], { type: 'application/json' }), 'configuration.json'); // must be the last field
  const put = await fetchImpl(grant.url, { method: 'POST', body: form, signal });
  if (!put.ok) throw new Error(`S3 refused the upload (HTTP ${put.status}).`);
  return { key: grant.key, uploadedAt: new Date().toISOString() };
}
