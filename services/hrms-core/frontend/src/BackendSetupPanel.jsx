import { useState } from 'react';
import { AlertCircle, Check, CloudUpload, LogIn, LogOut, Rocket, SearchCheck } from 'lucide-react';
import { ApiError, goLive, saveToken, savedToken, signIn, submitSetup, summarise, wizardStepFor } from './hrmsApi.js';

// Step 10 when the HRMS API is configured (see hrmsApi.js). The wizard keeps everything in the browser until here;
// this panel sends it once: Check (dry run) -> Save (one transaction, all or nothing) -> Go live.
export function BackendSetupPanel({ ui, snapshot, goLiveDate, live, onLive, setStep, notify }) {
  const { Btn, Section, Pill } = ui;
  const [token, setToken] = useState(savedToken());
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState('');
  const [login, setLogin] = useState({ email: '', password: '' });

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
    setResult(out); setSaved(false);
    notify(out.errors.length ? `${out.errors.length} problem(s) found by the server` : 'Server check passed. Nothing saved yet.');
  });
  const save = () => run('save', async () => {
    const out = await submitSetup(snapshot(), { token, save: true });
    setResult(out); setSaved(Boolean(out.saved));
    notify(out.saved ? 'Company setup saved on the server' : 'Not saved: fix the problems listed');
  });
  const launch = () => run('golive', async () => {
    await goLive(goLiveDate, { token });
    onLive();
    notify('Go-live recorded on the server');
  });

  const review = result?.review;
  const clean = result && result.errors.length === 0;
  const canLive = saved && review?.can_go_live && goLiveDate && !live;

  if (!token) {
    return <Section title="Save to the HRMS server" description="Sign in to send this setup to the server. In AWS this is the Cognito sign-in; on a laptop, use the local admin.">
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
    {problem && <p className="gw-error" role="alert">{problem}</p>}
    <div className="ob-section__actions">
      <Btn icon={SearchCheck} disabled={Boolean(busy) || live} onClick={check}>{busy === 'check' ? 'Checking…' : 'Check with server'}</Btn>
      <Btn primary icon={CloudUpload} disabled={Boolean(busy) || !clean || saved || live} onClick={save}>{busy === 'save' ? 'Saving…' : saved ? 'Saved' : 'Save to server'}</Btn>
      <Btn primary icon={Rocket} disabled={Boolean(busy) || !canLive} onClick={launch}>{busy === 'golive' ? 'Going live…' : live ? 'Live' : 'Go live on server'}</Btn>
    </div>
    {result && <div className="ob-checklist" aria-live="polite">
      <div className={clean ? 'pass' : 'block'}><span>{clean ? <Check size={16} /> : <AlertCircle size={16} />}</span>
        <div><strong>{result.saved ? 'Saved' : result.dry_run ? 'Checked (nothing saved)' : 'Not saved'}</strong><p>{summarise(result)}</p></div>
        <Pill tone={clean ? 'green' : 'neutral'}>{clean ? 'No problems' : `${result.errors.length} problems`}</Pill></div>
      {result.errors.map((e, i) => <div key={`e${i}`} className="block"><span><AlertCircle size={16} /></span>
        <div><strong>{e.step}: {e.item}</strong><p>{e.message}</p></div><Btn compact onClick={() => setStep(wizardStepFor(e.step))}>Fix now</Btn></div>)}
      {review && review.issues.filter(i => i.severity === 'blocker').map((i, n) => <div key={`b${n}`} className="block"><span><AlertCircle size={16} /></span>
        <div><strong>Go-live blocker</strong><p>{i.message}</p></div><Pill>Server review</Pill></div>)}
      {result.left_for_client.map((s, i) => <div key={`l${i}`} className="pass"><span><Check size={16} /></span>
        <div><strong>{s.step}: {s.item}</strong><p>{s.message}</p></div><Pill>Later</Pill></div>)}
    </div>}
    {saved && review && !review.can_go_live && <p><small>Saved. Go-live opens when the server's blockers above are resolved.</small></p>}
  </Section>;
}
