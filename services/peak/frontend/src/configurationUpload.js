// Saves a group's configuration JSON to Peak's S3 bucket:
//   1. POST {groupId, groupCode?} to the upload endpoint → a pre-signed S3 POST
//      groupCode is a readable naming hint; Lambda still chooses and signs the actual S3 key.
//   2. POST the JSON straight to S3 with the signed form fields. No AWS credentials ever reach the browser.
// S3 enforces the key, JSON content type and size limit that were signed, so a changed request is refused by S3.

import { configurationSizeError } from './configurationLimits.js';

async function readError(response, fallback) {
  try { const body = await response.json(); if (body?.error) return body.error; } catch { /* not JSON */ }
  return fallback;
}

export async function uploadConfiguration(snapshot, { endpoint, fetchImpl = fetch, signal } = {}) {
  if (!endpoint) throw new Error('Configuration upload is not configured for this environment.');
  if (!snapshot?.groupId) throw new Error('This configuration has no group ID.');
  const json = JSON.stringify(snapshot, null, 2);
  const sizeError = configurationSizeError(snapshot);
  if (sizeError) throw new Error(sizeError);

  const metadata = { groupId: snapshot.groupId };
  const code = snapshot.steps?.groupProfile?.code;
  if (typeof code === 'string') {
    const groupCode = code.trim().toUpperCase();
    // Same code format as the group wizard. Older snapshots can omit this optional hint.
    if (/^[A-Z][A-Z0-9]{1,7}$/.test(groupCode)) metadata.groupCode = groupCode;
  }

  const ask = await fetchImpl(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(metadata), credentials: 'same-origin', cache: 'no-store', signal,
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
