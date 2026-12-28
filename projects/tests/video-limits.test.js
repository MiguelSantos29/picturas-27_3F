// Upload limits of the base (TST-COM-30: L1, L2, L3) and videos with rotation (TST-COM-51)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { probeVideoBuffer, validateVideo } = require('../utils/video');

const MB = 1024 * 1024;
const good = { duration: 10, width: 1280, height: 720, size_bytes: MB, video_codec: 'h264' };
const accepted = (change, profile = 'free') => validateVideo({ ...good, ...change }, 'a.mp4', 'video/mp4', profile) === null;

const cases = {
  L1: [[{ duration: 59.9 }, true], [{ duration: 60 }, true], [{ duration: 60.1 }, false]],
  L2: [[{ size_bytes: 99 * MB }, true], [{ size_bytes: 100 * MB }, true], [{ size_bytes: 100 * MB + 1 }, false]],
  L3: [
    [{ width: 1280, height: 720 }, true], [{ width: 1920, height: 1080 }, true], [{ width: 1080, height: 1920 }, true],
    [{ width: 1922, height: 1080 }, false], [{ width: 1080, height: 1922 }, false],
  ],
};
for (const [limit, values] of Object.entries(cases)) {
  test(`TST-COM-30: ${limit}`, () => {
    for (const [change, expected] of values) assert.equal(accepted(change), expected, JSON.stringify(change));
  });
}

test('TST-COM-51: a rotated video is described as it is seen', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'rotation-'));
  try {
    const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', ...args]);
    const plain = path.join(folder, 'plain.mp4');
    ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=5', '-t', '1', '-pix_fmt', 'yuv420p', plain);
    for (const [degrees, size, rotation] of [[90, [1080, 1920], 90], [-90, [1080, 1920], 270], [180, [1920, 1080], 180]]) {
      const rotated = path.join(folder, `r${degrees}.mp4`);
      ffmpeg('-display_rotation', String(degrees), '-i', plain, '-c', 'copy', rotated);
      const meta = await probeVideoBuffer(fs.readFileSync(rotated), 'r.mp4');
      assert.deepEqual([meta.width, meta.height], size);
      assert.equal(meta.rotation, rotation);
      assert.equal(meta.pix_fmt, 'yuv420p');
      assert.equal(meta.major_brand, 'isom');
      assert.equal(validateVideo(meta, 'r.mp4', 'video/mp4', 'free'), null);
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
