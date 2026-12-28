// Reading of project_queue: an answer is only confirmed when it was handled, or when
// it can never be. RabbitMQ is simulated and the pauses do not wait.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

let consume;
let connection;
const amqplib = require.resolve('amqplib');
require.cache[amqplib] = { id: amqplib, filename: amqplib, loaded: true, exports: {
  async connect() {
    connection = Object.assign(new EventEmitter(), {
      close: async () => { connection.emit('close'); },
      createChannel: async () => Object.assign(new EventEmitter(), {
        assertExchange: async () => {}, assertQueue: async () => {}, prefetch: async () => {},
        ack: (msg) => acked.push(msg),
        consume: async (_queue, callback) => { consume = callback; },
      }),
    });
    return connection;
  },
} };
const mongo = require('mongodb');
const mongoose = require('mongoose');
const { read_rabbit_msg } = require('../utils/rabbit_mq');

let acked = [];
let handler;
const realTimeout = global.setTimeout;
before(async () => {
  global.setTimeout = (callback) => setImmediate(callback);
  read_rabbit_msg('project_queue', (msg) => handler(msg));
  while (!consume) await new Promise(setImmediate);
});
test.after(() => { global.setTimeout = realTimeout; });

// Handles one message that fails `times` times. Returns how often it was tried.
async function deliver(error, times) {
  let calls = 0;
  acked = [];
  handler = async () => { if (++calls <= times) throw error; };
  await consume({ content: 'message' });
  return calls;
}

const network = Object.assign(new Error('socket closed'), { name: 'MongoNetworkError' });
const passing = {
  'MongoDB cannot be reached': new mongo.MongoServerSelectionError('down', { type: 'Unknown', servers: new Map() }),
  'MongoDB connection lost': new mongo.MongoNetworkError('lost'),
  'MongoDB not connected': new mongo.MongoNotConnectedError('closed'),
  'MongoDB shutting down': new mongo.MongoServerError({ message: 'shutdown', code: 11600 }),
  'mongoose waiting for the connection': new mongoose.MongooseError('Operation `runs.findOne()` buffering timed out after 10000ms'),
  'wrapped by mongoose': new mongoose.Error.MongooseServerSelectionError('down'),
  'an error with a cause': new Error('could not read', { cause: network }),
  'next task not sent': Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }),
  'next task not confirmed': new Error('RabbitMQ did not confirm the message'),
};
for (const [name, error] of Object.entries(passing)) {
  test(`TST-COM-47: an answer survives a passing failure: ${name}`, async () => {
    assert.equal(await deliver(error, 20), 21);
    assert.equal(acked.length, 1);
  });
}

test('TST-COM-47: a message that can never be handled leaves the queue', async () => {
  for (const error of [
    new TypeError('cannot read properties of undefined'), new mongoose.Error.CastError('ObjectId', 'x', '_id'),
    new mongoose.Error.ValidationError(), new mongo.MongoServerError({ message: 'bad query', code: 2 }),
  ]) {
    assert.equal(await deliver(error, Infinity), 3, error.name);
    assert.equal(acked.length, 1);
  }
});

test('TST-COM-47: when the connection is lost, the message is left to come again', async () => {
  acked = [];
  let calls = 0;
  const first = consume;
  handler = async () => { if (++calls === 5) connection.emit('close'); throw network; };
  await first({ content: 'message' });
  assert.equal(calls, 5);
  assert.deepEqual(acked, []);
});
