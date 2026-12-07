# Frontend working instructions

## Mandatory README maintenance

User requirement recorded on 2026-12-02 (Asia/Kolkata): every frontend change must include a proper, detailed and dated update to this folder's `README.md`, without asking the user to remind you.

- Apply this requirement to additions, modifications and deletions of frontend source, styles, configuration, dependencies, tests and documentation.
- Update `README.md` in the same task and include it in the same commit when committing the frontend changes.
- Add an entry under Change log with the actual change date in `YYYY-MM-DD` format, using the user's Asia/Kolkata timezone. Keep the newest entries first and preserve earlier entries.
- Explain what changed, why it changed, which screens or flows are affected, and the relevant files or folders. Group related files when that is clearer.
- Record validation actually performed and its result. State when tests were not run; do not present an earlier test run as a new result.
- Document any API integration, data handling, setup, dependency or behavior changes and remaining limitations relevant to another developer. Keep the README's main instructions accurate as well as adding the dated entry.
- For multiple distinct changes on one day, add separate descriptive subsections or clearly separate entries under that date.
- Read-only inspection, running the existing server and discussion without file changes do not require a fabricated change-log entry.
- Before finishing or committing, check that the README update describes the actual scope. Do not consider a frontend file-change task complete without it.

## Existing scope constraints

- Keep frontend-only work within the frontend scope; do not change backend, API contracts, database schema or infrastructure without explicit authorization.
- Use feature branches. Do not merge into `main` or open a PR into `qa` without explicit authorization.
- Keep `node_modules/`, `dist/`, environment files and secrets out of commits.
