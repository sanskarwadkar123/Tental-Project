# Tenant Representation Platform

Internal workspace for a commercial real estate tenant-representation business.

## Stack
- Frontend: Next.js App Router, React, TypeScript
- Backend: Node.js, Express, TypeScript
- Database: MongoDB, Mongoose
- Workspace: npm workspaces

## Requirements
- Node.js 20.9 or newer
- npm
- MongoDB local installation or MongoDB Atlas connection
- Git

## Setup
1. Install Node.js 20.9 or newer, npm, and MongoDB (local MongoDB or an Atlas URI).
2. From the repository root, run `npm install`.
3. Copy the API template to the ignored local environment file:

   ```powershell
   Copy-Item apps/api/.env.example apps/api/.env
   ```

4. In `apps/api/.env`, set `MONGODB_URI` and a random `JWT_SECRET`. Generate a secret locally with:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

   Put the generated value in `JWT_SECRET`; do not commit or share it.
5. For local OTP testing without sending real email, set `DEV_EMAIL_CAPTURE=true` in `apps/api/.env`. Restart the API after changing environment values.
6. From the repository root, run `npm run dev`.
7. Open the app at http://localhost:3000; API health is at http://localhost:5000/api/v1/health.

The API health route can respond before MongoDB connects, but account and business workflows require a working database.

## Workspace accounts
- Public signup at `/create-workspace` creates a pending workspace and Admin owner. Email OTP verification activates both.
- Existing workspace users are still provisioned from **Users & Access** by an administrator.
- Each user currently belongs to one workspace. Business data is filtered by the authenticated user's workspace in the API.
- Configure Resend SMTP before allowing signups. Resend's test sender is restricted; production signup requires a verified sending domain. See `apps/api/SMTP_SETUP.md`.
- For local OTP tests without sending real email, set `DEV_EMAIL_CAPTURE=true` in `apps/api/.env` and use `http://localhost:3000/dev-mailbox`. It is development-only and cannot start with `NODE_ENV` set to production.

### Create a local reviewer account

On a fresh local database, open `http://localhost:3000/create-workspace`, register with your own email and a password of at least 12 characters containing uppercase, lowercase, number, and symbol, then retrieve the verification code at `http://localhost:3000/dev-mailbox`. After verification, sign in with the same email and password. Each local database is separate; there is no shared reviewer or admin password.

## API checks
The database-backed integration suites intentionally require a database name ending in `_test`; they drop that database after each run. Example for local MongoDB:

```powershell
$env:MONGODB_URI = "mongodb://127.0.0.1:27017/tenant_representation_test"
npm run test:documents --workspace=@tenant-platform/api
npm run test:workspaces --workspace=@tenant-platform/api
npm run test:security --workspace=@tenant-platform/api
npm run test:components --workspace=@tenant-platform/web
```

The API integration suites (`test:documents`, `test:workspaces`, and `test:security`) drop the database named by `MONGODB_URI` when they finish. Use a disposable database whose name ends in `_test`; never point them at production or your normal development database. `test:components` runs the invitation flow in a DOM test environment and does not need MongoDB.

## Current state and review focus

The internal workspace UI and core tenant-representation workflows are implemented. Targeted checks cover cross-workspace isolation for the main business resources, workspace-prefixed compound indexes, tenant-scoped unique identifiers, report access roles, task/activity edge cases, onboarding and password-recovery endpoints, and invitation acceptance under React StrictMode. The Chrome pilot test covers the main four-role listing and visit journey. See [the pilot release checklist](PILOT-RELEASE.md) for commands and preview checks. Hosted deployment is being prepared; MongoDB Atlas access and a verified Resend sending domain are still required.

I would especially value review feedback on:

- Whether workspace isolation is complete and safe across normal queries, updates, deletes, aggregates, nested references, and legacy records.
- Authentication and OTP security, including signup, password reset, account enumeration, rate limiting, and resend behavior.
- API architecture, database/index migrations, and the safest deployment approach for the Next.js frontend, Express API, and MongoDB.

Current MVP limitation: each user belongs to one workspace; multi-workspace memberships and a workspace switcher are not implemented.

## Hosted deployment notes

- Vercel projects are split between `apps/web` (Next.js) and `apps/api` (Express). Configure each project with its app directory as the root.
- Set `NEXT_PUBLIC_API_URL` on the web project to the deployed API origin plus `/api/v1`, for example `https://<api-domain>/api/v1`.
- Set `MONGODB_URI`, a new strong `JWT_SECRET`, `CLIENT_ORIGIN` (the exact web origin), and production Resend SMTP values on the API project. Keep `DEV_EMAIL_CAPTURE=false`; do not reuse the local `.env` values.
- New document uploads are stored in MongoDB GridFS, so the database also holds uploaded files. The API currently caps uploaded files at 4 MB to fit Vercel's default 4.5 MB function request limit after multipart overhead. Legacy documents whose metadata only has a local `storagePath` still need their original files available or a one-time migration before moving that database to hosting.
- Add environment values in Vercel's project settings, never in source control or chat. Keep Preview and Production variables separate.
