import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from './api';
import { FilterBar, filterQuery, initialFilters, useList } from './events';
import { categories, dateLabel, Empty, Modal, money, Notice, useMutation } from './ui';

function localTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return adjusted.toISOString().slice(0, 16);
}

const initialValues = event => ({
  code: event?.code || '', name: event?.name || '', venue: event?.venue || '',
  category: event?.category || '', startsAt: localTime(event?.startsAt),
  price: event ? String(event.priceCents / 100) : '', seats: '',
});

function EventForm({ event, onClose, token, onSuccess }) {
  const initial = initialValues(event);
  const { submit, busy, error } = useMutation(data => {
    const options = Object.fromEntries(data);
    const body = {};
    for (const key of ['code', 'name', 'venue', 'category']) {
      if (!event || options[key] !== initial[key]) body[key] = options[key];
    }
    if (!event || options.startsAt !== initial.startsAt) body.startsAt = new Date(options.startsAt).toISOString();
    if (!event || options.price !== initial.price) body.priceCents = Math.round(Number(options.price) * 100);
    if (!event) body.seats = Number(options.seats);
    if (event && !Object.keys(body).length) return Promise.resolve(event);
    return api(event ? '/events/' + event.id : '/events', { token, method: event ? 'PUT' : 'POST', body });
  }, onSuccess);

  return <Modal title={event ? 'Edit event' : 'Add event'} onClose={onClose}>
    <form onSubmit={submit} className="form-stack">
      <div className="field-pair">
        <label>Event code<input name="code" defaultValue={initial.code} maxLength={40} required /></label>
        <label>Category<input name="category" list="categories" defaultValue={initial.category} maxLength={60} required /></label>
        <datalist id="categories">{categories.map(category => <option key={category} value={category} />)}</datalist>
      </div>
      <label>Event name<input name="name" defaultValue={initial.name} maxLength={140} required /></label>
      <label>Venue<input name="venue" defaultValue={initial.venue} maxLength={140} required /></label>
      <label>Start date and time (local)<input name="startsAt" type="datetime-local" defaultValue={initial.startsAt} required /></label>
      <div className="field-pair">
        <label>Ticket price (₹)<input type="number" name="price" min="0" max="1000000" step="0.01" defaultValue={initial.price} required /></label>
        {!event && <label>Available seats<input name="seats" type="number" min="0" max="1000000" step="1" defaultValue={initial.seats} required /></label>}
      </div>
      <Notice error={error} />
      <button className="button primary" type="submit" disabled={busy}>{busy ? 'Saving…' : event ? 'Save changes' : 'Create event'}</button>
    </form>
  </Modal>;
}

function ManageDialog({ action, event, token, onClose, onSuccess }) {
  const adding = action === 'seats';
  const { submit, busy, error } = useMutation(data => api('/events/' + event.id + (adding ? '/add-seats' : ''), {
    token, method: adding ? 'POST' : 'DELETE', body: adding ? { seats: Number(data.get('seats')) } : undefined,
  }), onSuccess);
  return <Modal title={adding ? 'Add seats' : 'Delete event?'} onClose={onClose}>
    <form onSubmit={submit} className="form-stack">
      <p className="muted">{adding ? event.name + ' currently has ' + event.seats + ' available seats.' :
        event.name + ' will disappear from upcoming events. Existing bookings will remain in booking history.'}</p>
      {adding && <label>Seats to add<input name="seats" type="number" min="1" max="1000000" step="1" required /></label>}
      <Notice error={error} />
      <button className={'button ' + (adding ? 'primary' : 'danger')} type="submit" disabled={busy}>
        {busy ? 'Saving…' : adding ? 'Add seats' : 'Delete event'}
      </button>
    </form>
  </Modal>;
}

export function Admin({ token, now }) {
  const [revision, refresh] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [message, setMessage] = useState('');
  const [filters, setFilters] = useState(initialFilters);
  const query = filterQuery(filters);
  const path = '/events/manage' + (query.size ? '?' + query : '');
  const { items, error, loading } = useList(path, token, revision);
  const hasFilters = Object.values(filters).some(Boolean);
  function done(result) {
    const name = result.name || dialog.event.name;
    const text = { create: 'Created ', edit: 'Updated ', seats: 'Added seats to ', delete: 'Deleted ' };
    setMessage(text[dialog.action] + name + '.');
    setDialog(null);
    refresh(value => value + 1);
  }
  const close = () => setDialog(null);

  return <section className="internal-page">
    <div className="page-heading action-heading"><div><h1>Manage events</h1><p>Create events, edit details and manage ticket availability.</p></div>
      <button type="button" className="button primary" onClick={() => setDialog({ action: 'create' })}><Plus size={18} /> Add event</button>
    </div>
    <FilterBar selected={filters} onApply={setFilters} />
    <Notice>{message}</Notice>
    <Notice error={error} />
    {error && <button type="button" className="button secondary" onClick={() => refresh(value => value + 1)}>Retry</button>}
    {loading && <p className="muted" role="status">Loading events…</p>}
    {!loading && !error && !items.length && <Empty title={hasFilters ? 'No events found' : 'No events yet'}>
      {hasFilters ? 'Try a different search or clear your filters.' : 'Use Add event to publish your first event.'}
    </Empty>}
    <div className="admin-list">
      {items.map(event => <article className="admin-row" key={event.id}>
        <div><h2>{event.name}</h2><p className="muted detail">{event.code} · {event.category} · {dateLabel(event.startsAt)}</p></div>
        <p className="admin-inventory">{money(event.priceCents)} · {event.seats} available {Date.parse(event.startsAt) <= now && '· Started'}</p>
        <div className="flex flex-wrap gap-2">
          <button className="button secondary compact" type="button" aria-label={'Edit ' + event.name} onClick={() => setDialog({ action: 'edit', event })}><Pencil size={14} /> Edit</button>
          <button className="button secondary compact" type="button" aria-label={'Add seats to ' + event.name} onClick={() => setDialog({ action: 'seats', event })}><Plus size={15} /> Add seats</button>
          <button className="icon-button remove-button" type="button" aria-label={'Delete ' + event.name} onClick={() => setDialog({ action: 'delete', event })}><Trash2 size={17} /></button>
        </div>
      </article>)}
    </div>
    {dialog && (dialog.action === 'create' || dialog.action === 'edit' ?
      <EventForm event={dialog.event} token={token} onClose={close} onSuccess={done} /> :
      <ManageDialog {...dialog} token={token} onClose={close} onSuccess={done} />)}
  </section>;
}
