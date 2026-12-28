// Runs with the merge tool: two phases (DA-03), failures, refunds, expiry and restart.
// The workers are simulated. Identifiers of docs/F3-testes.md; E* are the examples of
// docs/F3-contratos.md, section 4.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { skip, connect, disconnect, createWorld, tool } = require('./helpers/world');

const MIB = 1024 * 1024;
const brightness = tool('brightness', { brightness: 1.2 });

describe('merge: runs', { skip }, () => {
  let w;
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  // `list` has the names of the videos to merge
  async function open({ list, tools = [], ...options }) {
    w = await createWorld({ tools, ...options });
    const { status, body } = await w.request('POST', '/tool', { body: tool('merge', { order: list.map((name) => w.id(name)) }) });
    assert.equal(status, 204, JSON.stringify(body));
    return w;
  }
  const started = async () => {
    const answer = await w.process();
    assert.equal(answer.status, 201, JSON.stringify(answer.body));
    return answer.body.runId;
  };
  const status = async () => (await w.lastRun()).status;
  const merges = () => w.sent.filter(({ parameters }) => parameters.mode === 'merge');
  const names = async () => (await w.shown()).map((r) => r.file_name);
  const refunded = async (state, back, left) => {
    const last = await w.lastRun();
    assert.deepEqual([last.status, last.refunded, w.left()], [state, back, left]);
    return last.failed;
  };

  test('TST-MERGE-13/17: effects first, then one merge in the order of the list', async () => {
    await open({ files: ['a.mp4', 'b.mov', 'c.mp4'], list: ['b.mov', 'a.mp4'], tools: [brightness], name: 'Férias' });
    const runId = await started();
    assert.equal(w.left(), 1);
    const { parameters: effects } = w.task('b.mov');
    assert.deepEqual({ ...effects.output, uri: null }, { format: 'mp4', intermediate: true, allowCopy: true, uri: null });
    assert.deepEqual({ ...w.task('c.mp4').parameters.output, uri: null }, { format: 'mp4', quality: 'medium', allowCopy: true, uri: null });
    assert.deepEqual(effects.tools.map((t) => t.procedure), ['brightness']);

    await w.reply('a.mp4');
    assert.equal(merges().length, 0, 'the merge waits for the whole list');
    await w.reply('b.mov');
    assert.equal(merges().length, 1, 'but not for the separate video');
    assert.deepEqual([(await w.lastRun()).status, (await w.lastRun()).stage], ['merging', 'merge']);

    const { messageId, queue, parameters } = w.task('final');
    const folder = `./images/users/${w.ownerId}/projects/${w.projectId}/runs/${runId}/out`;
    assert.equal(queue, 'video_queue');
    assert.deepEqual(parameters, {
      mode: 'merge', runId, jobId: messageId,
      inputs: [{ imgId: w.id('b.mov'), uri: `${folder}/${w.id('b.mov')}/0/b.mp4` }, { imgId: w.id('a.mp4'), uri: `${folder}/${w.id('a.mp4')}/0/a.mp4` }],
      output: { format: 'mp4', quality: 'medium', allowCopy: false, uri: `${folder}/final/Férias-final.mp4` },
      progress: { user: w.ownerId, projectId: w.projectId, imgId: null },
    });

    await w.reply('final');
    assert.equal(await status(), 'merging', 'T9 waits for the other files');
    await w.reply('c.mp4');
    assert.deepEqual(await refunded('completed', 0, 1), []);
    assert.deepEqual(await names(), ['Férias-final.mp4', 'c.mp4']);
    assert.deepEqual((await w.shown()).map((r) => r.img_id && String(r.img_id)), [null, w.id('c.mp4')]);
    assert.equal(fs.existsSync(w.folder(await w.run())), false);
    const urls = await w.request('GET', '/process/url');
    assert.equal(urls.status, 200);
    assert.deepEqual(urls.body.imgs.map((i) => [i.og_img_id, i.name, i.type]), [[null, 'Férias-final.mp4', 'video'], [w.id('c.mp4'), 'c.mp4', 'video']]);
  });

  test('TST-MERGE-18/21: only merging sends one task, and an image is an equal copy', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'i.png'], list: ['a.mp4', 'b.mp4'] });
    w.source = Buffer.from('the original');
    await started();
    assert.equal(w.left(), 4);
    assert.deepEqual(w.sent.map(({ parameters }) => parameters.mode), ['merge']);
    for (const { uri } of w.task('final').parameters.inputs) assert.ok(uri.includes('/src/'), uri);
    await w.reply('final');
    assert.deepEqual(await names(), ['Test-final.mp4', 'i.png']);
    const [, copy] = await w.shown();
    assert.equal(copy.type, 'image');
    const [, content] = String(w.stored.get(`out/${copy.img_key}`)).split(/\r\n\r\n|\r\n--/); // sent as a form
    assert.equal(content, 'the original');
    assert.equal(w.left(), 4);
  });

  test('TST-MERGE-18: with an effect, the image has its own result', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'i.png'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    for (const name of ['i.png', 'a.mp4', 'b.mp4', 'final']) await w.reply(name);
    assert.deepEqual(await names(), ['Test-final.mp4', 'i.png']);
    assert.equal(w.left(), 2);
  });

  test('a separate video without effects still goes through the worker, which may copy it', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4'], list: ['a.mp4', 'b.mp4'] });
    await started();
    assert.deepEqual(w.task('c.mp4').parameters.tools, []);
    assert.equal(w.task('c.mp4').parameters.output.allowCopy, true);
    await w.reply('c.mp4');
    await w.reply('final');
    assert.deepEqual(await refunded('completed', 0, 4), []);
  });

  test('only one video of the list has an effect: the other goes straight to the merge', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'] });
    await w.request('POST', '/tool', { body: tool('trim', { imgId: w.id('a.mp4'), start: 0, end: 5 }) });
    await started();
    assert.equal(w.left(), 3);
    assert.equal(w.sent.length, 1);
    await w.reply('a.mp4');
    assert.deepEqual(w.task('final').parameters.inputs.map(({ uri }) => uri.includes('/src/')), [false, true]);
    assert.equal((await w.lastRun()).percent, 50);
    await w.reply('final');
    assert.equal(await status(), 'completed');
  });

  test('TST-MERGE-19: a video of the list fails: no final video, and its name is given', async () => {
    const files = ['1.mp4', '2.mp4', '3.mp4', '4.mp4'];
    await open({ files, list: files, tools: [brightness] });
    await started();
    for (const name of ['1.mp4', '2.mp4']) await w.reply(name);
    await w.fail('3.mp4', 2001);
    await w.reply('4.mp4');
    assert.equal(merges().length, 0);
    assert.deepEqual(await refunded('failed', 5, 5), [{ imgId: w.id('3.mp4'), name: '3.mp4', code: 'PROCESSING_FAILED' }]);
    assert.deepEqual(await names(), []);
    assert.equal(fs.existsSync(w.folder(await w.run())), false);
  });

  test('TST-MERGE-19: the merge itself says which video is to blame', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'] });
    await started();
    await w.reply('final', { status: 'error', error: { code: 2004, message: 'cause', imgId: w.id('b.mp4') } });
    assert.deepEqual(await refunded('failed', 1, 5), [{ imgId: w.id('b.mp4'), name: 'b.mp4', code: 'INVALID_VIDEO' }]);
  });

  test('TST-MERGE-20, TST-COM-37: the merge fails: all it needed is given back, the rest stays', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    for (const name of ['a.mp4', 'b.mp4']) await w.reply(name);
    await w.fail('final', 2009);
    assert.deepEqual(await refunded('failed', 3, 5), [{ imgId: null, name: null, code: 'INSUFFICIENT_STORAGE' }]);

    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4', 'i.png'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    for (const name of ['a.mp4', 'b.mp4']) await w.reply(name);
    await w.reply('final', { noFile: true });
    assert.equal(await status(), 'merging');
    for (const name of ['c.mp4', 'i.png']) await w.reply(name);
    assert.deepEqual(await refunded('completed_with_failures', 3, 4), [{ imgId: null, name: null, code: 'OUTPUT_CHECK_FAILED' }]);
    assert.deepEqual(await names(), ['c.mp4', 'i.png']);
  });

  test('E9: a video of the list fails and the separate one stays, and is paid', async () => {
    await open({ files: ['1.mp4', '2.mp4', '3.mp4'], list: ['1.mp4', '2.mp4'], tools: [brightness] });
    await started();
    await w.reply('1.mp4');
    await w.fail('2.mp4', 2004);
    assert.equal(await status(), 'processing');
    await w.reply('3.mp4');
    assert.deepEqual(await refunded('completed_with_failures', 3, 4), [{ imgId: w.id('2.mp4'), name: '2.mp4', code: 'INVALID_VIDEO' }]);
    assert.deepEqual(await names(), ['3.mp4']);
  });

  test('TST-COM-08/40, E12, E13: cancelling during the merge', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    for (const name of ['a.mp4', 'b.mp4']) await w.reply(name);
    assert.equal((await w.cancel()).status, 204);
    assert.deepEqual(await refunded('cancelled', 3, 5), []);
    assert.ok(fs.existsSync(`${w.folder(await w.run())}/cancel`));
    await w.reply('final', { status: 'cancelled' });
    assert.equal(fs.existsSync(w.folder(await w.run())), false, 'the last answer takes the folder');

    // Changing the tools cancels too
    await started();
    for (const name of ['a.mp4', 'b.mp4']) await w.reply(name);
    await w.request('POST', '/tool', { body: tool('contrast', { contrastFactor: 1.1 }) });
    await refunded('cancelled', 3, 5);
    await w.reply('final'); // too late
    assert.deepEqual(await names(), []);

    await started();
    for (const name of ['a.mp4', 'b.mp4', 'final']) await w.reply(name);
    assert.equal((await w.cancel()).body.code, 'RUN_FINISHED');
    await refunded('completed', 0, 0);
  });

  test('E15, E21, TST-COM-36/37: the run expires during the merge', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    for (const name of ['a.mp4', 'b.mp4']) await w.reply(name);
    await w.age(359);
    assert.equal(await status(), 'merging');
    await w.age(361);
    assert.deepEqual(await refunded('failed', 3, 5), [{ imgId: null, name: null, code: 'PROCESSING_TIMEOUT' }]);
    await w.reply('final');
    assert.equal(await status(), 'failed', 'a late answer is ignored');

    await open({ files: ['1.mp4', '2.mp4', '3.mp4'], list: ['1.mp4', '2.mp4'], tools: [brightness] });
    await started();
    for (const name of ['1.mp4', '2.mp4', '3.mp4']) await w.reply(name);
    await w.age(361);
    await refunded('completed_with_failures', 3, 4);
    assert.deepEqual(await names(), ['3.mp4']);
  });

  test('TST-COM-40: applying a preset cancels the run', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    const answer = await w.request('POST', '/reorder', { body: { source: 'preset', tools: [brightness, tool('merge', {})] } });
    assert.deepEqual([answer.status, answer.body], [200, { omitted: [], applied: true }]);
    await refunded('cancelled', 3, 5);
  });

  test('TST-COM-14: the merge ends before an image', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'i.png'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    for (const name of ['a.mp4', 'b.mp4', 'final']) await w.reply(name);
    assert.equal(await status(), 'merging');
    await w.reply('i.png');
    await refunded('completed', 0, 2);
    assert.deepEqual(await names(), ['Test-final.mp4', 'i.png']);
  });

  test('the run expires with a video of the list missing', async () => {
    await open({ files: ['1.mp4', '2.mp4', '3.mp4'], list: ['1.mp4', '2.mp4'], tools: [brightness] });
    await started();
    for (const name of ['1.mp4', '3.mp4']) await w.reply(name);
    await w.age(361);
    assert.deepEqual(await refunded('completed_with_failures', 3, 4), [{ imgId: w.id('2.mp4'), name: '2.mp4', code: 'PROCESSING_TIMEOUT' }]);
    assert.equal(merges().length, 0);
  });

  test('TST-COM-47: the service restarts around the merge', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    await w.reply('a.mp4');
    // Died with the last answer recorded, before the merge
    await w.runs.set((await w.run())._id, { 'files.1.state': 'ready', 'files.1.waiting': false,
      'files.1.outputs': [{ type: 'video', imageURI: w.outputOf(w.task('b.mp4')) }] });
    await w.manager.recover();
    assert.equal(await status(), 'merging');
    assert.equal(merges().length, 1);

    // Died with the merge registered but not sent
    await w.runs.set((await w.run())._id, { 'final.sent': false });
    await w.manager.recover();
    assert.equal(merges().length, 2);
    assert.equal(merges()[0].messageId, merges()[1].messageId);

    // Died while the worker was merging: it goes on, and nothing is sent twice
    await w.manager.recover();
    await w.manager.maintain();
    assert.equal(merges().length, 2);
    await w.reply('final');
    assert.deepEqual(await refunded('completed', 0, 2), []);
    await w.reply('final');
    assert.deepEqual(await names(), ['Test-final.mp4']);
  });

  test('the queue refuses the merge once: it is sent again', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    await w.reply('a.mp4');
    let refused = 0;
    w.onSend = async () => { if (refused++ === 0) throw new Error('channel closed'); };
    await w.reply('b.mp4').catch(() => {});
    assert.equal(merges().length, 0);
    await w.manager.maintain();
    assert.equal(merges().length, 1);
    await w.reply('final');
    assert.equal(await status(), 'completed');
  });

  test('TST-COM-17: each task and the merge are one part of the progress', async () => {
    await open({ files: ['1.mp4', '2.mp4', '3.mp4'], list: ['1.mp4', '2.mp4', '3.mp4'], tools: [brightness] });
    const runId = await started();
    const percent = async () => (await w.lastRun()).percent;
    const activity = (name, value, stage) =>
      w.deliver({ type: 'activity', runId, jobId: w.task(name).messageId, attempt: 1, stage, percent: value });
    await activity('1.mp4', 40, 'effects');
    assert.equal(await percent(), 10);
    for (const name of ['1.mp4', '2.mp4', '3.mp4']) await w.reply(name);
    assert.equal(await percent(), 75);
    await activity('final', 60, 'merge');
    assert.deepEqual([await percent(), (await w.lastRun()).stage], [90, 'merge']);
    await activity('final', 0, 'merge'); // a second attempt starts again
    assert.equal(await percent(), 90);
    await w.reply('final');
    assert.equal(await percent(), 100);
  });

  test('TST-MERGE-26: the space is checked before the charge', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'] });
    w.free = 206 * MIB;
    const { status: code, body } = await w.process();
    assert.deepEqual([code, body], [507, { code: 'INSUFFICIENT_STORAGE' }]);
    assert.deepEqual([w.left(), w.sent.length], [5, 0]);
    assert.equal((await w.run()).charged, null, 'nothing was charged');
    const exact = 2 * 4059755 + (1.5 * 2 * 10 * 1280 * 720 * 30) / 8 + 100 * MIB;
    w.free = exact - 1;
    assert.equal((await w.process()).status, 507);
    w.free = exact;
    assert.equal((await w.process()).status, 201);
    await w.reply('final');
    w.free = 207 * MIB;
    assert.equal((await w.process()).status, 201);
  });

  test('TST-MERGE-30, TST-COM-19: the final video keeps its name; the others are numbered', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'Férias-final.mp4'], list: ['a.mp4', 'b.mp4'], name: 'Férias' });
    await started();
    await w.reply('Férias-final.mp4');
    await w.reply('final');
    assert.deepEqual(await names(), ['Férias-final.mp4', 'Férias-final-2.mp4']);
  });

  test('TST-COM-44: applying the same merge again processes it again', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'] });
    for (const left of [4, 3]) {
      await started();
      await w.reply('final');
      await refunded('completed', 0, left);
    }
    assert.equal(merges().length, 2);
  });

  test('TST-COM-30: without phase 3 tools nothing changes', async () => {
    w = await createWorld({ files: ['a.mp4', 'i.png'], tools: [tool('trim', { start: 0, end: 5 })] });
    await started();
    assert.deepEqual({ ...w.task('a.mp4').parameters.output, uri: null }, { format: 'mp4', quality: 'medium', allowCopy: false, uri: null });
    await w.reply('a.mp4');
    assert.deepEqual(await names(), ['a.mp4']);
    assert.equal((await w.run()).final, null);
  });

  test('TST-COM-20: the preview of a video ignores the merge', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], list: ['a.mp4', 'b.mp4'], tools: [brightness] });
    const { status: code } = await w.request('POST', `/preview/${w.id('a.mp4')}`, { version: null, body: {} });
    assert.equal(code, 201);
    const { parameters } = w.sent.at(-1);
    assert.deepEqual([parameters.preview, parameters.mode, parameters.tools.map((t) => t.procedure)], [true, 'effects', ['brightness']]);
    assert.equal(parameters.output.allowCopy, false);
  });
});
