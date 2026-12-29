// Rules of the phase 3 tools (projects/utils/toolRules.js). Identifiers of docs/F3-testes.md.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  prepareTools, planMerge, adjustments, mergeDiskBytes, mergeOps, finalName, presetTools, allowCopy, checkProfile,
} = require('../utils/toolRules');
const { videoOps } = require('../utils/video');

const MIB = 1024 * 1024;
const clip = (id, video = {}) => ({
  _id: id, media_type: 'video',
  video: { duration: 10, width: 1920, height: 1080, fps: 30, audio_codec: 'aac', size_bytes: 1000, ...video },
});
const image = (id, size_bytes) => ({ _id: id, media_type: 'image', size_bytes });
const merge = (...order) => ({ procedure: 'merge', params: order.length ? { order } : {} });
const tool = (procedure, params = {}) => ({ procedure, params });
const names = (tools) => tools.map((t) => t.procedure);
const code = (code, details) => (error) => {
  assert.equal(error.code, code);
  if (details) assert.deepEqual(error.details, details);
  return true;
};
const plan = (tools, imgs, profile = 'free') => planMerge(prepareTools(tools, imgs), imgs, profile);

test('TST-MERGE-05/06: totals and adjustments of the merge', () => {
  const imgs = [clip('a', { duration: 20 }), clip('b', { duration: 50 })];
  assert.equal(plan([tool('speed', { imgId: 'b', factor: 2 }), merge()], imgs).totalDuration, 45);

  const others = [clip('a'), clip('b', { width: 1080, height: 1920, fps: 25, audio_codec: null }),
    clip('c', { width: 1280, height: 720 }), clip('d', { audio_codec: null })];
  assert.deepEqual(adjustments(plan([merge()], others)), [
    { imgId: 'b', resolution: '1920x1080', bars: true, fps: 30, silence: true },
    { imgId: 'c', resolution: '1920x1080', bars: false },
    { imgId: 'd', silence: true },
  ]);
  const silent = [clip('a', { audio_codec: null }), clip('b', { audio_codec: null })];
  assert.deepEqual(adjustments(plan([merge()], silent)), [], 'without any sound there is no silence to add');
});

test('TST-MERGE-06: the size is the one after the effects', () => {
  const size = (tools) => {
    const { width, height } = plan([...tools, merge()], [clip('a', { width: 1280, height: 720 }), clip('b')]).videos[0];
    return [width, height];
  };
  assert.deepEqual(size([tool('rotate', { degrees: 90 })]), [720, 1280]);
  assert.deepEqual(size([tool('rotate', { degrees: 180 })]), [1280, 720]);
  assert.deepEqual(size([tool('border', { borderWidth: 5 })]), [1290, 730]);
  assert.deepEqual(size([tool('cut', { left: 1, top: 1, right: 100, bottom: 51 })]), [100, 50]);
  assert.deepEqual(size([tool('resize', { width: 641, height: 359 })]), [642, 360]);
  // Sizes given by PIL, Image.new('RGB', size).rotate(degrees, expand=True).size
  assert.deepEqual(size([tool('rotate', { degrees: 45 })]), [1416, 1416]);
  assert.deepEqual(size([tool('rotate', { degrees: 10 })]), [1386, 932]);
  assert.deepEqual(size([tool('resize', { width: 641, height: 359 }), tool('rotate', { degrees: 200 })]), [728, 558]); // 727x557
});

test('TST-MERGE-14: fewer than 2 videos are refused', () => {
  const imgs = [clip('a'), image('i'), image('j'), image('k')];
  assert.throws(() => prepareTools([merge()], imgs), code('INSUFFICIENT_INPUTS', { tool: 'merge' }));
  assert.throws(() => prepareTools([merge('a')], [clip('a'), clip('b')]), code('INSUFFICIENT_INPUTS'));
  for (const n of [2, 3]) {
    const videos = Array.from({ length: n }, (_, i) => clip(`v${i}`));
    assert.equal(plan([merge()], videos).videos.length, n);
  }
});

test('invalid values of merge are refused', () => {
  const imgs = [clip('a'), clip('b'), image('i')];
  for (const params of [{ order: ['a', 'a'] }, { order: ['a', 'x'] }, { order: ['a', 'i'] }, { order: 'ab' },
    { order: null }, { order: [1, 2] }, { other: 1 }, null, []]) {
    assert.throws(() => prepareTools([tool('merge', params)], imgs), code('INVALID_PARAMETERS', { tool: 'merge' }), JSON.stringify(params));
  }
});

test('TST-MERGE-15: the total duration has a limit, after the trims and the speeds', () => {
  const total = (durations, tools = [], profile) =>
    plan([...tools, merge()], durations.map((duration, i) => clip(`v${i}`, { duration })), profile).totalDuration;
  const tooLong = (value, max = 60) => code('LIMIT_EXCEEDED', { limit: 'duration', value, max, unit: 's' });
  assert.throws(() => total([40, 25]), tooLong(65));
  assert.equal(total([40, 20]), 60);
  const slow = ['v0', 'v1'].map((imgId) => tool('speed', { imgId, factor: 0.5 }));
  assert.throws(() => total([20, 20], slow), tooLong(80));
  assert.equal(total([40, 19.9]), 59.9);
  assert.ok(total([40, 20.1]) > 60);
  assert.throws(() => total([40, 20.2]), tooLong(60.2));
  assert.equal(total([599, 0.5, 0.5], [], 'premium'), 600);
  assert.throws(() => total([600, 1], [], 'premium'), tooLong(601, 600));
  // What cannot be applied does not count here: the run starts and that video fails
  assert.equal(total([40, 20], [tool('trim', { imgId: 'v0', start: 50, end: 55 }), tool('speed', { imgId: 'v1', factor: 9 })]), 60);
  assert.equal(total([40, 40], [tool('trim', { imgId: 'v0', start: 10, end: 20 })]), 50);
  // The captions start another pass: this trim is in seconds of the faster video
  assert.equal(total([40, 10], [tool('speed', { imgId: 'v0', factor: 2 }), tool('subtitles'), tool('trim', { imgId: 'v0', start: 0, end: 10 })]), 20);
});

test('TST-MERGE-16: the total size has a limit', () => {
  const total = (sizes, profile) =>
    plan([merge()], sizes.map((size_bytes, i) => clip(`v${i}`, { size_bytes, duration: 20 })), profile).totalBytes;
  const tooBig = (value, max = 100) => (error) =>
    code('LIMIT_EXCEEDED', { limit: 'size', value, max, unit: 'MB' })(error) && error.status === 413;
  assert.throws(() => total([60 * MIB, 50 * MIB]), tooBig(110));
  assert.equal(total([50 * MIB, 49 * MIB]), 99 * MIB);
  assert.equal(total([50 * MIB, 50 * MIB]), 100 * MIB);
  assert.throws(() => total([50 * MIB, 50 * MIB + 1]), tooBig(100.1));
  assert.equal(total([1000 * MIB, 24 * MIB], 'premium'), 1024 * MIB);
  assert.throws(() => total([1000 * MIB, 24 * MIB + 1], 'premium'), tooBig(1024.1, 1024));
});

test('TST-MERGE-21: the merge is one operation, whatever the number of videos', () => {
  const imgs = Array.from({ length: 6 }, (_, i) => clip(`v${i}`));
  const operations = (tools) => videoOps({ tools, imgs }) + mergeOps(tools);
  assert.equal(operations(prepareTools([merge()], imgs)), 1);
  assert.equal(operations(prepareTools([merge(), tool('brightness')], imgs)), 7);
  assert.equal(operations([tool('brightness')]), 6);
});

test('TST-MERGE-23, TST-COM-04: combinations that cannot be used', () => {
  const imgs = [clip('a'), clip('b')];
  const refused = (tools, pair) => assert.throws(() => prepareTools(tools, imgs), code('INVALID_CHAIN', { tools: pair }));
  refused([merge(), tool('extract_frames')], ['extract_frames', 'merge']);
  refused([tool('audio_extract'), merge()], ['audio_extract', 'merge']);
  refused([merge(), merge()], ['merge', 'merge']);
});

test('TST-COM-03: the order between effects and merge is fixed, whatever the order of the clicks', () => {
  const imgs = [clip('a'), clip('b')];
  const tools = prepareTools([merge(), tool('contrast'), tool('brightness')], imgs);
  assert.deepEqual(names(tools), ['contrast', 'brightness', 'merge']);
  assert.deepEqual(tools.map((t) => t.position), [0, 1, 2]);
  assert.deepEqual(tools[2].params, { order: ['a', 'b'] });
  const base = [tool('contrast')];
  assert.equal(prepareTools(base, imgs), base, 'a pipeline of the base is left alone');
});

test('a list left short by a deleted video only stops the run', () => {
  const imgs = [clip('a')];
  const stored = [merge('a')];
  assert.deepEqual(names(prepareTools([...stored, tool('brightness')], imgs, stored)), ['brightness', 'merge']);
  assert.throws(() => planMerge(stored, imgs, 'free'), code('INSUFFICIENT_INPUTS'));
});

test('TST-COM-34: a preset leaves out what belongs to a video of another project', () => {
  const { tools, omitted } = presetTools([
    tool('trim', { imgId: 'x', start: 0, end: 2 }), tool('speed', { factor: 2 }), tool('speed', { imgId: 'x', factor: 2 }), merge('x', 'y'),
  ]);
  assert.deepEqual(tools, [tool('speed', { factor: 2 }), merge()]);
  assert.deepEqual(omitted, ['trim', 'speed']);
});

test('TST-MERGE-26: the space is the one of the formula (L15)', () => {
  const small = (id) => clip(id, { width: 1280, height: 720, size_bytes: 4059755 });
  const needed = (tools, imgs) => mergeDiskBytes(tools, imgs, planMerge(tools, imgs, 'free'));
  const two = needed([merge('a', 'b')], [small('a'), small('b')]);
  assert.equal(Math.round((two / MIB) * 10) / 10, 206.6);
  // A separate video counts half, and the copies of all the files count too
  const three = needed([merge('a', 'b')], [small('a'), small('b'), small('c'), image('i', 5 * MIB)]);
  assert.equal(Math.round(three - two), Math.round((0.5 * 10 * 1280 * 720 * 30) / 8 + 4059755 + 5 * MIB));
  const mixed = [clip('a', { size_bytes: 20 * MIB }), clip('b', { duration: 50, width: 640, height: 360, size_bytes: 20 * MIB })];
  assert.equal(Math.round((needed([merge('a', 'b')], mixed) / MIB) * 10) / 10, 477.8);
});

test('TST-MERGE-30: the name of the final video comes from the project', () => {
  assert.equal(finalName('Férias'), 'Férias-final.mp4');
  assert.equal(finalName('a/b'), 'a_b-final.mp4');
  assert.equal(finalName('\\:*?"<>|'), '________-final.mp4');
  assert.equal(finalName('  '), 'video-final.mp4');
  assert.ok(Buffer.byteLength(finalName('ção'.repeat(100))) <= 255);
  // Whole characters only: half an emoji is not valid text, and the worker cannot write it
  assert.equal(finalName(`${'a'.repeat(79)}😀b`), `${'a'.repeat(79)}😀-final.mp4`);
  for (const text of ['😀'.repeat(100), `a${'😀'.repeat(100)}`, '👨‍👩‍👧'.repeat(40), 'ก'.repeat(100)]) {
    const name = finalName(text);
    assert.ok(name.isWellFormed() && !name.includes('\ufffd'), name);
    assert.ok(Buffer.byteLength(name) <= 255 && name.endsWith('-final.mp4'));
  }
  assert.ok(!finalName('👨‍👩‍👧'.repeat(40)).includes('\u200d-final'), 'a family is not cut either');
  assert.equal(finalName('a\0b\nc\x1f\x7f\x85d'), 'abcd-final.mp4');
  assert.equal(finalName('\0\n'), 'video-final.mp4');
  assert.equal(finalName('a\ud83d'), 'a-final.mp4');
});

test('TST-COM-01/30: video is not for anonymous users, and the base stays as it was', () => {
  assert.throws(() => checkProfile([merge('a', 'b')], 'anonymous'), code('PROFILE_NOT_ALLOWED'));
  checkProfile([tool('brightness')], 'anonymous');
  assert.equal(allowCopy([tool('brightness')]), false);
  assert.equal(allowCopy([merge('a', 'b')]), true);
});
