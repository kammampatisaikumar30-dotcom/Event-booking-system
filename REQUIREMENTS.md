# Assessment requirements checklist

## REST API and database

- [x] Build an Express REST API on Node.js and use a durable database.
- [x] Register and sign in with JWT-based authentication. Registration cannot assign administrator privileges.
- [x] Protect event catalogue, search, booking and cancellation endpoints.
- [x] Allow administrators to create, update, remove events and add seats.
- [x] Return upcoming events and search by name, venue, category, date range and price range.
- [x] Store the event ID, unique code, name, venue, category, start time, price and seats available.
- [x] Reject duplicate event codes on creation and update.
- [x] Validate ticket counts, reject bookings for started or sold-out events and prevent overselling during concurrent requests.
- [x] Persist the user, event, count, price at booking time, timestamp and status with each booking.
- [x] List only the signed-in user's bookings.
- [x] Allow the owner to cancel before the event starts, restore seats and reject duplicate cancellations.
- [x] Verify data persistence across a database restart.

## React single-page application

- [x] Use HTML5, CSS3, React and Tailwind.
- [x] Include registration and sign-in screens.
- [x] Show upcoming events with search and filters.
- [x] Let members choose a ticket count and prevent booking when sold out or already started.
- [x] Show booking history and offer cancellation for eligible bookings.
- [x] Provide admin screens for creation, updates, removal and increasing seat availability.
- [x] Let administrators search and filter managed events, including past events.
- [x] Use a consistent responsive design. Verify desktop and mobile views in Chromium.

## Assessment deliverables

- [x] Begin with a new repository and a failing test milestone, then make the API tests pass.
- [x] Include AI co-author trailers and the mandatory My AI Usage section in the README.
- [x] Document local setup, the API and deployment configuration.
- [x] Include screenshots and a test report.
- [x] Create the GitHub repository and push the test and API milestones.
- [ ] Include a complete shareable AI chat export in `prompts/`.
- [x] Publish the [Netlify production site](https://afterhours-event-booking.netlify.app) and verify the hosted PostgreSQL connection.
- [x] Verify in an incognito window that reviewers can open the production site without a Netlify account and that member and admin routes require app sign-in.
- [x] Verify live member registration, sign-in, search, ticket booking, sold-out protection, cancellation and seat restoration.
- [x] Verify live admin sign-in, event creation, edits, adding seats and removal from the member catalogue.
