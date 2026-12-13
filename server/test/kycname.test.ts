import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { namesMatch } from '../src/services/kycService';

describe('National ID name must match the account name', () => {
  it('accepts the same name, any case, any word order, extra names on the ID', () => {
    assert.equal(namesMatch('Biruk', 'Biruk Sisay Tadesse'), true);
    assert.equal(namesMatch('biruk  sisay', 'SISAY, Biruk'), true);
    assert.equal(namesMatch('ብሩክ', 'ብሩክ ሳሙኤል'), true);
  });
  it('rejects a different name, a different script and an empty name', () => {
    assert.equal(namesMatch('Biruk', 'Dawit Sisay'), false);
    assert.equal(namesMatch('ብሩክ', 'Biruk'), false);
    assert.equal(namesMatch('', 'Biruk'), false);
    assert.equal(namesMatch('Biruk', ''), false);
  });
});
