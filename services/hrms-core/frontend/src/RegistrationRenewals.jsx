import { useEffect, useState } from 'react';
import { Clock3 } from 'lucide-react';
import { loadRenewalOwners, registrationKey, registrationRenewals, renewalOwnersKey, renewalToday, saveRenewalOwner } from './registrationRenewals.js';

export function RegistrationRenewals({ tenantId, timeZone, data, selected, form, notify }) {
  const [today, setToday] = useState(() => renewalToday(timeZone));
  const [owners, setOwners] = useState(() => loadRenewalOwners(tenantId));
  useEffect(() => {
    const refresh = () => setToday(renewalToday(timeZone));
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [timeZone]);
  useEffect(() => {
    setOwners(loadRenewalOwners(tenantId));
    const refresh = event => { if (!event.key || event.key === renewalOwnersKey(tenantId)) setOwners(loadRenewalOwners(tenantId)); };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [tenantId]);
  const renewals = registrationRenewals(data.registrations, selected, today);
  const assign = registration => {
    const users = data.users.filter(user => user.status === 'Active' || user.status === 'Invited');
    if (!users.length) { notify('Add an active or invited setup user in Step 8 before assigning an owner.'); return; }
    const owner = owners.assignments[registrationKey(registration)];
    form({
      title: 'Assign renewal owner', description: `${registration.type} · ${registration.scope} · ${registration.number}. Saved in this browser only; no notification is sent.`,
      submitLabel: 'Save owner', fields: [{ name: 'owner', label: 'Owner', type: 'select', required: true,
        value: users.some(user => String(user.id) === owner?.userId) ? owner.userId : '',
        options: [{ value: '', label: 'Select an owner' }, ...users.map(user => ({ value: String(user.id), label: `${user.name}${user.email ? ` (${user.email})` : ''}` }))] }],
      onSave: values => {
        const user = users.find(item => String(item.id) === values.owner);
        if (!user) return 'Select an available owner.';
        const assignments = saveRenewalOwner(tenantId, registration, { userId: String(user.id), name: user.name, email: user.email || '', assignedAt: new Date().toISOString() });
        setOwners({ assignments, error: '' }); notify('Renewal owner saved in this browser. No notification was sent.');
      },
    });
  };
  const clear = registration => {
    try { setOwners({ assignments: saveRenewalOwner(tenantId, registration, null), error: '' }); notify('Renewal owner cleared in this browser.'); }
    catch (error) { notify(error.message); }
  };
  return <section className="ob-section ob-renewals" aria-label="Dynamic registration renewals">
    <header><div><h3>Renewals from saved registrations</h3><p>Frontend only · Expired and due within 60 days · Owners saved in this browser. No automatic reminders or emails.</p></div></header>
    {owners.error && <div className="ob-renewals__storage" role="alert"><span>{owners.error}</span><button type="button" className="ob-btn ob-btn--compact" onClick={() => setOwners(loadRenewalOwners(tenantId))}>Retry loading owners</button></div>}
    <div className="ob-renewals__list">{renewals.length ? renewals.map(registration => {
      const owner = owners.assignments[registrationKey(registration)];
      const timing = registration.days < 0 ? `Expired ${Math.abs(registration.days)} day${registration.days === -1 ? '' : 's'} ago` : registration.days === 0 ? 'Expires today' : `Expires in ${registration.days} day${registration.days === 1 ? '' : 's'}`;
      return <article key={registrationKey(registration)} className={`ob-alert ${registration.days <= 0 ? 'ob-alert--red' : 'ob-alert--amber'}`}>
        <Clock3 size={18} /><div><strong>{registration.type} · {registration.scope}</strong><p>{registration.number} · Expiry: {registration.expiryDate}</p><p>{timing} · {registration.days > 30 ? '60-day window' : registration.days > 0 ? '30-day window' : 'Renewal needs attention'}</p><p>Owner: {owner ? owner.name : 'Not assigned'}</p></div>
        <div className="ob-renewals__actions"><button type="button" className="ob-btn ob-btn--compact" disabled={Boolean(owners.error)} onClick={() => assign(registration)} aria-label={`${owner ? 'Change' : 'Assign'} owner for ${registration.type} ${registration.number}`}>{owner ? 'Change owner' : 'Assign owner'}</button>{owner && <button type="button" className="ob-link" disabled={Boolean(owners.error)} onClick={() => clear(registration)} aria-label={`Clear owner for ${registration.type} ${registration.number}`}>Clear owner</button>}</div>
      </article>;
    }) : <p className="ob-renewals__empty">No expired registrations or renewals due within 60 days for this company. Registrations without a valid expiry date and those marked Exempt are excluded.</p>}</div>
  </section>;
}
