import { useEffect, useState } from 'react';
import { ArrowRight, Search, SlidersHorizontal, Ticket } from 'lucide-react';
import { api } from './api';
import { categories, Empty, EventDetails, EventImage, Hero, Modal, money, Notice, useMutation } from './ui';
import { dayBound } from './dates';

export const initialFilters = { name: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' };
const filterFields = [
  ['venue', 'Venue', 'text'], ['from', 'From date', 'date'], ['to', 'To date', 'date'],
  ['minPrice', 'Min price (₹)', 'number'], ['maxPrice', 'Max price (₹)', 'number'],
];

export function filterQuery(filters) {
  const values = Object.entries(filters).map(([key, value]) => [
    key,
    (key === 'from' || key === 'to') ? dayBound(value.trim(), key === 'to') : value.trim(),
  ]);
  return new URLSearchParams(values.filter(([, value]) => value));
}

export function useList(path, token, revision) {
  const [state, setState] = useState({ loading: true, items: [], error: '' });
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, items: [], error: '' });
    api(path, { token, signal: controller.signal }).then(
      items => { if (!controller.signal.aborted) setState({ loading: false, items, error: '' }); },
      error => { if (!controller.signal.aborted) setState({ loading: false, items: [], error: error.message }); },
    );
    return () => controller.abort();
  }, [path, token, revision]);
  return state;
}

export function FilterBar({ selected, onApply }) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState(selected);
  const choiceList = [...new Set([...categories, selected.category].filter(Boolean))];
  const hasFilters = Object.values(selected).some(Boolean);
  function change(key, value) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }
  function choose(category) {
    change('category', category);
    onApply({ ...selected, category });
  }
  return <form className="filter-form" onSubmit={event => { event.preventDefault(); onApply(draft); }}>
    <div className="search-row">
      <label className="search-box"><Search size={19} /><span className="sr-only">Event name</span>
        <input placeholder="Event name" value={draft.name} onChange={event => change('name', event.target.value)} />
      </label>
      <button className="button secondary" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <SlidersHorizontal size={17} /> Filters
      </button>
      <button className="button primary" type="submit">Search</button>
    </div>
    {expanded && <div className="filter-fields">
      <label>Category<input value={draft.category} onChange={event => change('category', event.target.value)} placeholder="Any category" /></label>
      {filterFields.map(([key, label, type]) => <label key={key}>{label}
        <input type={type} value={draft[key]} onChange={event => change(key, event.target.value)}
          {...(type === 'number' ? { min: 0, step: '0.01' } : {})} />
      </label>)}
    </div>}
    <div className="filter-chips" aria-label="Filter by category">
      {[['', 'All events'], ...choiceList.map(value => [value, value])].map(([value, label]) =>
        <button type="button" className="chip" aria-pressed={selected.category === value} key={label} onClick={() => choose(value)}>
          {label}{value && categories.includes(value) ? value === 'Sports' || value === 'Theatre' ? '' : 's' : ''}
        </button>,
      )}
      {hasFilters && <button type="button" className="text-button" onClick={() => { setDraft(initialFilters); onApply(initialFilters); }}>Clear filters</button>}
    </div>
  </form>;
}

function TicketDialog({ event, token, onClose, onSuccess }) {
  const [quantity, setQuantity] = useState('1');
  const { submit, error, busy } = useMutation(
    data => api('/events/' + event.id + '/book', { token, method: 'POST', body: { tickets: Number(data.get('tickets')) } }),
    onSuccess,
  );
  return <Modal title="Book tickets" onClose={onClose}>
    <form className="form-stack" onSubmit={submit}>
      <div className="dialog-event"><strong>{event.name}</strong><EventDetails event={event} /></div>
      <label>Number of tickets
        <input type="number" name="tickets" min="1" max={event.seats} step="1" value={quantity}
          onChange={change => setQuantity(change.target.value)} required />
      </label>
      <div className="order-total"><span>Total</span><strong>{money(event.priceCents * Number(quantity))}</strong></div>
      <Notice error={error} />
      <button className="button primary" type="submit" disabled={busy}>{busy ? 'Booking…' : 'Confirm booking'} <ArrowRight size={17} /></button>
    </form>
  </Modal>;
}

function EventCard({ event, now, onBook }) {
  const started = Date.parse(event.startsAt) <= now;
  return <article className="event-card">
    <div className="card-cover"><EventImage event={event} /><span className="category-tag">{event.category}</span></div>
    <div className="card-content">
      <div><h3>{event.name}</h3><EventDetails event={event} /></div>
      <div className="availability">
        <Ticket size={16} /> {started ? 'Started' : event.seats === 0 ? 'Sold out' : event.seats + ' seats available'}
      </div>
      <div className="card-bottom">
        <div><strong>{money(event.priceCents)}</strong><span> / ticket</span></div>
        <button className="button primary compact" type="button" disabled={started || !event.seats} onClick={() => onBook(event)}>
          Book <ArrowRight size={15} />
        </button>
      </div>
    </div>
  </article>;
}

export function Events({ token, now }) {
  const [filters, setFilters] = useState(initialFilters);
  const [revision, refresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const query = filterQuery(filters);
  const path = query.size ? '/events/search?' + query : '/events';
  const { items, error, loading } = useList(path, token, revision);
  return <>
    <Hero signedIn />
    <section id="upcoming" className="events-section">
      <div className="section-heading"><h2>Upcoming events</h2>
        {!loading && !error && <span>{items.length} {items.length === 1 ? 'event' : 'events'}</span>}
      </div>
      <FilterBar selected={filters} onApply={setFilters} />
      {confirmation && <Notice><strong>Booking confirmed.</strong> {confirmation.event.name} · {confirmation.tickets}{' '}
        {confirmation.tickets === 1 ? 'ticket' : 'tickets'}. <a href="#bookings">View your bookings</a></Notice>}
      <Notice error={error} />
      {error && <button type="button" className="button secondary" onClick={() => refresh(value => value + 1)}>Retry</button>}
      {loading && <p role="status" className="muted">Loading events…</p>}
      {!loading && !error && !items.length && <Empty title="No events found">Try a different search or clear your filters.</Empty>}
      <div className="event-grid">{items.map(event => <EventCard key={event.id} event={event} now={now} onBook={setSelected} />)}</div>
    </section>
    {selected && <TicketDialog event={selected} token={token} onClose={() => setSelected(null)} onSuccess={booking => {
      setConfirmation(booking);
      setSelected(null);
      refresh(value => value + 1);
    }} />}
  </>;
}
