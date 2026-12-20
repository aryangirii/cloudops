# CloudOps

CloudOps is a MERN incident-management application for organizing service incidents and exploring deterministic incident simulations. Simulations demonstrate telemetry thresholds and response workflows using generated data; CloudOps does not monitor, protect, or modify real cloud infrastructure.

## Application structure

- `backend/src/app.js` configures Express routes and middleware; `backend/src/server.js` loads environment configuration, connects to MongoDB, and starts the server.
- `backend/src/models/` contains the Mongoose `User` and `Incident` models.
- `backend/src/controllers/`, `routes/`, `validators/`, and `services/` separate request handling, routing, input checks, and simulation rules.
- `frontend/src/` contains the React application, protected dashboard routes, API services, authentication context, simulator, and shared design system.
- `backend/tests/` and `frontend/tests/` contain database-independent automated tests.

## Incident simulator

The authenticated `POST /api/simulations/run` endpoint accepts one allowlisted scenario: `cpu-overload`, `high-memory-utilization`, `api-gateway-failure`, `database-connection-failure`, or `normal-operation`. The backend returns ten ordered simulated readings and a bounded chronological event list. The frontend progressively plays those returned readings and events with pause, resume, and reset controls.

Rule thresholds are fixed illustrative demo values, not production guidance: CPU alerts above 85% and becomes Critical at 95% or higher; memory alerts above 90% and becomes Critical at 96% or higher; gateway availability below 99% and zero available database connections produce Critical alerts. Recovery is recorded only after the generated readings return to their configured healthy range. At most one simulated incident is created for the authenticated owner during a run. Recovery does not mark a real service as repaired or automatically resolve the incident; the generated incident remains available for the user to review and update.

Incidents include a `source` of `manual` or `simulated`; existing and newly manually created records default to `manual`. Existing incident CRUD, filters, pagination, and statistics remain account-scoped.

## Local development and verification

See [docs/TESTING.md](docs/TESTING.md) for test seams, commands, simulator coverage, and the most recent verified results. Local startup requires backend environment configuration; keep `.env` files and credentials private.

## Deploying on Vercel

Create two Vercel projects from the same GitHub repository:

1. **Backend project:** set the project root directory to `backend`. Vercel detects the Node function in `api/[...path].js`, which forwards API requests to the existing Express app after connecting to MongoDB. Configure `MONGO_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN` in the backend project's Vercel environment settings. Set `CLIENT_ORIGIN` to the deployed frontend project's origin. Do not commit these values. `PORT` is only needed for local startup; Vercel manages the function listener.
2. **Frontend project:** set the project root directory to `frontend`, build command to `npm run build`, and output directory to `dist`. The `frontend/vercel.json` rewrite serves the SPA entry point for client-side routes. Configure `VITE_API_URL` in the frontend project's Vercel environment settings to the backend project's API base URL ending in `/api`; use the actual assigned URL in Vercel settings, not in source control.

Redeploy each project after setting its environment variables. The backend function reuses a Mongoose connection while a serverless instance remains warm and connects on a cold invocation. Local backend commands remain `npm start` and `npm run dev` from `backend`; local tests continue using in-memory models and do not require Atlas.
