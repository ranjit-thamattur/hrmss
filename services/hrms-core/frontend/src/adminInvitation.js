export const ADMIN_INVITATIONS_KEY = 'peak-admin-invitations-v1';
const FORMAT = 'peak-hrms.admin-invitation-preview';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID = /^[a-zA-Z0-9_-]{8,100}$/;
const validId = value => typeof value === 'string' && ID.test(value);

export function validateInviteRecipient(recipient, requireMobile = false) {
  if (typeof recipient.name !== 'string' || recipient.name.trim().length < 2) return 'Enter the administrator’s full name.';
  if (typeof recipient.email !== 'string' || !EMAIL.test(recipient.email.trim())) return 'Enter a valid work email.';
  if (recipient.mobile !== undefined && typeof recipient.mobile !== 'string') return 'Enter a valid mobile number, including the country code.';
  if ((requireMobile || recipient.mobile?.trim()) && !/^\+?[0-9][0-9 ]{6,19}$/.test(recipient.mobile?.trim() || '')) return 'Enter a valid mobile number, including the country code.';
  return '';
}

export function createAdminInvitation(client, recipient, hours = 48, now = Date.now(), id = globalThis.crypto.randomUUID()) {
  const error = validateInviteRecipient(recipient);
  if (error) throw new Error(error);
  if (!validId(id) || ![24, 48, 168].includes(Number(hours)) || !Number.isFinite(now)) throw new Error('Invalid invitation settings.');
  const fields = ['id', 'name', 'code', 'domain', 'appName', 'accent', 'logo', 'industry', 'country', 'city', 'currency', 'timezone', 'fiscal', 'navigation', 'density', 'welcome'];
  return {
    format: FORMAT, schemaVersion: 1, id, mode: 'frontend-mock', backendConnected: false,
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + Number(hours) * 3600000).toISOString(),
    status: 'prepared', client: Object.fromEntries(fields.map(key => [key, String(client[key] || '')])),
    recipient: { name: recipient.name.trim(), email: recipient.email.trim(), mobile: recipient.mobile?.trim() || '' },
  };
}

function validRecord(item) {
  return item?.format === FORMAT && item.schemaVersion === 1 && item.mode === 'frontend-mock' && item.backendConnected === false &&
    validId(item.id) && ['prepared', 'revoked', 'preview-complete'].includes(item.status) &&
    typeof item.client?.id === 'string' && !!item.client.id && typeof item.client.name === 'string' && typeof item.client.code === 'string' &&
    ['appName', 'accent', 'logo', 'domain'].every(key => typeof item.client[key] === 'string') &&
    !validateInviteRecipient(item.recipient || {}) && Number.isFinite(Date.parse(item.createdAt)) &&
    Number.isFinite(Date.parse(item.expiresAt)) && Date.parse(item.expiresAt) > Date.parse(item.createdAt);
}

export function readAdminInvitations(storage = globalThis.localStorage) {
  const raw = storage.getItem(ADMIN_INVITATIONS_KEY);
  if (!raw) return [];
  const saved = JSON.parse(raw);
  if (saved?.schemaVersion !== 1 || !Array.isArray(saved.items) || !saved.items.every(validRecord) || new Set(saved.items.map(item => item.id)).size !== saved.items.length) throw new Error('Saved invitations are unavailable or invalid.');
  return saved.items;
}

export function saveAdminInvitation(invitation, storage = globalThis.localStorage) {
  if (!validRecord(invitation)) throw new Error('The invitation details are invalid.');
  const items = readAdminInvitations(storage);
  const current = items.find(item => item.id === invitation.id);
  if (current && (current.client.id !== invitation.client.id || current.recipient.email !== invitation.recipient.email)) throw new Error('Invitation identity cannot be changed.');
  storage.setItem(ADMIN_INVITATIONS_KEY, JSON.stringify({ schemaVersion: 1, items: [invitation, ...items.filter(item => item.id !== invitation.id)] }));
}

export function invitationState(invitation, now = Date.now()) {
  if (!invitation) return 'missing';
  if (invitation.status === 'revoked') return 'revoked';
  if (Date.parse(invitation.expiresAt) <= now) return 'expired';
  return invitation.status;
}

export function invitationIdFromHash(hash) {
  if (!hash.startsWith('#admin-setup=')) return null;
  const id = hash.slice('#admin-setup='.length);
  return ID.test(id) ? id : '';
}

export function invitationPreviewUrl(id, href = globalThis.location.href) {
  if (!validId(id)) throw new Error('Invalid invitation link.');
  const url = new URL(href);
  url.search = '';
  url.hash = `admin-setup=${id}`;
  return url.href;
}

export function invitationEmail(invitation, url) {
  const { recipient, client } = invitation;
  const clean = value => String(value).replace(/[\r\n]/g, ' ');
  return [
    `To: ${clean(recipient.email)}`, `Subject: Set up administrator access for ${clean(client.name)} (preview)`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '',
    `Hello ${recipient.name},`, '', `You have been nominated to set up administrator access for ${client.name}.`,
    '', `Open the setup preview: ${url}`, `Preview link expires: ${new Date(invitation.expiresAt).toUTCString()}`, '',
    'This is a frontend demonstration. The link works only in the browser profile and origin where it was prepared. No email has been sent and no account has been created.',
  ].join('\r\n');
}
