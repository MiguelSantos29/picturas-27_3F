// TST-AUDIO-26, second barrier: what this service pastes into the addresses of the
// users and storage services is always an identifier. Needs no database.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const axios = require('axios');

const id = 'a'.repeat(24);
let server;
let base;
const asked = [];

const down = [];

before(async () => {
  require('mongoose').set('bufferCommands', false); // no connection: fail at once
  axios.defaults.adapter = async (config) => {
    asked.push(config.url);
    return { status: 200, data: { type: 'premium' }, headers: {}, config };
  };
  const app = express().use(express.json()).use('/', require('../routes/projects').router)
    .use(require('../middleware/errorHandler'));
  server = http.createServer(app).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
process.on('unhandledRejection', (error) => down.push(error)); // it would stop the service

const ask = (method, path, headers = {}) =>
  fetch(base + path, { method, headers: { 'x-caller-id': id, 'x-project-version': '0', ...headers }, signal: AbortSignal.timeout(5000) });
const call = async (...args) => (await ask(...args)).status;

test('TST-AUDIO-26: an address with something else than identifiers gets 400', async () => {
  for (const bad of [`${id}%3Fx%3D`, `${id}%23`, `${id}%2Fprocess%2F5`, `..%2F${id}`]) {
    for (const [method, path] of [
      ['GET', `/${bad}`], ['DELETE', `/${bad}`], ['GET', `/${bad}/${id}`], ['GET', `/${id}/${bad}`],
      ['DELETE', `/${bad}/${id}`], ['POST', `/${bad}/${id}/process`], ['POST', `/${bad}/${id}/presence`],
      ['POST', `/${id}/${id}/preview/${bad}`], ['DELETE', `/${id}/${id}/tool/${bad}`], ['GET', `/share/${bad}`],
    ]) assert.equal(await call(method, path), 400, `${method} ${path}`);
  }
  assert.deepEqual(asked, []);
});

test('TST-AUDIO-26: a caller that is not an identifier gets 400', async () => {
  for (const bad of [`${id}?x=`, `${id}/process/5?`, `../${id}`]) {
    assert.equal(await call('POST', `/${id}/${id}/presence`, { 'x-caller-id': bad }), 400, bad);
  }
  assert.deepEqual(asked, []);
});

test('TST-AUDIO-26: a user, project, image, tool or caller that MongoDB cannot look for gets 400', async () => {
  for (const bad of ['abc', '0', 'a'.repeat(23), 'a'.repeat(25), 'g'.repeat(24)]) {
    for (const [method, path] of [
      ['GET', `/${bad}`], ['GET', `/${id}/${bad}`], ['POST', `/${id}/${bad}/clear`], ['DELETE', `/${id}/${bad}`],
      ['POST', `/${id}/${id}/preview/${bad}`], ['DELETE', `/${id}/${id}/tool/${bad}`], ['DELETE', `/${bad}/${id}/presence`],
    ]) {
      const answer = await ask(method, path);
      assert.deepEqual([answer.status, await answer.json()], [400, 'Invalid identifier'], `${method} ${path}`);
    }
    assert.equal(await call('POST', `/${id}/${id}/presence`, { 'x-caller-id': bad }), 400, bad);
  }
  assert.deepEqual([asked, down], [[], []]);
});

test('TST-AUDIO-26: share and owner have to be one text each', async () => {
  const session = { authorization: 'Bearer x' };
  for (const query of ['share[x]=1', 'share=a&share=b', 'share[]=a', 'share=', 'share=a%2Fb', `owner[x]=${id}`, `owner=${id}&owner=${id}`, 'owner=abc']) {
    for (const [method, path] of [['GET', `/${id}/${id}`], ['GET', `/${id}/${id}/process/run`], ['POST', `/${id}/${id}/tool`]]) {
      assert.equal(await call(method, `${path}?${query}`, session), 400, `${method} ${query}`);
    }
  }
  assert.deepEqual([asked, down], [[], []]);
});

test('the identifier of a link keeps its own rule, and a database that is down gives 500, without the cause', async () => {
  // The first middleware of each route reads the project of the link: here there is no database
  for (const [method, path] of [['GET', '/process/run'], ['POST', '/clear'], ['DELETE', '']]) {
    const answer = await ask(method, `/${id}/${id}${path}?share=0a1b-c2d3`, { authorization: 'Bearer x' });
    assert.deepEqual([answer.status, await answer.json()], [500, 'Internal error'], `${method} ${path}`);
  }
  assert.deepEqual(down, []);
});

test('every handler of the routes hands its errors to the last one', () => {
  const { router } = require('../routes/projects');
  const handlers = router.stack.flatMap((layer) => (layer.route ? layer.route.stack : [layer])).map((layer) => layer.handle);
  assert.ok(handlers.length > 100);
  for (const handler of handlers) assert.equal(handler.name, 'guarded');
});

test('an error after the answer began closes the connection, instead of leaving it open', async () => {
  const { asyncRouter } = require('../utils/asyncRouter');
  const router = asyncRouter();
  router.get('/late', async (_req, res) => { res.write('part'); throw new Error('secret'); });
  router.get('/sync', () => { throw new Error('secret'); });
  router.get('/twice', async (_req, res) => { res.json('ok'); throw new Error('secret'); });
  const other = http.createServer(express().use(router).use(require('../middleware/errorHandler'))).listen(0, '127.0.0.1');
  await new Promise((resolve) => other.once('listening', resolve));
  const get = (path) => fetch(`http://127.0.0.1:${other.address().port}${path}`, { signal: AbortSignal.timeout(5000) }).then((r) => r.text());
  await assert.rejects(get('/late'), (error) => error.name !== 'TimeoutError');
  assert.equal(await get('/sync'), '"Internal error"');
  assert.equal(await get('/twice'), '"ok"');
  other.close();
  assert.deepEqual(down, []);
});
