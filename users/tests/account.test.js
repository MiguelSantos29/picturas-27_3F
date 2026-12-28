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
