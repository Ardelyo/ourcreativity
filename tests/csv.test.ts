import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../tools/csv.mjs';

test('parseCsv: kutip, koma di dalam kutip, kutip ganda, baris baru, CRLF', () => {
  assert.deepEqual(parseCsv('link,judul\nhttps://x/1,"Satu, dua"\r\nhttps://x/2,"Ada ""kutip"""\n'), [
    ['link', 'judul'], ['https://x/1', 'Satu, dua'], ['https://x/2', 'Ada "kutip"'],
  ]);
  assert.deepEqual(parseCsv('a,"baris\nbaru"'), [['a', 'baris\nbaru']]);
  assert.deepEqual(parseCsv('\n\n'), []);
});
