// TST-AUDIO-28, account part: the projects service must receive the request.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const axios = require('axios');

const controller = require.resolve('../controllers/user');
const deleted = [];
require.cache[controller] = { id: controller, filename: controller, loaded: true, exports: {
  delete: async (id) => deleted.push(id),
  create: async (user) => {
    if (user.name === 'refused') throw Object.assign(new Error(`cannot save ${JSON.stringify(user)}`), { errors: { type: user } });
    return { _id: 'user-2', operations: [], ...user };
  },
} };

test('TST-AUDIO-28: deleting an account asks the projects service to delete its projects', async (t) => {
  const requests = [];
  axios.defaults.adapter = async (config) => {
    requests.push(`${config.method} ${config.url}`);
    return { status: 204, data: '', headers: {}, config };
  };
  const app = express().use('/', require('../routes/users'));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/user-1`, {
    method: 'DELETE', headers: { Authorization: 'Bearer x' },
  });
  assert.equal(response.status, 204);
  assert.deepEqual(requests, ['delete https://projects:9001/user-1']);
  assert.deepEqual(deleted, ['user-1']);
});

test('TST-AUDIO-26: an address with something else than an identifier gets 400', async (t) => {
  const requests = [];
  axios.defaults.adapter = async (config) => {
    requests.push(config.url);
    return { status: 204, data: '', headers: {}, config };
  };
  deleted.length = 0;
  const server = http.createServer(express().use('/', require('../routes/users')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  for (const user of ['user-1%3Fx%3D', 'user-1%23', 'user-1%2Fproject', '..%2Fuser-1']) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${user}`, {
      method: 'DELETE', headers: { Authorization: 'Bearer x' },
    });
    assert.equal(response.status, 400, user);
  }
  assert.deepEqual([requests, deleted], [[], []]);
});

test('neither a new account nor its error write the password or the email in the log', async (t) => {
  process.env.JWT_SECRET_KEY = 'x';
  const server = http.createServer(express().use(express.json()).use('/', require('../routes/users')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const logged = [];
  for (const method of ['log', 'error', 'warn', 'info']) t.mock.method(console, method, (...parts) => logged.push(require('node:util').inspect(parts, { depth: 9 })));

  for (const [name, status] of [['accepted', 201], ['refused', 702]]) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email: 'ana@example.com', password: 'my-password', type: 'free' }),
    });
    assert.equal(response.status, status);
  }
  const { validate_jwt, get_jwt } = require('../auth/auth');
  const user = { _id: 'user-2', email: 'ana@example.com' };
  assert.equal(validate_jwt(user, get_jwt(user)), true);
  assert.doesNotMatch(logged.join('\n'), /my-password|ana@example/);
  assert.match(logged.join('\n'), /Error creating a user/);
});
