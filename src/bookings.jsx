import { useState } from 'react';
import { ArrowRight, Ticket } from 'lucide-react';
import { api } from './api';
import { useList } from './events';
import { dateLabel, Empty, EventDetails, EventImage, Modal, money, Notice, useMutation } from './ui';

function CancelDialog({ selected, token, onClose, onSuccess }) {
  const { busy, error, submit } = useMutation(
    () => api('/bookings/' + selected.id + '/cancel', { token, method: 'POST' }),
    onSuccess,
  );
  return <Modal title="Cancel this booking?" onClose={onClose}>
    <form onSubmit={submit} className="form-stack">
      <p className="muted">Your {selected.tickets === 1 ? 'ticket' : 'tickets'} for {selected.event.name} will be released.</p>
      <Notice error={error} />
      <div className="flex flex-wrap gap-3">
        <button className="button secondary" type="button" onClick={onClose}>Keep booking</button>
        <button className="button danger" type="submit" disabled={busy}>{busy ? 'Cancelling…' : 'Cancel booking'}</button>
      </div>
    </form>
  </Modal>;
}

export function Bookings({ token, now }) {
  const [revision, refresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [closed, setClosed] = useState('');
  const { items, error, loading } = useList('/bookings/me', token, revision);
  return <section className="internal-page">
    <div className="page-heading"><h1>My bookings</h1><p>See your tickets and manage upcoming bookings.</p></div>
    <Notice>{closed}</Notice>
    <Notice error={error} />
    {error && <button type="button" className="button secondary" onClick={() => refresh(value => value + 1)}>Retry</button>}
    {loading && <p role="status" className="muted">Loading bookings…</p>}
    {!loading && !error && !items.length && <Empty title="No bookings yet" action={<a className="button primary" href="#events">Browse events <ArrowRight size={17} /></a>}>
      Your confirmed and cancelled bookings will appear here.
    </Empty>}
    <div className="booking-list">
      {items.map(booking => <article className="booking-card" key={booking.id}>
        <EventImage event={booking.event} className="booking-image" />
        <div className="booking-description">
          <h2>{booking.event.name}</h2>
          <EventDetails event={booking.event} />
          <p className="muted detail">Booked {dateLabel(booking.bookedAt)}</p>
          {booking.event.deleted && <p className="muted detail">Event removed from the catalogue</p>}
        </div>
        <div className="booking-actions">
          <span className={'status ' + booking.status}>{booking.status}</span>
          <div className="flex flex-wrap items-center gap-2"><Ticket size={15} /> {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} <strong>{money(booking.totalCents)}</strong></div>
          {booking.status === 'confirmed' && Date.parse(booking.event.startsAt) > now &&
            <button type="button" className="button secondary compact" onClick={() => setSelected(booking)}>Cancel booking</button>}
        </div>
      </article>)}
    </div>
    {selected && <CancelDialog selected={selected} token={token} onClose={() => setSelected(null)} onSuccess={booking => {
      setClosed('Booking for ' + booking.event.name + ' cancelled.');
      setSelected(null);
      refresh(value => value + 1);
    }} />}
  </section>;
}
