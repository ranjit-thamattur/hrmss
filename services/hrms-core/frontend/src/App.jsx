import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { GroupWorkspace } from './GroupWorkspace.jsx';
import { TenantLogin } from './TenantLogin.jsx';
import { useDemoWorkspace } from './useDemoWorkspace.js';
import { loadHotelWorkspace, resetHotelWorkspace, restoreHotelWorkspace, saveHotelWorkspace } from './hotelWorkspaceStorage.js';

const localTesting = import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

function TenantApp() {
  const handoff = useDemoWorkspace();
  const [hotel, setHotel] = useState(null);
  const [updatedClient, setUpdatedClient] = useState(null);
  const [session, setSession] = useState(null);
  const [storageError, setStorageError] = useState('');
  const isHotel = !handoff.client || handoff.client.id === 'hotel-vivek';
  useEffect(() => {
    if (!handoff.loading && isHotel && (!handoff.error || handoff.client)) setHotel(loadHotelWorkspace());
  }, [handoff.loading, handoff.client?.id, handoff.error]);
  if (handoff.loading || (!handoff.client && handoff.error)) return <main className="tenant-entry-status"><Building2 size={30} /><h1>{handoff.loading ? 'Opening your workspace…' : 'Workspace could not be opened'}</h1><p>{handoff.error || 'Loading this workspace configuration.'}</p>{!handoff.loading && <button className="button" onClick={handoff.retry}>Retry handoff</button>}</main>;
  if (isHotel && !hotel?.client) return <main className="tenant-entry-status"><Building2 size={30} /><h1>{hotel?.error ? 'Local data could not be opened' : 'Opening Hotel Vivek…'}</h1><p>{hotel?.error || 'Preparing the blank company setup.'}</p>{hotel?.error && <button className="button" onClick={() => setHotel(loadHotelWorkspace())}>Retry local storage</button>}</main>;
  const client = isHotel ? hotel.client : updatedClient || handoff.client;
  const update = next => {
    if (!isHotel) { setUpdatedClient(next); return; }
    const admin = next.setupData.users.find(user => user.role === 'Master admin' && user.status === 'Active');
    next = { ...next, admin: admin?.name || '', email: admin?.email || '' };
    try { saveHotelWorkspace(next); setStorageError(''); }
    catch { setStorageError('Changes are only in this session. Hotel Vivek could not be saved in this browser; enable storage before refreshing.'); }
    setHotel({ client: next, error: '' });
  };
  const reset = restore => {
    try {
      const next = restore ? restoreHotelWorkspace() : resetHotelWorkspace();
      setHotel({ client: next, error: '' }); setSession(null); setStorageError('');
    } catch (error) { setStorageError(error.message); }
  };
  if (!session) return <>{storageError && <p role="alert">{storageError}</p>}<TenantLogin client={client} onContinue={setSession} /></>;
  return <>{storageError && <p className="hotel-preview-tools" role="alert">{storageError}</p>}{localTesting && isHotel && session.role === 'master' && <details className="hotel-preview-tools"><summary>Local Hotel Vivek data</summary><p>Hotel Vivek starts blank. Reset clears only its frontend records, including attendance, leave and renewal owners. A local backup allows you to undo the last reset. No backend data is changed.</p><div><button type="button" className="ob-btn" onClick={() => reset(false)}>Reset Hotel Vivek to blank</button><button type="button" className="ob-btn" onClick={() => reset(true)}>Undo last reset</button></div></details>}<GroupWorkspace key={client.id + session.role} client={client} onUpdate={update} session={session} onSignOut={() => setSession(null)} /></>;
}

export default function App() {
  const [route, setRoute] = useState(() => window.location.hash);
  useEffect(() => {
    const changed = () => setRoute(window.location.hash);
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  return <TenantApp key={route} />;
}
