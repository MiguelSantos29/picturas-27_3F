// Requests that fail halfway, or at the same time as others, through the real routes.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { skip, connect, disconnect, createWorld, failing, tool } = require('./helpers/world');

const brightness = tool('brightness', { brightness: 1.2 });

describe('failures', { skip }, () => {
  let w;
  const open = async (options) => { w = await createWorld(options); return w; };
  before(connect);
  after(disconnect);
  afterEach(() => w?.cleanup());

  test('a database that fails inside a middleware gives 500, and the service goes on', async (t) => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    for (const [method, url, body] of [['POST', '/clear'], ['DELETE', ''], ['PUT', '', { name: 'x' }]]) {
      // requireProjectVersion is the first that reads the project
      failing(t, w.projects, 'getOne');
      const answer = await w.request(method, url, { version: 0, body });
      t.mock.reset();
      assert.deepEqual([answer.status, answer.body], [500, 'Internal error'], `${method} ${url}`);
    }
    assert.equal((await w.project()).tools.length, 1);
  });

  test('an old version is told before what is wrong with the tools', async () => {
    await open({ files: ['a.mp4', 'b.mp4'], tools: [brightness, tool('merge', {})] });
    const { version, tools } = await w.project();
    const old = { message: 'Project version conflict', serverVersion: version };
    const [first] = tools;
    // Two merges, a list with the same mistake, and tools that another tab removed
    for (const [method, url, body] of [
      ['POST', '/tool', { procedure: 'merge', params: {} }],
      ['POST', '/reorder', [first, tool('merge', {}), tool('merge', {})]],
      ['PUT', `/tool/${'a'.repeat(24)}`, { params: {} }],
      ['DELETE', `/tool/${'a'.repeat(24)}`],
    ]) {
      const answer = await w.request(method, url, { version: version - 1, body });
      assert.deepEqual([answer.status, answer.body], [409, old], `${method} ${url}`);
    }
    const now = await w.request('POST', '/tool', { version, body: { procedure: 'merge', params: {} } });
    assert.equal(now.body.code, 'INVALID_CHAIN');
  });

  test('two ZIPs asked at the same time are both complete', async () => {
    await open({ files: ['1.png', '2.png', '3.png'], tools: [tool('convert', { image: { format: 'png' } })] });
    assert.equal((await w.process()).status, 201);
    for (const name of ['1.png', '2.png', '3.png']) await w.reply(name);
    for (const { img_key, file_name } of await w.shown()) w.stored.set(`out/${img_key}`, Buffer.from(`content of ${file_name}`.repeat(99)));
    // Each file takes a different time in each request
    w.onDownload = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 20));
    for (let round = 0; round < 5; round++) {
      const answers = await Promise.all([1, 2, 3].map(() => w.file('/process')));
      for (const { status, type, content } of answers) {
        assert.deepEqual([status, type], [200, 'application/zip']);
        const { files } = await JSZip.loadAsync(content);
        assert.deepEqual(Object.keys(files).sort(), ['1.png', '2.png', '3.png']);
        for (const [name, file] of Object.entries(files)) assert.equal(await file.async('string'), `content of ${name}`.repeat(99));
      }
    }
    assert.equal(fs.existsSync(path.join(__dirname, '../images/users', w.ownerId, 'projects', w.projectId, 'tmp')), false);

    w.onDownload = async () => { throw new Error('storage down'); };
    assert.equal((await w.file('/process')).status, 601);
  });

  test('a stored preview only serves the project it was made in', async () => {
    await open({ files: ['a.mp4'], tools: [brightness] });
    const url = `/preview/${w.id('a.mp4')}`;
    const ready = () => w.notices.filter((n) => n.img_url).length;
    assert.equal((await w.request('POST', url, { version: null, body: {} })).status, 201);
    await w.reply('a.mp4', {}, w.sent.at(-1));
    assert.equal(ready(), 1);
    assert.equal((await w.request('POST', url, { version: null, body: {} })).status, 200, 'the same project uses what is stored');
    assert.equal(ready(), 2);

    // The same file and the same tools, in another project of the same account
    const { name, imgs, tools } = (await w.project()).toObject();
    const other = await w.projects.create({
      name, user_id: w.ownerId, tools: tools.map(({ _id, ...t }) => t), imgs: imgs.map(({ _id, ...img }) => img),
    });
    const options = { version: null, body: {}, projectId: String(other._id) };
    assert.equal((await w.request('POST', `/preview/${other.imgs[0]._id}`, options)).status, 201, 'processed again');
    assert.equal(ready(), 2);
  });

  describe('deleting a project', () => {
    const videoRunning = async () => {
      await open({ files: ['a.mp4'], tools: [brightness] });
      assert.equal((await w.process()).status, 201);
      return w.audio();
    };

    test('a failure before it is deleted gives 500 and keeps everything', async (t) => {
      const audio = await videoRunning();
      failing(t, w.projects, 'deleteIfVersion');
      assert.deepEqual(await w.request('DELETE', '').then(({ status, body }) => [status, body]), [500, 'Internal error']);
      assert.ok(await w.project());
      assert.deepEqual([(await w.lastRun()).status, audio.stored()], ['processing', true]);
    });

    test('a failure after it is deleted is logged, the other steps go on, and the answer is 204', async (t) => {
      const audio = await videoRunning();
      const { version } = await w.project();
      const logged = [];
      t.mock.method(console, 'error', (...parts) => logged.push(parts.map(String).join(' ')));
      failing(t, w.manager, 'cancelOpen');
      failing(t, require('../controllers/process'), 'getProject');
      failing(t, require('../controllers/result'), 'getAll');
      assert.equal((await w.request('DELETE', '', { version })).status, 204);
      assert.equal(await w.project(), null);
      assert.equal(audio.stored(), false, 'the audio goes even with the other steps failing');
      for (const step of ['run', 'previews', 'player copies']) {
        assert.ok(logged.some((line) => line.includes(`the ${step} of the deleted project ${w.projectId}`) && line.includes('database down')), step);
      }
    });
  });
});
