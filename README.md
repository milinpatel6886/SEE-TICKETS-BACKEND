# 🎟️ Event Ticketing Platform — Backend

> **Enterprise-grade event management, ticket issuing, QR scanning, payment processing, influencer recruitment, and analytics — all in one REST API.**

Built with **Node.js + Express + MongoDB (Mongoose)**. Payments via **Razorpay**. Tickets delivered as **PDF + QR code** via email/SMS. Influencer invites issued as complimentary tickets with zero-config automation.

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Project Structure](#project-structure)
3. [User Roles](#user-roles)
4. [Feature Modules](#feature-modules)
   - [Authentication](#1-authentication)
   - [Event Management (Organizer)](#2-event-management-organizer)
   - [Event Media](#3-event-media)
   - [Artists](#4-artists)
   - [Event Schedules](#5-event-schedules)
   - [Event Guides](#6-event-guides)
   - [Ticket Categories](#7-ticket-categories)
   - [Public Event Discovery](#8-public-event-discovery)
   - [Bookings & Payments](#9-bookings--payments)
   - [Tickets (Client)](#10-tickets-client)
   - [QR Scanning System](#11-qr-scanning-system)
   - [Influencer Recruitment ✨ New](#12-influencer-recruitment-)
   - [Organizer Reports](#13-organizer-reports)
   - [Admin Panel](#14-admin-panel)
   - [Notifications](#15-notifications)
   - [Scheduled Jobs](#16-scheduled-jobs)
5. [API Reference — All Endpoints](#api-reference--all-endpoints)
6. [Data Models](#data-models)
7. [Security](#security)
8. [Environment Variables](#environment-variables)
9. [Getting Started](#getting-started)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js ≥ 18 |
| Framework | Express 4 |
| Database | MongoDB via Mongoose 8 |
| Auth | JWT (access + refresh tokens) |
| Payments | Razorpay |
| Email | Nodemailer (SMTP — Gmail / SendGrid / Mailtrap) |
| PDF Generation | PDFKit |
| QR Codes | `qrcode` package |
| File Uploads | Multer (local disk, organised by folder) |
| Scheduling | node-cron |
| Reports / Export | ExcelJS + json2csv |
| Security | Helmet, express-rate-limit, express-mongo-sanitize |
| Validation | express-validator |

---

## Project Structure

```
src/
├── app.js                  # Express app setup, middleware, rate limits
├── server.js               # HTTP server entry point
├── config/
│   └── constants.js        # All enums and status codes (roles, statuses, etc.)
├── controllers/
│   ├── admin/              # Super-admin management controllers
│   ├── artist/             # Artist profile controllers
│   ├── auth/               # Register / login / refresh / logout
│   ├── client/             # Ticket viewing and PDF download
│   ├── event/              # Event CRUD, media, schedules, guides
│   ├── influencer/         # Public influencer form submission
│   └── organizer/          # Bookings, ticket categories, reports, influencer review
│       └── scanner/        # Scanner management
├── jobs/
│   └── reminderJob.js      # Cron job for ticket reminder emails
├── middleware/
│   ├── auth.js             # protect, restrictTo, protectScanner
│   ├── errorHandler.js     # Global error handler
│   ├── upload.js           # Multer configuration
│   └── validate.js         # express-validator result handler
├── models/
│   ├── booking/            # Booking
│   ├── event/              # Event, EventSchedule, EventGuide, EventArchive
│   ├── influencer/         # InfluencerInvite, InfluencerApplication
│   ├── notification/       # Notification
│   ├── scanner/            # ScannerInvitation, ScanLog
│   ├── tickets/            # Ticket, TicketCategory, TicketScanner, TicketReminder
│   └── user/               # User
├── routes/                 # One file per role/feature area
├── services/
│   ├── emailService.js     # SMTP send wrapper
│   ├── emailTemplates.js   # All HTML email templates
│   ├── notificationService.js  # Notification dispatch + logging
│   ├── paymentService.js   # Razorpay order + verification
│   └── ticketService.js    # Ticket generation (QR + PDF + email)
├── utils/
│   ├── ApiError.js         # Typed HTTP error class
│   ├── ApiResponse.js      # Consistent JSON response wrapper
│   ├── asyncHandler.js     # try/catch wrapper for async controllers
│   ├── pdfTicketGenerator.js  # PDFKit ticket layout
│   ├── qrUtils.js          # QR generation + booking ID generator
│   └── seed.js             # Database seeder
└── validators/             # express-validator schemas per feature
```

---

## User Roles

| Role | Description |
|---|---|
| `client` | Regular user who browses events and buys tickets |
| `organizer` | Creates and manages events, reviews influencer applications |
| `scanner` | Venue staff who scan QR codes at the gate (not a User account — separate token) |
| `super_admin` | Platform-wide management: users, events, analytics, notifications |

---

## Feature Modules

---

### 1. Authentication

Handles registration, login, JWT issuance, token refresh, and "who am I" lookup.

**How it works:**
- Users register with name, email, and password (bcrypt hashed).
- On login, two tokens are issued: a short-lived **access token** and a long-lived **refresh token**.
- All protected routes require `Authorization: Bearer <accessToken>`.
- The refresh endpoint issues a new access token without re-login.
- Logout blacklists the refresh token server-side.

**Endpoints:**

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Public | Register a new user |
| POST | `/api/v1/auth/login` | Public | Login and receive JWT tokens |
| POST | `/api/v1/auth/refresh` | Public | Get a new access token using refresh token |
| POST | `/api/v1/auth/logout` | Required | Invalidate refresh token |
| GET | `/api/v1/auth/me` | Required | Get currently logged-in user's profile |

---

### 2. Event Management (Organizer)

Organizers have full CRUD control over their events, including lifecycle management (draft → published → cancelled).

**How it works:**
- An event starts as a **draft**. The organizer fills in details (name, description, dates, venue, category, capacity), then publishes it.
- Once published, the event is visible on the public discovery feed.
- Events can be cancelled at any time; this triggers automatic refund notifications to all ticket holders.
- Deleted events are soft-archived into `EventArchive` before removal.
- Super Admins can also manage any organizer's events.

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/organizer/events` | List all events created by the organizer |
| POST | `/api/v1/organizer/events/create` | Create a new event (draft) |
| PUT | `/api/v1/organizer/events/update/:eventId` | Update event details |
| GET | `/api/v1/organizer/events/details/:eventId` | Get full event details |
| DELETE | `/api/v1/organizer/events/delete/:eventId` | Delete / archive an event |
| PATCH | `/api/v1/organizer/events/publish/:eventId` | Publish event (makes it public) |
| PATCH | `/api/v1/organizer/events/cancel/:eventId` | Cancel event and notify attendees |

---

### 3. Event Media

Rich media assets attached to events for marketing and presentation.

**What can be uploaded:**
- **Hero banner** — the main event cover image shown on listings
- **Gallery** — up to 20 images for an event photo gallery
- **Promotional videos** — up to 5 videos
- **Sponsor logos** — up to 20 sponsor brand images

Files are stored in organised folders (`uploads/banners/`, `uploads/gallery/`, etc.) via Multer. Individual gallery images can also be removed.

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/organizer/events/:eventId/media/banner` | Upload hero banner image |
| POST | `/api/v1/organizer/events/:eventId/media/gallery` | Upload gallery images (up to 20) |
| POST | `/api/v1/organizer/events/:eventId/media/videos` | Upload promotional videos (up to 5) |
| POST | `/api/v1/organizer/events/:eventId/media/sponsors` | Upload sponsor logos (up to 20) |
| DELETE | `/api/v1/organizer/events/:eventId/media/gallery` | Remove a specific gallery image |

---

### 4. Artists

Organizers can associate performing artists or speakers with their events.

**Each artist record stores:** name, bio, genre/role, social links, and an uploaded profile image.

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/organizer/events/:eventId/artists` | Add an artist to the event |
| PUT | `/api/v1/organizer/events/:eventId/artists/:artistId` | Update artist details |
| DELETE | `/api/v1/organizer/events/:eventId/artists/:artistId` | Remove an artist |
| GET | `/api/v1/events/:eventId/artists` | Public — list all artists for an event |

---

### 5. Event Schedules

A timetable of what happens and when during the event — useful for multi-day or multi-stage events.

**Each schedule slot stores:** title, description, start time, end time, stage/location name.

Slots can be added one at a time or in bulk (e.g. import a full day's programme in one call).

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/organizer/events/:eventId/schedules` | Add a single schedule slot |
| POST | `/api/v1/organizer/events/:eventId/schedules/bulk` | Add multiple slots at once |
| PUT | `/api/v1/organizer/events/:eventId/schedules/:slotId` | Update a slot |
| DELETE | `/api/v1/organizer/events/:eventId/schedules/:slotId` | Delete a slot |
| GET | `/api/v1/events/:eventId/schedules` | Public — view event timetable |

---

### 6. Event Guides

Venue and logistics information to help attendees prepare — parking, public transport, dress code, what to bring, etc.

Guides can be added one at a time or in bulk, and updated or removed as needed.

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/organizer/events/:eventId/guides` | Add a guide entry |
| POST | `/api/v1/organizer/events/:eventId/guides/bulk` | Add multiple guide entries |
| PUT | `/api/v1/organizer/events/:eventId/guides/:guideId` | Update a guide entry |
| DELETE | `/api/v1/organizer/events/:eventId/guides/:guideId` | Delete a guide entry |
| GET | `/api/v1/events/:eventId/guides` | Public — view event guides |

---

### 7. Ticket Categories

Each event can have multiple ticket tiers (e.g. General, VIP, Early Bird).

**Each category stores:** name, description, price, currency, total quantity, per-booking limit, sale start/end dates, benefits, and active status.

- Once all tickets in a category are sold, it automatically becomes unavailable.
- The organizer can deactivate a category without deleting it.
- A special **Influencer Pass** category (price ₹0) is auto-created when the first influencer is approved — it's never shown in the public ticket listing and only used by the influencer invite flow.

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/organizer/events/:eventId/ticket-categories` | Create a ticket category |
| PUT | `/api/v1/organizer/events/:eventId/ticket-categories/:categoryId` | Update a category |
| DELETE | `/api/v1/organizer/events/:eventId/ticket-categories/:categoryId` | Delete a category |
| GET | `/api/v1/events/:eventId/ticket-categories` | Public — list available categories |

---

### 8. Public Event Discovery

Unauthenticated browsing of the event marketplace — no login required.

**Features:**
- Filter events by category, date range, city, or search keyword.
- Sort by date, popularity, or price.
- Returns only published, non-cancelled events.
- Full event detail page includes artists, ticket categories, schedule, guides, and media.

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/events` | Browse all published events (with filters) |
| GET | `/api/v1/events/:eventId` | Full event detail page |
| GET | `/api/v1/events/:eventId/artists` | Artists for an event |
| GET | `/api/v1/events/:eventId/schedules` | Timetable for an event |
| GET | `/api/v1/events/:eventId/guides` | Venue guides for an event |
| GET | `/api/v1/events/:eventId/ticket-categories` | Available ticket tiers |

---

### 9. Bookings & Payments

The full purchase flow from cart to confirmed ticket, integrated with Razorpay.

**How the flow works:**

```
1. Client calls /bookings/initiate
   → Platform creates a Razorpay order and returns order_id + amount

2. Client's frontend opens Razorpay checkout modal

3. Client completes payment in Razorpay

4. Client calls /bookings/verify-payment with payment_id + signature
   → Platform verifies Razorpay signature (cryptographic check)
   → Booking status set to PAID
   → Tickets issued immediately (QR code + PDF generated)
   → Ticket delivery email sent

5. Webhook (POST /api/v1/payments/webhook) handles async events
   from Razorpay (payment failures, refunds, etc.)
```

Bookings support multiple ticket categories and quantities in one order.

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/client/bookings/initiate` | Start checkout — creates Razorpay order |
| POST | `/api/v1/client/bookings/verify-payment` | Confirm payment + issue tickets |
| GET | `/api/v1/client/bookings` | List my bookings |
| GET | `/api/v1/client/bookings/:bookingId` | Booking detail with items |
| POST | `/api/v1/payments/webhook` | Razorpay webhook receiver (raw body) |

---

### 10. Tickets (Client)

After a booking is confirmed, tickets are viewable and downloadable by the client.

**Each ticket has:**
- Unique ticket number
- QR code (cryptographically signed with a salt)
- Holder name, email, and mobile number
- PDF version downloadable on demand
- Status: `active`, `used`, `cancelled`, `transferred`

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/client/my-tickets` | List all my tickets |
| GET | `/api/v1/client/my-tickets/:ticketId` | Ticket detail with QR data |
| GET | `/api/v1/client/my-tickets/download/:ticketId` | Download ticket as PDF |

---

### 11. QR Scanning System

A purpose-built scanning workflow for venue staff to validate tickets at the gate, separated entirely from the main user auth system.

**How it works:**

```
Organizer creates a scanner account (name + email)
  → An invitation link is sent to the scanner's email (token-based)

Scanner opens the link, sets their own PIN
  → Account is now active

On event day, scanner logs in with email + PIN
  → Receives a scanner-specific JWT (separate from user JWT)

At the gate, scanner calls /validate-ticket (dry run, no log)
  or /scan-ticket (marks ticket as used, creates ScanLog)
  → Ticket is checked: valid / already used / cancelled / wrong event
```

The scan system prevents duplicate entry (same ticket scanned twice returns `already_used`), logs each scan with timestamp and scanner identity, and supports multiple scanners per event.

**Endpoints:**

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/scanner/invitation/:token` | Public | View invitation details (before activation) |
| POST | `/api/v1/scanner/activate` | Public | Set PIN and activate scanner account |
| POST | `/api/v1/scanner/login` | Public | Scanner login → receive scanner JWT |
| POST | `/api/v1/scanner/validate-ticket` | Scanner JWT | Dry-run QR check (no log written) |
| POST | `/api/v1/scanner/scan-ticket` | Scanner JWT | Scan and mark ticket used (writes ScanLog) |
| GET | `/api/v1/scanner/my-events` | Scanner JWT | Events assigned to this scanner |
| GET | `/api/v1/scanner/entry-logs` | Scanner JWT | This scanner's scan history |

**Organizer scanner management:**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/organizer/scanners/create` | Create scanner + send invite email |
| GET | `/api/v1/organizer/scanners/list` | List all scanners |
| PATCH | `/api/v1/organizer/scanners/:scannerId/revoke` | Revoke scanner access |
| PATCH | `/api/v1/organizer/scanners/:scannerId/reactivate` | Reactivate a scanner |
| DELETE | `/api/v1/organizer/scanners/:scannerId` | Delete scanner account |

---

### 12. Influencer Recruitment ✨

A self-contained system that lets organizers recruit influencers for their events via a shareable WhatsApp link — no portal account needed for the influencer. On approval, a complimentary QR ticket is automatically issued and emailed.

**End-to-end flow:**

```
Step 1 — Organizer creates a recruitment link for an event
  → A unique token-based URL is generated
  → e.g. https://yourapp.com/influencer/apply?token=abc123def456

Step 2 — Organizer shares the link in WhatsApp groups / DMs

Step 3 — Influencer opens the link (no login required)
  → Sees the event name, date, and organizer's note (e.g. "Free entry + 1 guest")
  → Fills in a form: Name, Mobile, Email, Instagram handle, profile URL, follower count

Step 4 — Submission arrives in the organizer panel
  → Influencer receives an acknowledgement email instantly

Step 5 — Organizer reviews the portfolio (follower count, Instagram handle)
  → APPROVE → Complimentary ticket auto-generated (QR + PDF) and emailed to influencer
  → REJECT  → Polite rejection email sent to influencer

Step 6 — Influencer attends with their ticket like any other attendee
  → QR scanned at gate by scanner staff using the standard scan system
```

**Key technical details:**
- The same standard `issueTicketsForBooking` pipeline is used for influencer tickets, so they get an identical QR-coded PDF ticket to regular paid tickets.
- A special **Influencer Pass** ticket category (₹0) is lazily auto-created per event on the first approval — no manual setup needed.
- One Instagram handle cannot submit twice to the same invite link (duplicate prevention).
- Links can be closed by the organizer to stop accepting new applications.
- Rate-limited to 10 form submissions per 15 minutes (anti-spam).
- Email is required from the influencer (needed to deliver the ticket).

**Public endpoints (no login required):**

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/influencers/invite/:token` | Get event info for the landing page form |
| POST | `/api/v1/influencers/invite/:token/apply` | Submit influencer application form |

**Organizer endpoints (organizer JWT required):**

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/organizer/influencers/invites/create` | Generate a new shareable invite link |
| GET | `/api/v1/organizer/influencers/invites` | List all invite links (filter by event) |
| PATCH | `/api/v1/organizer/influencers/invites/:inviteId/close` | Close a link (stop accepting applications) |
| GET | `/api/v1/organizer/influencers/applications` | List applications (filter by event/status) |
| GET | `/api/v1/organizer/influencers/applications/:applicationId` | Full application detail + portfolio info |
| PATCH | `/api/v1/organizer/influencers/applications/:applicationId/approve` | Approve → auto-issue complimentary ticket |
| PATCH | `/api/v1/organizer/influencers/applications/:applicationId/reject` | Reject with optional reason |

**Application statuses:**

| Status | Meaning |
|---|---|
| `pending` | Just submitted, awaiting organizer review |
| `approved` | Organizer approved — ticket issued and emailed |
| `rejected` | Organizer rejected — rejection email sent |

---

### 13. Organizer Reports

Detailed analytics and exportable reports for each event.

**Available reports:**

| Report | Description |
|---|---|
| Attendance | Total checked-in vs total tickets sold, by category |
| Entry Timeline | How many people entered per time interval (useful for crowd management) |
| Scanner Performance | Scan count and speed per individual scanner |
| Ticket Category | Revenue and quantity breakdown per ticket tier |
| Full Report | All of the above combined in one response |
| Export | Download the full report as CSV or Excel |

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/organizer/events/:eventId/reports/attendance` | Attendance summary |
| GET | `/api/v1/organizer/events/:eventId/reports/entry-timeline` | Entry over time |
| GET | `/api/v1/organizer/events/:eventId/reports/scanner-performance` | Per-scanner stats |
| GET | `/api/v1/organizer/events/:eventId/reports/ticket-category` | Revenue by category |
| GET | `/api/v1/organizer/events/:eventId/reports/full` | Combined full report |
| GET | `/api/v1/organizer/events/:eventId/reports/export` | Download CSV/Excel |

---

### 14. Admin Panel

Super-admin only. Provides platform-wide control over users, events, bookings, and analytics.

**User Management:**
- List all users with filters
- View any user's profile
- Deactivate or reactivate a user account
- Change a user's role (e.g. promote to organizer)
- Hard delete a user

**Event Management:**
- List and inspect all events across all organizers
- Feature / unfeature an event (promoted on the homepage)
- Force-cancel any event (with reason) and trigger attendee notifications
- Unpublish an event without cancelling it
- Force-delete an event

**Bookings & Payments Oversight:**
- Browse all platform bookings
- View individual booking details
- Payment summary: total revenue, successful vs failed transactions

**Analytics Dashboard:**
- Platform overview: total users, events, bookings, revenue
- Revenue trend over time (daily/weekly/monthly)
- Top organizers by revenue or events hosted
- Top events by tickets sold or revenue
- Ticket category breakdown across the platform

**Notification Logs:**
- Browse all notification records (email/SMS sent, delivery status)
- Summary stats (delivery rate, failures)
- Inspect any individual notification

**Endpoints (all require `super_admin` role):**

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/users` | List all users |
| GET | `/api/v1/admin/users/:userId` | User profile detail |
| PATCH | `/api/v1/admin/users/:userId/deactivate` | Deactivate user |
| PATCH | `/api/v1/admin/users/:userId/reactivate` | Reactivate user |
| PATCH | `/api/v1/admin/users/:userId/role` | Change user role |
| DELETE | `/api/v1/admin/users/:userId` | Delete user |
| GET | `/api/v1/admin/events` | All events on the platform |
| GET | `/api/v1/admin/events/:eventId` | Event detail |
| PATCH | `/api/v1/admin/events/:eventId/feature` | Feature / unfeature event |
| PATCH | `/api/v1/admin/events/:eventId/cancel` | Force-cancel event |
| PATCH | `/api/v1/admin/events/:eventId/unpublish` | Unpublish event |
| DELETE | `/api/v1/admin/events/:eventId` | Force-delete event |
| GET | `/api/v1/admin/bookings` | All bookings |
| GET | `/api/v1/admin/bookings/:bookingId` | Booking detail |
| GET | `/api/v1/admin/payments/summary` | Payment summary stats |
| GET | `/api/v1/admin/analytics/overview` | Platform overview stats |
| GET | `/api/v1/admin/analytics/revenue-trend` | Revenue over time |
| GET | `/api/v1/admin/analytics/top-organizers` | Top organizers |
| GET | `/api/v1/admin/analytics/top-events` | Top events |
| GET | `/api/v1/admin/analytics/category-breakdown` | Category analytics |
| GET | `/api/v1/admin/notifications` | Notification log |
| GET | `/api/v1/admin/notifications/stats/summary` | Notification delivery stats |
| GET | `/api/v1/admin/notifications/:notificationId` | Single notification detail |

---

### 15. Notifications

Every user-facing communication goes through a centralised `notificationService` that sends the message **and** writes a `Notification` log record for auditability.

**Email templates available:**

| Template | Trigger |
|---|---|
| Booking Success | After a booking is completed (before tickets are issued) |
| Ticket Generated | After QR + PDF ticket is created — includes the ticket PDF |
| Event Reminder | Sent X hours before event start (via scheduled job) |
| Event Cancellation | When an organizer or admin cancels an event |
| Scanner Invitation | When an organizer creates a new scanner account |
| Event Completion | After an event ends (thank-you / feedback prompt) |
| Payment Failed | When Razorpay webhook reports a failed payment |
| Influencer Application Received | Acknowledgement sent to influencer on form submission |
| Influencer Application Approved | Sent to influencer on organizer approval (ticket is also attached separately via Ticket Generated) |
| Influencer Application Rejected | Sent to influencer on organizer rejection, with optional reason |

All notifications are also sent as SMS (stubbed provider — plug in Twilio/MSG91 via `SMS_PROVIDER_SENDER_ID`).

---

### 16. Scheduled Jobs

Background cron jobs run automatically without any API call.

**Ticket Reminders (`reminderJob.js`):**
- Runs on a schedule to find tickets for upcoming events.
- Sends reminder emails/SMS to attendees a configured number of hours before the event start time.
- Uses `TicketReminder` records to prevent duplicate reminders being sent.

---

## API Reference — All Endpoints

Base URL: `http://localhost:5000/api/v1`

### Summary Table

| Area | Base Path | Auth Required |
|---|---|---|
| Health check | `/health` | No |
| Authentication | `/auth` | Varies |
| Public events | `/events` | No |
| Client (bookings + tickets) | `/client` | Client JWT |
| Organizer (events + mgmt) | `/organizer` | Organizer JWT |
| Scanner | `/scanner` | Scanner JWT (most routes) |
| Influencer (public form) | `/influencers` | No |
| Admin | `/admin` | Super Admin JWT |
| Payments webhook | `/payments/webhook` | Razorpay signature |

---

## Data Models

| Model | Description |
|---|---|
| `User` | Platform users — clients, organizers, super admins |
| `Event` | Event listings with full metadata |
| `Artist` | Performers / speakers attached to events |
| `EventSchedule` | Timetable slots for an event |
| `EventGuide` | Venue/logistics guide entries |
| `EventArchive` | Soft-deleted events |
| `TicketCategory` | Ticket tiers per event (price, qty, dates) |
| `Booking` | Purchase record linking a user to ticket items |
| `Ticket` | One ticket per seat/entry — holds QR code and status |
| `TicketScanner` | Scanner accounts (separate from Users) |
| `ScannerInvitation` | Invitation token for scanner onboarding |
| `ScanLog` | Immutable record of every QR scan attempt |
| `TicketReminder` | Tracks which reminders have been sent |
| `Notification` | Log of every email/SMS dispatched |
| `InfluencerInvite` | Shareable recruitment link created by an organizer |
| `InfluencerApplication` | Individual influencer form submission + review status |

---

## Security

- **Helmet** — sets secure HTTP response headers
- **express-mongo-sanitize** — prevents NoSQL injection via `$` and `.` in inputs
- **express-rate-limit** — 30 requests/15 min on auth routes; 10 submissions/15 min on influencer form
- **JWT** — short-lived access tokens, long-lived refresh tokens stored server-side
- **bcryptjs** — passwords hashed with salt before storage, never stored plain
- **Razorpay signature verification** — payment callbacks verified cryptographically before any booking is confirmed
- **QR salt** — ticket QR payloads are hashed with `QR_SECURITY_SALT` to prevent forgery
- **Role guards** — every route is gated by `protect` + `restrictTo` middleware; scanner routes use a separate `protectScanner` middleware
- **express-validator** — all inputs validated and sanitised before hitting controller logic

---

## Environment Variables

Copy `.env.example` to `.env` and fill in:

```env
# Server
NODE_ENV=development
PORT=5000
APP_URL=http://localhost:5000
CLIENT_URL=http://localhost:3000

# Database
MONGO_URI=mongodb://localhost:27017/event_ticketing

# JWT
JWT_SECRET=your_jwt_secret_here
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your_refresh_secret_here
JWT_REFRESH_EXPIRES_IN=30d

# Scanner Invitation Token
SCANNER_INVITE_EXPIRES_IN=3d

# Razorpay
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=your_razorpay_secret

# Email (SMTP)
SMTP_HOST=smtp.mailtrap.io
SMTP_PORT=587
SMTP_USER=your_smtp_user
SMTP_PASS=your_smtp_pass
SMTP_FROM="Event Platform <no-reply@eventplatform.com>"

# SMS (stub — plug in Twilio/MSG91)
SMS_PROVIDER_SENDER_ID=EVNTPL

# File Uploads
MAX_FILE_UPLOAD_MB=10
UPLOAD_DIR=uploads

# Security
QR_SECURITY_SALT=replace_this_with_a_random_salt
```

---

## Getting Started

**Prerequisites:** Node.js ≥ 18, MongoDB running locally or a MongoDB Atlas URI.

```bash
# 1. Clone and install dependencies
git clone <repo-url>
cd Ticketing-platform-backend
npm install

# 2. Set up environment variables
cp .env.example .env
# Edit .env with your values

# 3. (Optional) Seed the database with sample data
npm run seed

# 4. Start the development server
npm run dev

# 5. Health check
curl http://localhost:5000/api/v1/health
```

**Run tests:**
```bash
npm run test:integration
```

---

## What makes this platform different

- **Influencer flow is zero-friction** — organizers generate one link, share it anywhere, and complimentary tickets are auto-issued without any manual work after approval.
- **Scanners are fully isolated** — venue staff have their own auth system, can't access anything outside scanning, and every entry is immutably logged.
- **Tickets are production-ready** — every ticket gets a signed QR code and a PDF delivered by email, generated by the same pipeline whether purchased or comped.
- **Reports are exportable** — CSV/Excel download available for every event's attendance, revenue, and scanner performance data.
- **All notifications are auditable** — every email and SMS sent is logged with delivery status, accessible via the admin panel.

---

*Proclaimed by ICITIFIED LLP*