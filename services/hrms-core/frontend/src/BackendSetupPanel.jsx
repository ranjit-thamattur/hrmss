import { EmploymentTypeError } from './employmentTypes.js';
import { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, CloudUpload, Database, Download, LogIn, LogOut, RefreshCw, Rocket, SearchCheck, Server } from 'lucide-react';
import { ApiError, countTree, goLive, loadSetup, saveToken, savedToken, serverAudit, serverBlockers, serverHealth, serverReview, signIn, submitSetup, summarise, treeLines, wizardStepFor } from './hrmsApi.js';

// Step 10 when the HRMS API is configured (see hrmsApi.js). The wizard keeps everything in the browser until here;
// this panel sends it in one request: Check (dry run) -> Save (one transaction, all or nothing) -> Go live.
// Saving again is safe: the server adds only what is new (e.g. a company added below another one) and never duplicates.
export function BackendSetupPanel({ hasDuplicateHolidays, ui, snapshot, goLiveDate, live, onLive, setStep, notify, onLoadSaved }) {
  const { Btn, Section, Pill } = ui;
  const [token, setToken] = useState(savedToken());
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState('');
  const [login, setLogin] = useState({ email: '', password: '' });
  const [health, setHealth] = useState(null); // null = checking, false = not reachable
  const [stored, setStored] = useState(null); // what the server has: { review, audit, at }
  const [onServer, setOnServer] = useState(null); // PEAKHRMS-221: read from the server on opening, { saved, live, review, at }

  useEffect(() => {
    let alive = true;
    serverHealth().then(h => alive && setHealth(h)).catch(() => alive && setHealth(false));
    return () => { alive = false; };
  }, []);

  // PEAKHRMS-221: after a refresh or a new sign-in, read the saved state and go-live status from the server itself
  const readServer = async () => {
    const [doc, rv] = await Promise.all([loadSetup({ token }), serverReview({ token })]);
    const state = { saved: Boolean(doc.saved), live: Boolean(doc.companySetup?.live), review: rv, doc, at: new Date() };
    setOnServer(state); setSaved(state.saved);
    return state;
  };
  useEffect(() => {
    if (!token) return;
    readServer().catch(fail);
  }, [token]);

  const fail = error => {
    if (error instanceof ApiError && error.status === 401) { saveToken(''); setToken(''); }
    setProblem(error instanceof ApiError || error instanceof EmploymentTypeError ? error.message : 'Something went wrong. Please try again.');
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
    setResult(out); if (nothingNew) setSaved(true);
    notify(out.errors.length ? `${out.errors.length} problem(s) found by the server` : nothingNew ? 'Everything is already saved on the server' : `${newCount(out)} new or changed record(s) ready to save`);
  });
  const save = () => run('save', async () => {
    const out = await submitSetup(snapshot(), { token, save: true });
    setResult(out); setSaved(Boolean(out.saved));
    notify(out.saved ? (out.not_saved ? `Saved, ${out.not_saved} item(s) not saved` : 'Saved on the server') : 'Not saved: fix the problems listed');
    if (out.saved) { await readServer(); setStored({ review: await serverReview({ token }), audit: await serverAudit(8, { token }), at: new Date() }); }
  });
  const loadIntoScreens = () => run('loadforms', async () => {
    const state = await readServer();
    // An empty server is not an instruction to erase this browser's unsaved draft.
    if (state.saved) { onLoadSaved(state.doc); setResult(null); }
    notify(state.saved ? 'Saved setup loaded into the screens' : 'Nothing saved on the server yet');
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

  const review = onServer?.review || result?.review;
  const blockers = serverBlockers(review);
  const clean = result && result.errors.length === 0;
  const pending = clean && result.dry_run && newCount(result) > 0;
  const isLive = live || onServer?.live;
  const canLive = saved && review?.can_go_live && goLiveDate && !isLive;
  const heading = !result ? '' : result.errors.length ? 'Not saved' : result.saved
    ? (result.not_saved ? `Saved, ${result.not_saved} item(s) not saved` : 'Saved')
    : newCount(result) ? 'Checked: not saved yet' : 'Already saved on the server';

  const strip = <div className="ob-checklist"><div className={health ? 'pass' : 'block'}><span><Server size={16} /></span>
    <div><strong>{health === null ? 'Checking the HRMS server…' : health ? 'Connected to the HRMS server' : 'HRMS server not reachable'}</strong>
      <p>{health ? `${health.app} ${health.version} · tenant ${health.tenant ?? health.client} · ${health.environment}` : health === false ? 'Start the backend (docker compose …) and reload this page.' : ''}</p></div>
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
      <Btn icon={SearchCheck} disabled={Boolean(busy) || hasDuplicateHolidays || live} onClick={check}>{busy === 'check' ? 'Checking…' : 'Check with server'}</Btn>
      <Btn primary icon={CloudUpload} disabled={Boolean(busy) || hasDuplicateHolidays || !pending || isLive} onClick={save}>{busy === 'save' ? 'Saving…' : pending ? `Save ${newCount(result)} to server` : saved ? 'Saved' : 'Save to server'}</Btn>
      <Btn icon={Database} disabled={Boolean(busy)} onClick={loadStored}>{busy === 'load' ? 'Loading…' : 'Show what the server has'}</Btn>
      {onLoadSaved && <Btn icon={Download} disabled={Boolean(busy)} onClick={loadIntoScreens}>{busy === 'loadforms' ? 'Loading…' : 'Load saved setup into the screens'}</Btn>}
      <Btn primary icon={Rocket} disabled={Boolean(busy) || hasDuplicateHolidays || !canLive} onClick={launch}>{busy === 'golive' ? 'Going live…' : isLive ? 'Live' : 'Go live on server'}</Btn>
    </div>
    {onServer && <div className="ob-checklist" aria-live="polite"><div className={onServer.saved ? 'pass' : 'block'}><span>{onServer.saved ? <Check size={16} /> : <AlertCircle size={16} />}</span>
      <div><strong>{onServer.live ? 'Live on the server' : onServer.saved ? 'Saved on the server' : 'Nothing saved on the server yet'}</strong>
        <p>Read from the server at {onServer.at.toLocaleTimeString()}: {blockers.length ? `${blockers.length} go-live blocker(s), listed below` : 'no go-live blockers'}.</p></div>
      <Pill tone={onServer.saved ? 'green' : 'neutral'}>{onServer.saved ? 'Saved' : 'Not saved'}</Pill></div></div>}
    {result && <div className="ob-checklist" aria-live="polite">
      <div className={clean ? 'pass' : 'block'}><span>{clean ? <Check size={16} /> : <AlertCircle size={16} />}</span>
        <div><strong>{heading}</strong><p>{summarise(result)}</p></div>
        <Pill tone={clean ? 'green' : 'neutral'}>{clean ? 'No problems' : `${result.errors.length} problems`}</Pill></div>
      {result.errors.map((e, i) => <div key={`e${i}`} className="block"><span><AlertCircle size={16} /></span>
        <div><strong>{e.step}: {e.item}</strong><p>{e.message}</p></div><Btn compact onClick={() => setStep(wizardStepFor(e.step))}>Fix now</Btn></div>)}
      {result.left_for_client.map((s, i) => <div key={`l${i}`} className="block"><span><AlertTriangle size={16} /></span>
        <div><strong>{s.step}: {s.item}</strong><p>{s.message}</p></div><Btn compact onClick={() => setStep(wizardStepFor(s.step))}>Not saved</Btn></div>)}
    </div>}
    {blockers.length > 0 && <div className="ob-checklist" aria-live="polite">{blockers.map((i, n) => <div key={`b${n}`} className="block"><span><AlertCircle size={16} /></span>
      <div><strong>Go-live blocker (step {i.step})</strong><p>{i.message}</p></div><Btn compact onClick={() => setStep(i.step || 10)}>Fix now</Btn></div>)}</div>}
    {saved && review && !review.can_go_live && <p><small>Saved. Go-live opens when the server's blockers above are resolved.</small></p>}
    {stored && <StoredOnServer stored={stored} onReload={loadStored} Btn={Btn} Pill={Pill} />}
  </Section>;
}

function newCount(result) { return [result?.created, result?.updated].flatMap(o => Object.values(o || {})).reduce((a, b) => a + b, 0); }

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
