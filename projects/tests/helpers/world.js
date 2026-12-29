// The projects service with its real routes, run manager and MongoDB. The other
// services are simulated: users (quota and profile), object storage and RabbitMQ.
// The tests that use it need TEST_MONGO_URL (see README).
const fs = require('fs');
const path = require('path');
const http = require('http');
const { once } = require('events');
const { randomBytes } = require('crypto');
const { Readable } = require('stream');

const mongoUrl = process.env.TEST_MONGO_URL;
const skip = mongoUrl ? false : 'needs TEST_MONGO_URL';
const newId = () => randomBytes(12).toString('hex');
const appRoot = path.resolve(__dirname, '../..');

// Everything the simulated services know. One per test, see createWorld.
let world;

function stub(file, exports) {
  const id = require.resolve(file);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

stub('../../utils/rabbit_mq', {
  async send_rabbit_msg(msg, queue) {
    if (queue === 'ws_queue') return void world.notices.push(msg);
    await world.onSend?.(msg, queue);
    world.sent.push({ ...msg, queue });
  },
  read_rabbit_msg: (_queue, callback) => { deliver = callback; },
});
let deliver;

stub('../../utils/imageStorage', {
  get_image_internal_url: async (_u, _p, stage, key) => ({ data: { url: `store://${stage}/${key}` } }),
  get_image_public_url: async (_u, _p, stage, key) => ({ data: { url: `public://${stage}/${key}` } }),
  async post_image(user, _project, stage, form, signal) {
    await world.onUpload?.(stage, signal);
    const chunks = [];
    form.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    const end = once(form, 'end'); // a form with only buffers ends inside resume()
    form.resume();
    await end;
    const key = `${newId()}.bin`;
    world.stored.set(`${stage}/${key}`, Buffer.concat(chunks));
    return { data: { data: { imageKey: `${user}/${key}` } } };
  },
  async delete_image(_u, _p, stage, key) { await world.onDelete?.(stage, key); world.stored.delete(`${stage}/${key}`); return {}; },
  copy_image: async () => ({}),
});
stub('../../utils/presence', { ensureEditorSlot: async () => ({ ok: true }), releaseEditorSlot: async () => {} });

// Room for any run, unless a test says otherwise
const runFiles = require('../../utils/runFiles');
runFiles.freeBytes = async () => world.free ?? Infinity;

// Same manager, without the pause between two attempts to save
const runManager = require('../../utils/runManager');
const { createRunManager } = runManager;
runManager.createRunManager = (deps) => createRunManager({ ...deps, saveRetryMs: 10 });

const axios = require('axios');
const httpError = (status, data) => Object.assign(new Error(`status ${status}`), { response: { status, data } });
const account = (id) => world.accounts.get(id);

// Same contract as users/controllers/quota.js
axios.get = async (url, options = {}) => {
  if (url.startsWith('store://')) {
    await world.onDownload?.(url, options.signal);
    // A result as it was stored, or the same content for everything else
    const result = url.startsWith('store://out/') && world.stored.get(url.slice('store://'.length));
    const source = result || world.source || Buffer.from('source');
    return { data: options.responseType === 'arraybuffer' ? source : Readable.from([source]) };
  }
  const [, user, action, ops] = url.match(/^https:\/\/users:10001\/(\w+)\/(\w+)\/?(\d+)?/);
  if (action === 'type') return { data: { type: account(user).type } };
  await world.onCharge?.(options.signal);
  const { runId } = options.params;
  const owner = account(user);
  if (!owner.runs.has(runId)) {
    const free = owner.type === 'free';
    if (free && owner.left < ops) {
      throw httpError(403, { code: 'QUOTA_EXCEEDED', details: { needed: Number(ops), available: owner.left } });
    }
    const charged = free ? Number(ops) : 0;
    owner.left -= charged;
    owner.runs.set(runId, { charged, refunded: 0 });
  }
  await world.afterCharge?.();
  return { data: { charged: owner.runs.get(runId).charged, day: '2026-12-28' } };
};
axios.post = async (url, { runId }) => {
  const [, user, ops] = url.match(/^https:\/\/users:10001\/(\w+)\/process\/refund\/(\d+)$/);
  world.refundRequests++;
  if (world.usersDown) throw new Error('connect ECONNREFUSED');
  const owner = account(user);
  if (!owner) throw httpError(404, 'User not found');
  const run = owner.runs.get(runId) ?? { charged: 0, refunded: 0 };
  owner.runs.set(runId, run);
  if (!run.closed) {
    run.closed = true;
    run.refunded = Math.min(run.charged, Number(ops));
    owner.left += run.refunded;
  }
  return { data: { refunded: run.refunded } };
};

let server;
let service;

async function connect() {
  const mongoose = require('mongoose');
  await mongoose.connect(mongoUrl, { dbName: `projects-test-${process.pid}` });
  const express = require('express');
  const { router, process_msg } = require('../../routes/projects');
  service = {
    process_msg, runs: require('../../controllers/run'), projects: require('../../controllers/project'),
    results: require('../../controllers/result'), manager: require('../../utils/runs'),
  };
  world = emptyWorld();
  const realInterval = global.setInterval;
  global.setInterval = () => {}; // the tests call maintain() themselves
  await process_msg();
  global.setInterval = realInterval;
  const app = express();
  app.use(express.json());
  app.use('/', router);
  app.use(require('../../middleware/errorHandler'));
  server = http.createServer(app).listen(0, '127.0.0.1');
  await once(server, 'listening');
}

// Makes a method fail, before or after doing its work
function failing(t, object, method, { times = 1, after = false, when = () => true } = {}) {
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
}

async function disconnect() {
  const mongoose = require('mongoose');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  try { fs.rmdirSync(path.join(appRoot, 'images/users')); fs.rmdirSync(path.join(appRoot, 'images')); } catch (_) { /* in use */ }
  server.close();
}

const emptyWorld = () => ({
  accounts: new Map(), sent: [], notices: [], stored: new Map(), refundRequests: 0, usersDown: false,
});

const tool = (procedure, params = {}) => ({ procedure, params });
const isVideo = (name) => /\.(mp4|mov|webm)$/.test(name);
// D01 of docs/F3-testes.md
const VIDEO = {
  duration: 10, width: 1280, height: 720, rotation: 0, pix_fmt: 'yuv420p', major_brand: 'isom', fps: 30,
  video_codec: 'h264', audio_codec: 'aac', format_name: 'mov,mp4,m4a,3gp,3g2,mj2', size_bytes: 4059755,
};
const media = (name, video) => ({
  og_uri: `./images/src/${name}`, new_uri: `./images/out/${name.replace(/\.(mov|webm)$/, '.mp4')}`,
  og_img_key: name, og_sha256: name, media_type: isVideo(name) ? 'video' : 'image',
  ...(isVideo(name) && { video: { ...VIDEO, ...video } }),
});

// `videos` has what is special about some of them, by name
async function createWorld({ files, tools = [], users = { ana: 'free' }, left = 5, videos = {}, name = 'Test' }) {
  world = emptyWorld();
  const people = Object.fromEntries(Object.entries(users).map(([name, type]) => {
    const id = newId();
    world.accounts.set(id, { type, left, runs: new Map() });
    return [name, id];
  }));
  const ownerId = Object.values(people)[0];
  const created = await service.projects.create({
    name, user_id: ownerId, imgs: files.map((file) => media(file, videos[file])),
    tools: tools.map((t, position) => ({ ...t, position })),
  });
  const projectId = String(created._id);

  const w = Object.assign(world, {
    people, ownerId, projectId, ...service,
    project: () => service.projects.getOne(ownerId, projectId),
    left: (name = Object.keys(people)[0]) => world.accounts.get(people[name]).left,
    run: () => service.runs.getLatest(projectId),
    idle: () => service.manager.idle(),

    // Requests go through the routes, as the api_gateway sends them
    async request(method, url, { as = Object.keys(people)[0], body, version, headers, projectId: at = projectId } = {}) {
      const project = version === undefined ? await w.project() : null;
      const response = await fetch(`http://127.0.0.1:${server.address().port}/${ownerId}/${at}${url}`, {
        method,
        headers: {
          'content-type': 'application/json', 'x-caller-id': people[as], ...headers,
          ...(version !== null && { 'x-project-version': String(version ?? project?.version ?? 0) }),
        },
        body: body && JSON.stringify(body),
      });
      const text = await response.text();
      let data = text;
      try { data = JSON.parse(text); } catch (_) { /* plain text */ }
      return { status: response.status, body: data, version: response.headers.get('x-project-version') };
    },
    async upload(kind, file, content, options = {}) {
      const { version } = await w.project();
      const body = new FormData();
      body.append(kind, new Blob([content], { type: 'video/mp4' }), file);
      return fetch(`http://127.0.0.1:${server.address().port}/${ownerId}/${projectId}/${kind}${options.query ?? ''}`, {
        method: 'POST', body,
        headers: { 'x-caller-id': ownerId, 'x-project-version': String(version), ...options.headers },
      });
    },
    // An answer that is a file
    async file(url) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/${ownerId}/${projectId}${url}`, { headers: { 'x-caller-id': ownerId } });
      return { status: response.status, type: response.headers.get('content-type'), content: Buffer.from(await response.arrayBuffer()) };
    },
    estimate: (tools, options) => w.request('POST', '/process/estimate', { body: { tools }, version: null, ...options }),
    process: (options) => w.request('POST', '/process', options),
    cancel: (options) => w.request('DELETE', '/process', { version: null, ...options }),
    // The project as the share page reads it
    shared: async (shareId) => (await fetch(`http://127.0.0.1:${server.address().port}/share/${shareId}/project`,
      { headers: { 'x-caller-id': ownerId, authorization: 'Bearer x' } })).json(),
    // What users asks for when an account is deleted
    deleteAccount: () => fetch(`http://127.0.0.1:${server.address().port}/${ownerId}`, { method: 'DELETE' }),
    lastRun: async (options) => (await w.request('GET', '/process/run', options)).body,

    // An audio already uploaded; `stored` tells if its file still exists
    async audio(name = 'a.mp3', size_bytes = 1000) {
      const key = `${newId()}.mpeg`;
      world.stored.set(`audio/${key}`, Buffer.from('the sound'));
      const { audios } = await service.projects.addAudio(ownerId, projectId, { name, key, duration: 30, size_bytes });
      return { id: String(audios.at(-1)._id), stored: () => world.stored.has(`audio/${key}`) };
    },

    // Last task sent for a file; `final` is the merge
    task: (name) => w.sent.findLast(({ parameters }) => (parameters.mode === 'merge') === (name === 'final') && (name === 'final'
      || path.basename(path.dirname(parameters.inputImageURI ?? parameters.input)) === String(w.id(name))
      || path.basename(parameters.inputImageURI ?? parameters.input) === name)),
    ids: Object.fromEntries(created.imgs.map((img) => [path.basename(img.og_uri), String(img._id)])),
    id: (name) => w.ids[name],
    outputOf: ({ parameters }) => parameters.output?.uri ?? parameters.outputImageURI,

    // Answers of the tools, as they come from project_queue
    async reply(name, answer = {}, task = w.task(name)) {
      const uri = w.outputOf(task);
      if (!answer.status && !answer.noFile && fs.existsSync(path.dirname(path.resolve(appRoot, uri)))) {
        fs.writeFileSync(path.resolve(appRoot, uri), 'result');
      }
      await w.deliver({
        messageId: 'answer', correlationId: task.messageId, status: 'success',
        output: { type: task.queue === 'video_queue' ? 'video' : 'image', imageURI: uri }, ...answer,
      });
      await w.idle();
    },
    fail: (name, code, message = 'cause', task) => w.reply(name, { status: 'error', error: { code, message } }, task),
    deliver: (content) => deliver({ content: Buffer.from(JSON.stringify(content)) }),

    // Names of the stored results, as they are shown
    shown: async () => {
      const { committedToken } = await w.project();
      return service.results.getAllByToken(ownerId, projectId, committedToken);
    },
    results: async () => {
      const { committedToken } = await w.project();
      const list = await service.results.getAllByToken(ownerId, projectId, committedToken);
      return list.map((r) => r.file_name).sort();
    },
    finished: () => w.notices.filter((n) => n.type === 'process-finished'),
    folder: (run) => path.join(appRoot, 'images/users', ownerId, 'projects', projectId, 'runs', String(run._id)),
    // As if nothing had happened for this long
    age: async (minutes) => {
      const run = await w.run();
      await service.runs.set(run._id, { lastActivityAt: new Date(Date.now() - minutes * 60 * 1000) });
      await service.manager.maintain();
      await w.idle();
    },
    cleanup: () => fs.rmSync(path.join(appRoot, 'images/users', ownerId), { recursive: true, force: true }),
  });
  return w;
}

module.exports = { skip, connect, disconnect, createWorld, failing, tool, newId };
