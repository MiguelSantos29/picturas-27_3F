// Runs and previews with the audio tools. The workers are simulated. Identifiers of
// docs/F3-testes.md; E* are the examples of docs/F3-contratos.md, section 4.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { skip, connect, disconnect, createWorld, tool } = require('./helpers/world');

const brightness = tool('brightness', { brightness: 1.2 });
const silent = { audio_codec: null };
const NO_AUDIO = 2007;

describe('audio: runs', { skip }, () => {
  let w;
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  // `tools` may be a function of the world, for the ones that need identifiers
  async function open({ tools = () => [], ...options }) {
    w = await createWorld(options);
    for (const body of await tools(w)) {
      const answer = await w.request('POST', '/tool', { body });
      assert.equal(answer.status, 204, JSON.stringify(answer.body));
    }
    return w;
  }
  const started = async () => {
    const answer = await w.process();
    assert.equal(answer.status, 201, JSON.stringify(answer.body));
    return answer.body.runId;
  };
  const names = async () => (await w.shown()).map((r) => r.file_name);
  const ended = async (state, back, left) => {
    const last = await w.lastRun();
    assert.deepEqual([last.status, last.refunded, w.left()], [state, back, left]);
    return last.failed;
  };
  const extracted = (name) => {
    const task = w.task(name);
    return w.reply(name, { output: { type: 'audio', imageURI: w.outputOf(task) } }, task);
  };
  const replaceFinal = async (world) => tool('audio_replace', { target: 'final', audioId: (await world.audio()).id });

  test('TST-AUDIO-02: only one video, and the image is an equal copy', async () => {
    await open({ files: ['a.mp4', 'b.mov', 'i.png'], tools: (x) => [tool('audio_remove', { target: 'one', imgId: x.id('a.mp4') })] });
    w.source = Buffer.from('the original');
    await started();
    assert.equal(w.left(), 4);
    assert.deepEqual(w.task('a.mp4').parameters.audio, { mode: 'remove' });
    const other = w.task('b.mov').parameters;
    assert.equal('audio' in other, false);
    assert.deepEqual({ ...other.output, uri: null }, { format: 'mp4', quality: 'medium', allowCopy: true, uri: null });
    for (const name of ['a.mp4', 'b.mov']) await w.reply(name);
    assert.deepEqual(await names(), ['a.mp4', 'b.mp4', 'i.png']);
    assert.match(String(w.stored.get(`out/${(await w.shown())[2].img_key}`)), /the original/);
  });

  test('TST-AUDIO-07/08, E7: a video without sound costs nothing and still has its result', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], videos: { 'b.mp4': silent }, tools: () => [tool('audio_remove')] });
    await started();
    assert.equal(w.left(), 4);
    for (const name of ['a.mp4', 'b.mp4']) await w.reply(name);
    assert.deepEqual(await ended('completed', 0, 4), []);
    assert.deepEqual(await names(), ['a.mp4', 'b.mp4']);

    await open({ files: ['a.webm'], videos: { 'a.webm': silent }, tools: () => [tool('audio_remove')] });
    await started();
    await w.reply('a.webm');
    assert.deepEqual([w.left(), await names()], [5, ['a.mp4']]);
  });

  test('TST-AUDIO-17/20: extracting gives one M4A per video, with its own type', async () => {
    await open({ files: ['clip.mov', 'clip.webm', 'c.mp4'], tools: () => [brightness, tool('audio_extract')] });
    await started();
    assert.equal(w.left(), 2, 'the brightness is free');
    const { audio, output, tools } = w.task('clip.mov').parameters;
    assert.deepEqual([audio, { ...output, uri: path.basename(output.uri) }], [{ mode: 'extract' }, { format: 'm4a', allowCopy: true, uri: 'clip.m4a' }]);
    assert.deepEqual(tools.map((t) => t.procedure), ['brightness']);
    for (const name of ['clip.mov', 'clip.webm', 'c.mp4']) await extracted(name);
    assert.deepEqual(await names(), ['clip.m4a', 'clip-2.m4a', 'c.m4a']);
    const { body } = await w.request('GET', '/process/url');
    assert.deepEqual(body.imgs.map((i) => [i.name, i.type]), [['clip.m4a', 'audio'], ['clip-2.m4a', 'audio'], ['c.m4a', 'audio']]);

    await w.projects.updateRaw(w.ownerId, w.projectId, { $set: { sharedLinks: [{ id: 'read1', permission: 'read' }] } });
    const shared = await w.shared('read1');
    assert.deepEqual(shared.imgs.map((i) => [i.name, i.media_type]), [['clip.m4a', 'audio'], ['clip-2.m4a', 'audio'], ['c.m4a', 'audio']]);
  });

  test('TST-AUDIO-19, E11: a video without sound fails alone, with its name', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], videos: { 'b.mp4': silent }, tools: () => [tool('audio_extract')] });
    await started();
    assert.equal(w.left(), 3);
    await extracted('a.mp4');
    await w.fail('b.mp4', NO_AUDIO);
    assert.deepEqual(await ended('completed_with_failures', 1, 4), [{ imgId: w.id('b.mp4'), name: 'b.mp4', code: 'NO_AUDIO_STREAM' }]);
    assert.deepEqual(await names(), ['a.m4a']);

    await open({ files: ['b.mp4'], videos: { 'b.mp4': silent }, tools: (x) => [tool('trim', { imgId: x.id('b.mp4'), start: 0, end: 5 }), tool('audio_extract')] });
    await started();
    assert.equal(w.left(), 3);
    await w.fail('b.mp4', NO_AUDIO);
    await ended('failed', 2, 5);
  });

  test('TST-COM-05, E1: 3 videos, brightness, merge and one song for the final video', async () => {
    await open({ files: ['1.mp4', '2.mp4', '3.mp4'], tools: async (x) => [brightness, tool('merge'), await replaceFinal(x)] });
    const runId = await started();
    assert.equal(w.left(), 0);
    assert.equal('audio' in w.task('1.mp4').parameters, false, 'the song only comes after the merge');
    for (const name of ['1.mp4', '2.mp4', '3.mp4']) await w.reply(name);
    const { audio } = w.task('final').parameters;
    assert.equal(audio.mode, 'replace');
    assert.ok(audio.uri.includes(`/runs/${runId}/src/audio/`));
    assert.equal(fs.readFileSync(path.join(__dirname, '..', audio.uri), 'utf8'), 'source');
    await w.reply('final');
    await ended('completed', 0, 0);
    assert.deepEqual(await names(), ['Test-final.mp4']);
  });

  test('the audio of each video comes before the merge; what does not change goes straight to it', async () => {
    await open({
      files: ['1.mp4', '2.mp4', '3.mp4'], videos: { '3.mp4': silent },
      tools: async (x) => [tool('merge'), tool('audio_replace', { target: 'one', imgId: x.id('1.mp4'), audioId: (await x.audio()).id }),
        tool('audio_remove', { target: 'one', imgId: x.id('3.mp4') }), tool('audio_remove', { target: 'final' })],
    });
    await started();
    assert.equal(w.left(), 2, 'replace, merge and remove');
    assert.equal(w.sent.length, 1);
    const { audio, output } = w.task('1.mp4').parameters;
    assert.deepEqual([audio.mode, output.intermediate], ['replace', true]);
    await w.reply('1.mp4');
    const final = w.task('final').parameters;
    assert.deepEqual(final.audio, { mode: 'remove' });
    assert.deepEqual(final.inputs.map(({ uri }) => uri.includes('/src/')), [false, true, true]);
    assert.equal((await w.lastRun()).percent, 50);
    await w.reply('final');
    await ended('completed', 0, 2);
  });

  test('TST-MERGE-20: the merge fails and everything comes back, with the audio', async () => {
    await open({ files: ['1.mp4', '2.mp4'], tools: async (x) => [brightness, tool('merge'), await replaceFinal(x)] });
    await started();
    assert.equal(w.left(), 1);
    for (const name of ['1.mp4', '2.mp4']) await w.reply(name);
    await w.fail('final', 2009);
    assert.deepEqual(await ended('failed', 4, 5), [{ imgId: null, name: null, code: 'INSUFFICIENT_STORAGE' }]);

    // A separate video that is ready stays, and is paid
    await open({
      files: ['1.mp4', '2.mp4', '3.mp4'],
      tools: async (x) => [tool('merge', { order: [x.id('1.mp4'), x.id('2.mp4')] }), await replaceFinal(x), tool('audio_remove')],
    });
    await started();
    assert.equal(w.left(), 0);
    await w.fail('2.mp4', 2001);
    for (const name of ['1.mp4', '3.mp4']) await w.reply(name);
    await ended('completed_with_failures', 4, 4);
    assert.deepEqual(await names(), ['3.mp4']);
  });

  test('TST-COM-08/36: cancelling and expiring give the audio back', async () => {
    const options = { files: ['1.mp4', '2.mp4'], tools: async (x) => [tool('audio_remove'), tool('merge'), await replaceFinal(x)] };
    await open(options);
    await started();
    assert.equal(w.left(), 1);
    await w.reply('1.mp4');
    assert.equal((await w.cancel()).status, 204);
    await ended('cancelled', 4, 5);
    const folder = w.folder(await w.run());
    await w.reply('2.mp4', { status: 'cancelled' });
    assert.equal(fs.existsSync(folder), false);

    await open(options);
    await started();
    for (const name of ['1.mp4', '2.mp4']) await w.reply(name);
    await w.age(361);
    await ended('failed', 4, 5);
  });

  test('TST-COM-47: after a restart, the final task still has its audio', async () => {
    await open({ files: ['1.mp4', '2.mp4'], tools: async (x) => [tool('merge'), await replaceFinal(x)] });
    await started();
    const { audio } = w.task('final').parameters;
    await w.runs.set((await w.run())._id, { 'final.sent': false });
    await w.manager.recover();
    assert.equal(w.sent.length, 2);
    assert.deepEqual(w.task('final').parameters.audio, audio);
    await w.reply('final');
    await ended('completed', 0, 3);
  });

  test('TST-AUDIO-23: the effects of an M4A are not charged; the other video keeps its own', async () => {
    await open({
      files: ['a.mp4', 'b.mp4'],
      tools: (x) => [brightness, tool('speed', { imgId: x.id('a.mp4'), factor: 2 }), tool('audio_extract', { target: 'one', imgId: x.id('a.mp4') })],
    });
    await started();
    assert.equal(w.left(), 2);
    await extracted('a.mp4');
    await w.reply('b.mp4');
    assert.deepEqual(await names(), ['a.m4a', 'b.mp4']);
  });

  test('the space of the audio counts for the merge (L15)', async () => {
    await open({ files: ['1.mp4', '2.mp4'], tools: async (x) => [tool('merge')] });
    const MIB = 1024 * 1024;
    const exact = 2 * 4059755 + (1.5 * 2 * 10 * 1280 * 720 * 30) / 8 + 100 * MIB;
    const { id } = await w.audio('big.mp3', 5 * MIB);
    await w.request('POST', '/tool', { body: tool('audio_replace', { target: 'final', audioId: id }) });
    w.free = exact + 5 * MIB - 1;
    assert.equal((await w.process()).status, 507);
    w.free = exact + 5 * MIB;
    assert.equal((await w.process()).status, 201);
  });

  // --------------------------------------------------------------------- preview

  const preview = async (name) => {
    w.sent.length = 0;
    const answer = await w.request('POST', `/preview/${w.id(name)}`, { version: null, body: {} });
    return { ...answer, parameters: w.sent.at(-1)?.parameters };
  };

  test('TST-COM-20: the preview has the audio of that video, and not the one of the final video', async () => {
    await open({
      files: ['1.mp4', '2.mp4'],
      tools: async (x) => [tool('merge'), tool('audio_replace', { target: 'one', imgId: x.id('1.mp4'), audioId: (await x.audio()).id }), tool('audio_remove', { target: 'final' })],
    });
    let { status, parameters } = await preview('1.mp4');
    assert.equal(status, 201);
    assert.equal(parameters.audio.mode, 'replace');
    assert.match(parameters.audio.uri, /\/preview\/[^/]+\/src\/audio$/);
    assert.ok(fs.existsSync(path.join(__dirname, '..', parameters.audio.uri)));
    ({ parameters } = await preview('2.mp4'));
    assert.equal('audio' in parameters, false);
    assert.equal(w.left(), 5);
  });

  test('TST-COM-20: extracting shows the video with its own sound', async () => {
    await open({ files: ['1.mp4'], tools: (x) => [tool('speed', { imgId: x.id('1.mp4'), factor: 2 }), tool('audio_extract')] });
    const { status, parameters } = await preview('1.mp4');
    assert.deepEqual([status, 'audio' in parameters, parameters.tools.map((t) => t.procedure)], [201, false, ['speed']]);
    assert.equal(parameters.output.format, 'mp4');
  });

  test('an audio that cannot be copied stops the preview, and leaves nothing', async () => {
    await open({ files: ['1.mp4'], tools: async (x) => [tool('audio_replace', { audioId: (await x.audio()).id })] });
    w.onDownload = async (url) => { if (url.includes('audio/')) throw new Error('storage down'); };
    const { status, body } = await preview('1.mp4');
    assert.deepEqual([status, body.code, w.sent.length], [503, 'SOURCE_UNAVAILABLE', 0]);
    const folder = path.join(__dirname, '../images/users', w.ownerId, 'projects', w.projectId, 'preview');
    assert.deepEqual(fs.readdirSync(folder), []);
  });
});
