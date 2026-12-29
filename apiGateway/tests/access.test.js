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
let sentBody;
let upstream = { status: 200, data: {} };
axios.defaults.adapter = async (config) => {
  forwarded.push({ method: config.method, url: config.url, share: config.params?.share, caller: config.headers['X-Caller-Id'] });
  sentBody = config.data;
  const response = { ...upstream, headers: {}, config };
  if (upstream.status >= 400) throw Object.assign(new Error('upstream'), { response, config });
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
  app.use('/subscriptions', require('../routes/subscriptions'));
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

async function call(method, path, session, body = {}) {
  forwarded = [];
  const headers = { 'Content-Type': 'application/json' };
  if (session) headers.Authorization = `Bearer ${session}`;
  const response = await fetch(base + path, { method, headers, body: ['GET', 'DELETE'].includes(method) ? undefined : JSON.stringify(body) });
  await response.arrayBuffer();
  return response.status;
}

const refused = [
  ['another account, no share', 'GET', `/projects/${A}/${PROJECT}`],
  ['?owner= without share', 'GET', `/projects/${B}/${PROJECT}?owner=${A}`],
  ['?owner= without share, writing', 'POST', `/projects/${B}/${PROJECT}/tool?owner=${A}`],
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

test('TST-AUDIO-26: share and owner have to be one text each, in every route', async () => {
  for (const query of ['share[x]=1', 'share[$ne]=x', 'share[]=a', 'share=a&share=b', 'share=', 'share=a%2Fb',
    `owner=${B}&owner=${A}`, `owner[x]=${B}`, `owner=${A}&share=`, `owner=${A}&share[$ne]=x`]) {
    for (const [method, path] of [['GET', `/projects/${B}/${PROJECT}`], ['GET', `/projects/${B}/${PROJECT}/process/run`],
      ['POST', `/projects/${B}/${PROJECT}/clear`], ['GET', `/projects/${B}`], ['GET', `/users/${B}/presets`], ['GET', `/subscriptions/${B}`]]) {
      assert.equal(await call(method, `${path}?${query}`, token(B)), 400, `${method} ${path}?${query}`);
      assert.deepEqual(forwarded, []);
    }
  }
});

test('the error of a new account does not write the password in the log', async (t) => {
  const logged = [];
  t.mock.method(console, 'error', (...parts) => logged.push(require('node:util').inspect(parts, { depth: 9 })));
  upstream = { status: 702, data: 'Error creating a new user.' };
  assert.equal(await call('POST', '/users', undefined, { email: 'ana@example.com', password: 'my-password' }), 702);
  upstream = { status: 200, data: {} };
  assert.match(logged.join('\n'), /Gateway register error/);
  assert.doesNotMatch(logged.join('\n'), /my-password|ana@example/);
});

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

// With `share` the session does not have to be the owner's, so `owner` itself must be
// an identifier: "A?x=" would turn GET /A/P into GET /A, which ignores the share
const badOwners = {
  '?': `${A}%3Fx%3D`, '#': `${A}%23`, '/': `${A}%2F${PROJECT}%2Fimgs%3F`, '..': `..%2F${A}`, 'only ..': '..',
  'encoded twice': `${A}%253F`, empty: '',
};
for (const [name, owner] of Object.entries(badOwners)) {
  test(`TST-AUDIO-26: owner with ${name} and a share gets 400, reading and writing`, async () => {
    for (const [method, path] of [
      ['GET', ''], ['DELETE', ''], ['PUT', ''], ['GET', '/process/run'], ['POST', '/process'], ['POST', '/process/estimate'], ['POST', '/tool'],
      ['DELETE', '/process'], ['DELETE', `/img/${PROJECT}`], ['POST', '/presence'], ['POST', '/dirty'],
    ]) {
      assert.equal(await call(method, `/projects/${B}/${PROJECT}${path}?share=x&owner=${owner}`, token(B)), 400, `${method} ${path}`);
      assert.deepEqual(forwarded, []);
    }
  });
}

test('TST-AUDIO-26: owner twice, as a list or as an object gets 400', async () => {
  for (const owner of [`owner=${A}&owner=${B}`, `owner[]=${A}`, `owner[x]=${A}`]) {
    for (const method of ['GET', 'DELETE']) {
      assert.equal(await call(method, `/projects/${B}/${PROJECT}?share=x&${owner}`, token(B)), 400, owner);
      assert.deepEqual(forwarded, []);
    }
  }
});

test('TST-AUDIO-26: the other values pasted into internal addresses are identifiers too', async () => {
  for (const id of [`${A}%3Fx`, `${A}%23`, `..%2F${A}`, `${A}%2Fcancel`]) {
    for (const [method, path] of [['GET', ''], ['GET', '/card'], ['PUT', ''], ['PUT', '/cancel'], ['PUT', '/card']]) {
      assert.equal(await call(method, `/subscriptions/${id}${path}`, token(A)), 400, `${method} ${id}${path}`);
      assert.deepEqual(forwarded, []);
    }
  }
  for (const user_id of [`${A}?x`, `../${A}`, `${A}#`, { $ne: 1 }, [A], undefined]) {
    assert.equal(await call('POST', '/subscriptions', token(A), { subscription: { user_id } }), 400);
    assert.deepEqual(forwarded, []);
  }
  assert.equal(await call('POST', '/subscriptions', token(A)), 400);
  // fetch would clean this address before sending it
  const dots = await new Promise((resolve) => {
    http.request(`${base}/users/x/login`, { method: 'POST', path: '/users/%2e%2e/login' }, (r) => resolve(r.statusCode)).end();
  });
  assert.equal(dots, 400);
  for (const email of ['%2e%2e%2f', '..%2F', '.%2E%2F..']) {
    await call('POST', `/users/${email}/login`);
    for (const { url } of forwarded) assert.match(new URL(url).pathname, /^\/[^/]+\/login$/);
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

test('the estimate is forwarded with the caller, the tools and the share', async () => {
  const body = { tools: [{ procedure: 'merge', params: {} }] };
  const path = `/projects/${B}/${PROJECT}/process/estimate?owner=${A}&share=s1`;
  assert.equal(await call('POST', path, token(B), body), 200);
  const [{ url, share, caller }] = forwarded;
  assert.equal(url, `https://projects:9001/${A}/${PROJECT}/process/estimate`);
  assert.deepEqual([share, caller, JSON.parse(sentBody)], ['s1', B, body]);
});

test('TST-AUDIO-26: an audio goes to the projects service as it arrives, with access to the project', async () => {
  const send = async (path, session) => {
    forwarded = [];
    const body = new FormData();
    body.append('audio', new Blob(['the sound']), 'a.mp3');
    const response = await fetch(`${base}/projects/${path}`, { method: 'POST', body, headers: { Authorization: `Bearer ${session}` } });
    const answer = await response.text();
    return { status: response.status, answer };
  };
  for (const [path, session] of [[`${A}/${PROJECT}/audio`, token(B)], [`${B}/${PROJECT}/audio?owner=${A}`, token(B)],
    [`${A}/${PROJECT}/audio`, token(A, { expiresIn: -10 })]]) {
    assert.equal((await send(path, session)).status, 401);
    assert.deepEqual(forwarded, []);
  }
  upstream = { status: 201, data: { audioId: 'x' } };
  const { status, answer } = await send(`${B}/${PROJECT}/audio?owner=${A}&share=s1`, token(B));
  assert.deepEqual([status, JSON.parse(answer)], [201, { audioId: 'x' }]);
  const [{ url, share, caller }] = forwarded;
  assert.deepEqual([url, share, caller], [`https://projects:9001/${A}/${PROJECT}/audio`, 's1', B]);
  assert.equal(typeof sentBody.pipe, 'function', 'a stream, not a file held in memory');

  upstream = { status: 413, data: { code: 'LIMIT_EXCEEDED' } };
  assert.equal((await send(`${A}/${PROJECT}/audio`, token(A))).status, 413);
  upstream = { status: 200, data: {} };
});

test('TST-AUDIO-30: the notice of the tools that left reaches the browser', async () => {
  const removedTools = [{ procedure: 'audio_remove', reason: 'NO_VIDEOS' }];
  for (const what of ['img', 'tool']) {
    const remove = () => fetch(`${base}/projects/${A}/${PROJECT}/${what}/${B}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token(A)}` } });
    upstream = { status: 200, data: { removedTools } };
    const answer = await remove();
    assert.deepEqual([answer.status, await answer.json()], [200, { removedTools }]);
    upstream = { status: 204, data: '' };
    assert.equal((await remove()).status, 204);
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
