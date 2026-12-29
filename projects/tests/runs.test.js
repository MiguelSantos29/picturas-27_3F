// Runs through the real routes and a real MongoDB (REQ-F3-COM). Identifiers of
// docs/F3-testes.md. The start is limited to about one second here.
process.env.RUN_START_TIMEOUT_MIN = String(1 / 60);
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { skip, connect, disconnect, createWorld, tool } = require('./helpers/world');

const brightness = tool('brightness', { brightness: 1.2 });
const contrast = tool('contrast', { contrastFactor: 1.2 });
const border = tool('border', { bordersWidth: 5 });
const ai = tool('bg_remove_ai');

describe('runs', { skip }, () => {
  let w;
  const open = async (options) => { w = await createWorld(options); return w; };
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  const started = async () => {
    const answer = await w.process();
    assert.equal(answer.status, 201, JSON.stringify(answer.body));
    return answer.body.runId;
  };

  test('TST-COM-05/13: a run charges once and publishes its results', async () => {
    await open({ files: ['a.mp4', 'b.mov'], tools: [brightness] });
    const { version } = await w.project();
    const runId = await started();
    assert.equal(w.left(), 3);
    assert.equal((await w.project()).version, version, 'starting does not change the version');
    assert.equal((await w.lastRun()).status, 'processing');
    await w.reply('a.mp4');
    assert.deepEqual(await w.results(), []);
    assert.equal((await w.lastRun()).percent, 50);
    await w.reply('b.mov');
    assert.deepEqual(await w.results(), ['a.mp4', 'b.mp4']);
    assert.equal(w.left(), 3);
    assert.deepEqual(await w.lastRun(), {
      runId, status: 'completed', stage: null, percent: 100, refunded: 0, failed: [], startedByMe: true,
    });
    assert.deepEqual(w.finished(), [{
      type: 'process-finished', user: w.ownerId, projectId: w.projectId, runId, status: 'completed', refunded: 0, failed: [],
    }]);
    assert.equal(fs.existsSync(w.folder(await w.run())), false);
  });

  test('TST-COM-07: more operations than available are refused, with the numbers', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness], left: 1 });
    const { status, body } = await w.process();
    assert.equal(status, 403);
    assert.deepEqual(body, { code: 'QUOTA_EXCEEDED', details: { needed: 2, available: 1 } });
    assert.equal(w.left(), 1);
    assert.equal(w.sent.length, 0);
  });

  test('L10: with 5 operations, 4 and 5 are accepted and 6 are not', async () => {
    for (const [files, expected] of [[4, 201], [5, 201], [6, 403]]) {
      await open({ files: Array.from({ length: files }, (_, i) => `${i}.mp4`), tools: [brightness] });
      assert.equal((await w.process()).status, expected, `${files} operations`);
      w.cleanup();
    }
  });

  test('TST-COM-23: a premium account has no limit', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4'], tools: [brightness], users: { rui: 'premium' }, left: 0 });
    await started();
    await w.cancel();
    assert.equal((await w.lastRun()).refunded, 0);
  });

  test('TST-COM-08: cancelling gives everything back and tells the worker to stop', async () => {
    await open({ files: ['a.mp4'], tools: [brightness, contrast, border] });
    await started();
    assert.equal(w.left(), 2);
    const { version } = await w.project();
    assert.equal((await w.cancel()).status, 204);
    assert.equal(w.left(), 5);
    assert.equal((await w.project()).version, version);
    const folder = w.folder(await w.run());
    assert.equal(fs.existsSync(`${folder}/cancel`), true);
    await w.reply('a.mp4', { status: 'cancelled', output: undefined });
    assert.equal(fs.existsSync(folder), false, 'the folder goes away with the last answer');
    const [notice] = w.finished();
    assert.deepEqual([notice.status, notice.refunded, notice.failed], ['cancelled', 3, []]);
  });

  test('TST-COM-08: cancelling during the start', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    let cancelled;
    w.onDownload = async () => { w.onDownload = null; cancelled = w.cancel(); await cancelled; };
    const { status, body } = await w.process();
    assert.equal((await cancelled).status, 204);
    assert.equal(status, 409);
    assert.deepEqual(body, { code: 'RUN_CANCELLED' });
    assert.equal(w.left(), 5);
    assert.equal(w.sent.length, 0);
    assert.equal((await w.lastRun()).status, 'cancelled');
    assert.deepEqual(w.finished(), [], 'the request already has the answer');
  });

  test('TST-COM-08: cancelling with the charge on its way', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    w.onCharge = async () => { w.onCharge = null; await w.cancel(); };
    assert.deepEqual((await w.process()).body, { code: 'RUN_CANCELLED' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(w.left(), 5);
  });

  test('TST-COM-08: AI tools are paid again after a cancellation', async () => {
    await open({ files: ['1.png', '2.png'], tools: [ai] });
    await started();
    assert.equal(w.left(), 3);
    await w.cancel();
    assert.equal(w.left(), 5);
    await started();
    assert.equal(w.left(), 3);
  });

  test('TST-COM-09: whoever started the run gets the operations back', async () => {
    await open({ files: ['a.mp4'], tools: [brightness], users: { ana: 'free', bruno: 'free' } });
    await started();
    assert.equal((await w.cancel({ as: 'bruno' })).status, 204);
    assert.equal(w.left('ana'), 5);
    assert.equal(w.left('bruno'), 5);
    assert.equal(w.finished()[0].user, w.people.ana);
    assert.equal((await w.lastRun({ as: 'bruno' })).startedByMe, false);
  });

  test('TST-COM-10: a refund without answer is repeated and made only once', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    w.usersDown = true;
    await w.reply('a.mp4');
    await w.fail('b.mp4', 2003);
    assert.equal(w.left(), 3);
    assert.equal((await w.run()).refundPending, true);
    await w.manager.recover();
    w.usersDown = false;
    await w.manager.maintain();
    await w.manager.maintain();
    assert.equal(w.left(), 4);
    assert.equal((await w.run()).refundPending, false);
    assert.equal(w.refundRequests, 3);
  });

  describe('TST-COM-11: a start that fails leaves nothing charged', () => {
    const cases = [
      ['source that cannot be read', 'SOURCE_UNAVAILABLE', 503, () => { w.onDownload = async () => { throw new Error('storage down'); }; }],
      ['storage that does not answer', 'PROCESSING_TIMEOUT', 503, () => { w.onDownload = () => new Promise(() => {}); }],
      ['full disk', 'INSUFFICIENT_STORAGE', 507, () => { w.onDownload = async () => { throw Object.assign(new Error('write'), { code: 'ENOSPC' }); }; }],
      ['queue down', 'PROCESSING_INTERRUPTED', 503, () => { w.onSend = async () => { throw new Error('no broker'); }; }],
      ['users charged but did not answer', 'PROCESSING_INTERRUPTED', 503, () => { w.afterCharge = async () => { throw new Error('socket hang up'); }; }],
    ];
    for (const [name, code, status, prepare] of cases) {
      test(name, async () => {
        await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
        prepare();
        const answer = await w.process();
        assert.deepEqual([answer.status, answer.body.code], [status, code]);
        assert.equal(w.left(), 5);
        const last = await w.lastRun();
        assert.equal(last.status, 'failed');
        assert.deepEqual(last.failed, [{ imgId: null, name: null, code }]);
        assert.deepEqual(w.finished(), []);
        Object.assign(w, { onDownload: null, onSend: null, afterCharge: null });
        await started();
      });
    }

    test('another version of the project: no run is left', async () => {
      await open({ files: ['a.mp4'], tools: [brightness] });
      const { status, body } = await w.process({ version: 7 });
      assert.equal(status, 409);
      assert.deepEqual(body, { message: 'Project version conflict', serverVersion: 0 });
      assert.deepEqual(await w.lastRun(), { runId: null });
      assert.equal(w.left(), 5);
    });
  });

  test('TST-COM-13: a cancelled or failed run keeps the previous results', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4'], tools: [brightness], left: 9 });
    const names = ['a.mp4', 'b.mp4', 'c.mp4'];
    await started();
    for (const name of names) await w.reply(name);
    const before = (await w.project()).committedToken;
    await started();
    await w.reply('a.mp4');
    await w.cancel();
    assert.equal((await w.project()).committedToken, before);
    await started();
    for (const name of names) await w.fail(name, 2001);
    assert.equal((await w.lastRun()).status, 'failed');
    assert.equal((await w.project()).committedToken, before);
    assert.deepEqual(await w.results(), names);
    assert.equal(w.left(), 6);
  });

  test('TST-COM-14/15: one failure, in any position, does not hide the other results', async () => {
    const names = ['a.mp4', 'b.mp4', 'c.mp4'];
    for (const bad of names) {
      await open({ files: names, tools: [brightness] });
      await started();
      for (const name of names) await (name === bad ? w.fail(name, 2003) : w.reply(name));
      assert.deepEqual(await w.results(), names.filter((name) => name !== bad));
      assert.equal(w.left(), 3);
      const failed = [{ imgId: w.id(bad), name: bad, code: 'INVALID_TRIM' }];
      assert.deepEqual(w.finished().map((n) => [n.status, n.refunded, n.failed]), [['completed_with_failures', 1, failed]]);
      assert.deepEqual((await w.lastRun()).failed, failed);
      w.cleanup();
    }
  });

  test('TST-COM-19: results with the same name get different names', async () => {
    await open({ files: ['clip.mov', 'clip.webm'], tools: [brightness] });
    await started();
    await w.reply('clip.mov');
    await w.reply('clip.webm');
    assert.deepEqual(await w.results(), ['clip-2.mp4', 'clip.mp4']);
  });

  test('TST-COM-20: a preview does not touch the run nor the quota', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    assert.equal((await w.request('POST', `/preview/${w.id('b.mp4')}`)).status, 201);
    const preview = w.sent.at(-1);
    assert.equal(preview.parameters.preview, true);
    assert.match(w.outputOf(preview), /\/preview\/[\w-]+\/b\.mp4$/);
    assert.equal(w.left(), 3);
    await w.reply('b.mp4', {}, preview);
    assert.equal(JSON.parse(w.notices.at(-1).img_url).mediaType, 'video');
    assert.equal((await w.lastRun()).status, 'processing');
  });

  test('TST-COM-28/42: a preview that fails sends a code and no internal data', async () => {
    await open({ files: ['a.mp4', '1.png'], tools: [border] });
    for (const [name, number, code] of [['a.mp4', 2003, 'INVALID_TRIM'], ['1.png', 2003, 'PROCESSING_FAILED']]) {
      await w.request('POST', `/preview/${w.id(name)}`);
      await w.fail(name, number, 'ffmpeg failed on /app/images/x.mp4', w.sent.at(-1));
      const { errorCode, status, user, ...rest } = w.notices.at(-1);
      assert.deepEqual([errorCode, status, user], [code, 'error', w.ownerId]);
      assert.doesNotMatch(JSON.stringify(rest), /ffmpeg|app/);
    }
  });

  test('TST-COM-28: every failure of a run is a code of the catalogue', async () => {
    const codes = {
      2000: 'PROCESSING_FAILED', 2001: 'PROCESSING_FAILED', 2002: 'UNSUPPORTED_EFFECT', 2003: 'INVALID_TRIM',
      2004: 'INVALID_VIDEO', 2005: 'INVALID_SPEED', 2006: 'INVALID_EXTRACTION', 2007: 'NO_AUDIO_STREAM',
      2008: 'OUTPUT_CHECK_FAILED', 2009: 'INSUFFICIENT_STORAGE', 2010: 'PROCESSING_INTERRUPTED',
    };
    for (const [number, code] of Object.entries(codes)) {
      await open({ files: ['a.mp4'], tools: [brightness] });
      await started();
      await w.fail('a.mp4', Number(number), '/app/images/a.mp4: ffmpeg exited');
      const [notice] = w.finished();
      assert.deepEqual(notice.failed, [{ imgId: w.id('a.mp4'), name: 'a.mp4', code }]);
      assert.deepEqual([notice.status, notice.refunded], ['failed', 1]);
      assert.doesNotMatch(JSON.stringify(w.notices), /ffmpeg|\/app/);
      w.cleanup();
    }
  });

  test('TST-COM-42: an image that a tool cannot read fails at once', async () => {
    await open({ files: ['1.png'], tools: [border] });
    await started();
    await w.fail('1.png', 1201, 'cannot identify image file');
    const last = await w.lastRun();
    assert.deepEqual([last.status, last.failed[0].code], ['failed', 'PROCESSING_FAILED']);
  });

  test('TST-COM-02: a read-only share cannot run nor cancel', async () => {
    await open({ files: ['a.mp4'], tools: [brightness], users: { ana: 'free', bruno: 'free' } });
    const project = await w.project();
    await w.projects.addShareLinkIfVersion(w.ownerId, w.projectId, { id: 'read-1' + w.projectId, permission: 'read' }, project.version);
    for (const method of ['POST', 'DELETE']) {
      const answer = await w.request(method, `/process?share=read-1${w.projectId}`, { as: 'bruno', headers: { authorization: 'Bearer x' } });
      assert.deepEqual([answer.status, answer.body], [403, { code: 'PERMISSION_DENIED' }]);
    }
  });

  test('TST-COM-21: only one run at a time', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    const answers = await Promise.all([w.process(), w.process()]);
    answers.push(await w.process());
    assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409, 409]);
    for (const { body } of answers.filter((a) => a.status === 409)) assert.deepEqual(body, { code: 'PROJECT_BUSY' });
    assert.equal(w.left(), 4);
  });

  // What a refused request must leave as it was: the open run has to reach its end
  const refusedAndFinished = async (refuse, expected) => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    const runId = await started();
    const answer = { processing: await refuse() };
    await w.reply('a.mp4');
    w.onUpload = async () => { w.onUpload = null; answer.finalizing = await refuse(); };
    await w.reply('b.mp4');
    for (const [state, { status, body }] of Object.entries(answer)) {
      assert.equal(status, 409, state);
      expected(body, state);
    }
    const last = await w.lastRun();
    assert.deepEqual([last.runId, last.status, last.refunded], [runId, 'completed', 0]);
    assert.deepEqual(await w.results(), ['a.mp4', 'b.mp4']);
    assert.equal(w.left(), 3);
    assert.equal(w.finished().length, 1);
  };

  test('TST-COM-21: a request refused as busy does not harm the open run', () =>
    refusedAndFinished(() => w.process(), (body, state) => assert.deepEqual(body, { code: 'PROJECT_BUSY' }, state)));

  test('TST-COM-21: a request with another version does not harm the open run', () =>
    refusedAndFinished(() => w.process({ version: 99 }), (body, state) => assert.ok(body.code === 'PROJECT_BUSY' || 'serverVersion' in body, state)));

  test('TST-COM-21: of two requests at the same time, the accepted one reaches its end', async () => {
    for (let round = 0; round < 5; round++) {
      await open({ files: ['a.mp4'], tools: [brightness] });
      const answers = await Promise.all([w.process(), w.process()]);
      assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409]);
      await w.reply('a.mp4');
      assert.equal((await w.lastRun()).status, 'completed', `round ${round}`);
      assert.deepEqual(await w.results(), ['a.mp4']);
      w.cleanup();
    }
  });

  test('TST-COM-21: a request with an old version does not take the place of a valid one', async (t) => {
    for (let round = 0; round < 10; round++) {
      await open({ files: ['a.mp4'], tools: [brightness] });
      const create = t.mock.method(w.runs, 'create');
      const [old, valid] = await Promise.all([w.process({ version: 99 }), w.process()]);
      assert.deepEqual([old.status, valid.status], [409, 201], `round ${round}`);
      assert.equal(create.mock.callCount(), 1, 'the old one never registers a run');
      await w.reply('a.mp4');
      assert.equal((await w.lastRun()).status, 'completed');
      create.mock.restore();
      w.cleanup();
    }
  });

  test('TST-COM-21: a request refused by its version changes nothing in the project', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    const before = JSON.stringify(await w.project());
    assert.equal((await w.process({ version: 99 })).status, 409);
    assert.equal(JSON.stringify(await w.project()), before);
    assert.equal(await w.run(), null);
  });

  test('TST-COM-22: the log has the run, the file and the cause', async (t) => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    const runId = await started();
    const lines = [];
    t.mock.method(console, 'error', (...args) => lines.push(args.join(' ')));
    await w.fail('a.mp4', 2003, 'end 60 is after 10');
    assert.ok(lines.some((l) => [runId, 'a.mp4', 'INVALID_TRIM', 'end 60 is after 10'].every((part) => l.includes(part))), lines.join('\n'));
  });

  test('TST-COM-36: a run without activity expires, and only then (L13)', async () => {
    for (const [file, limit] of [['1.png', 30], ['a.mp4', 360]]) {
      for (const [minutes, status] of [[limit - 1, 'processing'], [limit, 'failed'], [limit + 1, 'failed']]) {
        await open({ files: [file], tools: [border] });
        await started();
        await w.age(minutes);
        const last = await w.lastRun();
        assert.equal(last.status, status, `${file} after ${minutes} min`);
        if (status === 'failed') {
          assert.equal(last.failed[0].code, 'PROCESSING_TIMEOUT');
          assert.equal(w.left(), 5);
          await started();
        }
        w.cleanup();
      }
    }
  });

  test('TST-COM-36: results that cannot be saved (L24)', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    await started();
    await w.reply('a.mp4');
    const { committedToken } = await w.project();

    w.sent.length = 0;
    await w.request('POST', '/tool', { body: contrast });
    await started();
    let uploads = 0;
    w.onUpload = async () => { uploads++; throw new Error('storage down'); };
    await w.reply('a.mp4');
    assert.equal(uploads, 3);
    const last = await w.lastRun();
    assert.equal(last.status, 'failed');
    assert.deepEqual(last.failed, [{ imgId: null, name: null, code: 'PROCESSING_INTERRUPTED' }]);
    assert.equal((await w.project()).committedToken, committedToken);
    assert.equal(w.left(), 4);

    uploads = 0;
    w.onUpload = async () => { if (++uploads < 3) throw new Error('storage down'); };
    await started();
    await w.reply('a.mp4');
    assert.equal((await w.lastRun()).status, 'completed');
    assert.deepEqual(await w.results(), ['a.mp4']);
  });

  test('TST-COM-37: expiry keeps what is ready; the activity signal renews it', async () => {
    await open({ files: ['a.mp4', 'b.mp4', 'c.mp4'], tools: [brightness] });
    await started();
    await w.reply('a.mp4');
    await w.reply('b.mp4');
    const late = w.task('c.mp4');
    await w.age(359);
    await w.deliver({ type: 'activity', jobId: late.messageId, runId: 'x', attempt: 1, stage: 'effects', percent: 40 });
    await w.manager.maintain();
    assert.deepEqual([(await w.lastRun()).status, (await w.lastRun()).percent, (await w.lastRun()).stage], ['processing', 80, 'effects']);
    await w.age(360);
    assert.deepEqual(await w.results(), ['a.mp4', 'b.mp4']);
    assert.equal(w.left(), 3);
    const before = await w.lastRun();
    assert.equal(before.status, 'completed_with_failures');
    await w.reply('c.mp4', {}, late);
    assert.deepEqual(await w.lastRun(), before);
    assert.deepEqual(await w.results(), ['a.mp4', 'b.mp4']);
    assert.equal(w.finished().length, 1);
  });

  test('TST-COM-38: a finished or finishing run cannot be cancelled', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    await w.reply('a.mp4');
    let during;
    w.onUpload = async () => { w.onUpload = null; during = await w.cancel(); };
    await w.reply('b.mp4');
    const later = await w.cancel();
    for (const { status, body } of [during, later]) {
      assert.equal(status, 409);
      assert.deepEqual(body, { code: 'RUN_FINISHED' });
    }
    assert.equal(w.left(), 3);
    assert.equal((await w.results()).length, 2);
  });

  test('TST-COM-40: changing the tools cancels the run', async () => {
    const changes = {
      add: () => w.request('POST', '/tool', { body: border }),
      remove: async () => w.request('DELETE', `/tool/${(await w.project()).tools[0]._id}`),
      update: async () => w.request('PUT', `/tool/${(await w.project()).tools[0]._id}`, { body: { params: { brightness: 2 } } }),
      reorder: async () => w.request('POST', '/reorder', { body: [contrast, brightness] }),
      clear: () => w.request('POST', '/clear'),
    };
    for (const [name, change] of Object.entries(changes)) {
      await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness, contrast] });
      await started();
      assert.equal(w.left(), 1);
      assert.equal((await change()).status, 204, name);
      assert.equal((await w.lastRun()).status, 'cancelled', name);
      assert.equal(w.left(), 5, name);
      w.cleanup();
    }
  });

  test('TST-COM-40: removing a tool during the start, and while saving', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness, contrast] });
    const remove = async () => w.request('DELETE', `/tool/${(await w.project()).tools[1]._id}`);
    let answer;
    w.onDownload = async () => { w.onDownload = null; answer = remove(); await answer; };
    assert.deepEqual((await w.process()).body, { code: 'RUN_CANCELLED' });
    assert.equal((await answer).status, 204);
    assert.equal(w.left(), 5);

    await w.request('POST', '/tool', { body: contrast });
    await started();
    await w.reply('a.mp4');
    w.onUpload = async () => { w.onUpload = null; answer = await remove(); };
    await w.reply('b.mp4');
    assert.equal(answer.status, 204);
    assert.equal((await w.lastRun()).status, 'completed');
    assert.deepEqual(await w.results(), ['a.mp4', 'b.mp4']);
    assert.equal((await w.project()).committedTools.length, 2);
    assert.equal(w.left(), 1);
  });

  test('a cancelled run and the tool it added leave the earlier results in place', async () => {
    await open({ files: ['1.png'], tools: [border] });
    await started();
    await w.reply('1.png');
    await w.request('POST', '/tool', { body: contrast });
    await started();
    await w.request('DELETE', `/tool/${(await w.project()).tools[1]._id}`);
    assert.deepEqual(await w.results(), ['1.png']);
  });

  test('TST-COM-41: deleting a file cancels, adding one does not', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    const project = await w.project();
    project.imgs.push({ og_uri: './images/src/c.mp4', new_uri: './images/out/c.mp4', og_img_key: 'c', og_sha256: 'c', media_type: 'video' });
    assert.ok(await w.projects.updateIfVersion(w.ownerId, w.projectId, project, project.version));
    assert.equal((await w.lastRun()).status, 'processing');
    assert.equal((await w.request('DELETE', `/img/${w.id('b.mp4')}`)).status, 204);
    assert.equal((await w.lastRun()).status, 'cancelled');
    assert.equal(w.left(), 5);
  });

  test('TST-COM-41: a new image is processed even with the same tools', async () => {
    await open({ files: ['1.png'], tools: [border] });
    await started();
    await w.reply('1.png');
    assert.deepEqual((await w.process()).body, { completed: true }, 'nothing changed');
    const project = await w.project();
    project.imgs.push({ og_uri: './images/src/2.png', new_uri: './images/out/2.png', og_img_key: '2', og_sha256: '2' });
    await w.projects.updateIfVersion(w.ownerId, w.projectId, project, project.version);
    w.ids['2.png'] = String((await w.project()).imgs[1]._id);
    await started();
    await w.reply('1.png');
    await w.reply('2.png');
    assert.deepEqual(await w.results(), ['1.png', '2.png']);
  });

  test('TST-COM-41: deleting the project while it saves leaves no results', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    await started();
    w.onUpload = async () => { w.onUpload = null; assert.equal((await w.request('DELETE', '')).status, 204); };
    await w.reply('a.mp4');
    assert.equal(await w.project(), null);
    assert.deepEqual([...w.stored.keys()], []);
    assert.equal(w.left(), 4);
    assert.equal((await w.run()).open, false);
  });

  test('deleting the projects of an account cancels their runs', async () => {
    await open({ files: ['a.mp4', '1.png'], tools: [border] });
    await started();
    const response = await w.deleteAccount();
    assert.equal(response.status, 204);
    assert.equal(await w.project(), null);
    assert.equal((await w.run()).status, 'cancelled');
  });

  test('TST-COM-43: a failed AI image keeps its charge and repeating is free', async () => {
    await open({ files: ['1.png', '2.png'], tools: [ai] });
    await started();
    await w.reply('1.png');
    await w.fail('2.png', 2004);
    const last = await w.lastRun();
    assert.deepEqual([last.status, last.refunded, last.failed[0].code], ['completed_with_failures', 0, 'PROCESSING_FAILED']);
    assert.equal(w.left(), 3);
    await started();
    assert.equal(w.left(), 3);
    await w.reply('1.png');
    await w.reply('2.png');
    assert.equal((await w.lastRun()).status, 'completed');
  });

  test('images go through their tools in order', async () => {
    await open({ files: ['1.png'], tools: [border, tool('text_ai'), contrast] });
    await started();
    const queues = [];
    for (let i = 0; i < 3; i++) {
      const task = w.sent.at(-1);
      queues.push(task.queue);
      if (task.queue === 'text_ai_queue') {
        const uri = `${w.outputOf(task)}_text_ai_1.txt`;
        fs.writeFileSync(require('path').resolve(__dirname, '..', uri), 'text');
        await w.reply('1.png', { output: { type: 'text', imageURI: uri } }, task);
      } else await w.reply('1.png', {}, task);
    }
    assert.deepEqual(queues, ['border_queue', 'text_ai_queue', 'contrast_queue']);
    assert.equal(w.sent[1].parameters.inputImageURI, w.sent[2].parameters.inputImageURI);
    assert.deepEqual(await w.results(), ['1.png', '1.png_text_ai_1.txt']);
  });

  test('an empty or missing result fails that file', async () => {
    await open({ files: ['a.mp4', '1.png'], tools: [brightness] });
    await started();
    await w.reply('a.mp4', { noFile: true });
    await w.reply('1.png');
    assert.equal((await w.lastRun()).failed[0].code, 'OUTPUT_CHECK_FAILED');
    assert.equal(w.left(), 5);
  });

  // The database fails `times` times in one call and then works again
  const failing = (t, object, method, { times = 1, after = false, when = () => true } = {}) => {
    const original = object[method];
    let left = times;
    t.mock.method(object, method, async (...args) => {
      const fails = left > 0 && await when(...args);
      if (fails) left--;
      if (fails && !after) throw new Error('database down');
      const result = await original(...args);
      if (fails) throw new Error('database down');
      return result;
    });
  };
  const retaken = async (runId) => {
    assert.deepEqual([(await w.lastRun()).runId, (await w.lastRun()).status], [runId, 'finalizing']);
    await w.manager.maintain();
    await w.idle();
    assert.equal((await w.lastRun()).status, 'completed');
    assert.deepEqual(await w.results(), ['a.mp4']);
    assert.equal([...w.stored.keys()].length, 1);
    assert.equal(w.left(), 4);
    assert.equal(w.finished().length, 1);
    assert.equal((await w.process()).status, 201, 'the project is free again');
  };

  test('TST-COM-47: a database failure at the end does not leave the run saving for ever', async (t) => {
    const moments = {
      'AI tools': () => failing(t, w.projects, 'setChargedAdvancedTools'),
      closing: () => failing(t, w.runs, 'updateIfCharge'),
      'reading the project': () => failing(t, w.projects, 'exists'),
    };
    for (const [name, fail] of Object.entries(moments)) {
      await open({ files: ['a.mp4'], tools: [brightness] });
      const runId = await started();
      fail();
      await w.reply('a.mp4');
      await retaken(runId).catch((error) => { error.message = `${name}: ${error.message}`; throw error; });
      t.mock.restoreAll();
      w.cleanup();
    }
  });

  test('TST-COM-47: results already published are not saved again nor lost', async (t) => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    const runId = await started();
    failing(t, w.projects, 'setChargedAdvancedTools');
    await w.reply('a.mp4');
    w.onUpload = async () => { throw new Error('storage down'); };
    await retaken(runId);
  });

  test('TST-COM-47: results published in an attempt that then fails are kept', async (t) => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    await started();
    failing(t, w.projects, 'publishRun', { after: true });
    let uploads = 0;
    w.onUpload = async () => { if (++uploads > 1) throw new Error('storage down'); };
    await w.reply('a.mp4');
    assert.equal((await w.lastRun()).status, 'completed');
    assert.deepEqual(await w.results(), ['a.mp4']);
    assert.equal(w.left(), 4);
  });

  test('TST-COM-47: a run being saved is not saved twice', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    await started();
    let uploads = 0;
    w.onUpload = async () => { uploads++; await w.manager.maintain(); };
    await w.reply('a.mp4');
    assert.equal(uploads, 1);
    assert.equal(w.finished().length, 1);
    assert.deepEqual(await w.results(), ['a.mp4']);
  });

  test('TST-COM-47: a run whose last answer failed halfway goes on', async (t) => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    await started();
    failing(t, w.runs, 'update', { when: (_id, _from, change) => change.$set?.status === 'finalizing' });
    await assert.rejects(w.reply('a.mp4'), /database down/);
    assert.equal((await w.lastRun()).status, 'processing');
    await w.manager.maintain();
    await w.idle();
    assert.equal((await w.lastRun()).status, 'completed');
    assert.deepEqual(await w.results(), ['a.mp4']);
  });

  test('TST-COM-47: one run that cannot be read does not stop the others', async (t) => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    const first = w;
    await started();
    failing(t, w.projects, 'setChargedAdvancedTools');
    await w.reply('a.mp4');
    const stuck = String((await w.run())._id);
    await open({ files: ['a.mp4'], tools: [brightness] });
    await started();
    t.mock.restoreAll();
    failing(t, w.projects, 'setChargedAdvancedTools');
    await w.reply('a.mp4');
    failing(t, w.projects, 'setChargedAdvancedTools', { times: 99, when: (project) => String(project) === first.projectId });
    await w.manager.maintain();
    await w.idle();
    assert.equal((await w.lastRun()).status, 'completed');
    assert.equal((await w.runs.get(stuck)).status, 'finalizing');
    t.mock.restoreAll();
    await w.manager.maintain();
    await w.idle();
    first.cleanup();
    assert.equal((await w.runs.get(stuck)).status, 'completed');
  });

  test('TST-COM-11: a start that was lost is closed when its time is over (L22)', async (t) => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    failing(t, w.projects, 'getOne', { when: async () => Boolean(await w.runs.getOpen(w.projectId)) });
    assert.equal((await w.process()).status, 500);
    const lost = await w.run();
    assert.equal(lost.status, 'starting');
    await w.manager.maintain();
    assert.equal((await w.lastRun()).status, 'starting', 'still within its time');
    await w.runs.set(lost._id, { startedAt: new Date(Date.now() - 2 * 60 * 1000) });
    await w.manager.maintain();
    const last = await w.lastRun();
    assert.deepEqual([last.status, last.failed[0].code], ['failed', 'PROCESSING_INTERRUPTED']);
    assert.equal(w.left(), 5);
    assert.equal((await w.process()).status, 201);
  });

  test('TST-COM-11: a start in progress in this process is left alone', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    w.onDownload = async () => {
      w.onDownload = null;
      await w.runs.set((await w.run())._id, { startedAt: new Date(Date.now() - 60 * 60 * 1000) });
      await w.manager.maintain();
    };
    await started();
    assert.equal((await w.lastRun()).status, 'processing');
  });

  test('TST-COM-47: a restart between two messages of a start: the task already sent changes nothing', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    const before = await w.run();
    await w.runs.set(before._id, { status: 'starting' }); // as it was before the last message
    await w.manager.recover();
    const run = await w.lastRun();
    assert.deepEqual([run.status, run.failed[0].code, run.refunded, w.left()], ['failed', 'PROCESSING_INTERRUPTED', 2, 5]);
    assert.ok(fs.existsSync(path.join(w.folder(before), 'cancel')), 'the worker is told to stop');
    await w.reply('a.mp4');
    assert.deepEqual([(await w.lastRun()).status, await w.results()], ['failed', []]);

    // A new request is accepted, and the next restart takes the folder away
    await started();
    for (const name of ['a.mp4', 'b.mp4']) await w.reply(name);
    assert.deepEqual([await w.results(), w.left()], [['a.mp4', 'b.mp4'], 3]);
    await w.manager.recover();
    assert.ok(!fs.existsSync(w.folder(before)));
  });

  test('TST-COM-47: after a restart, a start fails and the others go on', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    // The service died during the start, with the operations already charged
    const run = await w.runs.create({
      projectId: w.projectId, ownerId: w.ownerId, startedBy: w.ownerId, status: 'starting', open: true, token: 1,
      needed: 2, startedAt: new Date(), lastActivityAt: new Date(),
      files: [{ imgId: w.id('a.mp4'), name: 'a.mp4', mediaType: 'video', ops: 2, state: 'missing' }],
    });
    w.accounts.get(w.ownerId).left -= 2;
    w.accounts.get(w.ownerId).runs.set(String(run._id), { charged: 2, refunded: 0 });
    await w.manager.recover();
    assert.deepEqual((await w.lastRun()).failed, [{ imgId: null, name: null, code: 'PROCESSING_INTERRUPTED' }]);
    assert.equal(w.left(), 5);

    await started();
    await w.reply('a.mp4');
    await w.manager.recover();
    assert.equal((await w.lastRun()).status, 'processing');
    await w.reply('b.mp4');
    assert.deepEqual(await w.results(), ['a.mp4', 'b.mp4']);

    // Died while saving: the attempts start again
    await started();
    await w.reply('a.mp4');
    await w.runs.set((await w.run())._id, { status: 'finalizing', 'files.1.state': 'failed', 'files.1.code': 'INVALID_TRIM' });
    await w.manager.recover();
    await w.idle();
    assert.equal((await w.lastRun()).status, 'completed_with_failures');
    assert.deepEqual(await w.results(), ['a.mp4']);
  });

  test('a repeated answer changes nothing', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness] });
    await started();
    const task = w.task('a.mp4');
    await w.reply('a.mp4', {}, task);
    await w.fail('a.mp4', 2001, 'late', task);
    await w.reply('b.mp4');
    assert.equal((await w.lastRun()).status, 'completed');
  });

  // Every page that opens sends the mark; it used to give the project a new version
  test('the mark of unsaved changes does not touch the version', async () => {
    await open({ files: ['a.mp4'], tools: [brightness], users: { ana: 'free', rui: 'free' } });
    const { version } = await w.project();
    const mark = (dirty, options) => w.request('POST', '/dirty', { body: { dirty }, version: null, ...options });

    assert.equal((await mark(false)).status, 204);
    assert.equal((await mark(true, { version: version - 1 })).status, 204, 'an old version is not compared');
    let project = await w.project();
    assert.deepEqual([project.version, project.dirty, String(project.dirtyBy)], [version, true, w.ownerId]);

    // Sharing still refuses unsaved changes
    const share = () => w.request('POST', '/share', { body: { permission: 'edit' }, version });
    let answer = await share();
    assert.deepEqual([answer.status, answer.body.code], [409, 'UNSAVED_CHANGES']);
    assert.equal((await w.process({ version })).status, 201, 'a tab that was already open can still apply');
    await w.reply('a.mp4');

    // An edit that read the project before the mark does not undo it
    const read = await w.project();
    await mark(false);
    await w.projects.updateIfVersion(w.ownerId, w.projectId, read, version);
    project = await w.project();
    assert.deepEqual([project.version, project.dirty], [version + 1, false]);
    answer = await w.request('POST', '/share', { body: { permission: 'edit' } });
    assert.equal(answer.status, 201);
  });
});
