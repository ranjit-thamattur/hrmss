import { employeeType, configuredTypes } from './employmentTypes.js';

export function emptyWorkspace() {
  return { people: [], candidates: [], attendance: [], leave: [], inputs: [], runs: [], cycles: [], ratings: [], increments: [], exits: [], notices: [], approvals: [], events: [], chats: [] };
}

export function employmentTypeOptions(setup, existing = []) {
  return [...new Set(['Permanent', 'Probation', 'Contract', 'Trainee', ...configuredTypes(setup).map(type => type.label), ...existing])]
    .filter(value => value && value !== 'Unspecified');
}

export function tenantEmployees(client, setup, workspace) {
  const imported = (setup.employeeImport?.importedRecords || []).map((record, index) => ({
    id: `import-${record.employee_number || index}`,
    hasStableId: Boolean(record.employee_number),
    code: record.employee_number || `${client.code}-${String(index + 1).padStart(5, '0')}`,
    name: `${record.first_name} ${record.last_name || ''}`.trim(),
    entity: setup.entities.find(item => item.code === record.legal_entity_code)?.id || '',
    outlet: setup.outlets.find(item => item.code === record.location_code && item.entity === setup.entities.find(entity => entity.code === record.legal_entity_code)?.id)?.id || '',
    department: record.department_code,
    designation: record.designation_code,
    grade: record.grade_code || '', employmentType: employeeType(setup, record).label,
    email: record.email || '', phone: record.phone || '', joined: record.date_of_joining || '',
    leavingDate: record.date_of_leaving || '',
    date_of_birth: record.date_of_birth || '', gender: record.gender || '',
    salary: Number(record.monthly_gross || 0), status: 'Active',
  }));
  const exits = new Map(workspace.exits.filter(exit => exit.status !== 'Cancelled').map(exit => [exit.employee, exit]));
  return [...imported, ...workspace.people].map(person => {
    const exit = exits.get(person.id);
    return { ...person, leavingDate: exit?.lastDay || person.leavingDate || person.lastDay || '',
      status: exit?.status === 'Settled' ? 'Exited' : person.status };
  });
}

export function canLinkHrEmployee(person) {
  return !!person.id && person.hasStableId !== false && !['Exited', 'Inactive', 'Deactivated'].includes(person.status);
}

export function linkedHrEmployee(workspace, people) {
  const id = workspace?.hrManagerEmployeeId;
  if (!id) return undefined;
  return people.find(person => String(person.id) === id && canLinkHrEmployee(person));
}

export function payrollRows(people, inputs, month) {
  return people.filter(person => person.status !== 'Exited').map(person => {
    const input = inputs.find(item => item.employee === person.id && item.month === month);
    const gross = Number(input?.gross ?? person.salary ?? 0);
    const additions = Number(input?.additions || 0), deductions = Number(input?.deductions || 0);
    return { employee: person.id, name: person.name, code: person.code, entity: person.entity, gross, additions, deductions, net: gross + additions - deductions, issue: !input ? 'Monthly input missing' : ![gross, additions, deductions].every(Number.isFinite) ? 'Invalid payroll amount' : gross <= 0 ? 'Gross pay required' : gross + additions - deductions < 0 ? 'Negative net pay' : '' };
  });
}

export function nextEmployeeCode(client, setup, people, entity) {
  const series = setup.numbering?.mode === 'entity' ? setup.numbering.series.find(item => item.entity === entity) : setup.numbering?.groupSeries;
  const prefix = series?.prefix || `${client.code}-`;
  const digits = Number(series?.digits || 5);
  const used = new Set(people.map(person => person.code));
  let sequence = Math.max(1, Number(series?.next || 1));
  while (used.has(prefix + String(sequence).padStart(digits, '0'))) sequence++;
  return prefix + String(sequence).padStart(digits, '0');
}

export function csvDownload(filename, headers, rows) {
  const escape = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const text = [headers, ...rows].map(row => row.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const tenantNavigation = [
  { name: 'Workspace', module: null, screens: [['W2', 'Overview'], ['W3', 'Modules'], ['W4', 'Company setup']] },
  { name: 'People', module: 'People', screens: [['W5', 'Import employees'], ['W6', 'Employee directory'], ['W7', 'Offer agent'], ['W8', 'Candidate documents'], ['W9', 'Day-one checklist'], ['W25', 'Employee self-service'], ['W26', 'Approvals'], ['W27', 'Employee timeline']] },
  { name: 'Time & leave', module: 'Attendance', screens: [['W10', 'Attendance'], ['W11', 'Leave']] },
  { name: 'Payroll & statutory', module: 'Payroll', screens: [['W12', 'Monthly inputs'], ['W13', 'Run payroll'], ['W14', 'Exceptions'], ['W15', 'Approve & outputs'], ['W16', 'Compliance calendar'], ['W21', 'Resignation & clearance'], ['W22', 'Full & final']] },
  { name: 'Performance', module: 'Performance', screens: [['W17', 'Review cycles'], ['W18', 'Phone review'], ['W19', 'Increments']] },
  { name: 'Insights', module: 'Reports', screens: [['W20', 'Reports'], ['W23', 'GM dashboard']] },
  { name: 'Communications', module: 'Communications', screens: [['W24', 'Circulars & wishes']] },
];

export { rolePages } from './tenantAccess.js';
