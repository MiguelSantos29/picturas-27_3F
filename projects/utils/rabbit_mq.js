const amqp = require('amqplib');

const rabbit_host = process.env.RABBITMQ_HOST;
const rabbit_port = process.env.RABBITMQ_PORT;
const rabbit_username = process.env.RABBITMQ_USER;
const rabbit_password = process.env.RABBITMQ_PASS;
const exchange = "picturas";

const rabbit_mq_sv = `amqp://${rabbit_username}:${rabbit_password}@${rabbit_host}:${rabbit_port}`;

const CONFIRM_TIMEOUT_MS = 10 * 1000;
const RETRY_MS = 2000;
const HANDLER_ATTEMPTS = 3;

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

async function handle(callback, msg) {
    for (let attempt = 1; attempt <= HANDLER_ATTEMPTS; attempt++) {
        try {
            return await callback(msg);
        } catch (err) {
            console.error(`[rabbit] error handling a message (attempt ${attempt}):`, err);
            if (attempt < HANDLER_ATTEMPTS) await wait(RETRY_MS);
        }
    }
}

// Reads a queue for as long as the service runs, one message at a time, and
// acknowledges each one only after it is handled
async function read_rabbit_msg(queue, callback) {
    for (;;) {
        try {
            const connection = await connect();
            const closed = new Promise((resolve) => connection.on('close', resolve));
            const channel = await connection.createChannel();
            channel.on('error', (err) => console.error('[rabbit] channel error:', err.message));
            channel.on('close', () => connection.close().catch(() => {}));
            await channel.assertExchange(exchange, 'direct', { durable: true });
            await channel.assertQueue(queue, { durable: true });
            await channel.prefetch(1);
            await channel.consume(queue, async (msg) => {
                if (msg === null) return connection.close().catch(() => {});
                await handle(callback, msg);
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
