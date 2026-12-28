const amqp = require('amqplib');
const { isPassing } = require('./passingErrors');

const rabbit_host = process.env.RABBITMQ_HOST;
const rabbit_port = process.env.RABBITMQ_PORT;
const rabbit_username = process.env.RABBITMQ_USER;
const rabbit_password = process.env.RABBITMQ_PASS;
const exchange = "picturas";

const rabbit_mq_sv = `amqp://${rabbit_username}:${rabbit_password}@${rabbit_host}:${rabbit_port}`;

const CONFIRM_TIMEOUT_MS = 10 * 1000;
const RETRY_MS = 2000;
const MAX_RETRY_MS = 30 * 1000;
const HANDLER_ATTEMPTS = 3; // for a message that fails by itself

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connect() {
    const connection = await amqp.connect(rabbit_mq_sv, { timeout: CONFIRM_TIMEOUT_MS });
    // 'close' always follows; without a listener an error would stop the service
    connection.on('error', (err) => console.error('[rabbit] connection error:', err.message));
    return connection;
}

// One connection for everything that is sent, opened again when it is lost
let sender = null;

function getSender() {
    if (!sender) {
        const opening = (async () => {
            const connection = await connect();
            connection.on('close', () => { if (sender === opening) sender = null; });
            const channel = await connection.createConfirmChannel();
            channel.on('error', (err) => {
                console.error('[rabbit] channel error:', err.message);
                connection.close().catch(() => {});
            });
            await channel.assertExchange(exchange, 'direct', { durable: true });
            return channel;
        })();
        sender = opening;
        opening.catch(() => { if (sender === opening) sender = null; });
    }
    return sender;
}

// Resolves only when RabbitMQ confirms that it has the message
async function send_rabbit_msg(msg, queue) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('RabbitMQ did not confirm the message')), CONFIRM_TIMEOUT_MS);
    });
    const send = async () => {
        const channel = await getSender();
        await new Promise((resolve, reject) => {
            channel.publish(exchange, queue, Buffer.from(JSON.stringify(msg)), { persistent: true },
                (err) => (err ? reject(err) : resolve()));
        });
    };
    try {
        await Promise.race([send(), timeout]);
    } finally {
        clearTimeout(timer);
    }
}

// True when the message can leave the queue. While MongoDB or RabbitMQ are down it is
// repeated for as long as needed, because an answer lost here never comes back. Any
// other error is of the message itself, and must not block the ones behind it.
async function handle(callback, msg, connected) {
    let failures = 0;
    for (let attempt = 1; ; attempt++) {
        try {
            await callback(msg);
            return true;
        } catch (err) {
            console.error(`[rabbit] error handling a message (attempt ${attempt}):`, err);
            if (!isPassing(err) && ++failures >= HANDLER_ATTEMPTS) {
                console.error('[rabbit] message discarded:', String(msg.content).slice(0, 500));
                return true;
            }
        }
        if (connected()) await wait(Math.min(RETRY_MS * attempt, MAX_RETRY_MS));
        if (!connected()) return false; // RabbitMQ delivers it again
    }
}

// Reads a queue for as long as the service runs, one message at a time, and
// acknowledges each one only after it is handled
async function read_rabbit_msg(queue, callback) {
    for (;;) {
        try {
            const connection = await connect();
            let connected = true;
            const closed = new Promise((resolve) => connection.on('close', () => { connected = false; resolve(); }));
            const channel = await connection.createChannel();
            channel.on('error', (err) => console.error('[rabbit] channel error:', err.message));
            channel.on('close', () => connection.close().catch(() => {}));
            await channel.assertExchange(exchange, 'direct', { durable: true });
            await channel.assertQueue(queue, { durable: true });
            await channel.prefetch(1);
            await channel.consume(queue, async (msg) => {
                if (msg === null) return connection.close().catch(() => {});
                if (!(await handle(callback, msg, () => connected))) return;
                try {
                    channel.ack(msg);
                } catch (_) {
                    // connection lost meanwhile: the message comes again
                }
            }, { noAck: false });
            await closed;
        } catch (err) {
            console.error('[rabbit] could not read the queue:', err.message);
        }
        await wait(RETRY_MS);
    }
}

module.exports = { send_rabbit_msg, read_rabbit_msg };
