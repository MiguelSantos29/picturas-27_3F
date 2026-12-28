// Rules of the audio tools (projects/utils/toolRules.js). Identifiers of docs/F3-testes.md.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  prepareTools, planMerge, adjustments, mergeDiskBytes, operationsOf, finalOperations, videoOperations, dropWithoutTarget, droppedAudios, checkProfile,
} = require('../utils/toolRules');
const { videoPipeline, imageTools, unsupportedVideoTools } = require('../utils/video');

const clip = (id, video = {}) => ({
  _id: id, media_type: 'video',
  video: { duration: 10, width: 1920, height: 1080, fps: 30, audio_codec: 'aac', size_bytes: 1000, ...video },
});
const silent = (id) => clip(id, { audio_codec: null });
const image = (id) => ({ _id: id, media_type: 'image' });
const tool = (procedure, params = {}) => ({ procedure, params });
const audios = [{ _id: 'm1', size_bytes: 5000 }, { _id: 'm2', size_bytes: 700 }, { _id: 'old', discarded: true }];
const remove = (params) => tool('audio_remove', params);
const replace = (params) => tool('audio_replace', { audioId: 'm1', ...params });
const extract = (params) => tool('audio_extract', params);
const one = (imgId) => ({ target: 'one', imgId });
const final = { target: 'final' };
const merge = tool('merge');
const V = [clip('v1'), clip('v2')];
const prepare = (tools, imgs = V) => prepareTools(tools, imgs, [], audios);
const names = (tools) => tools.map((t) => t.procedure);
const refused = (tools, code, details, imgs) => assert.throws(() => prepare(tools, imgs), (error) => {
  assert.equal(error.code, code, JSON.stringify(tools));
  if (details) assert.deepEqual(error.details, details);
  return true;
});
const operations = (tools, imgs = V) => operationsOf(prepare(tools, imgs), imgs);

test('TST-AUDIO-02: targets and values of the three tools', () => {
  assert.deepEqual(prepare([remove()])[0].params, { target: 'each' });
  assert.deepEqual(prepare([remove(one('v2'))])[0].params, one('v2'));
  assert.deepEqual(prepare([replace()])[0].params, { target: 'each', audioId: 'm1' });
  assert.deepEqual(prepare([merge, replace(final)])[1].params, { target: 'final', audioId: 'm1' });
  assert.deepEqual(prepare([extract(one('v1'))])[0].params, one('v1'));
  const imgs = [...V, image('i')];
  for (const bad of [
    remove({ target: 'all' }), remove({ target: null }), remove({ target: 'one' }), remove({ ...one('x') }), remove(one('i')),
    remove({ imgId: 'v1' }), remove({ audioId: 'm1' }), remove({ volume: 1 }), remove(null), remove([]), remove(final),
    replace({ audioId: undefined }), replace({ audioId: 'x' }), replace({ audioId: 'old' }), replace({ audioId: ['m1'] }), replace(final),
    extract(final), extract({ audioId: 'm1' }),
  ]) refused([bad], 'INVALID_PARAMETERS', { tool: bad.procedure }, imgs);
  refused([merge, extract(final)], 'INVALID_CHAIN', { tools: ['audio_extract', 'merge'] });
});

test('TST-AUDIO-31: a project without videos', () => {
  for (const audio of [remove(), replace(), extract()]) refused([audio], 'INSUFFICIENT_INPUTS', { tool: audio.procedure }, [image('i')]);
});

test('TST-AUDIO-16: one audio tool for each video', () => {
  refused([remove(), replace(one('v1'))], 'INVALID_CHAIN', { tools: ['audio_remove', 'audio_replace'] });
  refused([remove(one('v1')), extract(one('v1'))], 'INVALID_CHAIN', { tools: ['audio_remove', 'audio_extract'] });
  refused([remove(one('v1')), remove()], 'INVALID_CHAIN', { tools: ['audio_remove', 'audio_remove'] });
  refused([merge, remove(final), replace(final)], 'INVALID_CHAIN', { tools: ['audio_remove', 'audio_replace'] });
  prepare([remove(), merge, replace(final)]);
  prepare([remove(one('v1')), replace(one('v2'))]);
  prepare([replace(one('v1')), extract(one('v2'))]);
});

test('TST-AUDIO-21/22: combinations that cannot be used', () => {
  for (const other of ['merge', 'convert', 'extract_frames'])
    refused([extract(), tool(other)], 'INVALID_CHAIN', { tools: ['audio_extract', other] });
  refused([tool('extract_frames'), remove()], 'INVALID_CHAIN', { tools: ['extract_frames', 'audio_remove'] });
  refused([tool('extract_frames'), replace()], 'INVALID_CHAIN', { tools: ['extract_frames', 'audio_replace'] });
});

test('TST-COM-03: effects, audio of each video, merge, audio of the final video', () => {
  const tools = prepare([replace(final), merge, remove(), tool('subtitles'), tool('brightness')]);
  assert.deepEqual(names(tools), ['subtitles', 'brightness', 'audio_remove', 'merge', 'audio_replace']);
  assert.deepEqual(names(prepare([extract(one('v1')), tool('speed'), remove(one('v2'))])), ['speed', 'audio_remove', 'audio_extract']);
});

test('the audio tools are not effects of the videos nor of the images', () => {
  const tools = [tool('brightness'), remove(), extract()].map((t, position) => ({ ...t, position }));
  assert.deepEqual(names(videoPipeline({ tools }, 'v1')), ['brightness']);
  assert.deepEqual(names(imageTools({ tools })), ['brightness']);
  assert.deepEqual(unsupportedVideoTools({ tools }), []);
  assert.throws(() => checkProfile([remove()], 'anonymous'), { code: 'PROFILE_NOT_ALLOWED' });
});

test('TST-AUDIO-08, E7: removing nothing is free', () => {
  const imgs = [clip('v1'), silent('v2')];
  assert.equal(operations([remove()], imgs), 1);
  assert.equal(operations([remove(one('v2'))], imgs), 0);
  assert.equal(operations([replace()], imgs), 2, 'a silent video gains a sound');
  assert.equal(operations([tool('brightness'), remove()], imgs), 3);
});

test('TST-AUDIO-23, E8: an M4A only pays what changes the sound', () => {
  const trim = tool('trim', { imgId: 'v1', start: 0, end: 5 });
  assert.equal(operations([tool('brightness'), trim, extract()], [clip('v1')]), 2);
  assert.equal(operations([tool('brightness'), tool('subtitles'), tool('speed', { imgId: 'v1', factor: 2 }), trim, extract()], [clip('v1')]), 3);
  // The other videos keep all their effects
  assert.equal(operations([tool('brightness'), trim, extract(one('v1'))]), 2 + 1);
  assert.equal(operations([extract()], [clip('v1'), silent('v2')]), 2, 'E11: it is charged, fails and is given back');
});

test('TST-COM-05, E1: the audio of the final video is one operation', () => {
  const imgs = [...V, clip('v3')];
  assert.equal(operations([tool('brightness'), merge, replace(final)], imgs), 5);
  assert.equal(operations([merge, remove(final)], imgs), 2);
  // Nothing in the list has sound after the audio of each video
  assert.equal(operations([remove(), merge, remove(final)], imgs), 4);
  assert.equal(operations([merge, remove(final)], [silent('v1'), silent('v2'), clip('v3')].slice(0, 2)), 1);
  const list = [silent('v1'), silent('v2'), clip('v3')];
  assert.equal(finalOperations(prepare([tool('merge', { order: ['v1', 'v2'] }), remove(final)], list), list), 1, 'only the list matters');
  assert.equal(finalOperations(prepare([replace(one('v1')), merge, remove(final)], list.slice(0, 2)), list), 2);
  assert.equal(videoOperations(prepare([merge, replace(final)], imgs), imgs[0]), 0);
});

test('the merge knows the sound that each video will have, and the space of the audio', () => {
  const imgs = [clip('v1'), silent('v2')];
  const plan = (tools, list = imgs) => planMerge(prepare(tools, list), list, 'free');
  assert.deepEqual(adjustments(plan([merge])), [{ imgId: 'v2', silence: true }]);
  assert.deepEqual(adjustments(plan([replace(one('v2')), merge])), []);
  assert.deepEqual(adjustments(plan([remove(), merge])), []);
  assert.deepEqual(adjustments(plan([remove(one('v1')), merge], V)), [{ imgId: 'v1', silence: true }]);

  const tools = prepare([replace(one('v2')), merge, replace(final)], imgs);
  const bytes = (list) => mergeDiskBytes(tools, imgs, planMerge(tools, imgs, 'free'), list);
  assert.equal(bytes(audios) - bytes([]), 5000, 'the same file counts once');
});

test('TST-AUDIO-30: a tool without its target leaves the project', () => {
  const tools = prepare([tool('brightness'), remove(one('v1')), merge, replace(final)]);
  let left = dropWithoutTarget(tools, [V[1]], { id: 'v1', name: 'a.mp4' });
  assert.deepEqual(names(left.tools), ['brightness', 'merge', 'audio_replace']);
  assert.deepEqual(left.tools.map((t) => t.position), [0, 1, 2]);
  assert.deepEqual(left.removed, [{ procedure: 'audio_remove', reason: 'VIDEO_DELETED', name: 'a.mp4' }]);

  left = dropWithoutTarget(tools.filter((t) => t.procedure !== 'merge'), V);
  assert.deepEqual(left.removed, [{ procedure: 'audio_replace', reason: 'NO_FINAL_VIDEO' }]);
  left = dropWithoutTarget(prepare([remove()]), [image('i')], { id: 'v1', name: 'a.mp4' });
  assert.deepEqual(left.removed, [{ procedure: 'audio_remove', reason: 'NO_VIDEOS' }]);
  assert.equal(dropWithoutTarget(tools, V).tools, tools);
  assert.deepEqual(droppedAudios(tools, left.tools), ['m1']);
  assert.deepEqual(droppedAudios(tools, tools), []);
});
