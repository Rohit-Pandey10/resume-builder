import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createSingleFileTarGz } from '../src/utils/tarGz.js';

console.log('🧪 Testing ustar tar.gz builder with system `tar -tzf`...');

const sampleTex = '\\documentclass{article}\n\\begin{document}\nHello JakeResume — 100% ATS & UTF-8!\n\\end{document}\n';
const expectedBytes = Buffer.byteLength(sampleTex, 'utf8');
const gzBuffer = createSingleFileTarGz('main.tex', sampleTex);

// 1. Inspect decompressed ustar header fields directly
const tarBuffer = zlib.gunzipSync(gzBuffer);
assert.equal(tarBuffer.length % 512, 0, 'Tar archive must be 512-byte block aligned');

const headerName = tarBuffer.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
const headerSizeOctal = tarBuffer.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim();
const headerSize = parseInt(headerSizeOctal, 8);
const headerMagic = tarBuffer.subarray(257, 263).toString('utf8');

assert.equal(headerName, 'main.tex', 'ustar header name field must be main.tex');
assert.equal(headerSize, expectedBytes, 'ustar header octal size field must match UTF-8 byte length');
assert.equal(headerMagic, 'ustar\0', 'ustar magic field must be present');

// 2. Validate with system `tar -tzf` and `tar -xOzf`
const tmpFile = path.join(os.tmpdir(), `jakeresume-test-${Date.now()}.tar.gz`);
fs.writeFileSync(tmpFile, gzBuffer);
try {
  const listed = execFileSync('tar', ['-tzf', tmpFile], { encoding: 'utf8' }).trim();
  assert.equal(listed, 'main.tex', 'system `tar -tzf` must list main.tex');

  const extracted = execFileSync('tar', ['-xOzf', tmpFile, 'main.tex'], { encoding: 'utf8' });
  assert.equal(extracted, sampleTex, 'system `tar -xOzf` must extract exact UTF-8 LaTeX content');
  console.log(`   ✅ System tar -tzf verified (${expectedBytes} bytes, main.tex)`);
} finally {
  if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
}

console.log('🎉 TAR.GZ BUILDER TESTS PASSED!');
