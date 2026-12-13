// Connection from the ten-step company setup to the HRMS API (services/hrms-core/backend).
// One request at the last step (agreed 3-Dec): POST /api/setup/wizard/submit?dry_run=true|false, then POST /api/setup/go-live.
// The body is the wizard's own export (createSetupExport); the backend maps the wizard's keys itself.
//
// Off unless configured, so the hosted S3 demo (no API) keeps working:
//   runtime  public/config.js   window.__PEAK_TENANT_CONFIG__ = { hrmsApi: { enabled: true, baseUrl: '' } }
//   build    .env.local          VITE_HRMS_API=on   (optional VITE_HRMS_API_BASE=https://api.example)
// baseUrl '' means same origin: on a laptop the Vite dev server proxies /api to the backend (VITE_API_PROXY_TARGET).
// The token comes from Cognito in AWS; on a laptop, signIn() stands in for the Cognito page. It is kept in sessionStorage only.

const TOKEN_KEY = 'peak-hrms-api-token';

export function apiSettings(runtime = (typeof window !== 'undefined' && window.__PEAK_TENANT_CONFIG__) || {}, env = import.meta.env || {}) {
  const r = runtime.hrmsApi || {};
  const enabled = r.enabled === true || String(env.VITE_HRMS_API || '').toLowerCase() === 'on';
  const baseUrl = String((typeof r.baseUrl === 'string' ? r.baseUrl : env.VITE_HRMS_API_BASE) || '').replace(/\/+$/, '');
  return { enabled, baseUrl };
}

function storage() {
  try { return typeof sessionStorage !== 'undefined' ? sessionStorage : null; } catch { return null; }
}
export function savedToken() { try { return storage()?.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
export function saveToken(token) { try { token ? storage()?.setItem(TOKEN_KEY, token) : storage()?.removeItem(TOKEN_KEY); } catch { /* private mode */ } }

export class ApiError extends Error {
  constructor(status, message, body) { super(message); this.status = status; this.body = body; }
}

function messageFor(status, body) {
  if (status === 401) return 'Sign-in expired or missing. Sign in again.';
  if (status === 403) return 'Your role is not allowed to change company setup.';
  const d = body && (body.message || body.detail);
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map(x => x.msg || JSON.stringify(x)).join('; ');
  return `The server answered ${status}.`;
}

export async function request(path, { method = 'GET', body, token = savedToken(), settings = apiSettings(), fetchImpl = fetch } = {}) {
  let res;
  try {
    res = await fetchImpl(settings.baseUrl + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the HRMS server. Is the backend running?', null);
  }
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  // The wizard submit answers 422 with the full result (errors per step): hand it back instead of throwing.
  if (res.ok || (res.status === 422 && data && Array.isArray(data.errors))) return { status: res.status, data };
  throw new ApiError(res.status, messageFor(res.status, data), data);
}

export async function signIn(email, password, opts = {}) {
  let data;
  try {
    ({ data } = await request('/api/auth/login', { ...opts, method: 'POST', body: { email, password }, token: '' }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw new ApiError(401, 'Email or password is wrong.', error.body);
    throw error;
  }
  if (!data?.token) throw new ApiError(400, data?.challenge ? 'This account must set a new password first.' : 'Sign-in failed.', data);
  saveToken(data.token);
  return data.token;
}

export function submitSetup(snapshot, { save = false, ...opts } = {}) {
  return request(`/api/setup/wizard/submit?dry_run=${save ? 'false' : 'true'}`, { ...opts, method: 'POST', body: snapshot })
    .then(({ data }) => data);
}

// PEAKHRMS-230: what is saved on the server, in the wizard's own shape (empty lists before the first save).
export function loadSetup(opts = {}) {
  return request('/api/setup/wizard', opts).then(({ data }) => data);
}

// PEAKHRMS-208: the server sends BLOCKER / WARNING in capitals.
export function serverBlockers(review) {
  return ((review && review.issues) || []).filter(i => String(i.severity).toLowerCase() === 'blocker');
}

export function goLive(goLiveDate, opts = {}) {
  return request('/api/setup/go-live', { ...opts, method: 'POST', body: { go_live_date: goLiveDate, note: 'Company setup wizard' } })
    .then(({ data }) => data);
}

// Server error "step" -> the wizard's step number, for "Fix now".
const STEP = {
  'Legal entities': 1, Masters: 2, Sites: 2, Outlets: 2, Registrations: 3, 'Bank accounts': 4,
  Departments: 5, Designations: 5, Grades: 5, 'Employment types': 5, Numbering: 6,
  Holidays: 7, Shifts: 7, 'Weekly offs': 7, Users: 8, Employees: 9, Brand: 10,
};
export function wizardStepFor(serverStep) { return STEP[serverStep] || 10; }

export function summarise(result) {
  if (!result) return '';
  const list = obj => Object.entries(obj || {}).filter(([, v]) => v).map(([k, v]) => `${v} ${k.replace(/-/g, ' ')}`).join(', ');
  const created = list(result.created), updated = list(result.updated), already = list(result.already_saved);
  return [result.message, created && `New: ${created}.`, updated && `Changed: ${updated}.`, already && `Already on the server: ${already}.`].filter(Boolean).join(' ');
}

// ---- Read back from the server: proof on screen that the data is really stored there ----
export function serverHealth(opts = {}) {
  return request('/api/health', { ...opts, token: '' }).then(({ data }) => data);
}
export function serverReview(opts = {}) {
  return request('/api/setup/review', opts).then(({ data }) => data);
}
export function serverAudit(size = 8, opts = {}) {
  return request(`/api/setup/audit?size=${size}`, opts).then(({ data }) => data.items || []);
}

// Counts from the review's structure tree (entities and outlets nest to any depth).
export function countTree(structure) {
  const out = { companies: 0, outlets: 0, sites: new Set() };
  const outlet = o => { out.outlets += 1; if (o.site) out.sites.add(o.site); (o.inside || []).forEach(outlet); };
  const entity = e => { out.companies += 1; (e.outlets || []).forEach(outlet); (e.entities || []).forEach(entity); };
  ((structure && structure.legal_entities) || []).forEach(entity);
  return { companies: out.companies, outlets: out.outlets, sites: out.sites.size };
}

// Flat lines for showing the saved tree: [{ depth, kind, code, name, site }]
export function treeLines(structure) {
  const lines = [];
  const outlet = (o, d) => { lines.push({ depth: d, kind: 'outlet', code: o.code, name: o.name, site: o.site }); (o.inside || []).forEach(x => outlet(x, d + 1)); };
  const entity = (e, d) => {
    lines.push({ depth: d, kind: 'company', code: e.code, name: e.name });
    (e.outlets || []).forEach(o => outlet(o, d + 1));
    (e.entities || []).forEach(x => entity(x, d + 1));
  };
  ((structure && structure.legal_entities) || []).forEach(e => entity(e, 0));
  return lines;
}
