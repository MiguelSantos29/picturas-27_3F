// TST-COM-11, L22: the time of a start, with its real value and a simulated clock.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: pause } = require('timers/promises');
const { skip, connect, disconnect, createWorld, failing, tool } = require('./helpers/world');

const MINUTE = 60 * 1000;
const until = async (ready) => { while (!(await ready())) await pause(5); };

describe('the time of a start (L22)', { skip }, () => {
  let w;
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  test('TST-COM-11: at 9 min it goes on, at 10 min it fails with 503, at 11 min it had already failed', async (t) => {
    w = await createWorld({ files: ['a.mp4'], tools: [tool('brightness', { brightness: 1.2 })] });
    let waiting = false;
    w.onDownload = () => { waiting = true; return new Promise(() => {}); };
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
    let answer = null;
    const request = w.process().then((a) => { answer = a; });
    await until(() => waiting);

    t.mock.timers.tick(9 * MINUTE);
    await pause(50);
    assert.deepEqual([(await w.lastRun()).status, answer, w.left()], ['starting', null, 4]);
    t.mock.timers.tick(MINUTE - 1);
    await pause(50);
    assert.equal((await w.lastRun()).status, 'starting');

    t.mock.timers.tick(1);
    await request;
    assert.deepEqual([answer.status, answer.body.code, w.left()], [503, 'PROCESSING_TIMEOUT', 5]);
    t.mock.timers.tick(MINUTE);
    assert.equal((await w.lastRun()).status, 'failed');
  });

  test('TST-COM-11: a start that was lost is closed at the same time', async (t) => {
    for (const [minutes, status] of [[9, 'starting'], [10, 'failed'], [11, 'failed']]) {
      w = await createWorld({ files: ['a.mp4'], tools: [tool('brightness', { brightness: 1.2 })] });
      failing(t, w.projects, 'getOne', { when: async () => Boolean(await w.runs.getOpen(w.projectId)) });
      assert.equal((await w.process()).status, 500);
      t.mock.reset();
      t.mock.timers.enable({ apis: ['Date'], now: new Date((await w.run()).startedAt).getTime() + minutes * MINUTE });
      await w.manager.maintain();
      t.mock.timers.reset();
      assert.equal((await w.lastRun()).status, status, `${minutes} min`);
      w.cleanup();
    }
  });
});
