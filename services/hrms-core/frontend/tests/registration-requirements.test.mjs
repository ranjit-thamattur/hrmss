import test from 'node:test';
import assert from 'node:assert/strict';
import { missingRequiredRegistrations, registrationsReady, REQUIRED_REGISTRATIONS } from '../src/registrationRequirements.js';

test('duplicate licence rows cannot substitute for a missing required type', () => {
  const setup = { entities: [{ id: 'a', short: 'Company A' }], registrations: ['PF (EPFO)', 'ESI', 'GST', 'FSSAI', 'FSSAI'].map(type => ({ entity: 'a', type })) };
  assert.equal(registrationsReady(setup), false);
  assert.deepEqual(missingRequiredRegistrations(setup), [{ entity: 'a', company: 'Company A', types: ['Professional tax'] }]);
});

test('readiness is checked per company and an explicit Exempt type satisfies the existing preview rule', () => {
  const setup = { entities: [{ id: 'a', name: 'Company A' }, { id: 'b', code: 'B' }], registrations: REQUIRED_REGISTRATIONS.map(type => ({ entity: 'a', type })) };
  assert.equal(registrationsReady(setup), false);
  assert.equal(missingRequiredRegistrations(setup)[0].company, 'B');
  setup.registrations.push(...REQUIRED_REGISTRATIONS.map(type => ({ entity: 'b', type, status: 'Exempt' })));
  assert.equal(registrationsReady(setup), true);
});

test('an empty setup is not ready and matching names in a different company do not satisfy it', () => {
  assert.equal(registrationsReady({ entities: [], registrations: [] }), false);
  assert.equal(registrationsReady({ entities: [{ id: 'a' }], registrations: REQUIRED_REGISTRATIONS.map(type => ({ entity: 'b', type })) }), false);
});
