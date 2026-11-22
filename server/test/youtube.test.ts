import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseListingLink, parseYoutubeChannel } from '../src/services/platformLookup';

// Fixtures written from the documented shape of the YouTube Data API v3 answer. They check our parsing only, not the live API.
const NOW = Date.parse('2026-11-22T00:00:00Z');
const good = {
  items: [{
    snippet: { title: 'Addis Tech', customUrl: '@AddisTech', publishedAt: '2024-11-22T00:00:00Z', thumbnails: { high: { url: 'https://yt3.ggpht.com/abc=s800' } } },
    statistics: { subscriberCount: '12500', viewCount: '2000000', videoCount: '400' },
  }],
};

describe('parseYoutubeChannel (fixtures, not the live API)', () => {
  it('reads subscribers, average views, age, handle and picture', () => {
    const r = parseYoutubeChannel(good, NOW);
    assert.ok(r && r !== 'hidden');
    assert.equal(r.subscribers, 12500);
    assert.equal(r.avgViews, 5000);
    assert.equal(r.ageMonths, 24);
    assert.equal(r.handle, 'addistech');
    assert.equal(r.avatarUrl, 'https://yt3.ggpht.com/abc=s800');
  });
  it('drops pictures from other hosts', () => {
    const r = parseYoutubeChannel({ items: [{ snippet: { title: 'x', thumbnails: { high: { url: 'https://evil.example/a.jpg' } } }, statistics: { subscriberCount: '5', videoCount: '0' } }] }, NOW);
    assert.ok(r && r !== 'hidden');
    assert.equal(r.avatarUrl, undefined);
    assert.equal(r.avgViews, undefined);
  });
  it('handles hidden counts and missing channels', () => {
    assert.equal(parseYoutubeChannel({ items: [{ statistics: { hiddenSubscriberCount: true } }] }, NOW), 'hidden');
    assert.equal(parseYoutubeChannel({ items: [] }, NOW), null);
    assert.equal(parseYoutubeChannel(null, NOW), null);
  });
  it('keeps the case of a channel id in a link', () => {
    assert.deepEqual(parseListingLink('https://www.youtube.com/channel/UCabcdefghijklmnopqrstUV'), { platform: 'youtube', handle: 'UCabcdefghijklmnopqrstUV' });
    assert.deepEqual(parseListingLink('https://www.youtube.com/@Some.Name'), { platform: 'youtube', handle: 'some.name' });
  });
});
