# Test report

Verified on December 10, 2026 using Node.js 26.13.0 and Chromium on Windows.

| Command | Result |
| --- | --- |
| `npm run test:coverage` | 9 passed, 0 failed |
| `npm run test:ui` | 2 passed, 0 failed |
| `npm run build` | Passed |

## Automated acceptance checks

The HTTP tests cover registration, login, role enforcement, authenticated routes, event CRUD, code uniqueness, date and price filtering, ticket validation, started events, concurrent purchases, historical pricing, booking ownership, cancellation timing and concurrent duplicate cancellation. A separate test closes and reopens a disk-backed database and verifies that the user, booking and seat counts persist.

The browser tests exercise real HTTP requests against a seeded disk-backed database. The member flow registers, filters, books every remaining seat, verifies the sold-out state, cancels, signs back in and verifies restored inventory on mobile. The admin flow creates an event, edits it, adds seats and removes the event.

## Backend coverage

| Scope | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| All instrumented files | 86.50% | 87.43% | 88.89% |
| Booking service | 100% | 100% | 100% |
| Event service | 93.98% | 89.47% | 96.97% |

These results cover the local database and browser integration. Hosted PostgreSQL and the production URL require a separate deployment smoke test.
