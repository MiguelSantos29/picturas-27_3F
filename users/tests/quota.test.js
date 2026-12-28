// Charges and refunds on a real MongoDB, because what matters is what the database
// does with simultaneous updates. Set TEST_MONGO_URL to an empty test server
// (see the README); each run uses its own database.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const mongoose = require('mongoose');

process.env.FREE_DAILY_OP = '5';
const url = process.env.TEST_MONGO_URL;
const options = { skip: url ? false : 'TEST_MONGO_URL is not set' };

const User = require('../models/user');
const Users = require('../controllers/user');
const Quota = require('../controllers/quota');

let base;
let server;
test.before(async () => {
  if (!url) return;
  await mongoose.connect(url, { dbName: `quota-test-${process.pid}-${Date.now()}` });
  server = http.createServer(express().use(express.json()).use('/', require('../routes/users')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  if (!url) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
});

const night = new Date('2026-12-27T23:59:00Z');
const morning = new Date('2026-12-28T00:01:00Z');
const account = async (type = 'free') =>
  String((await User.create({ type, email: `${Math.random()}@example.com` }))._id);
const used = async (id, on = night) =>
  (await User.findById(id)).operations.find((o) => +o.day === +Quota.utcDay(on))?.processed ?? 0;

test('TST-COM-07: a refused charge changes nothing and says what is available', options, async () => {
  const id = await account();
  await Quota.charge(id, 4, 'run-1', 5);
  const refused = await fetch(`${base}/${id}/process/2?runId=run-2`);
  assert.equal(refused.status, 403);
  assert.deepEqual(await refused.json(), { code: 'QUOTA_EXCEEDED', details: { needed: 2, available: 1 } });
  assert.equal(await used(id, new Date()), 4);
  const accepted = await fetch(`${base}/${id}/process/1?runId=run-3`);
  assert.deepEqual(await accepted.json(), { charged: 1, day: new Date().toISOString().slice(0, 10) });
});

for (const [ops, accepted] of [[4, true], [5, true], [6, false]]) {
  test(`L10: ${ops} operations with 5 available are ${accepted ? 'accepted' : 'refused'}`, options, async () => {
    const id = await account();
    assert.equal((await Quota.charge(id, ops, 'run-1', 5)).status, accepted ? 'charged' : 'refused');
    assert.equal(await used(id, new Date()), accepted ? ops : 0);
  });
}

test('a repeated charge gives the same answer, also after midnight', options, async () => {
  const id = await account();
  const first = await Quota.charge(id, 3, 'run-1', 5, night);
  assert.deepEqual(first, { status: 'charged', charged: 3, day: '2026-12-27' });
  assert.deepEqual(await Quota.charge(id, 3, 'run-1', 5, morning), first);
  assert.deepEqual([await used(id), await used(id, morning)], [3, 0]);
});

test('simultaneous charges never exceed the quota', options, async () => {
  const id = await account();
  const results = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => Quota.charge(id, 2, `run-${n}`, 5, night)));
  assert.equal(results.filter((r) => r.status === 'charged').length, 2);
  assert.equal(await used(id), 4);
});

test('simultaneous copies of one charge are paid once', options, async () => {
  const id = await account();
  const results = await Promise.all(Array.from({ length: 6 }, () => Quota.charge(id, 2, 'run-1', 5, night)));
  assert.ok(results.every((r) => r.charged === 2));
  assert.equal(await used(id), 2);
});

test('TST-COM-08: a refund after midnight goes to the day of the charge', options, async () => {
  const id = await account();
  await Quota.charge(id, 3, 'run-1', 5, night);
  assert.deepEqual(await Quota.refund(id, 3, 'run-1', morning), { refunded: 3 });
  assert.deepEqual([await used(id), await used(id, morning)], [0, 0]);
  assert.equal((await Quota.charge(id, 5, 'run-2', 5, morning)).status, 'charged');
});

test('TST-COM-10: a run is refunded once, never above its charge', options, async () => {
  const id = await account();
  await Quota.charge(id, 2, 'other', 5, night);
  await Quota.charge(id, 3, 'run-1', 5, night);
  const results = await Promise.all(Array.from({ length: 5 }, () => Quota.refund(id, 1, 'run-1', night)));
  assert.ok(results.every((r) => r.refunded === 1));
  assert.deepEqual(await Quota.refund(id, 3, 'run-1', night), { refunded: 1 });
  assert.equal(await used(id), 4);
  assert.deepEqual(await Quota.refund(id, 99, 'other', night), { refunded: 2 });
  assert.equal(await used(id), 2);
});

test('TST-COM-08: a refund that arrives first makes the late charge free', options, async () => {
  const id = await account();
  assert.deepEqual(await Quota.refund(id, 3, 'run-1', night), { refunded: 0 });
  assert.deepEqual(await Quota.charge(id, 3, 'run-1', 5, morning), { status: 'charged', charged: 0, day: '2026-12-27' });
  assert.deepEqual([await used(id), await used(id, morning)], [0, 0]);
});

test('a charge and its refund at the same time leave nothing charged', options, async () => {
  for (let i = 0; i < 20; i++) {
    const id = await account();
    await Promise.all([Quota.charge(id, 3, 'run-1', 5, night), Quota.refund(id, 3, 'run-1', night)]);
    assert.equal(await used(id), 0);
  }
});

test('TST-COM-23: a premium account with 5 operations today can run 3 more', options, async () => {
  const id = await account();
  await Quota.charge(id, 5, 'run-1', 5, night);
  await User.updateOne({ _id: id }, { type: 'premium' });
  assert.deepEqual(await Quota.charge(id, 3, 'run-2', 5, night), { status: 'charged', charged: 0, day: '2026-12-27' });
  assert.deepEqual(await Quota.refund(id, 3, 'run-2', night), { refunded: 0 });
});

test('an anonymous account has no operations', options, async () => {
  const id = await account('anonymous');
  assert.deepEqual(await Quota.charge(id, 1, 'run-1', 5), { status: 'refused', available: 0 });
  assert.equal((await Quota.charge(id, 0, 'run-1', 5)).status, 'charged');
});

test('editing the account does not undo a charge made in the meantime', options, async () => {
  const id = await account();
  const stale = await Users.getOne(id);
  await Quota.charge(id, 3, 'run-1', 5, night);
  await Users.update(id, { ...stale, name: 'Ana' });
  assert.equal(await used(id), 3);
  assert.equal((await User.findById(id)).name, 'Ana');
});

test('requests without a run, or for a deleted account, are refused', options, async () => {
  const id = await account();
  assert.equal((await fetch(`${base}/${id}/process/1`)).status, 400);
  assert.equal((await fetch(`${base}/${id}/process/-1?runId=r`)).status, 400);
  assert.equal((await fetch(`${base}/${'0'.repeat(24)}/process/refund/1?runId=r`, { method: 'POST' })).status, 404);
});

test('the runs that were charged are not sent to the client', options, async () => {
  const id = await account();
  await Quota.charge(id, 2, 'run-1', 5);
  const user = await (await fetch(`${base}/${id}`)).json();
  assert.equal(user.remaining_operations, 3);
  assert.equal(user.operations[0].processed, 2);
  assert.equal('runs' in user.operations[0], false);
});
