# Test report

## Local automated verification

Verified on December 11, 2026 on Windows with Node.js 24.16.0, npm 11.13.0, and Chromium.

| Command | Result |
| --- | --- |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd test` | 13 passed, 0 failed |
| `npm.cmd run test:coverage` | 13 passed, 0 failed |
| `npm.cmd run test:ui` | 2 passed, 0 failed |
| `npm.cmd run build` | Passed |

There is no separate frontend unit-test command configured; frontend behavior is exercised by the Playwright browser suite. The API regression test for admin search/filtering failed before implementation by returning all managed events, then passed after the endpoint and UI were updated. The targeted admin browser test also failed before the filter controls existed and passed afterward.

During final review, the admin browser test exposed an ambiguous global event-name locator after the search field was added, and a no-match search showed the misleading empty state “No events yet.” The test now scopes the locator to the filter form and verifies the contextual no-results state and clear-filter behavior; the UI now explains that no events match. The final browser suite passed.

## Automated acceptance checks

The HTTP tests cover registration, login, role enforcement, authenticated routes, event CRUD, invalid event fields, code uniqueness, admin and member search/filtering, seat replacement protection, date and price filtering, ticket validation, started events, concurrent purchases, historical pricing, booking ownership, cancellation timing and concurrent duplicate cancellation. A separate test closes and reopens a disk-backed database and verifies that the user, booking and seat counts persist.

The browser tests exercise real HTTP requests against a seeded disk-backed database. The member flow registers, filters, books every remaining seat, verifies the sold-out state, cancels, signs back in and verifies restored inventory on mobile. The admin flow creates an event, edits it, verifies matched and unmatched searches and clearing filters, checks the expanded filters do not overflow at a 390px viewport, adds seats and removes the event.

## Coverage

Line, branch, and function coverage from `npm.cmd run test:coverage`:

| Scope | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| All instrumented files | 85.23% | 85.10% | 88.54% |
| `server/app.ts` | 91.18% | 85.71% | 83.33% |
| `server/auth.ts` | 78.50% | 85.19% | 88.89% |
| `server/bookings.ts` | 100.00% | 74.07% | 100.00% |
| `server/database.ts` | 49.00% | 72.22% | 53.33% |
| `server/events.ts` | 98.80% | 91.14% | 100.00% |
| `server/schema.ts` | 100.00% | 100.00% | 100.00% |
| `server/validation.ts` | 90.57% | 85.19% | 100.00% |
| `src/dates.js` | 100.00% | 85.71% | 100.00% |

## Production verification

The following authenticated member/admin workflows and hosted PostgreSQL checks are historical results recorded before the backend TypeScript conversion; they were not repeated during this verification. They were recorded as completed on December 11, 2026 against the [Netlify production site](https://afterhours-event-booking.netlify.app) and its hosted Netlify Database instance running PostgreSQL 18.7. The recorded migration created the users, events and bookings tables, and an authenticated `/api/health` request returned HTTP 200.

| Role | Live browser checks | Result |
| --- | --- | --- |
| Member | Register, sign in, search by name and filter by venue and price, book the final seats, see that booking is disabled for a sold-out event, cancel, see the cancelled booking, and verify the seats return | Passed |
| Admin | Sign in, create an event, edit its name, add seats, verify inventory after the member cancels, and delete the test event from the catalogue | Passed |

Verification used a dedicated event, which was removed from the live catalogue at the end of the checks.

After production visibility was set to public, the homepage loaded without a Netlify account in a new Edge InPrivate window. Both the bookings and admin routes showed the app's sign-in form. Anonymous requests returned HTTP 200 for the homepage and health endpoint, and HTTP 401 for the member bookings and admin events endpoints. Netlify deploy previews remain private.

### Previously performed read-only production checks (December 11, 2026)

- Production homepage: HTTP 200; rendered title and public sign-in/join links were present.
- `GET /api/health`: HTTP 200 with `{"status":"ok"}`.
- Anonymous `GET /api/events`: HTTP 401, as expected for a protected endpoint.
- Reloaded production homepage in Chromium: no console errors or page errors observed.

Registration, login, member booking/cancellation, admin workflows, and production environment settings were not tested in this run. Those checks require credentials and/or create or change production data. This run made no production writes. The local admin-search change is uncommitted and has not been deployed.
