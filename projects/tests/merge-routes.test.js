// The merge tool through the routes of the projects service. Identifiers of docs/F3-testes.md.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { skip, connect, disconnect, createWorld, tool } = require('./helpers/world');

const three = ['a.mp4', 'b.mp4', 'c.mp4'];

describe('merge: configuration', { skip }, () => {
  let w;
  const open = async (options) => { w = await createWorld(options); return w; };
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  const ids = (...names) => names.map((name) => w.id(name));
  const add = (params = {}, options) => w.request('POST', '/tool', { body: tool('merge', params), ...options });
  const stored = async (name) => (await w.project()).tools.find((t) => t.procedure === name)?.toObject();
  const order = async () => (await stored('merge')).params.order;
  const names = async () => (await w.project()).tools.map((t) => t.procedure);
  const change = async (params, name = 'merge') => w.request('PUT', `/tool/${(await stored(name))._id}`, { body: { params } });
  const refused = ({ status, body }, expected, code, details) => {
    assert.deepEqual([status, body.code], [expected, code]);
    if (details) assert.deepEqual(body.details, details);
  };

  test('TST-MERGE-01/02/03: the list starts with every video and can be changed', async () => {
    await open({ files: three });
    assert.equal((await add()).status, 204);
    assert.deepEqual(await order(), ids(...three));
    assert.equal((await change({ order: ids('c.mp4', 'a.mp4', 'b.mp4') })).status, 204);
    assert.deepEqual(await order(), ids('c.mp4', 'a.mp4', 'b.mp4'));
    assert.equal((await change({ order: ids('c.mp4', 'b.mp4') })).status, 204);
    assert.deepEqual(await order(), ids('c.mp4', 'b.mp4'));
    refused(await change({ order: ids('c.mp4') }), 400, 'INSUFFICIENT_INPUTS');
    refused(await change({ order: ids('c.mp4', 'c.mp4') }), 400, 'INVALID_PARAMETERS');
    assert.deepEqual(await order(), ids('c.mp4', 'b.mp4'));
  });

  test('TST-MERGE-04: the list follows the videos of the project', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'i.png'] });
    await add({ order: ids('b.mp4', 'a.mp4') });
    const sample = fs.readFileSync(path.join(__dirname, '../../samples/video/sample_6s.mov'));
    assert.equal((await w.upload('video', 'new.mov', sample)).status, 204);
    const added = (await w.project()).imgs.at(-1);
    assert.deepEqual(await order(), [...ids('b.mp4', 'a.mp4'), String(added._id)]);
    assert.equal((await w.request('DELETE', `/img/${w.id('b.mp4')}`)).status, 204);
    assert.deepEqual(await order(), [w.id('a.mp4'), String(added._id)]);

    // With only one left, the other tools can still be changed; only the run is refused
    assert.equal((await w.request('DELETE', `/img/${added._id}`)).status, 204);
    assert.equal((await w.request('POST', '/tool', { body: tool('brightness', { brightness: 1.2 }) })).status, 204);
    assert.deepEqual(await names(), ['brightness', 'merge']);
    refused(await w.process(), 400, 'INSUFFICIENT_INPUTS', { tool: 'merge' });
    assert.equal(w.left(), 5);
  });

  test('TST-MERGE-14, TST-COM-01/02: who and what cannot merge', async () => {
    await open({ files: ['a.mp4', 'i.png', 'j.png', 'k.png'] });
    refused(await add(), 400, 'INSUFFICIENT_INPUTS');

    await open({ files: three, users: { ana: 'anonymous', rui: 'free' } });
    refused(await add(), 403, 'PROFILE_NOT_ALLOWED');
    await w.projects.updateRaw(w.ownerId, w.projectId, { $set: { sharedLinks: [{ id: 'read', permission: 'read' }] } });
    const guest = { as: 'rui', headers: { authorization: 'Bearer x' } };
    refused(await w.request('POST', '/tool?share=read', { ...guest, body: tool('merge') }), 403, 'PERMISSION_DENIED');
    refused(await w.request('POST', '/process/estimate?share=read', { ...guest, body: {} }), 403, 'PERMISSION_DENIED');
    assert.deepEqual(await names(), []);
  });

  test('TST-COM-03/04, TST-MERGE-23: order and combinations, in every route', async () => {
    await open({ files: three });
    await add();
    await w.request('POST', '/tool', { body: tool('brightness', { brightness: 1.2 }) });
    assert.deepEqual(await names(), ['brightness', 'merge']);
    refused(await add(), 400, 'INVALID_CHAIN', { tools: ['merge', 'merge'] });
    const frames = tool('extract_frames', { mode: 'count', count: 2, format: 'png' });
    refused(await w.request('POST', '/tool', { body: frames }), 400, 'INVALID_CHAIN', { tools: ['extract_frames', 'merge'] });

    // Reordering cannot take the merge out of its place, nor bring an invalid chain
    const [brightness, merge] = (await w.project()).tools.map((t) => t.toObject());
    assert.equal((await w.request('POST', '/reorder', { body: [merge, brightness] })).status, 204);
    assert.deepEqual(await names(), ['brightness', 'merge']);
    refused(await w.request('POST', '/reorder', { body: [merge, frames] }), 400, 'INVALID_CHAIN');
    assert.deepEqual(await names(), ['brightness', 'merge']);
  });

  test('TST-COM-34/35: a preset is applied whole or not at all', async () => {
    await open({ files: three, tools: [tool('contrast', { contrastFactor: 1.1 })] });
    const apply = (...tools) => w.request('POST', '/reorder', { body: { source: 'preset', tools } });
    const trim = tool('trim', { imgId: 'gone', start: 0, end: 5 });
    const bright = tool('brightness', { brightness: 1.2 });

    let answer = await apply(trim);
    assert.deepEqual([answer.status, answer.body], [200, { omitted: ['trim'], applied: false }]);
    assert.deepEqual(await names(), ['contrast']);

    answer = await apply(tool('merge'), trim, bright);
    assert.deepEqual([answer.status, answer.body], [200, { omitted: ['trim'], applied: true }]);
    assert.deepEqual(await names(), ['brightness', 'merge']);
    assert.deepEqual(await order(), ids(...three));

    await open({ files: ['a.mp4'], tools: [tool('contrast', { contrastFactor: 1.1 })] });
    refused(await apply(bright, tool('merge')), 400, 'INSUFFICIENT_INPUTS');
    assert.deepEqual(await names(), ['contrast']);

    // The list of a project keeps its own trims
    await open({ files: three });
    const own = tool('trim', { imgId: w.id('a.mp4'), start: 0, end: 5 });
    assert.equal((await w.request('POST', '/reorder', { body: [own] })).status, 204);
    assert.deepEqual((await stored('trim')).params, own.params);
  });

  // ---------------------------------------------------------------- estimate

  const limits = { durationS: 60, sizeMB: 100, audioMB: 50 };

  test('TST-COM-05/06/49: the estimate gives the operations without charging', async () => {
    await open({ files: [...three, 'i.png'], tools: [tool('brightness', { brightness: 1.2 })] });
    const before = await w.project();
    let answer = await w.estimate();
    assert.deepEqual([answer.status, answer.body], [200, { operations: 3, limits }]);
    answer = await w.estimate([]);
    assert.deepEqual([answer.status, answer.body], [200, { operations: 0, limits }]);
    answer = await w.estimate([tool('merge', { order: ids('c.mp4', 'a.mp4') }), tool('brightness', { brightness: 1.2 }), tool('bg_remove_ai')].slice(0, 2));
    assert.deepEqual(answer.body, { operations: 4, limits, totalDuration: 20, totalBytes: 2 * 4059755, adjustments: [] });
    assert.equal(w.left(), 5);
    assert.deepEqual((await w.project()).toObject(), before.toObject());
    assert.equal(await w.run(), null);
  });

  test('TST-MERGE-05/06: totals and adjustments of a list not saved yet', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], videos: {
      'a.mp4': { width: 1920, height: 1080, duration: 20 },
      'b.mp4': { width: 1080, height: 1920, fps: 25, audio_codec: null },
    } });
    const { body } = await w.estimate([tool('merge')]);
    assert.deepEqual(body, {
      operations: 1, limits, totalDuration: 30, totalBytes: 2 * 4059755,
      adjustments: [{ imgId: w.id('b.mp4'), resolution: '1920x1080', bars: true, fps: 30, silence: true }],
    });
  });

  test('the estimate gives the same errors as the run', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'i.png'], videos: { 'a.mp4': { duration: 55 } } });
    const details = { limit: 'duration', value: 65, max: 60, unit: 's' };
    refused(await w.estimate([tool('merge')]), 400, 'LIMIT_EXCEEDED', details);
    await add();
    refused(await w.process(), 400, 'LIMIT_EXCEEDED', details);
    refused(await w.estimate([tool('merge'), tool('merge')]), 400, 'INVALID_CHAIN');
    const watermark = await w.estimate([tool('watermark')]);
    assert.deepEqual([watermark.status, watermark.body], [400, 'Effects not available for video: watermark']);
    assert.equal((await w.estimate('x')).status, 400);
    assert.equal(w.left(), 5);
  });

  test('a guest is held to their own limits', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], videos: { 'a.mp4': { duration: 55 } }, users: { ana: 'premium', rui: 'free' } });
    await w.projects.updateRaw(w.ownerId, w.projectId, { $set: { sharedLinks: [{ id: 'edit', permission: 'edit' }] } });
    assert.equal((await w.estimate([tool('merge')])).body.limits.durationS, 600);
    const guest = { as: 'rui', headers: { authorization: 'Bearer x' }, version: null };
    refused(await w.request('POST', '/process/estimate?share=edit', { ...guest, body: { tools: [tool('merge')] } }), 400, 'LIMIT_EXCEEDED');
  });

  test('TST-COM-51: a video added before phase 3 is read when it is needed', async () => {
    await open({ files: ['a.mp4', 'b.mp4'] });
    await w.projects.setVideoInfo(w.projectId, w.id('b.mp4'), { duration: 10, width: 1920, height: 1080, fps: 30 });
    refused(await w.estimate([tool('merge')]), 503, 'SOURCE_UNAVAILABLE'); // the stored file is not a video here
    w.source = fs.readFileSync(path.join(__dirname, '../../samples/video/sample_6s.mov'));
    assert.equal((await w.estimate([tool('merge')])).status, 200);
    const { video } = (await w.project()).imgs.find((i) => String(i._id) === w.id('b.mp4'));
    assert.equal(video.rotation, 0);
    assert.ok(video.size_bytes > 0);
  });
});
