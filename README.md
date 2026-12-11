# <img src="public/brand/afterhours-mark.svg" alt="" width="34" height="34" /> Afterhours · Event Booking System

Afterhours is Saikumar's implementation of the Incubyte Event Ticket Booking System assessment. Members can search upcoming events, reserve available tickets and cancel their own bookings before an event starts. Administrators can create events, edit their details, add seats and remove them from the catalogue.

The React and Tailwind SPA uses an Express REST API written in strict TypeScript. Local development uses PostgreSQL via PGlite with durable files in `.data/postgres`. Set `DATABASE_URL` to use a PostgreSQL server. Netlify Functions can use either a supplied connection string or Netlify Database.

[Requirements checklist](REQUIREMENTS.md) · [Test report](docs/TEST-REPORT.md) · [GitHub repository](https://github.com/kammampatisaikumar30-dotcom/Event-booking-system)

[Public Netlify deployment](https://afterhours-event-booking.netlify.app) · App sign-in required for member and admin features

## How a booking works

1. **Find a ticket.** Sign in, search by event name and narrow the list by venue, category, date or price. The event card shows the start time and remaining seats before you open the booking form.
2. **Confirm the quantity.** If an event has three seats at ₹750 each, booking two records a ₹1,500 total and leaves one seat. The server checks that the event is still open, then saves the booking and the availability change together. If two people ask for the last seat, one succeeds and the other gets an availability message.
3. **Check or cancel the booking.** My bookings shows the original total even if an administrator changes the event price. The owner can cancel before the start time. Cancellation changes the booking status and returns the seats once.

Administrators can create events, edit details and add seats. Each event code is unique so a duplicate entry cannot overwrite an existing event. Removing an event takes it out of the catalogue and preserves its booking history.

## Design choices

The cards group the date, location, price and availability in the order a buyer needs them. Lime highlights the primary action, and a shared set of components keeps the controls familiar across member and admin pages. The single-column mobile layout leaves room for event names and venues to wrap. The Afterhours mark combines a ticket, an A and a spark, and appears in the app and browser tab.

The screen shows availability and guides the user through each action. The server checks permissions and seat counts when a request arrives, and PostgreSQL stores the result. Start with [the shared interface](src/ui.jsx), [the event rules](server/events.ts), or [the booking and cancellation rules](server/bookings.ts).

## Run locally

Use Node.js 22.12 or newer and npm. Run these commands from the repository root in PowerShell.

```powershell
npm.cmd ci
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `JWT_SECRET` in `.env` to the generated value. To enable the admin screens, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to credentials you choose. The optional `ADMIN_NAME` defaults to Saikumar. The seed command adds sample events one to six weeks ahead and creates the administrator when credentials are provided.

```powershell
npm.cmd run seed
npm.cmd run api
```

In a second terminal, run `npm.cmd run dev` and open [http://localhost:5173](http://localhost:5173). The dev server proxies requests to the API at port 3001. Register in the browser to create a member account. Sign in with the credentials supplied to the seed command for administrator access. To add only an administrator, run `npm.cmd run seed -- --admin-only`. Stop the API before seeding the local file-based database so only one process opens the same data directory.

Run `npm.cmd run typecheck` to validate the strict backend TypeScript configuration.

## REST API

Send `Authorization: Bearer <token>` for member and admin routes. Registration and login return `{ user, token }`. Public signups always receive the member role. Requests with a JSON body need `Content-Type: application/json`.

| Method | Endpoint | Access | Request |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | `name`, `email`, `password` |
| POST | `/api/auth/login` | Public | `email`, `password` |
| GET | `/api/events` | Signed in | Upcoming active events |
| GET | `/api/events/search` | Signed in | Optional `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` |
| GET | `/api/events/manage` | Admin | Active events including past events |
| POST | `/api/events` | Admin | Full event payload |
| PUT | `/api/events/:id` | Admin | Changed event fields except `seats`; changing `seats` returns 400 and must use add-seats |
| DELETE | `/api/events/:id` | Admin | Removes event from the catalogue |
| POST | `/api/events/:id/book` | Signed in | `{ "tickets": 2 }` |
| POST | `/api/events/:id/add-seats` | Admin | `{ "seats": 50 }` |
| GET | `/api/bookings/me` | Signed in | Confirmed and cancelled bookings for the caller |
| POST | `/api/bookings/:id/cancel` | Booking owner | Restores held seats before the start time |
| GET | `/api/health` | Public | Checks database connectivity |

Example event payload:

```json
{
  "code": "NIGHTSHIFT",
  "name": "Night Shift Live",
  "venue": "The Foundry, Bengaluru",
  "category": "Concert",
  "startsAt": "2027-01-22T19:00:00+05:30",
  "priceCents": 320000,
  "seats": 84
}
```

Prices are expressed in integer minor units (`priceCents` and `totalCents`), and the UI displays INR. Search price bounds accept rupees (e.g. `minPrice=500.50`). Search date bounds are inclusive and the UI sends ISO bounds for the user's local start and end of day. The UI displays event and booking dates in the browser's timezone.

Event codes are case-insensitive and stay reserved after an event is removed. Removal preserves the event details referenced by booking history. Booking and cancellation each run within a database transaction, and row locks serialize competing writes. Booking totals use the ticket price at purchase time.

## Verify and build

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:coverage
npx.cmd playwright install chromium
npm.cmd run test:ui
npm.cmd run build
```

The browser suite starts and seeds its own API and database. Set `PLAYWRIGHT_CHANNEL=chrome` to use an existing Chrome installation, or `CAPTURE_SCREENSHOTS=1` to refresh the screenshots.

## Deploy to Netlify

Import the GitHub repository into Netlify. The configuration builds to `dist` and routes `/api/*` to the Express function. Add a site environment variable `JWT_SECRET` with a fresh secret of at least 32 bytes and make it available to Functions. For Netlify Database, the platform applies the SQL migration in `netlify/database/migrations`. For an existing PostgreSQL server, provide `DATABASE_URL` to Functions and the API will initialize the schema. If you want demonstration events, set `SEED_DEMO_EVENTS=true` before the first deploy.

To create a production administrator using a writable PostgreSQL connection, set your private `DATABASE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the local environment and run `npm.cmd run seed -- --admin-only`. If Netlify provides a read-only connection for your account, supply `BOOTSTRAP_ADMIN_EMAIL` and the secret `BOOTSTRAP_ADMIN_PASSWORD` for one production deploy. Trigger `/api/health` to create the administrator, then publish again without the bootstrap variables. Keep deployment and admin secrets in a secret manager or an ignored local environment file.

After deployment, confirm `/api/health` returns `{"status":"ok"}` and exercise the member and admin workflows with test data.

## Screenshots

### Upcoming events

![Desktop view showing upcoming events and filters](docs/screenshots/upcoming-events.png)

### My bookings

![Member booking and cancellation controls](docs/screenshots/my-bookings.png)

### Event administration

![Admin event list with editing, seat management and removal controls](docs/screenshots/admin-events.png)

[Mobile event catalogue](docs/screenshots/mobile-events.png). Photography from [Unsplash](https://unsplash.com/license).

## My AI Usage

OpenAI Codex was the AI tool used for this implementation. It extracted the requirements, drafted the initial failing acceptance suite, implemented the Express services and React interface, and ran API and browser verification. It also generated the initial documentation, captured screenshots using Playwright, and created Git milestones with AI co-author trailers. Implementation and verification work described here was performed by Codex.

Claude was used for planning, code review and diagnosing bugs. GitHub Copilot made these fixes in the repository, including the npm configuration, local-time date bounds, reliable browser status assertion, seat-count protection and TypeScript backend conversion.

The test-first workflow made it possible to check concrete business rules before the feature code existed. HTTP assertions caught integration issues that a review of isolated functions would have missed, and exercising both user roles in Chromium validated that the browser and API agreed about changes to seats and bookings. The assistant's output still required verification through executable tests, screenshot review and deployment checks. See [prompts](prompts/) for the chat-history deliverable status.

## My reflection

TODO: written by Saikumar
