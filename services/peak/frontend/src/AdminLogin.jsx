import { useState } from 'react';
import { Command, Eye, EyeOff } from 'lucide-react';
import { AdminLottieVisual } from './AdminLottieVisual.jsx';
import { AdminProfileIcon } from './AdminProfileIcon.jsx';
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
    <AdminLottieVisual />
    <section className="admin-login-entry" aria-label="Peak platform administration">
      <div className="admin-login-brand"><span><Command size={22} /></span><strong>Peak</strong><span className="admin-login-brand-label">Admin</span></div>
      <div className="admin-login-card">
        <AdminProfileIcon />
        <h1>Welcome back.</h1><p className="admin-login-description">Sign in to Peak admin.</p>
        {expired && <p className="admin-login-notice" role="status">Your demo session ended. Please sign in again.</p>}
        <form onSubmit={submit} aria-label="Peak admin sign in">
          <label htmlFor="admin-username">Username</label><input id="admin-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Enter your username" required value={username} onChange={event => { setUsername(event.target.value); setError(''); }} />
          <label htmlFor="admin-password">Password</label><div className="admin-login-password"><input id="admin-password" name="password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" required value={password} aria-invalid={Boolean(error)} aria-describedby={error ? 'admin-login-error' : undefined} onChange={event => { setPassword(event.target.value); setError(''); }} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
          {error && <p id="admin-login-error" className="admin-login-error" role="alert">{error}</p>}
          <button className="admin-login-submit" type="submit">Sign in</button>
        </form>
        <p className="admin-login-demo">Demo access · For platform administrators.</p>
      </div>
      <footer className="admin-login-footer"><span>Peak platform</span></footer>
    </section>
  </main>;
}
