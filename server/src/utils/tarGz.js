import zlib from 'node:zlib';

const TAR_BLOCK_SIZE = 512;

/**
 * Builds an in-memory gzipped POSIX ustar archive containing a single UTF-8 file.
 * Uses only Node.js built-in zlib (zero external dependencies).
 *
 * @param {string} filename - Archive entry path (e.g. 'main.tex')
 * @param {string|Buffer} content - File content
 * @returns {Buffer} Gzipped .tar.gz buffer
 */
export function createSingleFileTarGz(filename, content) {
  if (!filename || typeof filename !== 'string') {
    throw new Error('Archive filename is required');
  }
  const cleanName = filename.replace(/^\/+/, '');
  if (Buffer.byteLength(cleanName, 'utf8') > 100) {
    throw new Error('Archive filename exceeds 100-byte ustar limit');
  }

  const data = Buffer.isBuffer(content) ? content : Buffer.from(String(content ?? ''), 'utf8');
  const header = Buffer.alloc(TAR_BLOCK_SIZE, 0);

  // name (0..100)
  header.write(cleanName, 0, 100, 'utf8');
  // mode (100..108)
  header.write('0000644\0', 100, 8, 'utf8');
  // uid (108..116)
  header.write('0000000\0', 108, 8, 'utf8');
  // gid (116..124)
  header.write('0000000\0', 116, 8, 'utf8');
  // size (124..136) - 11 octal digits + NUL
  header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124, 12, 'utf8');
  // mtime (136..148)
  const mtimeOctal = Math.floor(Date.now() / 1000).toString(8).padStart(11, '0');
  header.write(`${mtimeOctal}\0`, 136, 12, 'utf8');
  // chksum placeholder (148..156): 8 ASCII spaces during calculation
  header.fill(0x20, 148, 156);
  // typeflag (156): '0' regular file
  header.write('0', 156, 1, 'utf8');
  // magic (257..263) + version (263..265)
  header.write('ustar\0', 257, 6, 'utf8');
  header.write('00', 263, 2, 'utf8');

  let checksum = 0;
  for (let i = 0; i < TAR_BLOCK_SIZE; i += 1) {
    checksum += header[i];
  }
  header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'utf8');

  const remainder = data.length % TAR_BLOCK_SIZE;
  const paddingLength = remainder === 0 ? 0 : TAR_BLOCK_SIZE - remainder;
  const padding = Buffer.alloc(paddingLength, 0);
  const eofBlocks = Buffer.alloc(TAR_BLOCK_SIZE * 2, 0);

  const tarBuffer = Buffer.concat([header, data, padding, eofBlocks]);
  return zlib.gzipSync(tarBuffer);
}
