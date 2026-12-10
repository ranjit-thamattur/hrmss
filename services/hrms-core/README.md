# hrms-core

The HRMS core, common to every client: Company Setup, onboarding, audit and the rules module. Sign-in, users and roles are
Cognito's (decision 0009). Nothing client-specific belongs here. A client is configured by its YAML file and adds its own APIs in its
own `hotel_xxx_*` folders. Deployed into each client's own AWS account.

- `frontend/` - the tenant HRMS app (port 5173). Its `/api` calls go to the backend through the Vite proxy.
- `backend/` - the API (FastAPI, port 8000 in Docker). Company setup is one request: `POST /api/setup/wizard/submit`.
  See `../../docs/integration/onboarding-console-backend.md`.
