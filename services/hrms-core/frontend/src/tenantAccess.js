// Frontend preview policy only. API permissions must still be enforced by the server.
export const roleLabels = Object.freeze({ master: 'Master admin', hr: 'HR Manager', head: 'Department head', gm: 'General Manager', employee: 'Employee' });
export const rolePages = Object.freeze({
  master: Object.freeze(Array.from({ length: 26 }, (_, index) => `W${index + 2}`)),
  hr: Object.freeze(['W2', 'W3', 'W5', 'W6', 'W7', 'W9', 'W10', 'W11', 'W12', 'W13', 'W14', 'W16', 'W17', 'W19', 'W20', 'W21', 'W22', 'W24', 'W25', 'W26', 'W27']),
  head: Object.freeze(['W2', 'W6', 'W10', 'W11', 'W17', 'W18', 'W20', 'W26', 'W27']),
  gm: Object.freeze(['W2', 'W15', 'W16', 'W19', 'W20', 'W23', 'W26']),
  employee: Object.freeze(['W11', 'W18', 'W25', 'W27']),
});
const screenModules = Object.freeze({
  W5: 'People', W6: 'People', W7: 'People', W8: 'People', W9: 'People', W25: 'People', W26: 'People', W27: 'People',
  W10: 'Attendance', W11: 'Attendance', W12: 'Payroll', W13: 'Payroll', W14: 'Payroll', W15: 'Payroll', W16: 'Payroll', W21: 'Payroll', W22: 'Payroll',
  W17: 'Performance', W18: 'Performance', W19: 'Performance', W20: 'Reports', W23: 'Reports', W24: 'Communications',
});
export const canManagePeople = role => role === 'master' || role === 'hr';
export const canUseAssistant = role => canManagePeople(role);
export function canAccessScreen(role, screen, modules) {
  if (screen === 'chat') return canUseAssistant(role);
  if (!Object.hasOwn(rolePages, role) || !rolePages[role].includes(screen)) return false;
  const module = screenModules[screen];
  return !module || modules === undefined || modules.includes(module);
}
export function defaultScreen(role, modules) {
  const preferred = { employee: 'W25', head: 'W26', gm: 'W23', master: 'W2', hr: 'W2' }[role];
  return [preferred, ...(Object.hasOwn(rolePages, role) ? rolePages[role] : [])].find(screen => screen && canAccessScreen(role, screen, modules)) || 'W2';
}
// The screen parameter chooses a destination, never a role or permission.
export function requestedScreen(url) {
  const value = new URL(url, 'http://localhost/');
  return value.searchParams.get('screen') || new URLSearchParams(value.hash.replace(/^#/, '')).get('screen') || '';
}
export function screenUrl(url, screen) {
  const value = new URL(url);
  value.searchParams.set('screen', screen);
  return value.href;
}
