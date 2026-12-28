// TST-AUDIO-26, configuration part: what is reachable from another machine.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');

test('TST-AUDIO-26: only port 8080 accepts connections from other machines', () => {
  const ports = [...read('docker-compose.yaml').matchAll(/^ +- +["']((?:[\d.]+:)?\d+:\d+)["']\s*$/gm)].map((m) => m[1]);
  assert.equal(ports.length, 13);
  assert.deepEqual(ports.filter((port) => !port.startsWith('127.0.0.1:')), ['8080:443']);
});

test('TST-AUDIO-26: nginx does not publish the storage console', () => {
  assert.doesNotMatch(read('nginx/nginx.conf'), /^\s*location \/s3-console/m);
});

test('the proxy waits longer than the start of a run may take', () => {
  const nginx = read('nginx/nginx.conf').match(/location \/api-gateway\/ \{[\s\S]*?proxy_read_timeout (\d+)m;/);
  const start = read('docker-compose.yaml').match(/RUN_START_TIMEOUT_MIN: \$\{RUN_START_TIMEOUT_MIN:-(\d+)\}/);
  assert.ok(Number(nginx[1]) > Number(start ? start[1] : 10));
});
