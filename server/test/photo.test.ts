import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decodeJpegDataUrl, faviconUrl } from '../src/services/photo';

const jpeg = (n: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 1), Buffer.from([0xff, 0xd9])]);
const url = (b: Buffer, mime = 'image/jpeg') => `data:${mime};base64,${b.toString('base64')}`;

describe('photo helpers', () => {
  it('accepts a small real JPEG', () => {
    const out = decodeJpegDataUrl(url(jpeg(500)));
    assert.ok(out && out.length === 506);
  });
  it('rejects other types, wrong bytes, tiny and huge files', () => {
    assert.equal(decodeJpegDataUrl(url(jpeg(500), 'image/png')), null);
    assert.equal(decodeJpegDataUrl(url(Buffer.from('<svg onload=alert(1)>'.repeat(20)))), null);
    assert.equal(decodeJpegDataUrl(url(jpeg(10))), null);
    assert.equal(decodeJpegDataUrl(url(jpeg(70_000))), null);
    assert.equal(decodeJpegDataUrl(url(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(500, 1)]))), null);
    assert.equal(decodeJpegDataUrl(undefined), null);
    assert.equal(decodeJpegDataUrl('data:image/jpeg;base64,@@@'), null);
  });
  it('builds a logo address only for valid domains', () => {
    assert.equal(faviconUrl('example.com'), 'https://www.google.com/s2/favicons?domain=example.com&sz=128');
    assert.equal(faviconUrl('shop.addis-news.et'), 'https://www.google.com/s2/favicons?domain=shop.addis-news.et&sz=128');
    assert.equal(faviconUrl('localhost'), null);
    assert.equal(faviconUrl('evil.com/../x?y=1'), null);
    assert.equal(faviconUrl('a b.com'), null);
  });
});
