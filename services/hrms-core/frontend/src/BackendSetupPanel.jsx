import { useEffect, useState } from 'react';
import { AlertCircle, Check, CloudUpload, Database, LogIn, LogOut, RefreshCw, Rocket, SearchCheck, Server } from 'lucide-react';
import { ApiError, countTree, goLive, saveToken, savedToken, serverAudit, serverHealth, serverReview, signIn, submitSetup, summarise, treeLines, wizardStepFor } from './hrmsApi.js';

// Step 10 when the HRMS API is configured (see hrmsApi.js). The wizard keeps everything in the browser until here;
// this panel sends it in one request: Check (dry run) -> Save (one transaction, all or nothing) -> Go live.
// Saving again is safe: the server adds only what is new (e.g. a company added below another one) and never duplicates.
export function BackendSetupPanel({ ui, snapshot, goLiveDate, live, onLive, setStep, notify }) {
  const { Btn, Section, Pill } = ui;
  const [token, setToken] = useState(savedToken());
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState('');
  const [login, setLogin] = useState({ email: '', password: '' });
  const [health, setHealth] = useState(null); // null = checking, false = not reachable
  const [stored, setStored] = useState(null); // what the server has: { review, audit, at }

  useEffect(() => {
    let alive = true;
    serverHealth().then(h => alive && setHealth(h)).catch(() => alive && setHealth(false));
    return () => { alive = false; };
  }, []);

  const fail = error => {
    if (error instanceof ApiError && error.status === 401) { saveToken(''); setToken(''); }
    setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
  };
  const run = async (label, work) => {
    if (busy) return; // no double submissions
    setBusy(label); setProblem('');
    try { await work(); } catch (error) { fail(error); } finally { setBusy(''); }
  };

  const doSignIn = event => {
    event.preventDefault();
    run('signin', async () => { setToken(await signIn(login.email.trim(), login.password)); setLogin({ email: '', password: '' }); });
  };
  const check = () => run('check', async () => {
    const out = await submitSetup(snapshot(), { token, save: false });
    const nothingNew = out.errors.length === 0 && newCount(out) === 0;
    setResult(out); setSaved(nothingNew);
    notify(out.errors.length ? `${out.errors.length} problem(s) found by the server` : nothingNew ? 'Everything is already saved on the server' : `${newCount(out)} new record(s) ready to save`);
  });
  const save = () => run('save', async () => {
    const out = await submitSetup(snapshot(), { token, save: true });
    setResult(out); setSaved(Boolean(out.saved));
    notify(out.saved ? `Saved on the server: ${newCount(out)} new record(s)` : 'Not saved: fix the problems listed');
    if (out.saved) setStored({ review: await serverReview({ token }), audit: await serverAudit(8, { token }), at: new Date() });
  });
  const loadStored = () => run('load', async () => {
    const [rv, audit] = await Promise.all([serverReview({ token }), serverAudit(8, { token })]);
    setStored({ review: rv, audit, at: new Date() });
  });
  const launch = () => run('golive', async () => {
    await goLive(goLiveDate, { token });
    onLive();
    notify('Go-live recorded on the server');
  });

  const review = result?.review;
  const clean = result && result.errors.length === 0;
  const pending = clean && result.dry_run && newCount(result) > 0;
  const canLive = saved && review?.can_go_live && goLiveDate && !live;

  const strip = <div className="ob-checklist"><div className={health ? 'pass' : 'block'}><span><Server size={16} /></span>
    <div><strong>{health === null ? 'Checking the HRMS server…' : health ? 'Connected to the HRMS server' : 'HRMS server not reachable'}</strong>
      <p>{health ? `${health.app} ${health.version} · client ${health.client} · ${health.environment}` : health === false ? 'Start the backend (docker compose …) and reload this page.' : ''}</p></div>
    <Pill tone={health ? 'green' : 'red'}>{health ? 'Live' : 'Offline'}</Pill></div></div>;

  if (!token) {
    return <Section title="Save to the HRMS server" description="Sign in to send this setup to the server. In AWS this is the Cognito sign-in; on a laptop, use the local admin.">
      {strip}
      <form className="ob-modal__fields" onSubmit={doSignIn}>
        {problem && <p className="gw-error" role="alert">{problem}</p>}
        <label><span>Work email<em>*</em></span><input type="email" required autoComplete="username" value={login.email} onChange={e => setLogin({ ...login, email: e.target.value })} /></label>
        <label><span>Password<em>*</em></span><input type="password" required autoComplete="current-password" value={login.password} onChange={e => setLogin({ ...login, password: e.target.value })} /></label>
        <Btn type="submit" primary icon={LogIn} disabled={Boolean(busy)}>{busy === 'signin' ? 'Signing in…' : 'Sign in'}</Btn>
      </form>
    </Section>;
  }

  return <Section title="Save to the HRMS server" description="One request for the whole setup. Check first: nothing is saved. Save stores all of it or nothing."
    actions={<Btn compact icon={LogOut} onClick={() => { saveToken(''); setToken(''); setResult(null); setSaved(false); }}>Sign out</Btn>}>
    {strip}
    {problem && <p className="gw-error" role="alert">{problem}</p>}
    <div className="ob-section__actions">
      <Btn icon={SearchCheck} disabled={Boolean(busy) || live} onClick={check}>{busy === 'check' ? 'Checking…' : 'Check with server'}</Btn>
      <Btn primary icon={CloudUpload} disabled={Boolean(busy) || !pending || live} onClick={save}>{busy === 'save' ? 'Saving…' : pending ? `Save ${newCount(result)} new to server` : saved ? 'Saved' : 'Save to server'}</Btn>
      <Btn icon={Database} disabled={Boolean(busy)} onClick={loadStored}>{busy === 'load' ? 'Loading…' : 'Show what the server has'}</Btn>
      <Btn primary icon={Rocket} disabled={Boolean(busy) || !canLive} onClick={launch}>{busy === 'golive' ? 'Going live…' : live ? 'Live' : 'Go live on server'}</Btn>
    </div>
    {result && <div className="ob-checklist" aria-live="polite">
      <div className={clean ? 'pass' : 'block'}><span>{clean ? <Check size={16} /> : <AlertCircle size={16} />}</span>
        <div><strong>{result.saved ? 'Saved' : result.dry_run ? 'Checked (nothing saved yet)' : 'Not saved'}</strong><p>{summarise(result)}</p></div>
        <Pill tone={clean ? 'green' : 'neutral'}>{clean ? 'No problems' : `${result.errors.length} problems`}</Pill></div>
      {result.errors.map((e, i) => <div key={`e${i}`} className="block"><span><AlertCircle size={16} /></span>
        <div><strong>{e.step}: {e.item}</strong><p>{e.message}</p></div><Btn compact onClick={() => setStep(wizardStepFor(e.step))}>Fix now</Btn></div>)}
      {review && review.issues.filter(i => i.severity === 'blocker').map((i, n) => <div key={`b${n}`} className="block"><span><AlertCircle size={16} /></span>
        <div><strong>Go-live blocker</strong><p>{i.message}</p></div><Pill>Server review</Pill></div>)}
      {result.left_for_client.map((s, i) => <div key={`l${i}`} className="pass"><span><Check size={16} /></span>
        <div><strong>{s.step}: {s.item}</strong><p>{s.message}</p></div><Pill>Later</Pill></div>)}
    </div>}
    {saved && review && !review.can_go_live && <p><small>Saved. Go-live opens when the server's blockers above are resolved.</small></p>}
    {stored && <StoredOnServer stored={stored} onReload={loadStored} Btn={Btn} Pill={Pill} />}
  </Section>;
}

function newCount(result) { return Object.values(result?.created || {}).reduce((a, b) => a + b, 0); }

// Read back from the server's database (not from this browser): counts, the saved tree and the latest audit entries.
function StoredOnServer({ stored, onReload, Btn, Pill }) {
  const { review, audit, at } = stored;
  const n = countTree(review.structure);
  const lines = treeLines(review.structure);
  return <div className="ob-server-store" aria-live="polite">
    <div className="ob-server-store__head"><strong>Stored in the server's database</strong>
      <small>read at {at.toLocaleTimeString()} · survives a page refresh</small>
      <Btn compact icon={RefreshCw} onClick={onReload}>Read again</Btn></div>
    {n.companies === 0 ? <p>Nothing saved on the server yet.</p> : <>
      <div className="ob-server-store__counts">
        <div><b>{n.companies}</b><span>companies</span></div><div><b>{n.outlets}</b><span>outlets</span></div>
        <div><b>{n.sites}</b><span>sites</span></div>
        <div><b>{review.blockers}</b><span>go-live blockers</span></div></div>
      <ul className="ob-server-store__tree">{lines.map((l, i) => <li key={i} style={{ paddingLeft: `${l.depth * 18}px` }}>
        <Pill tone={l.kind === 'company' ? 'green' : 'neutral'}>{l.kind === 'company' ? 'Company' : 'Outlet'}</Pill> {l.name} <code>{l.code}</code>{l.site && <small> · site {l.site}</small>}</li>)}</ul>
    </>}
    <strong>Latest changes recorded by the server (audit)</strong>
    <ul className="ob-server-store__audit">{audit.map(a => <li key={a.id}><small>{new Date(a.at).toLocaleString()}</small> {a.actor} · {a.action} · {a.resource}{a.rid ? ` #${a.rid}` : ''}</li>)}</ul>
  </div>;
}
