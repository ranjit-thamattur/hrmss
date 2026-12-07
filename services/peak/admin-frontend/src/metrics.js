export function demoMetrics(tenants, invitations = []) {
  return {
    schemaVersion: 1, source: 'demo', asOf: new Date().toISOString(),
    counts: { totalUsers: tenants.reduce((sum, tenant) => sum + tenant.usersCount, 0), totalTenants: tenants.length,
      readyTenants: tenants.filter(tenant => tenant.deploymentStatus === 'Ready').length,
      pendingInvitations: tenants.reduce((sum, tenant) => sum + tenant.pendingInvitations, 0) },
    perTenant: tenants.map(tenant => ({ tenantId: tenant.id, name: tenant.name, code: tenant.code, totalUsers: tenant.usersCount })),
    previewInvitations: invitations.length,
  };
}
export function validateMetrics(value) {
  if (value?.schemaVersion !== 1 || !Number.isFinite(Date.parse(value.asOf)) || !value.counts ||
    !['totalUsers', 'totalTenants', 'readyTenants', 'pendingInvitations'].every(key => Number.isSafeInteger(value.counts[key]) && value.counts[key] >= 0) ||
    value.counts.readyTenants > value.counts.totalTenants || !Array.isArray(value.perTenant) ||
    !value.perTenant.every(item => typeof item.tenantId === 'string' && typeof item.name === 'string' && typeof item.code === 'string' && Number.isSafeInteger(item.totalUsers) && item.totalUsers >= 0) ||
    new Set(value.perTenant.map(item => item.tenantId)).size !== value.perTenant.length) throw new Error('The metrics response does not match the agreed frontend adapter shape.');
  return { ...value, source: 'live' };
}
export function metricsEndpoint(value, origin = 'http://127.0.0.1:5174') {
  if (!value?.trim()) throw new Error('Live metrics are waiting for a platform metrics endpoint from Renjith/Aryaman.');
  const url = new URL(value, origin);
  if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) throw new Error('Use HTTPS, or a local development endpoint, without embedded credentials.');
  return url.href;
}
export async function fetchMetrics(endpoint, { signal, fetchImpl = globalThis.fetch, origin } = {}) {
  const response = await fetchImpl(metricsEndpoint(endpoint, origin), { method: 'GET', headers: { Accept: 'application/json' }, signal, credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    const detail = response.status === 401 ? 'Sign-in is required by the metrics service.' : response.status === 403 ? 'The signed-in operator cannot access platform metrics.' : `Metrics request failed (${response.status}).`;
    throw new Error(detail);
  }
  return validateMetrics(await response.json());
}
