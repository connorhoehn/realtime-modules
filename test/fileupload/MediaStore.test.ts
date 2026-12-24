import { createHash } from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import type { AddressInfo } from 'net';
import * as os from 'os';
import * as path from 'path';
import { Readable } from 'stream';
import { FolderMediaStore, normalizeMediaKey } from '../../src/fileupload/MediaStore';
import { createMediaHandler, parseByteRange } from '../../src/fileupload/serveMedia';

const read = async (s: NodeJS.ReadableStream | null): Promise<Buffer> => {
  const parts: Buffer[] = [];
  for await (const c of s as AsyncIterable<Buffer>) parts.push(Buffer.from(c));
  return Buffer.concat(parts);
};

const tmpStore = () => new FolderMediaStore({ baseDir: fs.mkdtempSync(path.join(os.tmpdir(), 'media-')) });
const bytes = Buffer.from('0123456789abcdefghij');
const sha = createHash('sha256').update(bytes).digest('hex');

describe('FolderMediaStore', () => {
  it('stores the same bytes once, whether given as a buffer or a stream', async () => {
    const store = tmpStore();
    const a = await store.put(bytes, { type: 'model/gltf-binary' });
    const b = await store.put(Readable.from([bytes.subarray(0, 7), bytes.subarray(7)]));
    expect(a).toMatchObject({ sha256: sha, size: 20, created: true, type: 'model/gltf-binary' });
    expect(b).toMatchObject({ sha256: sha, size: 20, created: false, type: 'model/gltf-binary' });
    const shard = path.join(store.baseDir, 'blobs', sha.slice(0, 2));
    expect(fs.readdirSync(shard).filter((f) => !f.endsWith('.json'))).toEqual([sha]);
    expect(fs.readdirSync(path.join(store.baseDir, 'tmp'))).toEqual([]);
    expect(await store.stat(sha)).toEqual({ sha256: sha, size: 20, type: 'model/gltf-binary' });
  });

  it('rejects over the cap and leaves nothing behind', async () => {
    const store = tmpStore();
    await expect(store.put(bytes, { maxBytes: 5 })).rejects.toMatchObject({ code: 'TOO_LARGE' });
    expect(await store.stat(sha)).toBeNull();
    expect(fs.readdirSync(path.join(store.baseDir, 'tmp'))).toEqual([]);
  });

  it('reads whole objects and inclusive ranges, and refuses ranges outside the object', async () => {
    const store = tmpStore();
    await store.put(bytes);
    expect((await read(await store.open(sha))).toString()).toBe('0123456789abcdefghij');
    expect((await read(await store.open(sha, { start: 2, end: 5 }))).toString()).toBe('2345');
    expect((await read(await store.open(sha, { start: 15 }))).toString()).toBe('fghij');
    await expect(store.open(sha, { start: 5, end: 20 })).rejects.toMatchObject({ code: 'BAD_RANGE' });
    await expect(store.open(sha, { start: 6, end: 5 })).rejects.toMatchObject({ code: 'BAD_RANGE' });
    expect(await store.open('0'.repeat(64))).toBeNull();
  });

  it('links logical keys to content and lists them by prefix', async () => {
    const store = tmpStore();
    const cup = await store.put(Buffer.from('cup'), { key: 'assets/models/cup/cup.glb', type: 'model/gltf-binary' });
    const mug = await store.put(Buffer.from('mug'), { key: 'assets/models/mug.glb' });
    await store.link('audio/takes/line-1.wav', mug.sha256);
    expect(await store.resolve('assets/models/cup/cup.glb')).toBe(cup.sha256);
    expect((await store.list('assets/models/')).map((e) => e.key)).toEqual(['assets/models/cup/cup.glb', 'assets/models/mug.glb']);
    expect((await store.list()).length).toBe(3);
    expect((await store.list('audio'))[0]).toEqual({ key: 'audio/takes/line-1.wav', sha256: mug.sha256, size: 3, type: 'application/octet-stream' });
    await store.link('assets/models/mug.glb', cup.sha256);
    expect(await store.resolve('assets/models/mug.glb')).toBe(cup.sha256);
    await expect(store.link('x.glb', 'f'.repeat(64))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(store.link('../escape', cup.sha256)).rejects.toMatchObject({ code: 'BAD_KEY' });
    expect(normalizeMediaKey('a/./b')).toBeNull();
    expect(await store.url(cup.sha256)).toBe(`/media/${cup.sha256}`);
  });
});

describe('createMediaHandler', () => {
  let server: http.Server;
  let base: string;
  const store = tmpStore();

  beforeAll(async () => {
    await store.put(bytes, { type: 'video/mp4' });
    const handler = createMediaHandler(store);
    server = http.createServer((req, res) => { void handler(req, res); });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/media/`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const get = (id: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
      http.get(base + id, { headers }, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body }));
      }).on('error', reject);
    });

  it('serves the whole object with 200 and the stored type', async () => {
    const r = await get(sha);
    expect(r.status).toBe(200);
    expect(r.body).toBe('0123456789abcdefghij');
    expect(r.headers['content-type']).toBe('video/mp4');
    expect(r.headers['accept-ranges']).toBe('bytes');
    expect(r.headers['content-length']).toBe('20');
  });

  it('serves ranges with 206 and Content-Range', async () => {
    const r = await get(sha, { Range: 'bytes=4-7' });
    expect(r.status).toBe(206);
    expect(r.body).toBe('4567');
    expect(r.headers['content-range']).toBe('bytes 4-7/20');
    expect(r.headers['content-length']).toBe('4');
    const tail = await get(sha, { Range: 'bytes=-3' });
    expect([tail.status, tail.body, tail.headers['content-range']]).toEqual([206, 'hij', 'bytes 17-19/20']);
    const open = await get(sha, { Range: 'bytes=18-' });
    expect([open.status, open.body]).toEqual([206, 'ij']);
  });

  it('answers 416 for an unsatisfiable range, 404 for unknown and 400 for a bad id', async () => {
    const r = await get(sha, { Range: 'bytes=20-30' });
    expect(r.status).toBe(416);
    expect(r.headers['content-range']).toBe('bytes */20');
    expect((await get('a'.repeat(64))).status).toBe(404);
    expect((await get('not-a-sha')).status).toBe(400);
  });

  it('answers 304 for a matching ETag', async () => {
    expect((await get(sha, { 'If-None-Match': `"${sha}"` })).status).toBe(304);
  });

  it('parses ranges per RFC 9110', () => {
    expect(parseByteRange(undefined, 10)).toBeNull();
    expect(parseByteRange('bytes=0-0,5-6', 10)).toBeNull();
    expect(parseByteRange('bytes=3-100', 10)).toEqual({ start: 3, end: 9 });
    expect(parseByteRange('bytes=10-', 10)).toBe('unsatisfiable');
  });
});
