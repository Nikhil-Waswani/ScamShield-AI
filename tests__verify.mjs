import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { investigate } from '../worker/index.js';
import { verdict } from '../public/verify.js';
const input = {
  company: 'Northstar',
  role: 'Accountant',
  official: 'northstar.example',
  sender: 'jobs.northstar.example',
  offer: 'northstar.example',
  person: 'Test Recruiter',
};
const original = globalThis.fetch;
function fake(t, fn) {
  t.after(() => (globalThis.fetch = original));
  globalThis.fetch = async (url) => {
    const data = fn(new URL(url));
    return typeof data === 'string' ? new Response(data) : Response.json(data);
  };
}
test('provider outage cannot produce a positive decision', async (t) => {
  fake(t, () => {
    throw Error();
  });
  const result = await investigate(input);
  assert.equal(verdict(result.rows, false), 'Insufficient evidence');
  assert.equal(verdict(result.rows, true), 'Suspicious');
  assert.ok(result.rows.some((x) => x.signal === 'unavailable'));
});
test('fake employer suffix never matches', async (t) => {
  fake(t, () => {
    throw Error();
  });
  const { rows } = await investigate({ ...input, sender: 'northstar.example.other.example' });
  assert.equal(verdict(rows, false), 'Suspicious');
});
test('live provider fixtures, exact threat match, constrained network destinations', async (t) => {
  const outgoing = [];
  fake(t, (u) => {
    outgoing.push(u.hostname);
    if (u.hostname === 'data.iana.org') return { services: [[['example'], ['https://registry.example/']]] };
    if (u.hostname === 'registry.example')
      return {
        ldhName: u.pathname.split('/').pop(),
        events: [{ eventAction: 'registration', eventDate: '2020-01-01' }],
      };
    if (u.hostname === 'api.gleif.org')
      return {
        data: [
          {
            id: 'sample',
            attributes: {
              entity: { legalName: { name: 'Northstar' }, legalAddress: { country: 'PK' }, status: 'ACTIVE' },
            },
          },
        ],
      };
    if (u.hostname === 'boards-api.greenhouse.io')
      return {
        jobs: [{ title: 'Accountant', absolute_url: 'https://boards.greenhouse.io/northstar/jobs/2' }],
      };
    if (u.hostname === 'raw.githubusercontent.com')
      return ['northstar', 'one', 'two', 'three', 'four']
        .map((n) => 'https://' + n + '.example/x')
        .join('\n');
    return '<rss><channel><item><title>Northstar Accountant</title><link>https://northstar.example/jobs</link></item></channel></rss>';
  });
  const { rows } = await investigate(input);
  assert.equal(verdict(rows, false), 'Likely scam');
  assert.ok(!outgoing.includes(input.official));
  assert.ok(rows.some((x) => x.note.includes('2020-01-01')));
  assert.ok(rows.some((x) => x.note.includes('legal entities') && x.rows.length));
  assert.ok(rows.some((x) => x.note.includes('Greenhouse') && x.rows.length));
  assert.ok(rows.some((x) => x.name === 'Careers page' && x.rows.length));
});
test('reject contact details and invalid input before network', async (t) => {
  let n = 0;
  fake(t, () => {
    n++;
    throw Error();
  });
  for (const obj of [
    { company: 'me@example.com' },
    { company: 'ACME', sender: 'http://example.com' },
    { company: 'ACME', offer: '127.0.0.1' },
    { company: 'ACME', role: '03210000000' },
  ])
    await assert.rejects(() => investigate(obj));
  assert.equal(n, 0);
});
test('no cross-site POST', async () => {
  const r = await worker.fetch(
    new Request('https://app.example/api/verify', {
      method: 'POST',
      headers: { origin: 'https://elsewhere.example', 'content-type': 'application/json' },
      body: '{}',
    }),
  );
  assert.equal(r.status, 403);
});
test('no auto-verification on registry match', () =>
  assert.equal(verdict([{ signal: 'info', rows: [{ label: 'ACTIVE' }] }], false), 'Insufficient evidence'));
