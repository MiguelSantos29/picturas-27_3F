// Rules, cost and estimate of the convert tool (UC-F3-03). Identifiers of docs/F3-testes.md;
// E* are the examples of docs/F3-contratos.md, section 4.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  prepareTools, checkProfile, planMerge, videoOperations, finalOperations, operationsOf, allowCopy, appliesToSomething,
  estimateVideos, mergeDiskBytes, finalName, presetTools, dropWithoutTarget, imageSteps,
} = require('../utils/toolRules');
const { conversionMode } = require('../utils/conversion');
const { imageTools, videoPipeline, unsupportedVideoTools } = require('../utils/video');

const MIB = 1024 * 1024;
const MP4 = {
  duration: 60, width: 1920, height: 1080, fps: 30, rotation: 0, start: 0, pix_fmt: 'yuv420p', major_brand: 'isom',
  video_codec: 'h264', audio_codec: 'aac', format_name: 'mov,mp4,m4a,3gp,3g2,mj2', size_bytes: 45 * MIB,
};
const WEBM = { ...MP4, format_name: 'matroska,webm', major_brand: undefined, video_codec: 'vp9', audio_codec: 'opus' };
const clip = (id, video = MP4) => ({ _id: id, media_type: 'video', video });
const image = (id) => ({ _id: id, media_type: 'image', size_bytes: 1000 });
const tool = (procedure, params = {}) => ({ procedure, params });
const toVideo = (format, quality) => tool('convert', { video: { format, ...(quality && { quality }) } });
const toImage = (format) => tool('convert', { image: { format } });
const bright = tool('brightness', { brightness: 1.2 });
const replace = (target) => tool('audio_replace', { target, audioId: 'song' });
const audios = [{ _id: 'song', size_bytes: 0 }];
const prepare = (tools, imgs) => prepareTools(tools, imgs, [], audios);
const cost = (tools, imgs) => operationsOf(prepare(tools, imgs), imgs);
const code = (code, details) => (error) => {
  assert.equal(error.code, code);
  if (details) assert.deepEqual(error.details, details);
  return true;
};
const estimate = (tools, imgs) => {
  const ready = prepare(tools, imgs);
  return estimateVideos(ready, imgs, planMerge(ready, imgs, 'premium'));
};

test('TST-CONVERT-01/14, TST-COM-44: accepted formats and qualities', () => {
  const imgs = [clip('a')];
  const params = (value) => prepare([tool('convert', value)], imgs)[0].params;
  for (const format of ['mp4', 'mov', 'webm']) {
    assert.deepEqual(params({ video: { format } }), { video: { format, quality: 'high' } }, 'high by default');
    for (const quality of ['high', 'medium', 'low']) assert.deepEqual(params({ video: { format, quality } }), { video: { format, quality } });
  }
  for (const format of ['png', 'jpeg', 'webp']) assert.deepEqual(params({ image: { format } }), { image: { format } });
  const both = { video: { format: 'mov', quality: 'low' }, image: { format: 'webp' } };
  assert.deepEqual(params(both), both);

  const videoFormats = { formats: ['mp4', 'mov', 'webm'] };
  for (const format of ['avi', 'MP4', 'webp', '', 1, null]) assert.throws(() => params({ video: { format } }), code('UNSUPPORTED_TARGET_FORMAT', videoFormats));
  assert.throws(() => params({ image: { format: 'gif' } }), code('UNSUPPORTED_TARGET_FORMAT', { formats: ['png', 'jpeg', 'webp'] }));
  for (const wrong of [
    {}, null, [], 'mp4', { video: {} }, { video: null }, { video: 'mp4' }, { image: {} }, { format: 'mp4' },
    { video: { format: 'mp4', quality: 'máxima' } }, { video: { format: 'mp4', quality: null } },
    { video: { format: 'mp4', width: 100 } }, { image: { format: 'png', quality: 'high' } }, { ...both, imgId: 'a' },
  ]) assert.throws(() => params(wrong), code('INVALID_PARAMETERS', { tool: 'convert' }), JSON.stringify(wrong));
});

test('TST-CONVERT-15, TST-COM-45: combinations that cannot be used', () => {
  const imgs = [clip('a'), clip('b')];
  const frames = tool('extract_frames', { mode: 'count', count: 1, format: 'png' });
  // They are for the whole tool, even when it only converts images
  for (const convert of [toVideo('mov'), toImage('webp')]) {
    assert.throws(() => prepare([convert, frames], imgs), code('INVALID_CHAIN', { tools: ['extract_frames', 'convert'] }));
    assert.throws(() => prepare([tool('audio_extract'), convert], imgs), code('INVALID_CHAIN', { tools: ['audio_extract', 'convert'] }));
    assert.throws(() => prepare([tool('merge'), toVideo('mp4'), convert], imgs), code('INVALID_CHAIN', { tools: ['convert', 'convert'] }));
  }
});

test('TST-COM-03: converting is always the last step', () => {
  const imgs = [clip('a'), clip('b')];
  const chosen = [toVideo('mov'), tool('merge'), replace('final'), tool('subtitles'), tool('audio_remove')];
  const expected = ['subtitles', 'audio_remove', 'merge', 'audio_replace', 'convert'];
  for (let i = 0; i < chosen.length; i++) {
    const rotated = [...chosen.slice(i), ...chosen.slice(0, i)];
    assert.deepEqual(prepare(rotated, imgs).map((t) => t.procedure), expected);
  }
});

test('TST-COM-01: an anonymous user only converts images', () => {
  const imgs = [image('i')];
  assert.doesNotThrow(() => checkProfile(prepare([toImage('webp')], imgs), 'anonymous'));
  assert.throws(() => checkProfile(prepare([toVideo('mp4')], imgs), 'anonymous'), code('PROFILE_NOT_ALLOWED'));
  const both = tool('convert', { video: { format: 'mp4' }, image: { format: 'png' } });
  assert.throws(() => checkProfile(prepare([both], imgs), 'anonymous'), code('PROFILE_NOT_ALLOWED'));
  for (const profile of ['free', 'premium']) assert.doesNotThrow(() => checkProfile(prepare([both], imgs), profile));
});

test('converting is not an effect of the videos nor of the preview of the images', () => {
  const tools = prepare([toVideo('mov'), bright], [clip('a')]);
  assert.deepEqual(videoPipeline({ tools }, 'a').map((t) => t.procedure), ['brightness']);
  assert.deepEqual(imageTools({ tools }).map((t) => t.procedure), ['brightness']);
  assert.deepEqual(unsupportedVideoTools({ tools }), []);
  assert.deepEqual(imageSteps(prepare([toImage('jpeg'), bright], [])), [{ ...bright, position: 0 }, { procedure: 'convert', params: { format: 'jpeg' } }]);
  assert.deepEqual(imageSteps(tools).map((t) => t.procedure), ['brightness']);
});

test('TST-CONVERT-18, E5, E6, E17, E20: free only when the result is the original file', () => {
  const two = [clip('a'), clip('b', WEBM)];
  assert.equal(cost([toVideo('mp4')], two), 1);
  assert.equal(cost([toVideo('mp4', 'medium')], two), 2);
  assert.equal(cost([toVideo('mov')], two), 2);
  const one = [clip('a')];
  for (const edit of [bright, tool('subtitles'), tool('trim', { imgId: 'a', start: 0, end: 5 }), tool('audio_remove')])
    assert.equal(cost([edit, toVideo('mp4')], one), 2, edit.procedure);
  // An edit of another video, or removing what is not there, changes nothing
  assert.equal(cost([tool('trim', { imgId: 'b', start: 0, end: 5 }), toVideo('mp4')], [clip('a'), clip('b')]), 2);
  assert.equal(cost([tool('audio_remove'), toVideo('mp4')], [clip('a', { ...MP4, audio_codec: null })]), 0);
  assert.equal(cost([toVideo('mp4')], [clip('a', { ...MP4, start: 0.3 })]), 1, 'the picture has to be filled');
});

test('TST-CONVERT-21: converting images is free, and so is a part without files', () => {
  const images = Array.from({ length: 10 }, (_, i) => image(`i${i}`));
  assert.equal(cost([toImage('webp')], images), 0);
  assert.equal(cost([toVideo('mp4')], images), 0);
  assert.equal(cost([toImage('webp')], [clip('a'), image('i')]), 0);
});

test('E3, E4, E10, E14, E19: the final video is one more video to convert', () => {
  const two = [clip('a'), clip('b')];
  assert.equal(cost([bright, tool('merge'), toVideo('webm')], two), 4);
  assert.equal(cost([bright, tool('merge'), toVideo('mp4')], two), 4);
  assert.equal(cost([bright, tool('merge'), replace('final'), toVideo('webm')], two), 5);
  assert.equal(cost([toVideo('webm')], two), 2);
  assert.equal(cost([toVideo('webm')], [...two, clip('c')]), 3);

  // The videos of the list are not converted; the separate ones are, with the same exception
  const three = [...two, clip('c')];
  const tools = prepare([tool('merge', { order: ['b', 'a'] }), toVideo('mp4')], three);
  assert.deepEqual(three.map((img) => videoOperations(tools, img)), [0, 0, 0]);
  assert.equal(finalOperations(tools, three), 2);
  assert.equal(cost([tool('merge', { order: ['b', 'a'] }), toVideo('mov')], three), 3);
});

test('TST-CONVERT-13: a project where no tool has anything to do', () => {
  const applies = (tools, imgs) => appliesToSomething(prepare(tools, imgs), imgs);
  assert.equal(applies([toVideo('mov')], [image('i')]), false);
  assert.equal(applies([toVideo('mov'), bright], [image('i')]), true);
  assert.equal(applies([toVideo('mov'), tool('subtitles')], [image('i')]), false);
  assert.equal(applies([toImage('png')], [image('i')]), true);
  assert.equal(applies([toImage('png')], [clip('a')]), false);
  assert.equal(applies([toImage('png'), bright], [clip('a')]), true);
  assert.equal(applies([toImage('png'), tool('audio_remove')], [clip('a')]), true);
  assert.equal(applies([toImage('png')], [clip('a'), image('i')]), true);
  assert.equal(applies([toImage('png')], []), false);
});

test('copying is only for the high quality', () => {
  const allowed = (...tools) => allowCopy(prepare(tools, [clip('a')]));
  assert.deepEqual([allowed(toVideo('mp4')), allowed(toVideo('mp4', 'medium')), allowed(toVideo('webm', 'low'))], [true, false, false]);
  assert.deepEqual([allowed(toImage('png')), allowed(tool('audio_remove')), allowed(bright)], [true, true, false]);
});

const MODES = path.resolve(__dirname, '../../Tools/video/tests/conversion_modes.json');
test('TST-CONVERT-05/09/17: the mode is the one of the worker', { skip: !fs.existsSync(MODES) && 'needs the whole repository' }, () => {
  for (const { name, video, format, quality, changed, mode } of JSON.parse(fs.readFileSync(MODES)))
    assert.equal(conversionMode({ format, quality }, video, changed), mode, name);
});

test('TST-CONVERT-05/06: what happens to each video, with the examples of the documents', () => {
  const imgs = [clip('v1', { ...MP4, duration: 10, size_bytes: 4059755 }), clip('v2')];
  const trim = tool('trim', { imgId: 'v2', start: 0, end: 30 });
  assert.deepEqual(estimate([trim, toVideo('mp4')], imgs), [
    { imgId: 'v1', mode: 'unchanged', estimatedBytes: 4059755 },
    { imgId: 'v2', mode: 'reencode', estimatedBytes: 43187328 },
  ]);
  assert.deepEqual(estimate([toVideo('mov')], [imgs[0]]), [{ imgId: 'v1', mode: 'copy', estimatedBytes: 4059755 }]);
  const [webm] = estimate([toVideo('webm', 'medium')], [clip('a')]);
  assert.equal((webm.estimatedBytes / MIB).toFixed(1), '32.4');
  const [silent] = estimate([tool('audio_remove'), toVideo('webm', 'medium')], [clip('a')]);
  assert.equal(silent.estimatedBytes, Math.round(31.5 * MIB));
  const [small] = estimate([tool('resize', { width: 960, height: 540 }), tool('audio_remove'), toVideo('mp4', 'medium')], [clip('a')]);
  assert.equal(small.estimatedBytes, Math.round((45 * MIB) / 4), 'a quarter of the pixels');

  assert.equal(estimate([toVideo('mp4')], [image('i')]), null);
  assert.equal(estimate([toImage('png')], [clip('a'), image('i')]), null);
});

test('TST-CONVERT-06/12: the final video is one entry, with the size and the fps of the first', () => {
  const big = clip('a', { ...MP4, duration: 10, size_bytes: 10 * MIB });
  const small = clip('b', { ...MP4, duration: 20, width: 960, height: 540, size_bytes: 5 * MIB });
  const list = [big, small, clip('c')];
  const [final, separate, ...rest] = estimate([tool('merge', { order: ['a', 'b'] }), toVideo('mp4', 'medium')], list);
  assert.deepEqual(final, { imgId: null, mode: 'reencode', estimatedBytes: Math.round(10 * MIB + 5 * MIB * 4 + (128000 * 30) / 8) });
  assert.deepEqual([separate.imgId, separate.mode, rest.length], ['c', 'reencode', 0]);

  const mute = estimate([tool('merge', { order: ['a', 'b'] }), tool('audio_remove', { target: 'final' }), toVideo('mp4', 'medium')], list);
  assert.equal(mute[0].estimatedBytes, 30 * MIB);
});

test('TST-MERGE-26: a MOV takes the space of its copy too (L15)', () => {
  const d01 = { ...MP4, duration: 10, width: 1280, height: 720, size_bytes: 4059755 };
  const imgs = ['a', 'b', 'c'].map((id) => clip(id, d01));
  const space = (convert) => {
    const tools = prepare([tool('merge', { order: ['a', 'b'] }), convert], imgs);
    return (mergeDiskBytes(tools, imgs, planMerge(tools, imgs, 'free')) / MIB).toFixed(1);
  };
  assert.equal(space(toVideo('mov')), '276.4');
  assert.equal(space(toVideo('mp4')), space(toVideo('webm')));
  assert.ok(space(toVideo('mp4')) < space(toVideo('mov')));
});

test('TST-MERGE-30: the final video has the extension of its format', () => {
  assert.equal(finalName('Férias', 'webm'), 'Férias-final.webm');
  assert.equal(finalName('', 'mov'), 'video-final.mov');
  assert.equal(finalName('Férias', undefined), 'Férias-final.mp4');
});

test('TST-COM-31/34: the conversion does not depend on the project', () => {
  const convert = tool('convert', { video: { format: 'webm', quality: 'low' }, image: { format: 'png' } });
  assert.deepEqual(presetTools([bright, convert]), { tools: [bright, convert], omitted: [] });
  assert.deepEqual(dropWithoutTarget([convert], [image('i')]).removed, []);
});
