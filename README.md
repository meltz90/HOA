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
| Assessments             | Dues and special assessments                                       |
| Invoices                | Amounts billed per property with balances                          |
| Payments                | Collections that automatically update invoice balances             |
| Statement of Account    | Printable per-property statement with charges and payments         |
| Expenses                | Community spending by category and vendor                          |
| Violations              | Rule violations, notices, fines, resolution workflow               |
| Service Requests        | Maintenance tickets with priority, assignment, and completion      |
| Amenities               | Shared facilities and their availability                           |
| Reservations            | Facility bookings by residents                                     |
| Documents               | Bylaws, policies, minutes, forms (URL-based library)               |
| Announcements           | Draft/publish notices to residents                                 |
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
| Staff         | Day-to-day operations (no users/roles/settings/reports)           |
| Homeowner     | Self-service read access to community information                 |

Custom roles can be created under **Roles & Permissions**. Select `*` on a role
for unrestricted access.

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
GET    /dashboard/stats
GET    /reports/financial
GET/PUT /settings
POST   /uploads                    (authenticated image upload for branding)
GET    /public/config              (branding values for the sign-in screen)
GET    /soa/:propertyId
POST   /ai/chat
GET/POST/PATCH/DELETE /users, /roles
GET/POST/PATCH/DELETE /properties, /residents, /assessments,
                      /invoices, /expenses, /violations, /work-orders,
                      /amenities, /reservations, /documents,
                      /announcements, /meetings, /workforce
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
