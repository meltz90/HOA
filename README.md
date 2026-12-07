# HOA Management System

A full-stack Homeowners Association management system covering residents, billing,
maintenance, facilities, communications, and administration.

## Stack

| Layer    | Technology                                   |
| -------- | -------------------------------------------- |
| Frontend | React 18 + TypeScript + Vite + React Router  |
| Backend  | Node.js + Express + TypeScript               |
| Database | PostgreSQL + Prisma ORM                      |
| Auth     | JWT bearer tokens + bcrypt password hashing  |
| Access   | Role-based permissions (`module.action`)     |

## Core modules

| Module                  | What it does                                                       |
| ----------------------- | ------------------------------------------------------------------ |
| Dashboard               | KPIs, recent payments, announcements, upcoming meetings            |
| Users & Roles           | Accounts, role-based permissions, access control                   |
| Settings                | Organization profile, billing rules, branding, SMTP, system setup  |
| Properties              | Units, blocks, lots, occupancy status                              |
| Residents               | Owners and tenants linked to properties                            |
| Invoices                | Amounts billed per property with balances                          |
| Payments                | Collections that automatically update invoice balances             |
| Statement of Account    | Printable per-property statement with charges and payments         |
| Expenses                | Community spending by category and vendor                          |
| Violations              | Rule violations, notices, fines, resolution workflow               |
| Service Requests        | Maintenance tickets with priority, assignment, and completion      |
| Amenities               | Shared facilities and their availability                           |
| Reservations            | Facility bookings by residents                                     |
| Documents               | Bylaws, policies, minutes, forms (URL-based library)               |
| Downloadable Forms      | Admin-managed official forms with secure download and preview      |
| Announcements           | Draft/publish notices to residents, with automatic notifications    |
| Meetings                | Board/community meetings, agendas, minutes                         |
| Workforce & Payroll     | Attendance, daily rates, cash advances, and net pay                |
| AI Assistant            | Community Q&A (optional Gemini integration)                        |
| Reports                 | Billed vs collected, expenses, six-month trends                    |

## Project structure

```
HOA/
├── docker-compose.yml          # PostgreSQL for local development
├── package.json                # npm workspaces + root scripts
├── server/
│   ├── prisma/
│   │   ├── schema.prisma       # Data model
│   │   └── seed.ts             # Roles, admin user, demo data
│   └── src/
│       ├── config/             # Environment configuration
│       ├── lib/                # Prisma client, CRUD factory, permissions
│       ├── middleware/         # JWT auth, permission guard, errors
│       ├── routes/             # One router per module
│       ├── app.ts              # Express app wiring
│       └── index.ts            # Server entry point
└── web/
    └── src/
        ├── api/                # Fetch client + token handling
        ├── auth/               # Auth context and session restore
        ├── components/         # Layout, table, modal, form, resource page
        ├── pages/              # Dashboard, reports, settings, configs
        └── App.tsx             # Routes
```

## Getting started

### 1. Prerequisites

- Node.js 18+ and npm
- PostgreSQL 14+ (or Docker)

### 2. Start PostgreSQL

With Docker:

```bash
docker compose up -d
```

On Windows without Docker, install PostgreSQL with winget:

```powershell
winget install --id PostgreSQL.PostgreSQL.17 --exact
```

Then create the role and database (the default `postgres` password is set during
installation):

```powershell
$env:PGPASSWORD='postgres'
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -U postgres -h localhost `
  -c "CREATE ROLE hoa LOGIN PASSWORD 'hoa';" `
  -c "CREATE DATABASE hoa OWNER hoa;"
```

Or point `server/.env` at an existing PostgreSQL instance.

### 3. Configure environment

`server/.env` is already created for local development. Review it:

```env
DATABASE_URL="postgresql://hoa:hoa@localhost:5432/hoa?schema=public"
JWT_SECRET="change-me"
PORT=4000
CORS_ORIGIN="http://localhost:5173"
WEB_URL="http://localhost:5173"   # used to build activation links (optional)
```

### 4. Install dependencies

```bash
npm install
```

### 5. Create the schema and seed data

```bash
npm run db:generate
npm run db:push
npm run db:seed
```

This creates the tables and seeds roles, an administrator, demo properties,
residents, amenities, billing records, expenses, announcements, and workforce data.

### 6. Run the app

```bash
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:4000/api
- Health: http://localhost:4000/api/health

### Default login

```
Email:    admin@hoa.local
Password: Admin@12345
```

Change this password after first login (Users → edit → password).

## Roles and permissions

Permissions follow a `module.action` convention, with `view` and `manage`
variants for each module. The backend enforces every permission on its routes;
the frontend hides navigation and actions the user cannot perform.

Seeded roles:

| Role          | Access                                                            |
| ------------- | ----------------------------------------------------------------- |
| Administrator | Full access (`*`)                                                 |
| Board Member  | Read access across modules, plus announcements and meetings       |
| Staff         | Day-to-day operations including reservation approvals; no amenity configuration, users, roles, settings, or reports |
| Homeowner     | Self-service read access to community information, amenity reservations, and own billing              |

Custom roles can be created under **Roles & Permissions**. Select `*` on a role
for unrestricted access.

### Amenity RBAC

Amenity configuration and reservation approval are split into two permissions:

| Permission        | Who holds it | What it allows                                                         |
| ----------------- | ------------ | ---------------------------------------------------------------------- |
| `amenities.manage`| Administrator only | Create/edit/delete amenities, operating hours, fees, capacity, rules, blocked dates |
| `reservations.manage` | Administrator, Staff | Approve, reject, cancel, and complete reservation requests            |

Staff can view amenities and process reservation requests but cannot change
amenity configuration. Homeowners can view active amenities, check available
time slots, submit reservation requests, and track their own reservations —
they cannot approve or configure anything.

#### Edit & Delete modals

Administrators manage amenities from **Amenities → Manage Amenities**:

- **Edit**: Click **Edit** on any amenity to open a popup modal pre-populated
  with the amenity's current details. Modify name, description, location,
  image, capacity, operating hours, reservation fees, rules, availability
  status, and more. Unsaved changes trigger a confirmation before closing.
  Saving refreshes the listing automatically and shows a success notification.
- **Delete**: Click **Delete** to open a confirmation modal. The system checks
  for existing reservations first:
  - Active (pending/approved) reservations block deletion with a clear message.
  - Historical (completed/cancelled) reservations also block deletion to
    preserve history; deactivation is recommended instead.
  - Amenities with no reservations can be deleted immediately.
- All create, edit, and delete actions are audited to the server log.

## Homeowner registration & accounts

Creating a homeowner under **Homeowners → + New Homeowner** registers the
homeowner profile and its login account together:

- The form captures the homeowner details (name, email, contact number) and the
  property details (block, lot, address, type).
- A unique Homeowner ID (`HO-<year>-<code>`) is generated automatically.
- A user account is created with the homeowner's email as the username, the
  **Homeowner** role, and status **Pending Activation**.
- A secure activation link (valid for 7 days) is generated and emailed when SMTP
  is configured under **Settings → SMTP & email alerts**. When email delivery is
  unavailable, the link is shown to the administrator to share manually.
- The homeowner opens the link, sets a password (stored as a bcrypt hash), and
  can then sign in normally. Pending accounts cannot sign in until activated.
- Duplicate emails and duplicate block + lot combinations are rejected with the
  existing record shown, and the administrator can link the existing homeowner
  instead of creating another profile.
- Registration runs in a single database transaction: if the homeowner or the
  user account fails, neither is saved.
- Homeowner accounts are scoped: invoices, payments, violations, service
  requests, reservations, dashboard figures and the statement of account only
  show records for their own property. They land on a homeowner dashboard after
  signing in.

Homeowner records remain editable from the Homeowners list (the linked account
is shown in the Account column), and deleting a homeowner also removes their
login account when possible.

### Multiple properties per homeowner

A homeowner can have more than one property. Assignments live in the
`HomeownerProperty` junction table with `assignmentStatus` (ACTIVE/INACTIVE),
`assignedDate` and timestamps, plus a unique constraint on homeowner + property.
The original primary-property pointer on the homeowner record is kept for
backward compatibility and is backfilled into the junction table on startup.

- Administrators manage assignments from **Homeowners → Edit → Property
  assignments**: search by block/lot/code/address, multi-select available
  properties, and remove assignments (kept as INACTIVE history).
- A property can have only one active homeowner. Conflicts return the existing
  occupant and require removing/transferring that assignment first.
- Removing the primary property promotes another active assignment; the last
  property cannot be removed.
- Homeowners see all assigned properties and can switch between them on the
  dashboard and statement of account. One login account covers every property.

### Downloadable forms

The Documents page has two tabs: **My Documents** (the existing library) and
**Downloadable Forms**. Administrators manage forms from **Documents → Manage
Downloadable Forms**.

- Files are stored in `server/storage/forms` (git-ignored, never served
  statically) with random stored filenames; the database keeps the original
  filename, type, size and metadata.
- Supported: PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, PNG · maximum 10 MB.
- Uploads are validated by extension and MIME type. Downloads and previews go
  through authenticated endpoints (`/forms/:id/download`, `/forms/:id/preview`)
  so server paths are never exposed.
- Forms are DRAFT, PUBLISHED or ARCHIVED. Only published forms are visible to
  homeowners; archived forms are hidden. Visibility can be restricted to
  homeowners only.
- PDF and image forms can be previewed inline; all forms download with their
  original filename.
- Every upload, edit, file replacement, publish/unpublish/archive and delete is
  recorded in `FormAuditLog` with the administrator and timestamp.
- Permissions: `documents.view` to browse/download, `documents.manage` to
  upload, edit, publish or delete.

### Announcement notifications

Publishing an announcement automatically creates in-app notifications for
eligible homeowners:

- Draft announcements never notify.
- The announcement form has **Notify homeowners** (default Yes), a notification
  audience (all active homeowners, selected homeowners, or selected block/lot
  properties), and **Notify homeowners about this update** for explicit
  re-notification on edits.
- Only active homeowner accounts with a linked resident profile receive
  notifications; the announcement audience (`Owners`/`Tenants`) narrows it.
- `Notification` rows are unique per user + announcement, so republishing never
  duplicates them. `NotificationDeliveryLog` records each run (channel, status,
  targeted, generated, errors) and is shown on the announcement detail page for
  administrators.
- The bell polls every minute, shows unread counts, marks notifications read on
  click, and links to the announcement detail page (`/announcements/:id`).
- Homeowners only see published announcements; drafts are filtered server-side.

## Root scripts

| Script              | Description                                  |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Run API and web app together                 |
| `npm run build`     | Type-check and build both workspaces         |
| `npm run db:generate` | Generate the Prisma client                 |
| `npm run db:push`   | Push the schema to the database              |
| `npm run db:migrate`| Create/apply a development migration         |
| `npm run db:seed`   | Seed roles, admin, and demo data             |
| `npm run db:reset`  | Reset the database and re-seed demo data     |

## API overview

All routes are under `/api` and require `Authorization: Bearer <token>` except
`POST /auth/login` and `GET /health`.

```
POST   /auth/login                 GET  /auth/me
GET    /auth/activation/:token     POST /auth/activate
GET    /homeowners/me              GET  /homeowners/me/dashboard
POST   /homeowners/register        POST /homeowners/:residentId/resend-activation
GET/POST /homeowners/:residentId/properties
DELETE /homeowners/:residentId/properties/:assignmentId
GET    /reservations            POST   /reservations
POST   /reservations/:id/approve  POST   /reservations/:id/reject
POST   /reservations/:id/cancel    POST   /reservations/:id/complete
GET    /dashboard/stats
GET    /reports/financial
GET/PUT /settings
POST   /uploads                    (authenticated image upload for branding)
GET    /public/config              (branding values for the sign-in screen)
GET    /soa/:propertyId
POST   /ai/chat
GET/POST/PATCH/DELETE /users, /roles
GET/POST/PATCH/DELETE /properties, /residents, /invoices, /expenses, /violations, /work-orders,
                      /amenities, /reservations, /documents,
                      /announcements, /meetings, /workforce
GET/POST/PATCH/DELETE /forms          (multipart upload for the file)
GET    /forms/:id/download           GET  /forms/:id/preview
GET    /forms/audit
POST   /notifications/:id/read       POST /notifications/read-all
GET    /notifications/audit
GET/POST/DELETE /payments          (create adjusts invoice balance)
GET    /meta/permissions
```

## Optional integrations

- **AI Assistant** — set `GEMINI_API_KEY` in `server/.env` and restart the API to
  enable live answers. Without a key the page shows setup instructions instead.
- **SMTP / email alerts** — configure host, port, and credentials under
  **Settings → SMTP & email alerts**. Delivery hooks are ready for a mailer.
- **Branding** — under **Settings → System customization** you can upload a system
  logo and sign-in image, and pick the primary, sidebar, and accent colours with a
  live preview. Uploads are saved to `server/uploads/` and served from
  `/api/uploads/…`; the folder is git-ignored.

## Notes and next steps

- Documents are stored as URLs. Add object storage (S3/R2) for document uploads
  (branding images already upload to the local `server/uploads/` folder).
- Payments are recorded manually. Wire a payment gateway for online collection.
- Add email/SMS delivery for announcements and violation notices.
- Consider audit logging and per-property statement generation.
- The web app proxies `/api` to the API in development; set `VITE_API_URL` for
  production builds.
