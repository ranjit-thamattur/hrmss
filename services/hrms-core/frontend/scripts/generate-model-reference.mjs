import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// Read source text only. Do not import/execute backend modules or produce migrations.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const revision = '5b947926723c150c0285fe4d0c61c1dad48804ba';
const date = '2026-12-02';
const gitText = path => execFileSync('git', ['show', `${revision}:${path}`], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
const modelText = gitText('services/hrms-core/backend/app/models.py');
const specText = gitText('services/hrms-core/backend/app/core/specs.py');
const importerText = gitText('services/hrms-core/backend/app/services/employee_import.py');

function splitTop(text) {
  const out = []; let start = 0, depth = 0, quote = '', comment = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (comment) { if (char === '\n') comment = false; continue; }
    if (quote) { if (char === '\\') i++; else if (char === quote) quote = ''; continue; }
    if (char === '#') { comment = true; continue; }
    if (char === '"' || char === "'") quote = char;
    else if ('([{'.includes(char)) depth++;
    else if (')]}'.includes(char)) depth--;
    else if (char === ',' && depth === 0) { out.push(text.slice(start, i).replace(/#[^\n]*/g, '').trim()); start = i + 1; }
  }
  out.push(text.slice(start).replace(/#[^\n]*/g, '').trim()); return out.filter(Boolean);
}
function callBodies(text, name) {
  const result = [], pattern = new RegExp(`\\b${name}\\(`, 'g'); let match;
  while ((match = pattern.exec(text))) {
    const start = pattern.lastIndex; let depth = 1, quote = '', comment = false, i = start;
    for (; i < text.length && depth; i++) {
      const char = text[i];
      if (comment) { if (char === '\n') comment = false; continue; }
      if (quote) { if (char === '\\') i++; else if (char === quote) quote = ''; continue; }
      if (char === '#') { comment = true; continue; }
      if (char === '"' || char === "'") quote = char;
      else if (char === '(') depth++; else if (char === ')') depth--;
    }
    assert.equal(depth, 0, `Unclosed ${name} call`);
    result.push({ body: text.slice(start, i - 1), at: match.index }); pattern.lastIndex = i;
  }
  return result;
}
const unquote = text => { const m = text?.match(/^(['"])([\s\S]*)\1$/); return m ? m[2].replace(/\\(['"])/g, '$1') : text; };
const kw = args => Object.fromEntries(args.filter(arg => /^\w+\s*=/.test(arg)).map(arg => { const i = arg.indexOf('='); return [arg.slice(0, i).trim(), arg.slice(i + 1).trim()]; }));
const specs = callBodies(specText, 'Spec').map(({ body }) => {
  const args = splitTop(body), options = kw(args.slice(8));
  const fields = callBodies(args[7], 'F').map(({ body: fieldBody }) => {
    const parts = splitTop(fieldBody), options = kw(parts.slice(2));
    const choicesSource = options.choices && (/^\w+$/.test(options.choices) ? specText.match(new RegExp(`^${options.choices}\\s*=\\s*(.+)$`, 'm'))?.[1] : options.choices);
    return { name: unquote(parts[0]), kind: unquote(parts[1]), required: parts[2] === 'True' || options.required === 'True', ref: options.ref ? unquote(options.ref) : null, label: options.label ? unquote(options.label) : '', choices: choicesSource ? [...choicesSource.matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]) : [], pattern: options.pattern ? unquote(options.pattern) : null, maxLength: options.max_len ? Number(options.max_len) : 200, default: options.default || 'None', readOnly: options.readonly === 'True' };
  });
  if (/_code\(/.test(args[7])) fields.unshift({ name: 'code', kind: 'str', required: true, ref: null, label: 'Code', choices: [], pattern: 'code', maxLength: 30, default: 'None', readOnly: false });
  return { key: unquote(args[0]), table: unquote(args[1]), model: unquote(args[2]), title: unquote(args[3]), number: Number(args[4]), group: unquote(args[5]), stage: Number(args[6]), fields, help: options.help ? unquote(options.help).replace(/"\s*"/g, '') : '', hook: options.hook ? unquote(options.hook) : null };
});
const byKey = Object.fromEntries(specs.map(spec => [spec.key, spec]));
const domainFor = key => ['master-items', 'states', 'legal-entities', 'entity-signatories', 'locations', 'entity-locations', 'outlets'].includes(key) ? 'Structure & masters' : ['departments', 'department-entities', 'designations', 'cost-centres', 'persons', 'employment-assignments', 'reporting-lines', 'employee-bank-accounts', 'grades', 'employment-types'].includes(key) ? 'People & organisation' : ['holiday-calendars', 'shifts', 'weekly-offs', 'leave-types', 'biometric-devices'].includes(key) ? 'Time & policies' : ['statutory-registrations', 'bank-accounts', 'number-series', 'payroll-calendars', 'policies', 'documents'].includes(key) ? 'Setup & compliance' : 'Access & workflow';
const classes = [...modelText.matchAll(/^class (\w+)\(Base\):/gm)];
const tables = classes.map((match, index) => {
  const block = modelText.slice(match.index, classes[index + 1]?.index || modelText.length), name = block.match(/__tablename__ = "([^"]+)"/)?.[1];
  const spec = specs.find(item => item.table === name);
  const columns = [...block.matchAll(/^\s+(\w+): Mapped\[(.*?)\] = mapped_column\((.*)\)\s*(?:#.*)?$/gm)].map(m => {
    const args = splitTop(m[3]), options = kw(args.slice(1)), field = spec?.fields.find(item => item.name === m[1]);
    return { name: m[1], type: args[0], pythonType: m[2], nullable: options.nullable === 'True' || (options.nullable !== 'False' && m[2].includes('None')), primaryKey: options.primary_key === 'True', unique: options.unique === 'True', indexed: options.index === 'True', default: options.default || '', ...(field || {}), secret: ['secret', 'secret_json'].includes(field?.kind) };
  });
  assert.ok(name && columns.length, `Could not parse ${match[1]}`);
  const versioned = Boolean(spec) && columns.some(column => column.name === 'valid_from');
  return { name, className: match[1], title: spec?.title || match[1].replace(/([a-z])([A-Z])/g, '$1 $2'), domain: spec ? domainFor(spec.key) : 'System & deployment', key: spec?.key || null, endpoint: spec ? `/api/${spec.group}/${spec.key}` : ({ clients: '/api/setup/client (read only)', app_users: '/api/users', app_settings: '/api/branding; /api/setup/branding', audit_log: '/api/setup/audit', pending_changes: '/api/setup/changes', setup_review_runs: '/api/setup/review/runs', setup_go_lives: '/api/setup/go-live' }[name] || 'Internal / exposed through related service'), versioned, columns, help: spec?.help || 'Fixed system table; not generated catalogue CRUD.', uniqueConstraints: [...block.matchAll(/UniqueConstraint\(([^)]+)\)/g)].map(m => m[1]), hook: spec?.hook || null };
});
const relations = [];
for (const table of tables) {
  if (table.columns.some(column => column.name === 'client_id')) relations.push({ from: table.name, field: 'client_id', to: 'clients', target: 'id', many: false, optional: false, basis: 'Client ownership (logical, no ORM ForeignKey declaration)' });
  for (const column of table.columns.filter(column => column.ref)) relations.push({ from: table.name, field: column.name, to: byKey[column.ref].table, target: 'rid', many: column.kind === 'refs', optional: !column.required, basis: 'Catalogue reference; stable record ID' });
}
for (const [from, field, to, target, many] of [
  ['app_users', 'person_rid', 'persons', 'rid', false], ['app_users', 'scope_entity_rids', 'legal_entities', 'rid', true], ['app_users', 'scope_location_rids', 'locations', 'rid', true], ['app_users', 'scope_department_rids', 'departments', 'rid', true],
  ['number_counters', 'series_rid', 'number_series', 'rid', false], ['number_allocations', 'series_rid', 'number_series', 'rid', false], ['setup_issues', 'run_id', 'setup_review_runs', 'id', false], ['setup_go_lives', 'run_id', 'setup_review_runs', 'id', false],
]) relations.push({ from, field, to, target, many, optional: many || tables.find(table => table.name === from).columns.find(column => column.name === field).nullable, basis: 'Logical service/model relationship; not an SQL FK' });
const frontendRecords = [
  ['clients', 'PlatformConsole.jsx', 'Client cards, group draft, branding, companies, modules and primary admin.', 'React state. No create-client API. Separate AWS deployment is an infrastructure process.'],
  ['setupData', 'TenantOnboarding.jsx', 'entities, outlets, registrations, banks, departments, designations, grades, employmentTypes, numbering, holidays, shifts, weeklyOffs, users, employeeImport, live.', 'New-group setup remains in React state; none of these wizard actions call APIs.'],
  ['people', 'GroupWorkspace.jsx', 'Local employee additions; imported records are projected from setupData.employeeImport.', 'Backend counterpart is persons + employment_assignments, not a new employee table.'],
  ['candidates', 'GroupWorkspace.jsx', 'Offer drafts, accepted status, document task checks and day-one tasks.', 'Preview only. No verified candidate/offer API mapping.'],
  ['attendance', 'GroupWorkspace.jsx', 'Manual employee/date/status/hours records.', 'Preview only; the setup catalogue is not the attendance transaction contract.'],
  ['leave', 'GroupWorkspace.jsx', 'Requests and local Pending/Approved/Rejected decisions.', 'Preview only; unrelated to backend pending_changes for backdated setup edits.'],
  ['inputs / runs', 'GroupWorkspace.jsx', 'Monthly earnings/deductions, calculated payroll snapshots and approval status.', 'Preview only. Payroll calendars and bank-account masters do not implement payroll execution.'],
  ['cycles / ratings / increments', 'GroupWorkspace.jsx', 'Review dates, ratings and increment proposals.', 'Preview only. No verified performance service contract in the pinned setup API.'],
  ['exits', 'GroupWorkspace.jsx', 'Resignation, clearance checklist, amounts and settlement status.', 'Preview only. Backend Salary component / Exit clearance / Letter template entities are later scope.'],
  ['notices', 'GroupWorkspace.jsx', 'Circulars stored for the current group.', 'Preview only; no email or notification service is called.'],
  ['events / approvals', 'tenantWorkspaceModel.js', 'events stores local activity; approvals is initialized but the inbox uses leave records.', 'Neither is the authoritative backend audit_log or pending_changes table.'],
  ['chats / session', 'GroupWorkspace.jsx; TenantLogin.jsx', 'Local canned summaries and role/employee preview selection.', 'No AI or authentication. Product decision specifies future Ask Brain link.'],
];
const screens = [
  ['Group onboarding', 'PlatformConsole.jsx', 'Six steps: profile, branding, companies, modules, admin, review.', 'clients / app_settings / legal_entities / app_users', 'Platform client creation is a mock-up. Reuse supported UI for deployment first-run and branding.'],
  ['Sign-in / four roles', 'TenantLogin.jsx', 'Company identity and role previews.', 'app_users / app_settings', '/api/branding; /api/auth/login; /api/auth/new-password; /api/auth/me. Roles must come from the server.'],
  ['01 Legal entities', 'TenantOnboarding.jsx', 'Company cards, plain PAN, nested signatory array.', 'legal_entities / entity_signatories / states', 'Add backend hierarchy, employer/grouping-only distinction, separate dated signatories and masked PAN.'],
  ['02 Outlets', 'TenantOnboarding.jsx', 'Entity, category label, city, inside label and radius.', 'outlets / locations / entity_locations / master_items', 'Map entity and parent IDs, category codes and attendance_radius_m; site creation is handled by backend.'],
  ['03 Registrations', 'TenantOnboarding.jsx', 'Registration labels, scope, number, expiry.', 'statutory_registrations / master_items / states', 'Current backend enum is PF/ESI/PT/LWF/TDS/OTHER. Do not assume every frontend GST/licence/expiry field is already supported.'],
  ['04 Bank accounts', 'TenantOnboarding.jsx', 'Company accounts and masked last-four display.', 'bank_accounts', 'Do not confuse company payment accounts with employee_bank_accounts for employee salary.'],
  ['05 Organisation', 'TenantOnboarding.jsx', 'Departments, designations, grades and employment types.', 'departments / department_entities / designations / grades / employment_types / cost_centres', 'Local arrays and labels require record adapters and persisted rid references.'],
  ['06 Numbering', 'TenantOnboarding.jsx', 'Group/entity prefix, digits, next value and keep-imported flag.', 'number_series / number_counters / number_allocations', 'Use server allocation; preview only endpoint does not reserve a number.'],
  ['07 Time setup', 'TenantOnboarding.jsx', 'Holiday rows, coverage flag, shifts and weekly offs.', 'holiday_calendars / shifts / weekly_off_patterns', 'Holidays are JSON inside a dated calendar, associated with location_rids. There is no separate backend holiday table here.'],
  ['08 Users & roles', 'TenantOnboarding.jsx', 'Name/email/role/scope and invitation preview.', 'app_users / role_permissions', '/api/users is not versioned; no effective-date/reason or history endpoint. Invitations are not sent by the preview.'],
  ['09 Employee import', 'TenantOnboarding.jsx; tenantImport.js', 'CSV template, local validation and correction.', 'persons / employment_assignments / employee_bank_accounts', 'Use dedicated /api/employee/import template/dry-run and backend column names; current UI omits sensitive columns.'],
  ['10 Review & go-live', 'TenantOnboarding.jsx', 'Local readiness checklist and setupData.live flag.', 'setup_review_runs / setup_issues / setup_go_lives', 'Use server review/warnings/blockers and permission-gated activation. Client card Live and company setup Live are different preview states.'],
  ['Operational modules W2–W27', 'GroupWorkspace.jsx', 'Directory, offers, attendance, leave, payroll, performance, reports, exits and self-service.', 'See frontend state view', 'All current new-group actions are local. Backend resource availability is not proof of a matching transactional module API.'],
];
const changes = [
  ['Original conglomerate root', 'Client deployment + optional GROUP legal entity', 'A legal-entity GROUP is inside a client; it is not a platform client-provisioning record.'],
  ['id used for all relationships', 'Version row id and stable business rid', 'Catalogue refs point to rid. Multiple dated rows can belong to one record. No SQL ForeignKey declarations are present in the inspected ORM model.'],
  ['Flat legal entities / outlet chain', 'Nested legal_entities and outlets; physical locations remain separate', 'Grouping-only nodes cannot employ people or own outlets. Shared sites and entity-location links are preserved.'],
  ['Signatory fields/embedded arrays', 'Separate entity_signatories records', 'The current frontend still uses an embedded array and needs migration at the API adapter boundary.'],
  ['Employee as one business table', 'Person + one or more EmploymentAssignment records', 'One person may have several jobs, pay shares and reporting relationships. The flat frontend employee is a projection.'],
  ['Independent holiday table', 'holiday_calendars.holidays JSON + location_rids', 'Map UI holiday rows and coverage to the calendar resource.'],
  ['Generated DDL presented as the implementation', 'Pinned ORM/spec dictionary + frontend mappings', 'This document emits no DDL or migrations. Use backend Alembic/model generation for any database change.'],
];
const rules = [
  ['Preview status', 'All current new-group wizard and module actions are local. Public/supported backend routes are references for future integration.'],
  ['Client boundary', 'One deployment/account/database per client. No create-client API. Currency/domain and first-run identity originate from client.yaml.'],
  ['Logical references', 'Lines in ER views describe application references, not SQL FK constraints. JSON lists and polymorphic resource/rid links are identified separately.'],
  ['Effective dating', 'Create uses valid_from / valid_to. Catalogue edits use effective_from / change_reason. HTTP 202 means pending approval, not a saved approved version.'],
  ['History and lifecycle', 'Catalogue GET {resource}/{rid}/history; deactivate/reactivate/end rather than delete. Users/branding have separate contracts and must not be assumed versioned.'],
  ['Sensitive values', 'PAN, Aadhaar, UAN, ESIC and account numbers are encrypted backend fields with role masking. Current entity PAN is still plain in UI. Bank cards use last four digits. History/import views must mask values and never submit masked placeholders.'],
  ['Import', 'Dedicated employee import supports Excel/CSV, dry_run and column mapping. person_ref groups multiple job rows for one person. Salary bank fields must be supplied together.'],
  ['Readiness', 'Backend review distinguishes warnings from blockers and grouping-only nodes from employers. The local UI checklist is not the production statutory policy.'],
  ['Outstanding Jira', 'Effective-date/reason controls, HTTP 202 feedback, record history, consistent masking and accepted import columns are planned, not implemented. Starts after PEAKHRMS-173; Priyanka review and recording remain outstanding.'],
  ['Product decisions', 'Platform creation and embedded chats are prototype scope pending confirmation. Existing accepted decisions specify per-client deployments and a future Ask Brain link.'],
];
const extractAssignment = name => importerText.match(new RegExp(`^${name}\\s*=\\s*(\\[[\\s\\S]*?\\]|\\{[\\s\\S]*?\\})`, 'm'))?.[1] || '';
const stringValues = text => [...text.matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]);
const jobRefs = [...extractAssignment('JOB_REFS').matchAll(/^\s*"([^"]+)":/gm)].map(m => m[1]);
const importColumns = ['person_ref', ...stringValues(extractAssignment('PERSON_COLS')), ...jobRefs, ...stringValues(extractAssignment('OTHER_COLS')), ...stringValues(extractAssignment('BANK_COLS'))];
const model = { title: 'Peak HRMS · data model and frontend alignment', edition: '2026-12-02 · review draft', date, backendRevision: revision, uiBaseline: 'c1485d0', sourceOriginal: 'Hotel Vivek HRMS data model (1).html (original retained in Downloads)', physicalForeignKeysDeclared: (modelText.match(/ForeignKey\(/g) || []).length, tables, relations, frontendRecords: frontendRecords.map(([name, file, fields, status]) => ({ name, file, fields, status })), screens: screens.map(([screen, file, current, records, integration]) => ({ screen, file, current, records, integration })), changes, rules, importColumns };

assert.equal(tables.length, specs.length + 10, 'Catalogue/fixed table count mismatch');
assert.equal(tables.filter(table => table.versioned).length, specs.length, 'Fixed system references are not versioned catalogue records');
assert.ok(tables.every(table => new Set(table.columns.map(column => column.name)).size === table.columns.length));
assert.ok(specs.every(spec => spec.fields.every(field => tables.find(table => table.name === spec.table).columns.some(column => column.name === field.name))), 'Spec field missing from ORM extraction');
assert.ok(relations.every(edge =>
  tables.some(table => table.name === edge.from && table.columns.some(column => column.name === edge.field)) &&
  tables.some(table => table.name === edge.to && table.columns.some(column => column.name === edge.target))
));
assert.equal(importColumns.length, new Set(importColumns).size);
assert.ok(['pan', 'aadhaar', 'uan', 'esic_number', 'bank_account_number', 'joining_date'].every(field => importColumns.includes(field)));
const mermaid = ['%% Logical application references, not SQL foreign keys. Catalogue links target stable rid.', '%% Pinned backend: ' + revision, 'erDiagram', ...tables.map(table => `  ${table.name.toUpperCase()} {\n${table.columns.map(column => `    ${column.type.replace(/\(.*/, '').replace(/[^A-Za-z0-9_]/g, '')} ${column.name}${column.primaryKey ? ' PK' : ''}`).join('\n')}\n  }`), ...relations.map(edge => `  ${edge.to.toUpperCase()} ${edge.many ? '}o' : edge.optional ? '|o' : '||'}..o{ ${edge.from.toUpperCase()} : "${edge.field}${edge.many ? ' (JSON list)' : ''} -> ${edge.target}"`)].join('\n');
const output = resolve(root, 'docs'); mkdirSync(output, { recursive: true });
const json = JSON.stringify(model, null, 2);
writeFileSync(resolve(output, `hrms-data-model-${date}.json`), json + '\n');
writeFileSync(resolve(output, `hrms-data-model-${date}.mmd`), mermaid + '\n');
const template = readFileSync(resolve(root, 'scripts/model-reference.template.html'), 'utf8');
assert.ok(template.includes('__MODEL_JSON__') && template.includes('__MERMAID_JSON__'));
const safe = text => text.replace(/</g, '\\u003c');
writeFileSync(resolve(output, `HRMS_DATA_MODEL_FRONTEND_${date}.html`), template.replace('__MODEL_JSON__', () => safe(json)).replace('__MERMAID_JSON__', () => safe(JSON.stringify(mermaid))));
console.log(JSON.stringify({ tables: tables.length, catalogueResources: specs.length, columns: tables.reduce((sum, table) => sum + table.columns.length, 0), logicalReferences: relations.length, physicalForeignKeysDeclared: model.physicalForeignKeysDeclared, importColumns: importColumns.length, screenMappings: screens.length, output }, null, 2));
