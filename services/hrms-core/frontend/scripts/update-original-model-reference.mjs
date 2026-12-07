import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import vm from 'node:vm';

// Preserve the original HTML design. Produce a reviewed working copy before
// the separately authorized copy back to the user's Downloads file.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backup = path.join(root, 'docs/source-backups/Hotel Vivek HRMS data model (original-2026-12-02).html');
const output = path.join(root, 'docs/Hotel Vivek HRMS data model (updated).html');
const original = fs.readFileSync(backup, 'utf8');
let html = original.replace(/\r\n/g, '\n');
const model = JSON.parse(fs.readFileSync(path.join(root, 'docs/hrms-data-model-2026-12-02.json'), 'utf8'));
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
function replaceOnce(before, after) { assert.ok(html.includes(before), 'Original anchor missing: ' + before.slice(0, 75)); html = html.replace(before, () => after); }
function replaceSpan(start, end, content) { const first = html.indexOf(start), last = html.indexOf(end, first); assert.ok(first >= 0 && last > first, 'Original schema section not found'); html = html.slice(0, first) + content + html.slice(last); }

const domains = {
  geo: ['Geography and shared masters', 'Current stored fields for states, physical locations, reusable master items and deployment branding settings. Country and address values are fields in these records; separate country/city/address tables from the earlier proposal are not present in the inspected backend.'],
  org: ['Organisation hierarchy', 'One client deployment contains nested legal entities and employer outlets. A grouping-only legal entity has is_employer=false. Outlets can nest and can share a physical location; entity-location links preserve the employer/site relationship.'],
  stat: ['Statutory and compliance', 'Current statutory-registration and company-bank records. The frontend captures additional registration/licence labels and expiry information that must not be assumed to be accepted by the current statutory API.'],
  lic: ['Licences and documents', 'The current backend has a generic dated document resource with owner_type and owner_rid. The frontend logo picker and candidate document checklists are separate preview behavior; the earlier dedicated outlet-licence tables are not implemented by this inspected backend.'],
  ppl: ['Departments, designations and people', 'Person, job assignments, departments, designations, grades, employment types, reporting lines and employee salary accounts. A frontend employee row is a projection of Person + Employment assignment. User roles and scopes come from authenticated backend context after integration.'],
  pol: ['Policies, calendars and change workflow', 'Numbering, calendars, time patterns, permissions, backdated changes, audit, readiness review and go-live. The current frontend still performs these wizard/module actions locally; persisted history and approval responses remain integration work.'],
};
const domainFor = name => ['master_items', 'states', 'locations', 'app_settings'].includes(name) ? 'geo' : ['clients', 'legal_entities', 'entity_signatories', 'outlets', 'entity_locations'].includes(name) ? 'org' : ['statutory_registrations', 'bank_accounts'].includes(name) ? 'stat' : name === 'documents' ? 'lic' : ['persons', 'employment_assignments', 'employee_bank_accounts', 'departments', 'department_entities', 'designations', 'cost_centres', 'grades', 'employment_types', 'reporting_lines', 'app_users'].includes(name) ? 'ppl' : 'pol';
const sqlType = type => type.startsWith('String(') ? type.replace('String', 'varchar') : type.startsWith('Numeric(') ? type.replace('Numeric', 'numeric') : type.startsWith('DateTime(') ? 'timestamptz' : ({ Integer: 'integer', Boolean: 'boolean', Text: 'text', Date: 'date', JSON: 'json' }[type] || type);
const tables = model.tables.map(table => ({
  n: table.name, d: domainFor(table.name), lk: ['states', 'master_items'].includes(table.name) ? 1 : 0, api: table.endpoint, dated: table.versioned, note: table.help,
  cols: table.columns.map(column => {
    const reference = model.relations.find(edge => edge.from === table.name && edge.field === column.name);
    const notes = [column.label, column.kind ? (column.readOnly ? 'Server-set API field' : `API input: ${column.required ? 'required' : 'optional'}`) : 'System/separate API field', column.secret ? 'Encrypted at backend; mask in read/history/import views' : '', column.choices?.length ? `Accepted values: ${column.choices.join(', ')}` : '', column.pattern ? `API format rule: ${column.pattern}` : '', reference ? `Logical reference to ${reference.to}.${reference.target}${reference.many ? ' (JSON array of record ids)' : ''}; not a declared SQL foreign key` : '', column.name === 'rid' && table.versioned ? 'Stable business record id; id identifies a version row' : '', column.name === 'rid' && !table.versioned ? 'Polymorphic target record id; this system table is not versioned catalogue data' : ''].filter(Boolean).join('. ');
    return { n: column.name, t: sqlType(column.type), f: [column.primaryKey ? 'PK' : '', column.unique ? 'UK' : '', column.nullable ? 'N' : ''].filter(Boolean).join(' '), r: reference?.to || '', rt: reference?.target || '', many: Boolean(reference?.many), note: notes, secret: column.secret };
  }),
}));

const captures = {
  geo: [
    ['Brand & experience', 'appName, welcome, accent, logo, navigation, density', 'Branding API supports display_name, tagline, primary_colour, accent_colour, theme and logo upload. Navigation/density preferences have no agreed persistence contract. Current logo is a blob URL; current UI accepts SVG/2 MB while API requires PNG/JPEG/WebP/1 MB.'],
    ['Group defaults', 'country, city, currency, timezone, fiscal, language, domain', 'Deployment identity/defaults originate from client.yaml. They are not a create-client API request.'],
    ['Masters drawer', 'category name, code, active, source', 'Map labels to master_items.label and code; use master_type=outlet_category and supported customise/reset/deactivate operations.'],
  ],
  org: [
    ['Group onboarding', 'name, code, industry, domain, appName, entities[], modules[], admin, email, role, launchDate, confirmed, status', 'React-only client draft. No create-client/provisioning API. GROUP legal entities inside one client are different from client deployments.'],
    ['Company details', 'name, short, code, state, pan, address, status', 'Map to legal_entities.registered_name, short_name, code, state_rid, pan, registered_address and version lifecycle fields. Current UI PAN is still displayed in full.'],
    ['Authorised signatories', 'name, designation, from, to', 'Current UI nests an array under the company. Backend uses entity_signatories with legal_entity_rid, valid_from and valid_to.'],
    ['Outlets', 'name, code, entity, category, inside, city, radius, status; import can include state/address/pincode', 'Map to legal_entity_rid, category code, parent_outlet_rid, attendance_radius_m and location/address fields. Current outlet form does not expose every backend field.'],
    ['Backend hierarchy fields not yet captured', 'parent_legal_entity_rid, entity_level, is_employer, constitution, incorporation_date', 'These are supported backend fields, not a claim that the current frontend form captures them.'],
  ],
  stat: [
    ['Registrations', 'type, entity, scope, number, status, expires', 'Current API captures legal_entity_rid, type, state_rid, number, status and other_name. Existing enum PF/ESI/PT/LWF/TDS/OTHER does not directly accept every UI GST/FSSAI/licence label or expiry field.'],
    ['Company payment accounts', 'ifsc, bank, branch, account, confirm, usage; saved last4 and status', 'UI discards the full account number after save. Map through bank-accounts schema; never submit confirm/last4 as the full account number. Cards are already masked.'],
  ],
  lic: [
    ['Group logo', 'Selected local File; logo blob URL', 'Upload the File through /api/setup/branding/logo after authentication. A blob URL is not a persisted storage key or logo_url.'],
    ['Candidate documents', 'Personal details, Identity documents, Bank details, Signed offer checkboxes', 'Current implementation stores task labels, not actual uploaded documents. Do not create document rows from checklist flags without an agreed upload flow.'],
  ],
  ppl: [
    ['Departments', 'name, code, cost, entities[], active', 'Department names/codes, cost centres and department-entity links are separate backend resources.'],
    ['Designations / grades / employment types', 'designation name, code, department, grade; grade code/name; employment-type name', 'Map designation name to title. Backend relationships and grade/employment-type fields are not identical to UI strings.'],
    ['Admin user', 'name, email, role, scope, status, linked, lastInvite', 'Map to app_users.display_name, email, roles and scope arrays; /api/users has no effective-date/reason fields or record-history endpoint. Invite/resend is a frontend preview.'],
    ['Add employee', 'name, entity, outlet, department, designation, email, phone, joined, salary; generated code/status', 'Frontend flat employee is local. Backend separates persons and employment_assignments; current frontend salary is not a verified payroll contract.'],
    ['Current employee import template', 'employee_number, first_name, last_name, date_of_birth, phone, email, date_of_joining, legal_entity_code, location_code, department_code, designation_code, grade_code, employment_type_code, shift_code, weekly_off_code, reports_to', 'Current local validator can also read monthly_gross. Backend uses joining_date, reports_to_employee_number, person_ref and its own template/mapping.'],
    ['Backend identity / salary-account import columns to add', 'pan, aadhaar, uan, esic_number, bank_account_number, bank_ifsc, bank_name, account_holder_name', 'Accepted by the pinned backend importer; missing from the current frontend template. Identity/account values must be masked in read/history/import preview screens.'],
  ],
  pol: [
    ['Employee numbering', 'mode, keepImported, entity, prefix, digits, next; groupSeries', 'Backend uses number_series, number_counters and number_allocations; local preview numbering is not authoritative allocation.'],
    ['Time setup', 'holiday date/name/type, holidayCoverage; shift name/code/start/end/break/scope; weekly-off code/name/scope', 'Map holidays to holiday_calendars.holidays JSON and location_rids. Map shift/week-off fields to actual API schema; coverage is not a standalone table.'],
    ['Review / go-live', 'goLiveDate, live, local checklist progress; client.status Live', 'Use server setup_review_runs, setup_issues and setup_go_lives. Local group-card Live and company live are separate flags, not deployment activation.'],
    ['Edit metadata and history pending', 'effective_from, change_reason, pending_change, version history', 'Required Jira additions after PEAKHRMS-173. Current wizard forms do not yet capture these values. HTTP 202 must show Sent for approval without replacing approved data.'],
    ['Local workspace module records', 'candidates{name,entity,role,gross,joining,email,status,documents,tasks}; attendance{employee,date,status,hours}; leave{employee,type,from,to,reason,entity,status}', 'React-only records, not new SQL tables. No candidate, attendance or leave transaction API was verified in the inspected setup branch.'],
    ['Local payroll / performance / exit records', 'inputs{employee,month,gross,additions,deductions}; runs{month,entityScope,rows,status,created,approvedBy}; cycles{name,from,to,entity,status}; ratings{employee,cycle,score,comment}; increments{employee,current,percent,effective,proposed,status}; exits{employee,lastDay,reason,clearance,status,earnings,deductions,amountsSet}', 'Preview only. Company bank/calendar masters and setup pending_changes are not payroll or leave approvals.'],
    ['Local communications / activity / session', 'notices{title,body,entity,date,status}; events{id,time,summary,employee,actor}; chats{owner,id,title,messages[{role,text,scope}]}; session{role,employeeId}', 'No email, AI, production authentication or backend audit persistence. Product decision specifies a future Ask Brain link.'],
  ],
};

const uiSource = fs.readFileSync(path.join(root, 'src/TenantOnboarding.jsx'), 'utf8');
const entityRows = uiSource.match(/entities:\s*\[([\s\S]*?)\n\s*\],/)?.[1] || '';
const outletRows = uiSource.match(/outlets:\s*\[([\s\S]*?)\n\s*\],/)?.[1] || '';
const strField = (text, key) => text.match(new RegExp(`\\b${key}:\\s*'([^']*)'`))?.[1] || '';
const entityCodes = Object.fromEntries(entityRows.split('\n').filter(line => line.includes('{ id:')).map(line => [strField(line, 'id'), strField(line, 'code')]));
const seed = outletRows.split('\n').filter(line => line.includes('{ id:')).map(line => [strField(line, 'code'), strField(line, 'name'), strField(line, 'category'), entityCodes[strField(line, 'entity')]]);
assert.equal(seed.length, 7, 'Recheck current frontend seed extraction');
assert.ok(seed.every(row => row.every(Boolean)));

replaceOnce('<p class="lede">A developer reference for the setup layer of the HRMS. Users register the group first, then each legal entity, then the outlets. Statutory registrations, licences, departments and people all hang off that chain. Every diagram, field table and SQL script below is generated from one schema definition, so they always match.</p>', '<p class="lede">A developer reference for the current captured fields and schema: the React group/company setup screens mapped to backend phase-1 records. Updated 2 December 2026. Client deployment → nested legal entities → outlets/sites → people and jobs. Diagrams and field tables use the inspected schema; current frontend-only collections are explicitly identified.</p>\n<p class="note">Schema reference: backend commit <code>5b947926723c</code>; frontend baseline <code>c1485d0</code>. APIs are not yet connected to our new wizard. This updates the reference file only; it does not migrate a database.</p>');
replaceOnce('Overview: the main hierarchy and the tables that depend on it. Lookup tables, addresses and documents appear in their own domain diagrams.', 'Overview: the main logical record relationships. References to catalogue records use stable rid values; these lines do not assert physical SQL foreign-key constraints. Full fields and current capture mappings appear under each domain.');
replaceSpan('<ul>\n<li><b>Keys.</b>', '</ul>\n</div></section>', '<ul>\n<li><b>Keys.</b> Physical <code>id</code> identifies a row. Versioned catalogue records also have a stable <code>rid</code>; references point to that rid across versions. Fixed tables such as users, audit and review runs have their own contracts.</li>\n<li><b>Effective dating.</b> Catalogue rows use <code>valid_from</code>, <code>valid_to</code> and <code>is_active</code>. Edit requests use <code>effective_from</code> and <code>change_reason</code>. A backdated edit can return HTTP 202 and wait for approval; the frontend must not show it as already applied.</li>\n<li><b>Audit and history.</b> Actual stored audit/version fields are included in the dictionaries below. Catalogue history is exposed through <code>GET {resource}/{rid}/history</code>. Users and branding are separate, non-versioned contracts.</li>\n<li><b>No hard deletes.</b> Saved catalogue records use deactivate, reactivate or end operations. Current frontend Remove/toggle actions require API integration and dated metadata rather than local deletion.</li>\n<li><b>Client and hierarchy.</b> One client has its own deployment, AWS account and database. Optional GROUP nodes and companies are legal_entities inside that client. There is no create-client/provisioning API for the platform preview.</li>\n<li><b>People and jobs.</b> One Person can have several dated Employment assignments, each with its legal entity, location, department and pay share. The flat frontend employee row is a projection, not the complete persisted model.</li>\n<li><b>Sensitive data.</b> Backend identity/account fields are encrypted and masked by role. Current company PAN is still plain in the frontend; masking, history and edit metadata remain Jira work. Never submit a displayed mask as a replacement value.</li>\n');
replaceOnce('Simple format rules are enforced in the database as CHECK constraints. Rules that involve more than one table are enforced in the application layer or with triggers.', 'API input schemas and application hooks validate formats, references, scope and dating. The nullable database column alone does not describe API requiredness. Do not assume every reference below has a physical SQL foreign key or database CHECK constraint.');
replaceOnce('<h2>Seed data: confirmed structure</h2>', '<h2>Seed data: current frontend sample structure</h2>');
replaceOnce('These are the rows to load at go-live, from the structure confirmed on 27 Nov 2026. The codes are proposals; change them before loading if the client prefers others.', 'These seven outlet rows currently appear in the Hotel Vivek frontend setup seed. They are sample UI records, not confirmed go-live data or the backend database seed. New groups start with their own empty setup.');
replaceOnce('Conglomerate <code>HVG</code> Hotel Vivek Group. Legal entities: <code>SLH</code> Suresh Lakshan Hotels Pvt Ltd (name taken from the brand material) and <code>HVL</code> Hotel Vivek (registered name to be confirmed).', 'Frontend tenant code <code>HV</code>, Hotel Vivek Group. Current setup entity codes: <code>SLH</code> and <code>HVPL</code>. Actual legal identities and registration details must come from verified client records; frontend sample values are not authoritative.');
replaceOnce('The script creates the tables first and adds the foreign keys at the end, because some references are circular: <code>legal_entity</code> points to its HR head in <code>employee</code>, and <code>employee</code> points back to <code>legal_entity</code>. The lookup seed inserts are included.', 'The column-reference script below is generated from the inspected table dictionary. It is not an executable migration contract: use the backend catalogue generator and Alembic for database changes. Logical rid links are recorded as comments; no new foreign-key constraints, client seed inserts or application defaults are invented here.');
replaceSpan('<div class="flag"><b>Hotel Vivek legal entity:', '</div></section>\n\n<script src=', [
  ['Current capture vs backend fields', 'Current captured names and their backend mapping are shown per domain below. Backend-supported fields absent from the current UI are labeled as pending, and local payroll/leave/chat records are not added as SQL tables.'],
  ['API integration', 'The group wizard, ten-step company setup and new-group modules remain frontend-only. First-run, branding, entity hierarchy, import, review and go-live endpoints exist in the inspected backend but are not called by these screens.'],
  ['Edit metadata / approval / history', 'Add Effective from and Reason to supported edit forms, use HTTP 202 for Sent for approval, and expose record history after PEAKHRMS-173 locks the flow. Priyanka review and the ticket recording remain outstanding.'],
  ['Identity and salary import', 'The backend accepts PAN, Aadhaar, UAN, ESIC number and employee salary-account fields. These are missing from the current frontend import template. Date/manager columns also need mapping to joining_date and reports_to_employee_number.'],
  ['Contract exceptions', '/api/users has no effective-date/reason fields or history endpoint. Registration/licence expiry extras and module-entitlement persistence are not established by the current resource contracts. Confirm these gaps with the backend owner.'],
  ['Product decisions', 'The platform create-client screen remains a mock-up: clients are provisioned as separate deployments from client.yaml and a setup token. Existing decisions specify a future Ask Brain link, not an embedded HRMS chatbot.'],
].map(([title, text]) => `<div class="flag"><b>${esc(title)}:</b> ${esc(text)}</div>`).join('\n') + '\n');

const data = `const DOM=${JSON.stringify(domains)};\nconst T=${JSON.stringify(tables)};\nconst CAPTURE=${JSON.stringify(captures)};\n`;
replaceSpan('const DOM={', 'T.forEach(t=>', data);
replaceOnce("T.forEach(t=>{t.all=[c('id','bigint','PK','','Surrogate key'),...t.cols,...(t.eff?EFF:[])]});", 'T.forEach(t=>{t.all=t.cols});');
replaceOnce("const fks=T.flatMap(t=>t.all.filter(x=>x.r).map(x=>({from:t.n,col:x.n,to:x.r,nul:x.f.includes('N')})));", "const fks=T.flatMap(t=>t.all.filter(x=>x.r).map(x=>({from:t.n,col:x.n,to:x.r,target:x.rt,many:x.many,nul:x.f.includes('N')})));");
replaceOnce("[[T.length,'tables'],[fks.length,'foreign keys'],[Object.keys(DOM).length,'domains'],[11,'outlets in seed data']]", `[[T.length,'schema tables'],[fks.length,'logical references'],[Object.keys(DOM).length,'domains'],[${seed.length},'frontend sample outlets']]`);
replaceOnce("const keyOf=x=>[x.f.includes('PK')?'PK':'',x.r?'FK':'',x.f.includes('UK')?'UK':''].filter(Boolean).join(', ');", "const keyOf=x=>[x.f.includes('PK')?'PK':'',x.f.includes('UK')?'UK':''].filter(Boolean).join(', ');");
replaceOnce("const rel=f=>`  ${U(f.to)} ${f.nul?'|o':'||'}--o{ ${U(f.from)} : \"${f.col}\"`;", "const rel=f=>`  ${U(f.to)} ${f.many?'}o':f.nul?'|o':'||'}..o{ ${U(f.from)} : \"${f.col} to ${f.target}${f.many?' JSON list':''}\"`;");
replaceSpan("const ovT=new Set(", "const keyTags=x=>", "const ovT=new Set(['clients','legal_entities','outlets','locations','entity_locations','entity_signatories','persons','employment_assignments','employee_bank_accounts','departments','app_users','setup_review_runs','setup_go_lives']);const seen=new Set();\nmmd.overview='erDiagram\\n'+fks.filter(f=>ovT.has(f.from)&&ovT.has(f.to)).filter(f=>{const k=f.to+'>'+f.from;if(seen.has(k))return false;seen.add(k);return true}).map(rel).join('\\n');\n");
replaceOnce("${x.r?'<code>'+esc(x.r)+'.id</code>':''}", "${x.r?'<code>'+esc(x.r)+'.'+esc(x.rt)+'</code>'+(x.many?' (JSON list)':'')+' · logical reference':''}");
replaceOnce("<span>${t.all.length} columns${t.lk?", "<span>${t.all.length} columns · ${t.dated?'versioned catalogue':'fixed system'}${t.lk?");
replaceOnce('<div class="inner scroll"><table class="stack"><thead><tr><th>Column', '<div class="inner scroll"><p class="note">API: <code>${esc(t.api)}</code>. Required below describes stored-column nullability; API requirements and accepted values are listed in Notes.</p><table class="stack"><thead><tr><th>Column');
const captureHtml = "const captureTable=d=>`<details><summary>Current frontend captured fields<span>Screen fields and backend mapping; no new SQL tables</span></summary><div class=\"inner scroll\"><table class=\"stack\"><thead><tr><th>Screen / data capture</th><th>Current fields</th><th>Schema mapping / status</th></tr></thead><tbody>${(CAPTURE[d]||[]).map(row=>`<tr>${row.map((value,i)=>`<td>${i===1?'<code>'+esc(value)+'</code>':esc(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;\n";
replaceOnce("document.getElementById('domains').innerHTML=", captureHtml + "document.getElementById('domains').innerHTML=");
replaceOnce('<div class="why">${esc(w)}</div><div class="plate">', '<div class="why">${esc(w)}</div>${captureTable(d)}<div class="plate">');

const rules = [
  ['Catalogue record identity', 'id = version row; rid = stable business record', 'API/application; references are logical, not invented physical FKs'],
  ['PAN: 5 letters, 4 digits, 1 letter; Aadhaar/UAN: 12 digits; ESIC IP: 10 digits', 'legal_entities.pan; persons.pan/aadhaar/uan/esic_number', 'API schema; encrypted storage and role masking'],
  ['IFSC: 4 letters + 0 + 6 alphanumeric characters; account number 6–20 digits', 'bank_accounts; employee_bank_accounts', 'API schema; account numbers stored encrypted'],
  ['GROUP nodes may be non-employers; hierarchy cannot loop', 'legal_entities.parent_legal_entity_rid, entity_level, is_employer', 'Backend hook and access rules'],
  ['Outlet belongs to one employer and may share a physical site', 'outlets.legal_entity_rid, location_rid, parent_outlet_rid', 'Backend outlet hook; site/entity-location links maintained by backend'],
  ['One person can have multiple jobs; pay-share/date rules apply', 'persons; employment_assignments', 'Onboarding/import service and assignment hooks'],
  ['Backdated edit returns pending approval rather than changing the approved view', 'effective_from, change_reason; pending_changes', 'Backend 202 response; frontend integration pending'],
  ['Do not delete saved catalogue history', 'valid_from, valid_to, is_active; history route', 'Deactivate/reactivate/end API; DELETE refused'],
  ['Holiday dates are JSON within calendars assigned to locations', 'holiday_calendars.holidays, location_rids', 'Calendar validation; no separate holiday table in this backend'],
  ['Use actual backend import columns and dry run', 'person_ref, joining_date, reports_to_employee_number and identity/salary fields', '/api/employee/import; current frontend template requires changes'],
  ['Review warnings differ from launch blockers; grouping-only entities have different requirements', 'setup_review_runs, setup_issues, setup_go_lives', 'Server review/go-live service; local UI checklist is not authoritative'],
  ['Sensitive masks must never replace stored values', 'PAN, Aadhaar, UAN, ESIC and account displays/history/import', 'Backend masking plus frontend display and edit handling'],
];
replaceSpan('const RULES=[', "document.getElementById('rules-body')", `const RULES=${JSON.stringify(rules)};\n`);
replaceSpan('const SEED=[', "document.getElementById('seed-body')", `const SEED=${JSON.stringify(seed)};\n`);
replaceSpan('const col=x=>', "document.getElementById('ddl').textContent=sql;", "const col=x=>`  ${x.n} ${x.t}${x.f.includes('PK')?' PRIMARY KEY':''}${!x.f.includes('N')&&!x.f.includes('PK')?' NOT NULL':''}${x.f.includes('UK')?' UNIQUE':''}`;\nlet sql='-- Hotel Vivek HRMS model reference, updated 2026-12-02.\\n-- Column-only design reference from inspected backend 5b947926723c; NOT an Alembic migration.\\n-- Python/application defaults, indexes, hooks, triggers and lifecycle rules are not reproduced.\\n-- Do not execute this against an existing database; use backend migrations.\\n\\n';\nsql+=T.map(t=>`-- ${t.dated?'Versioned catalogue':'Fixed system'}; ${t.api}\\nCREATE TABLE ${t.n} (\\n${t.all.map(col).join(',\\n')}\\n);`).join('\\n\\n');\nsql+='\\n\\n-- Logical record references (comments only; no physical FK constraints are added)\\n'+fks.map(f=>`-- ${f.from}.${f.col} -> ${f.to}.${f.target}${f.many?' [JSON list]':''}`).join('\\n');\n");

// Content changes only: preserve the original styles, font imports, navigation,
// section IDs, Mermaid version, copy controls, table/filter UI and HTML format.
assert.equal(html.match(/<style>[\s\S]*?<\/style>/)?.[0], original.replace(/\r\n/g, '\n').match(/<style>[\s\S]*?<\/style>/)?.[0], 'Original visual format changed');
for (const id of ['conventions', 'domains', 'rules', 'seed', 'sql', 'open', 'copy-ddl', 'copy-mmd', 'ddl', 'dia-overview']) assert.ok(html.includes(`id="${id}"`), id);
assert.equal(tables.reduce((sum, table) => sum + table.cols.length, 0), 563);
assert.ok(tables.every(table => table.cols.every(column => !column.r || tables.some(target => target.n === column.r && target.cols.some(field => field.n === column.rt)))));
for (const [index, script] of [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].entries()) if (!script[1].includes('src=')) new vm.Script(script[2], { filename: `original-model-script-${index}` });
if (original.includes('\r\n')) html = html.replace(/\n/g, '\r\n');
fs.writeFileSync(output, html);
console.log(JSON.stringify({ output, backup, tables: tables.length, fields: 563, frontendCaptureGroups: Object.values(captures).flat().length, sampleOutlets: seed.length, originalStylePreserved: true }, null, 2));
