# hrms-core

The HRMS core, common to every client: Company Setup, onboarding, users and roles, audit and the rules module.
Nothing client-specific belongs here. A client is configured by its YAML file and adds its own screens and APIs in its own
`hotel_xxx_*` folders. Deployed into each client's own AWS account.

- `frontend/` - the tenant HRMS app (port 5173).
- `backend/` - the API. Not on this branch; it lives on `feature/PEAKHRMS-125-employee-import`.
