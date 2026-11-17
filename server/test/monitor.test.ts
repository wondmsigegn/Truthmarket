import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { scrub } from '../src/services/monitor';

describe('error report scrubbing', () => {
  it('masks tokens, emails, long numbers and secrets in query strings before anything leaves the server', () => {
    const s = scrub('fail for abebe@example.com with Bearer abc.def-123 phone 251911223344 url?token=XYZ&key=K1 ok 12345');
    assert.ok(!s.includes('abebe@example.com') && !s.includes('abc.def-123') && !s.includes('251911223344') && !s.includes('XYZ') && !s.includes('K1'));
    assert.ok(s.includes('12345'), 'short numbers are kept');
  });
});
