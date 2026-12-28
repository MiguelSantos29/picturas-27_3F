// TST-AUDIO-26, gateway part: whose session may reach the internal services.
// Nothing here opens a connection to them: axios answers from an adapter.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.JWT_SECRET_KEY = 'test-key';
const axios = require('axios');
const jwt = require('jsonwebtoken');
const express = require('express');

let forwarded = [];
let upstream = { status: 200, data: {} };
axios.defaults.adapter = async (config) => {
  forwarded.push({ method: config.method, url: config.url, share: config.params?.share, caller: config.headers['X-Caller-Id'] });
  const response = { ...upstream, headers: {}, config };
  if (upstream.status >= 400) throw Object.assign(new Error('upstream'), { response });
  return response;
};

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const PROJECT = 'c'.repeat(24);
const token = (id, options = { expiresIn: '1h' }) => jwt.sign({ id }, 'test-key', options);

let base;
let server;
test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/projects', require('../routes/projects'));
  app.use('/users', require('../routes/users'));
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

async function call(method, path, session) {
  forwarded = [];
  const headers = { 'Content-Type': 'application/json' };
  if (session) headers.Authorization = `Bearer ${session}`;
  const response = await fetch(base + path, { method, headers, body: ['GET', 'DELETE'].includes(method) ? undefined : '{}' });
  await response.arrayBuffer();
  return response.status;
}

const refused = [
  ['another account, no share', 'GET', `/projects/${A}/${PROJECT}`],
  ['?owner= without share', 'GET', `/projects/${B}/${PROJECT}?owner=${A}`],
  ['?owner= without share, writing', 'POST', `/projects/${B}/${PROJECT}/tool?owner=${A}`],
  ['?owner= twice', 'GET', `/projects/${B}/${PROJECT}?owner=${B}&owner=${A}`],
  ['?owner= with an empty share', 'GET', `/projects/${B}/${PROJECT}?owner=${A}&share=`],
  ['share sent as an object', 'GET', `/projects/${B}/${PROJECT}?owner=${A}&share[$ne]=x`],
  ['project list with an invented share', 'GET', `/projects/${A}?share=x`],
  ['new project with an invented share', 'POST', `/projects/${A}?share=x`],
  ['share links with an invented share', 'GET', `/projects/${A}/${PROJECT}/share?share=x`],
  ['new share link with an invented share', 'POST', `/projects/${A}/${PROJECT}/share?share=x`],
  ['account data with an invented share', 'PUT', `/users/${A}?share=x`],
  ['account deletion with an invented share', 'DELETE', `/users/${A}?share=x`],
  ['tool sets with an invented share', 'GET', `/users/${A}/presets?share=x`],
];
for (const [name, method, path] of refused) {
  test(`TST-AUDIO-26: ${name} gets 401 and does not leave the gateway`, async () => {
    assert.equal(await call(method, path, token(B)), 401);
    assert.deepEqual(forwarded, []);
  });
}

test('TST-AUDIO-26: no session and an expired session get 401', async () => {
  for (const session of [undefined, 'not-a-token', token(A, { expiresIn: -10 }), jwt.sign({ id: A }, 'other-key')]) {
    for (const path of [`/projects/${A}/${PROJECT}`, `/projects/${A}/${PROJECT}?share=x`, `/projects/share/link-1/project`]) {
      assert.equal(await call('GET', path, session), 401);
      assert.deepEqual(forwarded, []);
    }
  }
});

test('TST-AUDIO-26: an identifier cannot climb to another project of the internal service', async () => {
  for (const path of [
    `/projects/${B}/..%2F${A}%2F${PROJECT}`, `/projects/${B}/${PROJECT}%2F..%2F..%2F${A}`,
    `/users/${A}%2Fprocess%2F5`,
  ]) {
    assert.equal(await call('GET', path, token(B)), 400);
    assert.deepEqual(forwarded, []);
  }
});

test('the login address cannot reach the quota requests of the users service', async () => {
  await call('POST', `/users/${A}%2Fprocess%2Frefund%2F5%3F/login`);
  assert.equal(new URL(forwarded[0].url).pathname, `/${A}%2Fprocess%2Frefund%2F5%3F/login`);
  await call('POST', '/users/ana+1@example.com/login');
  assert.equal(decodeURIComponent(new URL(forwarded[0].url).pathname), '/ana+1@example.com/login');
});

test('the owner keeps access, with and without ?owner=', async () => {
  assert.equal(await call('GET', `/projects/${A}`, token(A)), 200);
  assert.equal(await call('GET', `/projects/${A}/${PROJECT}?owner=${A}`, token(A)), 200);
  assert.deepEqual(forwarded, [{ method: 'get', url: `https://projects:9001/${A}/${PROJECT}`, share: undefined, caller: A }]);
});

test('TST-AUDIO-26: a project shared by link is checked by the projects service', async () => {
  assert.equal(await call('GET', `/projects/${A}/${PROJECT}?owner=${A}&share=link-1`, token(B)), 200);
  assert.deepEqual(forwarded, [{ method: 'get', url: `https://projects:9001/${A}/${PROJECT}`, share: 'link-1', caller: B }]);
});

test('TST-AUDIO-26: the share page needs only a session; 404 and 410 come from the projects service', async () => {
  assert.equal(await call('GET', '/projects/share/link-1/project', token(B)), 200);
  assert.equal(forwarded[0].url, 'https://projects:9001/share/link-1/project');
  for (const status of [404, 410]) {
    upstream = { status, data: 'Share link' };
    assert.equal(await call('GET', '/projects/share/link-1/project', token(B)), status);
  }
  upstream = { status: 200, data: {} };
});

test('TST-COM-15: the last run needs access to the project', async () => {
  const path = `/projects/${A}/${PROJECT}/process/run`;
  assert.equal(await call('GET', path, token(A)), 200);
  assert.equal(forwarded[0].url, `https://projects:9001/${A}/${PROJECT}/process/run`);
  assert.equal(await call('GET', path, token(B)), 401);
  assert.equal(await call('GET', `${path}?share=link-1`, token(B)), 200);
});

test('public routes stay public', async () => {
  for (const path of ['/projects/share/link-1', '/users/presets/share/link-1', `/users/${A}`])
    assert.equal(await call('GET', path), 200);
});
