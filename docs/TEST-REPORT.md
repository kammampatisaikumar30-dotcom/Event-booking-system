# Test report

Local verification began on December 10, 2026. Verification was rerun on December 11, 2026 using Node.js 24.16.0 on Windows. Browser checks used Chromium.

| Command | Result |
| --- | --- |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd test` | 11 passed, 0 failed |
| `npm.cmd run test:coverage` | 11 passed, 0 failed |
| `npm run test:ui` | 2 passed, 0 failed |
| `npm run build` | Passed |

## Automated acceptance checks

The HTTP tests cover registration, login, role enforcement, authenticated routes, event CRUD, code uniqueness, seat replacement protection, date and price filtering, ticket validation, started events, concurrent purchases, historical pricing, booking ownership, cancellation timing and concurrent duplicate cancellation. A separate test closes and reopens a disk-backed database and verifies that the user, booking and seat counts persist.

The browser tests exercise real HTTP requests against a seeded disk-backed database. The member flow registers, filters, books every remaining seat, verifies the sold-out state, cancels, signs back in and verifies restored inventory on mobile. The admin flow creates an event, edits it, adds seats and removes the event.

## Backend coverage

| Scope | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| All instrumented files | 83.73% | 83.58% | 86.32% |
| Booking service | 100% | 74.07% | 100% |
| Event service | 95.06% | 89.33% | 96.97% |

## Production verification

These production checks were completed before the backend TypeScript conversion. Verified on December 11, 2026 against the [Netlify production site](https://afterhours-event-booking.netlify.app) and its hosted Netlify Database instance running PostgreSQL 18.7. The production migration created the users, events and bookings tables. An authenticated request to `/api/health` returned HTTP 200.

| Role | Live browser checks | Result |
| --- | --- | --- |
| Member | Register, sign in, search by name and filter by venue and price, book the final seats, see that booking is disabled for a sold-out event, cancel, see the cancelled booking, and verify the seats return | Passed |
| Admin | Sign in, create an event, edit its name, add seats, verify inventory after the member cancels, and delete the test event from the catalogue | Passed |

Verification used a dedicated event, which was removed from the live catalogue at the end of the checks.

After production visibility was set to public, the homepage loaded without a Netlify account in a new Edge InPrivate window. Both the bookings and admin routes showed the app's sign-in form. Anonymous requests returned HTTP 200 for the homepage and health endpoint, and HTTP 401 for the member bookings and admin events endpoints. Netlify deploy previews remain private.
