// Upload of the replacement audio, with real files made by ffmpeg. Identifiers of
// docs/F3-testes.md.
const { test, describe, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { randomBytes } = require('crypto');
const { execFileSync } = require('child_process');
const { skip, connect, disconnect, createWorld } = require('./helpers/world');

const MIB = 1024 * 1024;

describe('replacement audio: upload', { skip }, () => {
  let w;
  let folder;
  const made = {};
  const ffmpeg = (name, ...args) => {
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, path.join(folder, name)]);
    made[name] = fs.readFileSync(path.join(folder, name));
    return path.join(folder, name);
  };
  // Fills an ID3 tag, so that the sound stays valid with any size
  const withSize = (size) => {
    const pad = size - made['a1.mp3'].length - 10;
    const length = [21, 14, 7, 0].map((bits) => (pad >> bits) & 127);
    return Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, ...length]), Buffer.alloc(pad), made['a1.mp3']]);
  };

  before(async () => {
    await connect();
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-test-'));
    const tone = ['-f', 'lavfi', '-i', 'sine=f=1000:r=48000', '-t', '30'];
    const mp3 = ffmpeg('a1.mp3', ...tone, '-write_id3v2', '0');
    ffmpeg('a2.m4a', ...tone);
    ffmpeg('a5.wav', '-i', mp3);
    const cover = ffmpeg('cover.png', '-f', 'lavfi', '-i', 'color=red:s=64x64', '-frames:v', '1');
    ffmpeg('cover.mp3', '-i', mp3, '-i', cover, '-map', '0', '-map', '1', '-c', 'copy', '-disposition:v', 'attached_pic');
    ffmpeg('video.mp4', '-f', 'lavfi', '-i', 'testsrc2=s=64x64', ...tone.slice(0, 4), '-t', '1', '-pix_fmt', 'yuv420p');
  });
  after(async () => {
    fs.rmSync(folder, { recursive: true, force: true });
    await disconnect();
  });
  afterEach(() => w?.cleanup());

  const open = async (options) => { w = await createWorld({ files: ['a.mp4'], ...options }); return w; };
  const send = async (content, name = 'a.mp3', options) => {
    const response = await w.upload('audio', name, content, options);
    const text = await response.text();
    let body = text;
    try { body = JSON.parse(text); } catch (_) { /* plain text */ }
    return { status: response.status, body };
  };
  const nothingKept = async () => {
    assert.deepEqual([...w.stored.keys()], []);
    assert.equal((await w.project()).audios.length, 0);
    assert.deepEqual(fs.readdirSync(os.tmpdir()).filter((name) => /^audio-[0-9a-f]{8}-/.test(name)), []);
  };

  test('TST-AUDIO-09: MP3 and M4A are accepted, also with a cover', async () => {
    await open();
    const { version } = await w.project();
    for (const [name, content] of [['Música.mp3', made['a1.mp3']], ['b.m4a', made['a2.m4a']], ['c.mp3', made['cover.mp3']]]) {
      const { status, body } = await send(content, name);
      assert.equal(status, 201, JSON.stringify(body));
      assert.match(body.audioId, /^[0-9a-f]{24}$/);
      assert.equal(body.name, name);
      assert.ok(Math.abs(body.duration - 30) < 0.1, String(body.duration));
      assert.equal(body.size_bytes, content.length);
    }
    const project = await w.project();
    assert.equal(project.version, version, 'the project itself did not change');
    assert.deepEqual([...w.stored.keys()], project.audios.map(({ key }) => `audio/${key}`));
    assert.equal(project.imgs.length, 1, 'it is not a file of the project');
  });

  test('TST-AUDIO-09/10: the content decides, not the name', async () => {
    await open();
    assert.equal((await send(made['a1.mp3'], 'notes.txt')).status, 201);
    assert.equal((await send(made['a2.m4a'], 'wrong.mp3')).status, 201);
  });

  test('TST-AUDIO-10: what is not an MP3 or an M4A is refused', async () => {
    await open();
    const kept = made['a1.mp3'].subarray(0, 600);
    const refused = {
      wav: made['a5.wav'], random: randomBytes(240000), 'only the header': Buffer.concat([kept, randomBytes(240000)]),
      text: Buffer.from('this is text\n'.repeat(2000)), empty: Buffer.alloc(0), video: made['video.mp4'],
      playlist: Buffer.from(`#EXTM3U\n#EXTINF:30,\nfile://${folder}/a1.mp3\n`),
      list: Buffer.from(`ffconcat version 1.0\nfile '${folder}/a1.mp3'\n`),
    };
    for (const [what, content] of Object.entries(refused)) {
      const { status, body } = await send(content);
      assert.deepEqual([status, body.code], [415, 'UNSUPPORTED_AUDIO'], what);
    }
    assert.equal((await w.request('POST', '/audio', { body: {} })).body.code, 'UNSUPPORTED_AUDIO');
    await nothingKept();
  });

  test('TST-AUDIO-11, L8: the size limit, exact and one byte over, in both profiles', async () => {
    for (const profile of ['free', 'premium']) {
      await open({ users: { ana: profile } });
      for (const [size, value] of [[50 * MIB + 1, 50.1], [51 * MIB, 51]]) {
        const { status, body } = await send(withSize(size));
        assert.equal(status, 413);
        assert.deepEqual(body, { code: 'LIMIT_EXCEEDED', details: { limit: 'size', value, max: 50, unit: 'MB' } });
      }
      await nothingKept();
      for (const size of [49 * MIB, 50 * MIB]) assert.equal((await send(withSize(size))).status, 201);
      w.cleanup();
    }
  });

  test('TST-AUDIO-26: who can upload', async () => {
    await open({ users: { ana: 'free', rui: 'free' } });
    await w.projects.updateRaw(w.ownerId, w.projectId, {
      $set: { sharedLinks: [{ id: 'read', permission: 'read' }, { id: 'edit', permission: 'edit' }] },
    });
    const guest = { headers: { 'x-caller-id': w.people.rui, authorization: 'Bearer x' } };
    const read = await send(made['a1.mp3'], 'a.mp3', { ...guest, query: '?share=read' });
    assert.deepEqual([read.status, read.body.code], [403, 'PERMISSION_DENIED']);
    await nothingKept();
    assert.equal((await send(made['a1.mp3'], 'a.mp3', { ...guest, query: '?share=edit' })).status, 201);

    await open({ users: { ana: 'anonymous' } });
    const { status, body } = await send(made['a1.mp3']);
    assert.deepEqual([status, body.code], [403, 'PROFILE_NOT_ALLOWED']);
  });

  test('a project deleted during the upload keeps nothing', async () => {
    await open();
    w.onUpload = async () => { await w.projects.delete(w.ownerId, w.projectId); };
    assert.equal((await send(made['a1.mp3'])).status, 404);
    assert.deepEqual([...w.stored.keys()], []);
  });

  test('changing the tools does not lose an audio that arrived meanwhile', async () => {
    await open();
    const old = await w.project();
    await send(made['a1.mp3']);
    await w.projects.updateIfVersion(w.ownerId, w.projectId, old, old.version);
    assert.equal((await w.project()).audios.length, 1);
  });
});
