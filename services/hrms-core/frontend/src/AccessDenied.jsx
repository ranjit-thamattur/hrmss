import { ShieldAlert } from 'lucide-react';
import { roleLabels } from './tenantAccess.js';
import './tenantAccess.css';

export function AccessDenied({ role, screen, onHome, onSignOut }) {
  return <section className="tenant-access-denied" role="alert"><ShieldAlert size={30} /><h2>Not allowed</h2><p>{screen === 'W4' ? 'Company setup is available to the Master admin role only.' : `${roleLabels[role] || 'This role'} cannot open this screen, or its module is not enabled for this workspace.`}</p><div><button type="button" onClick={onHome}>Back to workspace</button><button type="button" onClick={onSignOut}>Switch role / sign out</button></div></section>;
}
