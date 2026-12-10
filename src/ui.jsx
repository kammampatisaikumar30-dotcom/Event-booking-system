import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, CircleAlert, MapPin, Ticket, X } from 'lucide-react';

export const categories = ['Concert', 'Conference', 'Sports', 'Theatre'];

export function Brand() {
  return <a href="#events" className="brand" aria-label="Afterhours home">
    <img className="brand-icon" src="/brand/afterhours-mark.svg" alt="" width="36" height="36" />
    <span>afterhours<span className="brand-period">.</span></span>
  </a>;
}

export function money(cents) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
}

export function dateLabel(date) {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  }).format(new Date(date));
}

const images = {
  concert: '/images/concert.jpg',
  conference: '/images/conference.jpg',
  sports: '/images/sport.jpg',
  theatre: '/images/theatre.jpg',
};

export function EventImage({ event, className = '' }) {
  return <img className={className} loading="lazy" alt="" src={images[event.category.toLowerCase()] || '/images/concert.jpg'} />;
}

export function EventDetails({ event }) {
  return <div className="event-details">
    <span><CalendarDays size={15} /> {dateLabel(event.startsAt)}</span>
    <span><MapPin size={15} /> {event.venue}</span>
  </div>;
}

export function Notice({ error, children }) {
  const message = error || children;
  if (!message) return null;
  return <div className={'notice ' + (error ? 'notice-error' : '')} role={error ? 'alert' : 'status'}>
    {error && <CircleAlert size={18} />} {message}
  </div>;
}

export function Empty({ title, children, action }) {
  return <section className="empty">
    <Ticket size={29} aria-hidden="true" />
    <h2>{title}</h2>
    <p>{children}</p>
    {action}
  </section>;
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="dialog-heading">
      <h2 id={id}>{title}</h2>
      <button className="icon-button" aria-label="Close dialog" type="button" onClick={onClose}><X size={21} /></button>
    </div>
    {children}
  </dialog>;
}

export function useMutation(action, onSuccess) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await action(new FormData(event.currentTarget));
      onSuccess(result);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit };
}

export function Hero({ signedIn }) {
  return <section className="hero">
    <div className="hero-copy">
      <h1>Make it<br /><em>a night out.</em></h1>
      <p>Live music, big games, new ideas, and stories on stage. Find something worth going out for.</p>
      <a className="button primary" href={signedIn ? '#upcoming' : '#register'}>
        {signedIn ? 'Explore events' : 'Create an account'} <ArrowRight size={18} />
      </a>
    </div>
  </section>;
}
