import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EvitaAmenzi, EvitaAmenziError, normalizePlate, normalizeVin, FUEL, TEST_PLATE } from '../dist/esm/index.js';
import { startStub } from './stub.mjs';

let server, api, base;
before(async () => {
  server = await startStub();
  base = `http://127.0.0.1:${server.address().port}`;
  api = new EvitaAmenzi('k_test', { baseUrl: base });
});
after(() => server.close());

const rejects = (p, check) => assert.rejects(p, (e) => e instanceof EvitaAmenziError && check(e));

test('normalizes plates and VINs', () => {
  assert.equal(normalizePlate(' b-123 abc '), 'B123ABC');
  assert.throws(() => normalizePlate('B1@'), TypeError);
  assert.throws(() => normalizeVin('WVWZZZ1JZ3W12345O'), TypeError);
  assert.equal(FUEL[2], 'diesel');
  assert.throws(() => new EvitaAmenzi(' '), TypeError);
});

test('lookup returns data and meta', async () => {
  const car = await api.carDetails('b 123 abc');
  assert.equal(car.make, 'RENAULT');
  assert.equal(car.plate, 'B123ABC');
  assert.match(car.ua, /^evita-amenzi-node\//);
  assert.equal(api.creditsRemaining, 41);
  assert.equal(api.lastMeta.credits_used, 0);
});

test('errors carry status and message', async () => {
  await rejects(api.carDetails('XX00XXX'), (e) => e.isNotFound && e.message === 'No vehicle data found');
  await rejects(api.carDetails('B999ZZZ'), (e) => e.isOutOfCredits);
  await rejects(new EvitaAmenzi('wrong', { baseUrl: base }).carDetails('B123ABC'), (e) => e.status === 401 && e.message === 'Invalid API key');
  await rejects(new EvitaAmenzi('k_test', { baseUrl: 'http://127.0.0.1:1' }).carDetails('B123ABC'), (e) => e.status === 0);
});

test('documents: start, wait, open task, list, cancel', async () => {
  const s = await api.startDocuments('B123ABC', 'vf1cb0a0f20507251');
  assert.equal(s.status, 'processing');
  assert.equal(s.vin, 'VF1CB0A0F20507251');
  const d = await api.documents('B123ABC', 'VF1CB0A0F20507251', { pollEveryMs: 10 });
  assert.equal(d.status, 'completed');
  assert.equal(d.inspection_data.aid_insurer, 'Groupama');
  const open = await api.documents('CJ01OPN', 'VF1CB0A0F20507251', { pollEveryMs: 10 });
  assert.equal(open.status, 'completed');
  assert.equal((await api.listDocuments()).credit_balance, 9);
  assert.equal((await api.cancelDocuments('B123ABC')).plate_number, 'B123ABC');
});

test('CommonJS build loads', () => {
  const require = createRequire(import.meta.url);
  const cjs = require('../dist/cjs/index.js');
  assert.equal(typeof cjs.EvitaAmenzi, 'function');
  assert.equal(cjs.TEST_PLATE, 'B123ABC');
});

test('live: free test plate', { skip: !process.env.EVITA_API_KEY && 'EVITA_API_KEY not set' }, async () => {
  const live = new EvitaAmenzi(process.env.EVITA_API_KEY);
  const car = await live.carDetails(TEST_PLATE);
  assert.equal(car.vin.length, 17);
  assert.equal(live.lastMeta.credits_used, 0);
});
