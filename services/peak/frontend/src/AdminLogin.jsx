import { useState } from 'react';
import { ArrowRight, Command, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { createDemoSession, storeDemoSession } from './demoAdminSession.js';
import './adminLogin.css';

export function AdminLogin({ onSignIn, expired = false }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const submit = event => {
    event.preventDefault();
    try {
      const session = createDemoSession(username, password);
      let warning = '';
      try { storeDemoSession(session); }
      catch { warning = 'Browser storage is unavailable. This demo sign-in will end when you refresh.'; }
      setPassword(''); onSignIn(session, warning);
    } catch (problem) { setError(problem.message); }
  };
  return <main className="admin-login">
    <section className="admin-login-story" aria-label="Peak platform administration">
      <div className="admin-login-brand"><span><Command size={25} /></span><div><strong>Peak</strong><small>PLATFORM ADMIN</small></div></div>
      <div className="admin-login-intro"><span className="eyebrow">ONE PLACE TO BEGIN</span><h1>A considered start.<br />For every workspace.</h1><p>Configure client workspaces, prepare administrator invitations and keep each new beginning in view.</p></div>
      <footer>Peak platform operations<span>Independent client workspaces.</span></footer>
    </section>
    <section className="admin-login-entry"><div className="admin-login-card">
      <span className="admin-login-icon"><LockKeyhole size={22} /></span>
      <p className="eyebrow">PLATFORM ACCESS</p><h2>Welcome back.</h2><p className="admin-login-description">Sign in to the Peak admin portal.</p>
      {expired && <p className="admin-login-notice" role="status">Your demo session ended. Please sign in again.</p>}
      <form onSubmit={submit} aria-label="Peak admin sign in">
        <label htmlFor="admin-username">Username</label><input id="admin-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={event => { setUsername(event.target.value); setError(''); }} />
        <label htmlFor="admin-password">Password</label><div className="admin-login-password"><input id="admin-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} aria-invalid={Boolean(error)} aria-describedby={error ? 'admin-login-error' : undefined} onChange={event => { setPassword(event.target.value); setError(''); }} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
        {error && <p id="admin-login-error" className="admin-login-error" role="alert">{error}</p>}
        <button className="admin-login-submit" type="submit">Sign in<ArrowRight size={17} /></button>
      </form>
      <p className="admin-login-demo">Demo sign-in only. Production authentication is not connected.</p>
    </div><p className="admin-login-support">For platform operators. Client sign-in stays in its own workspace.</p></section>
  </main>;
}
