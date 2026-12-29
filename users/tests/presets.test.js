// Presets on a real MongoDB, because an empty configuration must survive being saved
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const mongoose = require('mongoose');

const url = process.env.TEST_MONGO_URL;
const options = { skip: url ? false : 'TEST_MONGO_URL is not set' };
const User = require('../models/user');
const auth = require('../auth/auth');
auth.validate_jwt = () => true;

let base;
let server;
test.before(async () => {
  if (!url) return;
  await mongoose.connect(url, { dbName: `presets-test-${process.pid}-${Date.now()}` });
  server = http.createServer(express().use(express.json()).use('/', require('../routes/presets')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  if (!url) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
});

async function presets() {
  const { _id } = await User.create({ type: 'free', email: `${Math.random()}@example.com` });
  const send = async (method, path = '', body) => {
    const response = await fetch(`${base}/users/${_id}/presets${path}`, {
      method, headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
  return {
    save: (name, tools) => send('POST', '', { name, tools }),
    replace: (id, tools) => send('PATCH', `/${id}`, { tools }),
    saved: async () => (await send('GET')).data.userPresets,
  };
}

const brightness = { procedure: 'brightness', params: { brightness: 1.3 } };
const contrast = { procedure: 'contrast', params: { contrastFactor: 1.2 } };
const merge = { procedure: 'merge', params: { order: ['v2', 'v1'] } };
const trim = { procedure: 'trim', params: { imgId: 'v1', start: 0, end: 5 } };
const speed = { procedure: 'speed', params: { imgId: 'v1', factor: 2 } };

test('TST-COM-31: the merge is saved without its list', options, async () => {
  const p = await presets();
  const { status, data } = await p.save('a', [brightness, merge]);
  assert.equal(status, 201);
  assert.deepEqual(data.omitted, []);
  assert.deepEqual((await p.saved())[0].tools, [brightness, { procedure: 'merge', params: {} }]);
});

test('TST-COM-31: a merge, the sound of one video and a conversion', options, async () => {
  const p = await presets();
  const convert = { procedure: 'convert', params: { video: { format: 'webm', quality: 'high' }, image: { format: 'png' } } };
  const { data } = await p.save('a', [merge, { procedure: 'audio_remove', params: { target: 'one', imgId: 'v1' } }, convert]);
  assert.deepEqual([data.omitted, data.widened], [[], ['audio_remove']]);
  assert.deepEqual((await p.saved())[0].tools,
    [{ procedure: 'merge', params: {} }, { procedure: 'audio_remove', params: { target: 'each' } }, convert]);
});

test('TST-COM-32: what belongs to one video stays out, and its name comes in the answer', options, async () => {
  const p = await presets();
  const { data } = await p.save('a', [brightness, trim, speed, trim, merge]);
  assert.deepEqual(data.omitted, ['trim', 'speed']);
  assert.deepEqual((await p.saved())[0].tools.map((t) => t.procedure), ['brightness', 'merge']);

  const changed = await p.replace(data._id, [brightness, contrast, trim]);
  assert.deepEqual([changed.status, changed.data.omitted], [200, ['trim']]);
  assert.deepEqual((await p.saved())[0].tools, [brightness, contrast]);
});

const audio = (what, params = { target: 'each' }) => ({ procedure: `audio_${what}`, params });
const one = (imgId, more) => ({ target: 'one', imgId, ...more });

test('TST-COM-31: the audio of one video is saved for all of them, once', options, async () => {
  const p = await presets();
  const { data } = await p.save('a', [brightness, audio('remove', one('v1')), merge, audio('remove', { target: 'final' })]);
  assert.deepEqual([data.omitted, data.conflicting, data.widened], [[], [], ['audio_remove']]);
  assert.deepEqual((await p.saved())[0].tools,
    [brightness, audio('remove'), { procedure: 'merge', params: {} }, audio('remove', { target: 'final' })]);

  const changed = await p.replace(data._id, [brightness, contrast, audio('remove', one('v1')), audio('remove', one('v2'))]);
  assert.deepEqual(changed.data.widened, ['audio_remove']);
  assert.deepEqual((await p.saved())[0].tools, [brightness, contrast, audio('remove')]);

  assert.deepEqual((await p.save('b', [brightness, audio('extract')])).data.widened, []);
});

test('TST-COM-31: two different audio tools would be of all the videos, so none is saved', options, async () => {
  const p = await presets();
  const both = [audio('remove', one('v1')), audio('extract', one('v2'))];
  const { data } = await p.save('a', [brightness, contrast, ...both]);
  assert.deepEqual([data.omitted, data.conflicting, data.widened], [[], ['audio_remove', 'audio_extract'], []]);
  assert.deepEqual((await p.saved())[0].tools, [brightness, contrast]);
  assert.equal((await p.save('b', [brightness, ...both])).data.code, 'PRESET_TOO_SMALL');
});

test('TST-COM-32, TST-COM-33: replacing the sound stays out, and its name comes in the answer', options, async () => {
  const p = await presets();
  const replace = audio('replace', { target: 'each', audioId: 'x' });
  const { data } = await p.save('a', [brightness, trim, merge, replace]);
  assert.deepEqual(data.omitted, ['trim', 'audio_replace']);
  assert.deepEqual((await p.saved())[0].tools, [brightness, { procedure: 'merge', params: {} }]);
  assert.equal((await p.save('b', [brightness, replace])).data.code, 'PRESET_TOO_SMALL');
  // It leaves before the others are compared
  const other = await p.save('c', [brightness, audio('replace', one('v1', { audioId: 'x' })), audio('remove', one('v2'))]);
  assert.deepEqual([other.data.omitted, other.data.conflicting, other.data.widened], [['audio_replace'], [], ['audio_remove']]);
});

test('TST-COM-32, L20: at least 2 tools', options, async () => {
  const p = await presets();
  for (const tools of [[], [brightness], [brightness, trim]]) {
    const { status, data } = await p.save('a', tools);
    assert.deepEqual([status, data.code], [400, 'PRESET_TOO_SMALL']);
  }
  const { status, data } = await p.save('b', [brightness, contrast]);
  assert.equal(status, 201);
  assert.equal((await p.save('c', [brightness, contrast, merge])).status, 201);
  assert.equal((await p.replace(data._id, [merge, trim])).data.code, 'PRESET_TOO_SMALL');
  assert.equal((await p.saved()).find((x) => x._id === data._id).tools.length, 2, 'unchanged');
});

test('TST-COM-32, L20: at most 4 presets', options, async () => {
  const p = await presets();
  for (const name of ['a', 'b', 'c', 'd']) assert.equal((await p.save(name, [brightness, contrast])).status, 201);
  const { status, data } = await p.save('e', [brightness, contrast]);
  assert.deepEqual([status, data.code], [409, 'PRESET_LIMIT']);
  assert.equal((await p.saved()).length, 4);
});
