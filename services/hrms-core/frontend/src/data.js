export const employees = [
  { id: 1, initials: 'SK', name: 'Selvi K.', code: 'HV0001', role: 'Room Attendant', entity: 'Vivek Hotels', location: 'Ooty', department: 'Housekeeping', grade: 'G2', status: 'Active', phone: '+91 96394X XX96', language: 'Tamil', joined: '01 Aug 2022', shift: 'A · 07:00–15:00', pan: 'XXXXX1921X', uan: '1067953757XX', bank: 'HDFC Bank ·· 8240', flag: 'Change' },
  { id: 2, initials: 'SM', name: 'Senthil Kumar M.', code: 'HV0002', role: 'Captain', entity: 'Vivek Resorts', location: 'Kotagiri', department: 'F&B Service', grade: 'G3', status: 'Active', phone: '+91 9843X XX172', language: 'Tamil', joined: '14 Jun 2021', shift: 'B · 15:00–23:00', pan: 'XXXXX7264P', uan: '1053342671XX', bank: 'Indian Bank ·· 1082' },
  { id: 3, initials: 'MS', name: 'Meena S.', code: 'HV0003', role: 'Executive Housekeeper', entity: 'Vivek Hotels', location: 'Ooty', department: 'Housekeeping', grade: 'M1', status: 'Active', phone: '+91 9884X XX621', language: 'Tamil', joined: '20 Mar 2019', shift: 'G · 09:00–18:00', pan: 'XXXXX8142C', uan: '1017764523XX', bank: 'SBI ·· 5386' },
  { id: 4, initials: 'RP', name: 'R. Prakash', code: 'HV0004', role: 'General Manager', entity: 'Vivek Hotels', location: 'Ooty', department: 'HR & Admin', grade: 'M2', status: 'Active', phone: '+91 9952X XX491', language: 'English', joined: '05 Jan 2018', shift: 'G · 09:00–18:00', pan: 'XXXXX5521Q', uan: '1038764212XX', bank: 'ICICI Bank ·· 3019' },
  { id: 5, initials: 'AP', name: 'Arun P.', code: 'HV0005', role: 'Chef de Partie', entity: 'Vivek Foods', location: 'Coonoor', department: 'Kitchen', grade: 'G4', status: 'Active', phone: '+91 9791X XX135', language: 'Tamil', joined: '12 Nov 2020', shift: 'A · 07:00–15:00', pan: 'XXXXX6372L', uan: '1024987615XX', bank: 'Axis Bank ·· 7462', flag: 'Doc' },
  { id: 6, initials: 'RS', name: 'Ravi S.', code: 'HV0006', role: 'Steward', entity: 'Vivek Resorts', location: 'Ooty', department: 'F&B Service', grade: 'G2', status: 'Active', phone: '+91 9965X XX735', language: 'Tamil', joined: '07 Jul 2023', shift: 'B · 15:00–23:00', pan: 'XXXXX0918V', uan: '1077349125XX', bank: 'Canara Bank ·· 9137' },
  { id: 7, initials: 'ML', name: 'Muthu L.', code: 'HV0007', role: 'Public Area Attendant', entity: 'Vivek Hotels', location: 'Mettupalayam', department: 'Housekeeping', grade: 'G1', status: 'Active', phone: '+91 9865X XX927', language: 'Tamil', joined: '18 Sep 2024', shift: 'A · 07:00–15:00', pan: 'XXXXX4652D', uan: '1098872314XX', bank: 'Missing', flag: 'No bank' },
  { id: 8, initials: 'IK', name: 'Imran K.', code: 'HV0009', role: 'Security Guard', entity: 'Vivek Hotels', location: 'Kotagiri', department: 'Security', grade: 'G2', status: 'Active', phone: '+91 9876X XX392', language: 'Hindi', joined: '22 Feb 2023', shift: 'C · 23:00–07:00', pan: 'XXXXX2116R', uan: '1076134528XX', bank: 'Union Bank ·· 6154', flag: 'Change' },
];

export const metrics = [
  { label: 'Total workforce', value: '220', delta: '+8 this month', tone: 'ink' },
  { label: 'Present today', value: '198', delta: '90% attendance', tone: 'green' },
  { label: 'Open approvals', value: '14', delta: '4 need attention', tone: 'amber' },
  { label: 'Payroll readiness', value: '94%', delta: '13 exceptions', tone: 'blue' },
];

export const activity = [
  { title: 'Bank account change', person: 'Selvi K.', meta: 'Requested 18 min ago', tone: 'violet' },
  { title: 'Missed punch regularisation', person: 'Rahul K.', meta: 'Today · 09:14', tone: 'amber' },
  { title: 'New employee onboarding', person: 'Nandhini R.', meta: 'HR completed 6 of 8 steps', tone: 'blue' },
  { title: 'Leave request', person: 'Meena S.', meta: '12–14 Dec · 3 days', tone: 'green' },
];

export const departments = [
  ['Housekeeping', 62, 95],
  ['F&B Service', 48, 86],
  ['Kitchen', 35, 72],
  ['Front Office', 28, 64],
  ['Engineering', 19, 48],
];
