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

before(async () => {
  require('mongoose').set('bufferCommands', false); // no connection: fail at once
  axios.defaults.adapter = async (config) => {
    asked.push(config.url);
    return { status: 200, data: { type: 'premium' }, headers: {}, config };
  };
  const app = express().use(express.json()).use('/', require('../routes/projects').router);
  server = http.createServer(app).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = async (method, path, headers = {}) =>
  (await fetch(base + path, { method, headers: { 'x-caller-id': id, 'x-project-version': '0', ...headers } })).status;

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
