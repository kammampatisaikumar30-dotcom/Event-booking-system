import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, LogOut, Ticket } from 'lucide-react';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import { api, readSession, saveSession } from './api';
import { Admin } from './admin';
import { Bookings } from './bookings';
import { Events } from './events';
import { Hero, Notice, useMutation } from './ui';
import './style.css';

function currentRoute() {
  return location.hash.slice(1) || 'events';
}

function Header({ session, route, onSignOut }) {
  const admin = session?.user.role === 'admin';
  return <header className="site-header">
    <div className="shell header-layout">
      <a href="#events" className="brand"><span className="brand-icon"><Ticket size={21} /></span> afterhours<span className="brand-period">.</span></a>
      {session && <nav aria-label="Main navigation">
        <a href="#events" aria-current={route === 'events' || route === 'upcoming' ? 'page' : undefined}>Explore</a>
        <a href="#bookings" aria-current={route === 'bookings' ? 'page' : undefined}>My bookings</a>
        {admin && <a href="#admin" aria-current={route === 'admin' ? 'page' : undefined}>Admin</a>}
      </nav>}
      <div className="header-actions">
        {session ? <>
          <span className="user-name" title={session.user.name}>{session.user.name}</span>
          <button className="icon-button" onClick={onSignOut} type="button" aria-label="Sign out" title="Sign out"><LogOut size={19} /></button>
        </> : <>
          <a className="button secondary compact" href="#login">Sign in</a>
          <a className="button primary compact join-link" href="#register">Join</a>
        </>}
      </div>
    </div>
  </header>;
}

function AuthForm({ register, onSuccess }) {
  const { submit, error, busy } = useMutation(
    data => api('/auth/' + (register ? 'register' : 'login'), { method: 'POST', body: Object.fromEntries(data) }),
    onSuccess,
  );
  return <section className="auth-section">
    <div className="auth-image" aria-hidden="true"></div>
    <div className="auth-panel">
      <h1>{register ? 'Create an account' : 'Sign in'}</h1>
      <p className="muted">{register ? 'Find upcoming events and book your tickets.' : 'Explore events and access your bookings.'}</p>
      <form onSubmit={submit} className="form-stack">
        {register && <label>Name<input name="name" autoComplete="name" required maxLength={100} placeholder="Your name" /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>
        <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
          required minLength={register ? 8 : 1} maxLength={128} aria-describedby={register ? 'password-help' : undefined} /></label>
        {register && <small className="muted" id="password-help">Use at least 8 characters.</small>}
        <Notice error={error} />
        <button className="button primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></button>
      </form>
      <p className="auth-switch">{register ? 'Already have an account?' : 'New to Afterhours?'}{' '}
        <a href={register ? '#login' : '#register'}>{register ? 'Sign in' : 'Create an account'}</a></p>
    </div>
  </section>;
}

function App() {
  const [session, setSession] = useState(readSession);
  const [route, setRoute] = useState(currentRoute);
  const [now, setNow] = useState(Date.now);
  const [expired, setExpired] = useState(false);

  function updateSession(value) {
    saveSession(value);
    setSession(value);
    setExpired(false);
    location.hash = value ? 'events' : 'login';
  }

  useEffect(() => {
    const change = () => {
      const destination = currentRoute();
      setRoute(destination);
      if (destination !== 'upcoming') window.scrollTo(0, 0);
    };
    const expire = () => {
      saveSession(null);
      setSession(null);
      setExpired(true);
      location.hash = 'login';
    };
    window.addEventListener('hashchange', change);
    window.addEventListener('session-expired', expire);
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      window.removeEventListener('hashchange', change);
      window.removeEventListener('session-expired', expire);
      clearInterval(timer);
    };
  }, []);

  const activeRoute = !session && (route === 'bookings' || route === 'admin') ? 'login' : route;
  let page;
  if (!session && ['login', 'register'].includes(activeRoute)) {
    page = <AuthForm key={activeRoute} register={activeRoute === 'register'} onSuccess={updateSession} />;
  } else if (!session) {
    page = <Hero signedIn={false} />;
  } else if (activeRoute === 'bookings') {
    page = <Bookings token={session.token} now={now} />;
  } else if (activeRoute === 'admin' && session.user.role === 'admin') {
    page = <Admin token={session.token} now={now} />;
  } else {
    page = <Events token={session.token} now={now} />;
  }

  return <>
    <Header session={session} route={activeRoute} onSignOut={() => updateSession(null)} />
    <main className="shell">{expired && <Notice>Your session expired. Sign in to continue.</Notice>}{page}</main>
    <footer className="site-footer"><div className="shell"><span>Afterhours</span><span>Built by Saikumar</span></div></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
