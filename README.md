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

This project used AI assistance. The Git history provides commit messages and co-author trailers, but does not establish who wrote every line or performed every review and test.

### Initial implementation

I used OpenAI Codex for the first version on a friend's laptop. The first seven commits use the configured Git author and committer identity `Saikumar` and each includes a `Co-authored-by` trailer naming OpenAI Codex. These identity fields reflect the configured Git metadata; they do not identify who physically wrote each line. The commit messages attribute the initial acceptance tests, API, React app, deployment work, production checks, branding, and repository-link update to Codex-assisted work.

### Later work in the main Git history

The subsequent 11 main-history commits dated December 11, 2026 use `Kammampati Saikumar` as author and committer. Each includes a `Co-authored-by` trailer naming GitHub Copilot. Their changes cover npm setup, local-time date filtering, a browser assertion, seat-count protection, the backend TypeScript conversion, booking-invariant comments, and setup, test-report, and AI-history documentation.

Five of those commits also include a `Co-authored-by` trailer naming Claude: the local-time date test and fix, browser status assertion, and seat-count regression test and fix. Their messages say the date and seat issues came from Claude review. This repository's earlier AI usage notes also record Claude for planning, code review, and diagnosing bugs. The GitHub commit API associates the later commits with the `kammampatisaikumar30-dotcom` account; the AI names above are co-author trailers, not the commit's author or committer fields.

### Evidence limits and personal contribution

Co-author trailers and commit messages document attribution and claimed work; they do not prove who composed particular commit-message lines or implementation lines. The test report records test and production-check results, but does not independently identify who ran each check. The `prompts/` folder contains no conversation exports, so prompts and the exact division of work cannot be independently checked.

I independently defined the project requirements, made technical decisions, and guided the overall development process. I reviewed the generated code, identified issues, debugged problems, and verified functionality by running API tests, browser tests, type checks, and production builds. I also assisted with implementation and fixes when needed.

I used AI tools as development assistants, but I remained involved in evaluating the output, deciding what changes were needed, and checking whether the implementation met the project requirements.

See [the available AI-history records](prompts/) for the commit-based summary and export status.

## My reflection

Defining the requirements and making technical decisions gave the project direction. I used AI tools to assist development while staying involved in reviewing generated code, identifying issues, guiding fixes, and checking the results against the requirements with API tests, browser tests, type checks, and production builds. This kept the decisions about the project and acceptance of its results with me.
