// Routes with the convert tool: adding, changing, estimating and refusing. Identifiers of
// docs/F3-testes.md.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { skip, connect, disconnect, createWorld, tool } = require('./helpers/world');

const toVideo = (format, quality) => tool('convert', { video: { format, ...(quality && { quality }) } });
const toImage = (format) => tool('convert', { image: { format } });
const bright = tool('brightness', { brightness: 1.2 });
const webm = { format_name: 'matroska,webm', major_brand: undefined, video_codec: 'vp9', audio_codec: 'opus' };

describe('convert: routes', { skip }, () => {
  let w;
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  const open = async (options) => { w = await createWorld(options); return w; };
  const add = (body, options) => w.request('POST', '/tool', { body, ...options });
  const stored = async () => (await w.project()).tools.map(({ procedure, params }) => ({ procedure, params }));
  const refused = (answer, status, code, details) => {
    assert.deepEqual([answer.status, answer.body.code], [status, code]);
    if (details) assert.deepEqual(answer.body.details, details);
  };

  test('TST-CONVERT-14/15, TST-COM-44/45: what is refused changes nothing', async () => {
    await open({ files: ['a.mp4', 'b.mp4'] });
    assert.equal((await add(toVideo('mov'))).status, 204);
    const saved = [{ procedure: 'convert', params: { video: { format: 'mov', quality: 'high' } } }];
    assert.deepEqual(await stored(), saved);

    refused(await add(toVideo('mp4')), 400, 'INVALID_CHAIN', { tools: ['convert', 'convert'] });
    refused(await add(tool('extract_frames', { mode: 'count', count: 1, format: 'png' })), 400, 'INVALID_CHAIN', { tools: ['extract_frames', 'convert'] });
    refused(await add(tool('audio_extract')), 400, 'INVALID_CHAIN', { tools: ['audio_extract', 'convert'] });
    const change = async (params) => w.request('PUT', `/tool/${(await w.project()).tools[0]._id}`, { body: { params } });
    refused(await change({ video: { format: 'avi' } }), 400, 'UNSUPPORTED_TARGET_FORMAT', { formats: ['mp4', 'mov', 'webm'] });
    refused(await change({ video: { format: 'mp4', quality: 'máxima' } }), 400, 'INVALID_PARAMETERS', { tool: 'convert' });
    assert.deepEqual(await stored(), saved);
    assert.equal((await change({ video: { format: 'webm', quality: 'low' }, image: { format: 'png' } })).status, 204);
    assert.deepEqual((await stored())[0].params, { video: { format: 'webm', quality: 'low' }, image: { format: 'png' } });
  });

  test('TST-COM-01: an anonymous user converts images and not videos', async () => {
    await open({ files: ['i.png'], users: { ana: 'anonymous' } });
    refused(await add(toVideo('mp4')), 403, 'PROFILE_NOT_ALLOWED');
    assert.deepEqual(await stored(), []);
    assert.equal((await add(toImage('webp'))).status, 204);
    const estimate = await w.estimate();
    assert.deepEqual([estimate.status, estimate.body.operations, 'videos' in estimate.body], [200, 0, false]);
    refused(await w.estimate([toVideo('mp4')]), 403, 'PROFILE_NOT_ALLOWED');
  });

  test('TST-CONVERT-13: a format for files that the project does not have', async () => {
    await open({ files: ['i.png'] });
    assert.equal((await add(toVideo('mov'))).status, 204);
    refused(await w.estimate(), 400, 'INSUFFICIENT_INPUTS');
    refused(await w.process(), 400, 'INSUFFICIENT_INPUTS');
    assert.deepEqual([w.left(), await w.run()], [5, null]);
  });

  test('TST-CONVERT-05/06, TST-COM-06: the estimate says what happens to each video, for free', async () => {
    await open({ files: ['a.mp4', 'b.webm', 'i.png'], videos: { 'b.webm': webm } });
    const { body } = await w.estimate([toVideo('mp4')]);
    assert.equal(body.operations, 1);
    assert.deepEqual(body.videos.map((v) => [v.imgId, v.mode]), [[w.id('a.mp4'), 'unchanged'], [w.id('b.webm'), 'reencode']]);
    assert.equal(body.videos[0].estimatedBytes, 4059755);
    assert.ok(body.videos[1].estimatedBytes > 0);
    const joined = (await w.estimate([bright, tool('merge'), toVideo('webm', 'medium')])).body;
    assert.deepEqual([joined.operations, joined.videos.map((v) => v.imgId), joined.totalDuration], [4, [null], 20]);
    assert.deepEqual([w.left(), await stored(), await w.run()], [5, [], null]);
  });

  test('TST-COM-34: a preset brings the conversion', async () => {
    await open({ files: ['a.mp4', 'b.mp4'] });
    const convert = tool('convert', { video: { format: 'webm', quality: 'low' } });
    const answer = await w.request('POST', '/reorder', { body: { source: 'preset', tools: [convert, bright] } });
    assert.deepEqual([answer.status, answer.body], [200, { omitted: [], applied: true }]);
    assert.deepEqual(await stored(), [bright, convert]);
  });
});
