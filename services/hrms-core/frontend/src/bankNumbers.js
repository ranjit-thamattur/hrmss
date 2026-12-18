// PEAKHRMS-226: the full bank account number typed in step 4 is kept in memory only (this browser tab), never in
// localStorage or in the downloaded JSON. It is sent once, inside the save to the HRMS server, which stores it encrypted.
const numbers = new Map();

export function keepAccountNumber(bankId, number) { if (number) numbers.set(String(bankId), String(number)); }
export function forgetAccountNumbers() { numbers.clear(); }

// The snapshot sent to the server: each bank row gets its full number when this tab still has it.
export function withAccountNumbers(snapshot) {
  const banks = snapshot?.companySetup?.banks;
  if (!Array.isArray(banks)) return snapshot;
  return { ...snapshot, companySetup: { ...snapshot.companySetup, banks: banks.map(b => (numbers.has(String(b.id)) ? { ...b, account: numbers.get(String(b.id)) } : b)) } };
}
export function hasAccountNumber(bankId) { return numbers.has(String(bankId)); }
