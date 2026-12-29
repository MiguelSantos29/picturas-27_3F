// Runs with the convert tool: what each worker is asked, the files that come back, refunds,
// expiry and restart. The workers are simulated. Identifiers of docs/F3-testes.md.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { skip, connect, disconnect, createWorld, tool } = require('./helpers/world');

const toVideo = (format, quality = 'high') => tool('convert', { video: { format, quality } });
const toImage = (format) => tool('convert', { image: { format } });
const toBoth = (video, image) => tool('convert', { video: { format: video, quality: 'high' }, image: { format: image } });
const bright = tool('brightness', { brightness: 1.2 });
const webm = { format_name: 'matroska,webm', major_brand: undefined, video_codec: 'vp9', audio_codec: 'opus' };
const mov = { major_brand: 'qt  ' };

describe('convert: runs', { skip }, () => {
  let w;
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  const open = async (options) => { w = await createWorld(options); return w; };
  const started = async () => {
    const answer = await w.process();
    assert.equal(answer.status, 201, JSON.stringify(answer.body));
    return answer.body.runId;
  };
  const merge = (...names) => w.request('POST', '/tool', { body: tool('merge', { order: names.map((name) => w.id(name)) }) });
  const outputOf = (name) => {
    const { uri, ...output } = w.task(name).parameters.output;
    return { ...output, name: path.basename(uri) };
  };
  const state = async () => { const { status, refunded } = await w.lastRun(); return [status, refunded, w.left()]; };
  // The answer of the worker to a MOV: the result, and the MP4 for the player
  const replyMov = async (name, { noPlayer } = {}) => {
    const task = w.task(name);
    const uri = w.outputOf(task);
    const playerURI = uri.replace(/\.mov$/, '.player.mp4');
    if (!noPlayer) fs.writeFileSync(path.resolve(__dirname, '..', playerURI), 'player copy');
    await w.reply(name, { output: { type: 'video', imageURI: uri, playerURI } });
  };
  const outFiles = () => [...w.stored.keys()].filter((key) => key.startsWith('out/'));

  test('TST-CONVERT-01/04/05, E5: an equal, a copied and a compressed video; one message each', async () => {
    await open({ files: ['a.mp4', 'b.mov', 'c.webm'], videos: { 'b.mov': mov, 'c.webm': webm }, tools: [toVideo('mp4')] });
    const { body } = await w.estimate();
    assert.deepEqual([body.operations, body.videos.map((v) => v.mode)], [2, ['unchanged', 'copy', 'reencode']]);
    await started();
    assert.equal(w.left(), 3);
    assert.equal(w.sent.length, 3);
    for (const [name, result] of [['a.mp4', 'a.mp4'], ['b.mov', 'b.mp4'], ['c.webm', 'c.mp4']]) {
      assert.deepEqual(outputOf(name), { format: 'mp4', quality: 'high', convert: true, allowCopy: true, name: result });
      assert.deepEqual(w.task(name).parameters.tools, []);
      await w.reply(name);
    }
    assert.deepEqual(await state(), ['completed', 0, 3]);
    assert.deepEqual(await w.results(), ['a.mp4', 'b.mp4', 'c.mp4']);
  });

  test('TST-CONVERT-03: the lower qualities never copy', async () => {
    await open({ files: ['a.mp4'], tools: [toVideo('mp4', 'medium')] });
    await started();
    assert.deepEqual(outputOf('a.mp4'), { format: 'mp4', quality: 'medium', convert: true, allowCopy: false, name: 'a.mp4' });
    assert.equal(w.left(), 4);
  });

  test('TST-CONVERT-12, TST-MERGE-30: the final video and the others, with what the merge reads in MP4', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4', 'i.png'], tools: [tool('trim', { start: 0, end: 5 }), toBoth('webm', 'jpeg')], name: 'Festa', left: 9 });
    const project = await w.project();
    const trim = project.tools.find((t) => t.procedure === 'trim');
    await w.request('PUT', `/tool/${trim._id}`, { body: { params: { start: 0, end: 5, imgId: w.id('a.mp4') } } });
    assert.equal((await merge('a.mp4', 'b.mp4')).status, 204);
    const { body } = await w.estimate();
    // trim, merge, the conversion of the final one and the one of the separate video
    assert.equal(body.operations, 4);
    await started();
    assert.deepEqual(outputOf('a.mp4'), { format: 'mp4', intermediate: true, allowCopy: true, name: 'a.mp4' });
    assert.deepEqual(outputOf('c.mp4'), { format: 'webm', quality: 'high', convert: true, allowCopy: true, name: 'c.webm' });
    await w.reply('c.mp4');
    await w.reply('i.png');
    await w.reply('a.mp4');
    assert.deepEqual(outputOf('final'), { format: 'webm', quality: 'high', convert: true, allowCopy: false, name: 'Festa-final.webm' });
    await w.reply('final');
    assert.deepEqual(await state(), ['completed', 0, 5]);
    assert.deepEqual((await w.shown()).map((r) => r.file_name), ['Festa-final.webm', 'c.webm', 'i.jpg']);
  });

  test('TST-COM-05: only the images are converted next to a merge; the video follows the base', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4', 'i.png'], tools: [toImage('webp')] });
    await merge('a.mp4', 'b.mp4');
    await started();
    assert.deepEqual(outputOf('c.mp4'), { format: 'mp4', quality: 'medium', allowCopy: true, name: 'c.mp4' });
    assert.deepEqual(outputOf('final'), { format: 'mp4', quality: 'medium', allowCopy: false, name: 'Test-final.mp4' });
    assert.equal(w.left(), 4);
  });

  test('TST-CONVERT-13/19: images are converted at the end of their chain', async () => {
    await open({ files: ['i.jpg', 'j.png', 'a.mp4'], tools: [bright, toImage('webp')] });
    await started();
    assert.equal(w.left(), 4, 'only the brightness of the video counts');
    assert.equal(w.task('i.jpg').queue, 'brightness_queue');
    const middle = w.outputOf(w.task('i.jpg'));
    await w.reply('i.jpg');
    const { queue, procedure, parameters } = w.task(path.basename(middle));
    assert.deepEqual([queue, procedure, parameters.format, parameters.inputImageURI], ['convert_queue', 'convert', 'webp', middle]);
    assert.equal(path.basename(parameters.outputImageURI), 'i.webp');
    await w.reply('i.jpg');
    await w.reply('j.png');
    await w.reply('j.png');
    await w.reply('a.mp4');
    assert.deepEqual(await state(), ['completed', 0, 4]);
    assert.deepEqual(await w.results(), ['a.mp4', 'i.webp', 'j.webp']);
  });

  test('the text of an AI tool stays, and the image is converted', async () => {
    await open({ files: ['i.png'], tools: [tool('text_ai'), toImage('jpeg')] });
    await started();
    const task = w.task('i.png');
    const text = w.outputOf(task).replace(/\.png$/, '.txt');
    fs.writeFileSync(path.resolve(__dirname, '..', text), 'text');
    await w.reply('i.png', { output: { type: 'text', imageURI: text } });
    assert.deepEqual([w.task('i.png').queue, w.task('i.png').parameters.inputImageURI], ['convert_queue', task.parameters.inputImageURI]);
    await w.reply('i.png');
    assert.deepEqual(await w.results(), ['i.jpg', 'i.txt']);
  });

  test('TST-COM-42 (I3): a damaged image fails alone and has no code of the tool', async () => {
    await open({ files: ['i.png', 'j.png'], tools: [toImage('webp')] });
    await started();
    await w.fail('i.png', 2301, 'image file is truncated');
    await w.reply('j.png');
    assert.deepEqual(await state(), ['completed_with_failures', 0, 5]);
    assert.deepEqual((await w.lastRun()).failed.map((f) => [f.name, f.code]), [['i.png', 'PROCESSING_FAILED']]);
    assert.deepEqual(await w.results(), ['j.webp']);
  });

  test('TST-COM-19: two results with the same name are numbered', async () => {
    await open({ files: ['clip.mov', 'clip.webm', 'p.png', 'p.jpg'], videos: { 'clip.mov': mov, 'clip.webm': webm }, tools: [toBoth('mp4', 'png')] });
    await started();
    for (const name of ['clip.mov', 'clip.webm', 'p.png', 'p.jpg']) await w.reply(name);
    assert.deepEqual(await w.results(), ['clip-2.mp4', 'clip.mp4', 'p-2.png', 'p.png']);
  });

  test('TST-CONVERT-16: a failed conversion gives its operation back; the merge gives them all', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [toVideo('webm')] });
    await started();
    await w.fail('a.mp4', 'OUTPUT_CHECK_FAILED');
    await w.reply('b.mp4');
    assert.deepEqual(await state(), ['completed_with_failures', 1, 4]);
    assert.deepEqual(await w.results(), ['b.webm']);

    w.cleanup();
    await open({ files: ['a.mp4', 'b.mp4'], tools: [toVideo('webm')] });
    await merge('a.mp4', 'b.mp4');
    await started();
    assert.equal(w.left(), 3);
    await w.fail('final', 'PROCESSING_FAILED');
    assert.deepEqual(await state(), ['failed', 2, 5]);
  });

  test('TST-MERGE-20, E19: song in the final video and WebM; the merge fails and all comes back', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [bright, toVideo('webm')], name: 'a/b' });
    await merge('a.mp4', 'b.mp4');
    const song = await w.audio();
    assert.equal((await w.request('POST', '/tool', { body: tool('audio_replace', { target: 'final', audioId: song.id }) })).status, 204);
    assert.deepEqual((await w.project()).tools.map((t) => t.procedure), ['brightness', 'merge', 'audio_replace', 'convert'], 'TST-COM-03');
    await started();
    assert.equal(w.left(), 0);
    await w.reply('a.mp4');
    await w.reply('b.mp4');
    assert.equal(outputOf('final').name, 'a_b-final.webm', 'TST-MERGE-30');
    assert.equal(w.task('final').parameters.audio.mode, 'replace');
    await w.fail('final', 'PROCESSING_FAILED');
    assert.deepEqual(await state(), ['failed', 5, 5]);
    assert.deepEqual(await w.results(), []);
  });

  test('TST-COM-14: whichever video fails, the other two are published in the place of the previous ones', async () => {
    const files = ['a.mp4', 'b.mp4', 'c.mp4'];
    await open({ files, tools: [toVideo('webm')], left: 9 });
    for (const [i, bad] of files.entries()) {
      await started();
      for (const name of files) await (name === bad ? w.fail(name, 'INVALID_TRIM') : w.reply(name));
      assert.deepEqual(await state(), ['completed_with_failures', 1, 9 - 2 * (i + 1)]);
      assert.deepEqual(await w.results(), files.filter((name) => name !== bad).map((name) => name.replace('mp4', 'webm')));
    }
  });

  test('TST-CONVERT-13: a format for the videos leaves the image as it was; brightness changes both', async () => {
    await open({ files: ['a.mp4', 'i.png'], tools: [toVideo('mov')] });
    await started();
    assert.equal(w.sent.length, 1);
    await replyMov('a.mp4');
    assert.deepEqual(await state(), ['completed', 0, 4]);
    assert.deepEqual(await w.results(), ['a.mov', 'i.png']);
    assert.equal((await w.request('POST', '/tool', { body: bright })).status, 204);
    await started();
    await replyMov('a.mp4');
    await w.reply('i.png');
    assert.deepEqual(await state(), ['completed', 0, 2]);
    assert.deepEqual(await w.results(), ['a.mov', 'i.png']);
  });

  test('TST-COM-08/12/36: cancelling and expiring', async () => {
    for (const [end, last] of [[() => w.cancel(), 'cancelled'], [() => w.age(361), 'failed']]) {
      await open({ files: ['a.mp4', 'i.png'], tools: [toBoth('webm', 'jpeg')] });
      await started();
      assert.equal(w.left(), 4);
      await end();
      assert.deepEqual(await state(), [last, 1, 5]);
      const folder = w.folder(await w.run());
      assert.ok(fs.existsSync(path.join(folder, 'cancel')));
      await w.reply('i.png', { status: 'cancelled', output: undefined });
      await w.reply('a.mp4', { status: 'cancelled', output: undefined });
      assert.equal(fs.existsSync(folder), false);
      assert.deepEqual(await w.results(), []);
      w.cleanup();
    }
  });

  test('TST-COM-10: users is down for the refund and projects restarts', async () => {
    await open({ files: ['a.mp4'], tools: [toVideo('webm')] });
    await started();
    w.usersDown = true;
    await w.fail('a.mp4', 'PROCESSING_FAILED');
    assert.equal(w.left(), 4);
    w.usersDown = false;
    for (let i = 0; i < 3; i++) await w.manager.maintain(); // what a new process does first
    await w.idle();
    assert.deepEqual(await state(), ['failed', 1, 5]);
  });

  test('TST-COM-47: after a restart, the last video still leads to a converted final one', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [bright, toVideo('mov')] });
    await merge('a.mp4', 'b.mp4');
    await started();
    await w.reply('a.mp4');
    let down = true;
    w.onSend = () => { if (down) throw new Error('closed'); };
    await w.reply('b.mp4').catch(() => {});
    down = false;
    await w.age(5);
    assert.equal(outputOf('final').name, 'Test-final.mov');
    await replyMov('final');
    assert.deepEqual(await w.results(), ['Test-final.mov']);
  });

  // ------------------------------------------------- the MP4 that the player shows (block 4)

  const openMov = async (files = ['a.mp4']) => {
    await open({ files, tools: [toVideo('mov')] });
    await started();
    for (const name of files) await replyMov(name);
    assert.deepEqual(await state(), ['completed', 0, 5 - files.length]);
  };

  test('TST-CONVERT-10/11: the copy has its own address, also in a shared project', async () => {
    await openMov(['a.mp4', 'b.mp4']);
    assert.equal(outFiles().length, 4);
    const { body } = await w.request('GET', '/process/url');
    assert.equal(body.imgs.length, 2, 'the copy is not one more result');
    for (const { name, url, player_url: player } of body.imgs) {
      assert.match(name, /^[ab]\.mov$/);
      assert.match(String(w.stored.get(url.slice('public://'.length))), /\r\nresult\r\n/);
      assert.match(String(w.stored.get(player.slice('public://'.length))), /\r\nplayer copy\r\n/);
    }
    await w.projects.updateRaw(w.ownerId, w.projectId, { $set: { sharedLinks: [{ id: 'read1', permission: 'read' }] } });
    const shared = await w.shared('read1');
    assert.deepEqual(shared.imgs.map((r) => [r.name, 'player_url' in r]), [['a.mov', true], ['b.mov', true]]);
  });

  test('the other formats have no copy', async () => {
    await open({ files: ['a.mp4', 'i.png'], tools: [toBoth('webm', 'png')] });
    await started();
    await w.reply('a.mp4');
    await w.reply('i.png');
    const { body } = await w.request('GET', '/process/url');
    assert.deepEqual(body.imgs.map((r) => 'player_url' in r), [false, false]);
  });

  const waysToDelete = {
    'the media is deleted': () => w.request('DELETE', `/img/${w.id('a.mp4')}`),
    'the tool is deleted': async () => w.request('DELETE', `/tool/${(await w.project()).tools[0]._id}`),
    'the account is deleted': () => w.deleteAccount(),
  };
  for (const [when, act] of Object.entries(waysToDelete)) {
    test(`TST-CONVERT-10: the copy goes with its result when ${when}`, async () => {
      await openMov();
      assert.equal(outFiles().length, 2);
      const answer = await act();
      assert.ok(answer.status < 300, `${answer.status}`);
      assert.deepEqual(outFiles(), []);
    });
  }

  test('TST-CONVERT-10: the base leaves the results of a deleted project, but the copy goes', async () => {
    await openMov();
    const [{ img_key: key }] = await w.shown();
    assert.equal((await w.request('DELETE', '')).status, 204);
    assert.deepEqual(outFiles(), [`out/${key}`]);
  });

  test('a MOV without its copy is not a result', async () => {
    await open({ files: ['a.mp4'], tools: [toVideo('mov')] });
    await started();
    await replyMov('a.mp4', { noPlayer: true });
    assert.deepEqual(await state(), ['failed', 1, 5]);
    assert.equal((await w.lastRun()).failed[0].code, 'OUTPUT_CHECK_FAILED');
  });

  test('a copy that cannot be stored leaves no result behind', async () => {
    await open({ files: ['a.mp4'], tools: [toVideo('mov')] });
    await started();
    let uploads = 0;
    w.onUpload = (stage) => { if (stage === 'out' && ++uploads % 2 === 0) throw new Error('no space'); };
    await replyMov('a.mp4');
    assert.deepEqual(await state(), ['failed', 1, 5]);
    assert.deepEqual(outFiles(), []);
  });

  test('TST-COM-20: the preview does not convert', async () => {
    await open({ files: ['a.mp4', 'i.png'], tools: [bright, toBoth('webm', 'jpeg')] });
    assert.ok((await w.request('POST', `/preview/${w.id('a.mp4')}`)).status < 300);
    assert.match(w.outputOf(w.sent.at(-1)), /\.mp4$/);
    assert.ok((await w.request('POST', `/preview/${w.id('i.png')}`)).status < 300);
    assert.equal(w.sent.at(-1).queue, 'brightness_queue');
    assert.equal(w.sent.some((m) => m.queue === 'convert_queue'), false);
  });
});
