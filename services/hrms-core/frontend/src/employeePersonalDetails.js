import { setEmploymentType } from './employmentTypes.js';

export const PERSONAL_FIELDS = ['first_name', 'last_name', 'date_of_birth', 'gender', 'phone'];
export const GENDERS = [{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }];

export function normaliseBirthDate(value) {
  const text = String(value || '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const dmy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  if (!iso && !dmy) return '';
  const year = Number(iso ? iso[1] : dmy[3]), month = Number(iso ? iso[2] : dmy[2]), day = Number(iso ? iso[3] : dmy[1]);
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const EARLIEST_BIRTH_DATE = '1900-01-01';

// A date input uses the browser's calendar day, which may differ from the UTC day.
export function localToday(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

export function birthDateProblem(value, today = localToday()) {
  if (!String(value ?? '').trim()) return '';
  const date = normaliseBirthDate(value);
  if (!date) return 'Enter a valid date of birth (YYYY-MM-DD or DD-MM-YYYY).';
  if (date < EARLIEST_BIRTH_DATE) return 'Date of birth must be on or after 1 January 1900.';
  if (date > today) return 'Date of birth cannot be in the future.';
  return '';
}

// UTC calendar arithmetic moves a leap-day birthday to 1 March in a non-leap year.
function eighteenthBirthday(dob) {
  const [year, month, day] = dob.split('-').map(Number);
  return new Date(Date.UTC(year + 18, month - 1, day)).toISOString().slice(0, 10);
}

export function employeeBirthDateProblem(value, today = localToday()) {
  const problem = birthDateProblem(value, today);
  const dob = normaliseBirthDate(value);
  if (problem || !dob) return problem;
  return eighteenthBirthday(dob) > today
    ? 'Date of birth ' + dob + ': this person is under 18, the minimum working age.' : '';
}

export function joiningDateProblem(join, birth, today = localToday()) {
  if (!join) return '';
  if (normaliseBirthDate(join) !== join) return 'Enter a valid joining date (YYYY-MM-DD).';
  if (join < '1950-01-01') return 'Joining date ' + join + ' is before 1950. Check the date.';
  const dob = normaliseBirthDate(birth);
  if (dob && !employeeBirthDateProblem(dob, today) && join < eighteenthBirthday(dob)) {
    return 'Joining date ' + join + ' is before this person turned 18 (date of birth ' + dob + '). Check both dates.';
  }
  return '';
}

export function employeePersonalIssues(record) {
  const issues = [];
  const labels = { first_name: 'First name', last_name: 'Last name', date_of_birth: 'Date of birth', gender: 'Gender', phone: 'Phone' };
  for (const column of PERSONAL_FIELDS) if (!String(record[column] || '').trim()) issues.push({ column, problem: `${labels[column]} is required.` });
  const dobProblem = employeeBirthDateProblem(record.date_of_birth);
  const joinProblem = joiningDateProblem(record.date_of_joining, record.date_of_birth);
  if (joinProblem) issues.push({ column: 'date_of_joining', problem: joinProblem });
  if (dobProblem) issues.push({ column: 'date_of_birth', problem: dobProblem });
  if (record.gender && !GENDERS.some(option => option.value === record.gender)) issues.push({ column: 'gender', problem: 'Gender must be exactly female, male or other (lowercase).' });
  if (record.phone && (!/^\+?[\d ()-]{7,20}$/.test(record.phone) || !/^\d{7,15}$/.test(String(record.phone).replace(/\D/g, '')))) issues.push({ column: 'phone', problem: 'Enter a valid phone number with 7 to 15 digits.' });
  return issues;
}

export function personalDetailFields(record = {}) {
  return [
    { name: 'first_name', label: 'First name', value: record.first_name, required: true },
    { name: 'last_name', label: 'Last name', value: record.last_name, required: true },
    { name: 'date_of_birth', label: 'Date of birth', type: 'date', value: normaliseBirthDate(record.date_of_birth), required: true },
    { name: 'date_of_joining', label: 'Joining date', type: 'date', value: record.date_of_joining, required: Boolean(record.date_of_joining) },
    { name: 'gender', label: 'Gender', type: 'select', value: record.gender, required: true, options: [{ value: '', label: 'Select gender' }, ...GENDERS] },
    { name: 'phone', label: 'Phone', type: 'tel', value: record.phone, required: true },
  ];
}

// Backfill personal details without reassigning historical jobs or changing employee numbers.
export function updateEmployeePersonalDetails(setup, employeeNumber, values) {
  const records = setup.employeeImport.importedRecords || [];
  const record = records.find(item => item.employee_number === employeeNumber);
  if (!record) throw new Error('This employee is no longer available. Reopen the form.');
  const details = Object.fromEntries(PERSONAL_FIELDS.map(key => [key, String(values[key] || '').trim()]));
  if (Object.hasOwn(values, 'date_of_joining')) details.date_of_joining = values.date_of_joining;
  const issues = employeePersonalIssues({ ...record, ...details });
  if (issues.length) throw new Error(issues.map(item => item.problem).join(' '));
  details.date_of_birth = normaliseBirthDate(details.date_of_birth);
  const updated = { ...record, ...details };
  const employee = Object.hasOwn(values, 'employment_type_code')
    ? setEmploymentType(setup, updated, values.employment_type_code)
    : updated;
  return { ...setup, employeeImport: { ...setup.employeeImport, importedRecords: records.map(item => item === record ? employee : item) } };
}
