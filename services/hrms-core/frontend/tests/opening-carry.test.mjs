import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { policyDraft, leaveTypeDraft } from '../src/features/attendance-leave/model.js';

test('260 opening the carry dialog renders the reason and valid policy, including an empty state', async () => {
  const server = await createServer({
    configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }, appType: 'custom',
  });
  try {
    const { CarryForm } = await server.ssrLoadModule('/src/features/attendance-leave/AttendanceLeave.jsx');
    const policy = { ...policyDraft('2026-01-01'), id: 'p', name: 'Annual plan',
      types: [{ ...leaveTypeDraft(), carryForward: true, carryCap: 5 }] };
    const render = people => renderToStaticMarkup(createElement(CarryForm, { people, policies: [policy] }));
    const html = render([{ id: 'e', name: 'Alex', code: '001', employmentType: 'Permanent' }]);
    assert.match(html, /Record opening carry balance/);
    assert.match(html, /Annual plan/);
    assert.match(html, /<textarea[^>]*required/);
    assert.match(render([]), /No carry-forward policy/);
  } finally {
    await server.close();
  }
});
