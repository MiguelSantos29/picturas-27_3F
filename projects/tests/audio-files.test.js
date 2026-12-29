// Life of the replacement audio (DA-09). Identifiers of docs/F3-testes.md.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { skip, connect, disconnect, createWorld, tool } = require('./helpers/world');
const audioFiles = require('../utils/audioFiles');

describe('replacement audio: life of the file', { skip }, () => {
  let w;
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  const open = async (options) => { w = await createWorld({ files: ['a.mp4', 'b.mp4'], ...options }); return w; };
  const replace = (audio, params) => tool('audio_replace', { audioId: audio.id, ...params });
  const add = async (body) => {
    const answer = await w.request('POST', '/tool', { body });
    assert.equal(answer.status, 204, JSON.stringify(answer.body));
  };
  const tools = async () => (await w.project()).tools.map((t) => t.toObject());
  const find = async (procedure) => (await tools()).find((t) => t.procedure === procedure);
  const change = async (procedure, params) => w.request('PUT', `/tool/${(await find(procedure))._id}`, { body: { params } });
  const remove = async (procedure, options) => w.request('DELETE', `/tool/${(await find(procedure))._id}`, options);
  const audios = () => [...w.stored.keys()].filter((key) => key.startsWith('audio/')).length;
  const until = async (done) => {
    for (let i = 0; i < 100 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 10));
    assert.ok(done());
  };

  test('TST-AUDIO-28: changing the file, or taking the tool away, deletes what was used', async () => {
    await open();
    const [a, b, unused] = [await w.audio('a.mp3'), await w.audio('b.mp3'), await w.audio('c.mp3')];
    await add(replace(a));
    assert.equal((await change('audio_replace', { audioId: b.id })).status, 204);
    assert.deepEqual([a.stored(), b.stored(), unused.stored()], [false, true, true]);
    // It cannot be used again
    assert.equal((await change('audio_replace', { audioId: a.id })).body.code, 'INVALID_PARAMETERS');
    assert.equal((await change('audio_replace', { audioId: b.id, target: 'one', imgId: w.id('a.mp4') })).status, 204);
    assert.equal(b.stored(), true, 'another target, the same file');
    assert.equal((await remove('audio_replace')).status, 204);
    assert.deepEqual([b.stored(), unused.stored()], [false, true]);
    assert.deepEqual((await w.project()).audios.map((x) => x.name), ['c.mp3']);
  });

  test('TST-AUDIO-28: a file used by two tools stays until the last one leaves', async () => {
    await open();
    const a = await w.audio();
    await add(replace(a, { target: 'one', imgId: w.id('a.mp4') }));
    await add(replace(a, { target: 'one', imgId: w.id('b.mp4') }));
    await remove('audio_replace');
    assert.equal(a.stored(), true);
    await remove('audio_replace');
    assert.equal(a.stored(), false);
  });

  test('TST-AUDIO-28: clearing, another list of tools and a preset take the file away', async () => {
    const bright = tool('brightness', { brightness: 1.2 });
    for (const [url, body] of [['/clear', {}], ['/reorder', [bright]], ['/reorder', { source: 'preset', tools: [bright] }]]) {
      await open();
      const a = await w.audio();
      await add(replace(a));
      assert.ok((await w.request('POST', url, { body })).status < 300);
      assert.equal(a.stored(), false, url);
      w.cleanup();
    }
  });

  test('a change that is refused deletes nothing', async () => {
    await open();
    const [a, b] = [await w.audio(), await w.audio()];
    await add(replace(a));
    assert.equal((await remove('audio_replace', { version: 0 })).status, 409);
    const { _id } = await find('audio_replace');
    assert.equal((await w.request('PUT', `/tool/${_id}`, { body: { params: { audioId: b.id } }, version: 0 })).status, 409);
    assert.equal((await change('audio_replace', { audioId: b.id, target: 'x' })).status, 400);
    assert.deepEqual([a.stored(), b.stored()], [true, true]);
  });

  test('TST-AUDIO-28: with the project go the used and the unused files', async () => {
    await open();
    await add(replace(await w.audio()));
    await w.audio();
    assert.equal((await w.request('DELETE', '')).status, 204);
    assert.equal(audios(), 0);
  });

  test('TST-AUDIO-28: with the account go the projects, the files and the folder of the run', async () => {
    await open();
    await add(replace(await w.audio()));
    const { body } = await w.process();
    assert.ok(body.runId, JSON.stringify(body));
    const folder = w.folder(await w.run());
    const { projectId, ownerId } = w;
    const other = await w.projects.create({ name: 'Other', user_id: ownerId, imgs: [], tools: [] });
    w.stored.set('audio/other', 'x');
    await w.projects.addAudio(ownerId, other._id, { name: 'o', key: 'other', duration: 1, size_bytes: 1 });

    assert.equal((await w.deleteAccount()).status, 204);
    assert.equal(audios(), 0);
    assert.deepEqual(await w.projects.getAll(ownerId), []);
    assert.equal((await w.runs.getLatest(projectId)).status, 'cancelled');
    for (const task of w.sent.filter(({ parameters }) => parameters.mode)) await w.reply('', { status: 'cancelled' }, task);
    assert.equal(fs.existsSync(folder), false);
  });

  test('TST-AUDIO-29: a file being copied stays until the copy ends', async () => {
    await open();
    const a = await w.audio();
    await add(replace(a));
    let finishCopy;
    const copying = new Promise((started) => {
      w.onDownload = (url) => (url.startsWith('store://audio/') ? new Promise((done) => { finishCopy = done; started(); }) : null);
    });
    const start = w.process();
    await copying;
    assert.equal((await remove('audio_replace')).status, 204);
    assert.equal((await start).body.code, 'RUN_CANCELLED');
    assert.equal(a.stored(), true);
    // Nobody else can use it meanwhile
    assert.equal((await w.request('POST', '/tool', { body: replace(a) })).body.code, 'INVALID_PARAMETERS');
    finishCopy();
    await until(() => !a.stored());
    assert.equal(w.left(), 5);
  });

  test('TST-AUDIO-29: once copied, it is deleted at once and the run had its own copy', async () => {
    await open();
    const a = await w.audio();
    await add(replace(a));
    await w.process();
    const { audio } = w.task('a.mp4').parameters;
    assert.equal(audio.mode, 'replace');
    assert.match(audio.uri, new RegExp(`/runs/${(await w.run())._id}/src/audio/${a.id}$`));
    assert.ok(fs.existsSync(`${__dirname}/../${audio.uri}`));
    await remove('audio_replace');
    assert.equal(a.stored(), false);
  });

  test('TST-COM-11: an audio that cannot be copied stops the start and nothing is charged', async () => {
    await open();
    await add(replace(await w.audio()));
    w.onDownload = async (url) => { if (url.includes('audio/')) throw new Error('storage down'); };
    const { status, body } = await w.process();
    assert.deepEqual([status, body.code], [503, 'SOURCE_UNAVAILABLE']);
    assert.deepEqual([w.left(), w.sent.length], [5, 0]);
  });

  test('a file that cannot be deleted now is deleted later', async () => {
    await open();
    const a = await w.audio();
    await add(replace(a));
    w.onDelete = async () => { throw new Error('storage down'); };
    assert.equal((await remove('audio_replace')).status, 204);
    assert.equal(a.stored(), true);
    w.onDelete = null;
    await audioFiles.retryDiscarded();
    assert.equal(a.stored(), false);
    assert.equal((await w.project()).audios.length, 0);
  });

  test('TST-AUDIO-30: a tool whose target is gone leaves with a notice', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4'] });
    const [a, b] = [await w.audio(), await w.audio()];
    await add(tool('merge'));
    await add(replace(a, { target: 'one', imgId: w.id('a.mp4') }));
    await add(replace(b, { target: 'final' }));
    let answer = await w.request('DELETE', `/img/${w.id('a.mp4')}`);
    assert.deepEqual([answer.status, answer.body], [200, { removedTools: [{ procedure: 'audio_replace', reason: 'VIDEO_DELETED', name: 'a.mp4' }] }]);
    assert.deepEqual([a.stored(), b.stored()], [false, true]);
    assert.equal((await w.request('DELETE', `/img/${w.id('c.mp4')}`)).status, 204);

    answer = await remove('merge');
    assert.deepEqual([answer.status, answer.body], [200, { removedTools: [{ procedure: 'audio_replace', reason: 'NO_FINAL_VIDEO' }] }]);
    assert.equal(Number(answer.version), (await w.project()).version);
    assert.deepEqual([b.stored(), await tools()], [false, []]);
    const op = w.notices.filter((n) => n.type === 'project-op').at(-1).op;
    assert.deepEqual([op.type, op.payload.tools.length], ['TOOLS_REORDERED', 0]);

    await add(tool('audio_remove'));
    answer = await w.request('DELETE', `/img/${w.id('b.mp4')}`);
    assert.deepEqual(answer.body, { removedTools: [{ procedure: 'audio_remove', reason: 'NO_VIDEOS' }] });
    assert.deepEqual(await tools(), []);
  });

  test('the project tells the name of the audios in use, and nothing else about them', async () => {
    await open();
    const a = await w.audio('song.mp3');
    await w.audio('unused.mp3');
    await add(replace(a));
    const { body } = await w.request('GET', '');
    assert.deepEqual(body.audios, [{ _id: a.id, name: 'song.mp3', duration: 30 }]);
  });

  test('TST-COM-34: a preset with audio applies to all the videos', async () => {
    await open();
    const preset = [tool('audio_remove', { target: 'each' }), tool('merge', {})];
    const { body } = await w.request('POST', '/reorder', { body: { source: 'preset', tools: preset } });
    assert.deepEqual(body, { omitted: [], applied: true });
    const params = Object.fromEntries((await tools()).map((t) => [t.procedure, t.params]));
    assert.deepEqual(params, { audio_remove: { target: 'each' }, merge: { order: [w.id('a.mp4'), w.id('b.mp4')] } });
  });

  test('TST-AUDIO-26: the audio of another project cannot be used', async () => {
    await open();
    const a = await w.audio();
    await w.audio();
    const first = w;
    await open();
    const { status, body } = await w.request('POST', '/tool', { body: replace(a) });
    assert.deepEqual([status, body.code], [400, 'INVALID_PARAMETERS']);
    assert.deepEqual(await tools(), []);
    first.cleanup();
  });
});
