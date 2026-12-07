import { useEffect, useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, Mail, RefreshCw, Users } from 'lucide-react';
import { Button } from './components.jsx';
import { demoMetrics, fetchMetrics } from './metrics.js';
import { portalMetricsUrl } from './runtimeConfig.js';

export function MetricsPanel({ tenants, invitations, onViewTenants, onDependencies }) {
  const [mode, setMode] = useState('demo');
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const endpoint = portalMetricsUrl;
  useEffect(() => {
    const controller = new AbortController();
    setError(''); setData(null); setStatus('loading');
    if (mode === 'demo') { setData(demoMetrics(tenants, invitations)); setStatus('ready'); }
    else fetchMetrics(endpoint, { signal: controller.signal, origin: window.location.origin }).then(result => { if (!controller.signal.aborted) { setData(result); setStatus('ready'); } }).catch(problem => {
      if (!controller.signal.aborted) { setError(problem.message); setStatus(endpoint ? 'error' : 'unconfigured'); }
    });
    return () => controller.abort();
  }, [mode, refresh, tenants, invitations, endpoint]);
  const cards = [['Total users', 'totalUsers', Users, 'Login accounts across all tenants'], ['Total tenants', 'totalTenants', Building2, 'Your complete client portfolio'], ['Deployments ready', 'readyTenants', CheckCircle2, 'Eligible for the first-admin invite'], ['Pending invitations', 'pendingInvitations', Mail, 'Awaiting first sign-in']];
  return <section className="metrics-section" aria-label="Platform metrics">
    <div className="section-title metrics-title"><div><span className="eyebrow">PLATFORM AT A GLANCE</span><h2>People behind every workspace.</h2></div><div className="metrics-tools"><div className="segmented" aria-label="Metrics data source"><button aria-pressed={mode === 'demo'} onClick={() => setMode('demo')}>Demo data</button><button aria-pressed={mode === 'live'} onClick={() => setMode('live')}>Live metrics</button></div><Button icon={RefreshCw} disabled={status === 'loading'} onClick={() => setRefresh(value => value + 1)}>Refresh</Button></div></div>
    <div className="metrics-source"><span className={`source-dot ${mode === 'demo' ? 'is-demo' : status === 'ready' ? 'is-connected' : ''}`} /><strong>{mode === 'demo' ? 'Sample login-account data' : status === 'ready' ? 'Connected metrics endpoint' : 'Live connection pending'}</strong><span>{mode === 'demo' ? 'Illustrative figures, not production activity.' : data ? 'Aggregated by the configured platform service.' : 'No sample figures are used in live mode.'}</span></div>
    <div className="metric-grid">{cards.map(([title, key, Icon, detail]) => <article className="metric-card" key={key}><span className="metric-icon"><Icon size={19} /></span><p>{title}</p><strong className={status === 'loading' ? 'is-loading' : ''}>{data ? data.counts[key].toLocaleString('en-IN') : '—'}</strong><small>{detail}</small></article>)}</div>
    {error && <div className="connection-state" role={status === 'error' ? 'alert' : 'status'}><span className="empty-symbol"><Users size={23} /></span><div><h3>{status === 'unconfigured' ? 'Ready for the real numbers.' : 'We couldn’t load live metrics.'}</h3><p>{error}</p></div><Button onClick={status === 'unconfigured' ? onDependencies : () => setRefresh(value => value + 1)}>{status === 'unconfigured' ? 'View dependencies' : 'Retry'}</Button></div>}
    {data && <div className="insight-grid"><article className="panel user-distribution"><header><div><h3>Users by tenant</h3><p>Login accounts, separate from employee records.</p></div><button className="text-button" onClick={onViewTenants}>View tenants<ArrowRight size={14} /></button></header>{data.perTenant.length ? <div className="distribution-list">{data.perTenant.map(item => <div className="distribution-row" key={item.tenantId}><span className="distribution-code">{item.code}</span><div><div><strong>{item.name}</strong><span>{item.totalUsers.toLocaleString('en-IN')} users</span></div><span className="distribution-track"><i style={{ width: `${Math.min(100, data.counts.totalUsers ? item.totalUsers / data.counts.totalUsers * 100 : 0)}%` }} /></span></div></div>)}</div> : <p className="empty-inline">No tenant breakdown was returned.</p>}<footer>{mode === 'demo' ? 'Demo calculated' : 'Source updated'} {new Date(data.asOf).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST</footer></article><article className="panel next-step-card"><span className="next-step-icon"><Mail size={24} /></span><span className="eyebrow">A CONSIDERED FIRST STEP</span><h3>The right invitation.<br />At the right time.</h3><p>Complete the tenant configuration, wait for its deployment, then invite the first administrator. Cognito takes care of the invitation and first password change.</p><button className="text-button" onClick={onDependencies}>See what connects next<ArrowRight size={14} /></button></article></div>}
  </section>;
}
