import { useState } from 'react';
import { AlertCircle, Database, LogIn } from 'lucide-react';
import { signIn } from './hrmsApi.js';

// PEAKHRMS-221: shown in place of the wizard until the setup has been read from the database.
export function ServerSetupGate({ state, message, onSignedIn, onRetry, ui }) {
  const { Btn, Section } = ui;
  const [login, setLogin] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  if (state === 'loading') {
    return <Section title="Reading the company setup from the database" description="One moment: the screens show only what is saved on the HRMS server." />;
  }
  if (state === 'error') {
    return <Section title="The HRMS server could not be read" description={message || 'Check that the server is running, then try again.'}
      actions={<Btn primary icon={Database} onClick={onRetry}>Try again</Btn>} />;
  }
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setProblem('');
    try { await signIn(login.email.trim(), login.password); setLogin({ email: '', password: '' }); onSignedIn(); }
    catch (error) { setProblem(error?.message || 'Sign-in failed.'); }
    finally { setBusy(false); }
  };
  return <Section title="Sign in to the HRMS server" description="Company setup is read from and saved to the database. In AWS this is the Cognito sign-in; on a laptop, use the local setup admin.">
    <form className="ob-modal__fields" onSubmit={submit}>
      {problem && <p className="gw-error" role="alert"><AlertCircle size={14} /> {problem}</p>}
      <label><span>Work email<em>*</em></span><input type="email" required autoComplete="username" value={login.email} onChange={e => setLogin({ ...login, email: e.target.value })} /></label>
      <label><span>Password<em>*</em></span><input type="password" required autoComplete="current-password" value={login.password} onChange={e => setLogin({ ...login, password: e.target.value })} /></label>
      <Btn type="submit" primary icon={LogIn} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Btn>
    </form>
  </Section>;
}

export function ServerErrors({ errors, onFix, ui }) {
  const { Btn, Section } = ui;
  if (!errors?.length) return null;
  return <Section title={`Not saved: ${errors.length} problem${errors.length === 1 ? '' : 's'}`} description="Nothing was written to the database. Fix these and press Save & continue again.">
    <div className="ob-checklist">{errors.map((e, i) => <div key={i} className="block"><span><AlertCircle size={16} /></span>
      <div><strong>{e.step}: {e.item}</strong><p>{e.message}</p></div><Btn compact onClick={() => onFix(e.step)}>Fix now</Btn></div>)}</div>
  </Section>;
}
