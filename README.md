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
1. Copy `.env.example` to `apps/api/.env` and configure `MONGODB_URI`.
2. From the repository root run `npm install`.
3. Run both applications with `npm run dev`.
4. Frontend: http://localhost:3000
5. API health: http://localhost:5000/api/v1/health

MongoDB is optional for the initial health-check endpoint. The API reports database status separately.

## Current milestone
Foundation + initial internal dashboard shell. The displayed dashboard figures are illustrative demo data, not live business records.
