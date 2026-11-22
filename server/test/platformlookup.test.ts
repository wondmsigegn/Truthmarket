import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseListingLink, parseTelegramPage, parseTelegramPreviewViews, safeTelegramAvatar } from '../src/services/platformLookup';

// These use small HTML snippets written from the known shape of Telegram's public pages. They check our parsing only;
// they do not prove Telegram still serves this shape. Run a real lookup after deploying (see TEST_RESULTS.md).
describe('platformLookup (fixtures, not live pages)', () => {
  it('reads the platform and username from links', () => {
    assert.deepEqual(parseListingLink('https://t.me/Aware_Channel'), { platform: 'telegram', handle: 'aware_channel' });
    assert.deepEqual(parseListingLink('t.me/s/my_channel'), { platform: 'telegram', handle: 'my_channel' });
    assert.deepEqual(parseListingLink('https://www.youtube.com/@Some.Name'), { platform: 'youtube', handle: 'some.name' });
    assert.deepEqual(parseListingLink('instagram.com/some_user/'), { platform: 'instagram', handle: 'some_user' });
    assert.deepEqual(parseListingLink('https://www.tiktok.com/@some.user?lang=en'), { platform: 'tiktok', handle: 'some.user' });
    assert.deepEqual(parseListingLink('https://facebook.com/SomePage.Official'), { platform: 'facebook', handle: 'somepage.official' });
  });
  it('refuses links it cannot trust or understand', () => {
    for (const bad of ['', 'hello', 'https://t.me/+AbCdEf12345', 'https://t.me/joinchat/xyz', 'ftp://t.me/abcde', 'https://evil.com/t.me/abcde',
      'https://user:pw@t.me/abcde', 'https://instagram.com/p/ABC123', 'https://tiktok.com/video/123', 'javascript:alert(1)', 'https://t.me/ab']) {
      assert.equal(parseListingLink(bad), null, bad);
    }
  });
  it('parses a channel page', () => {
    const html = `<meta property="og:title" content="Addis &amp; News"><meta property="og:image" content="https://cdn4.cdn-telegram.org/file/x.jpg">
      <div class="tgme_page_extra">12 345 subscribers</div>`;
    assert.deepEqual(parseTelegramPage(html), { title: 'Addis & News', avatarUrl: 'https://cdn4.cdn-telegram.org/file/x.jpg', subscribers: 12345 });
  });
  it('does not treat a person, bot or missing page as a channel', () => {
    assert.equal(parseTelegramPage('<div class="tgme_page_extra">@someone</div>'), null);
    assert.equal(parseTelegramPage('<html>nothing</html>'), null);
  });
  it('only keeps pictures from Telegram hosts over https', () => {
    assert.equal(safeTelegramAvatar('http://cdn1.telesco.pe/a.jpg'), undefined);
    assert.equal(safeTelegramAvatar('https://evil.example/a.jpg'), undefined);
    assert.equal(safeTelegramAvatar('https://telegram.org/img/t_logo.png'), undefined);
    assert.equal(safeTelegramAvatar('https://cdn1.telesco.pe/file/a.jpg'), 'https://cdn1.telesco.pe/file/a.jpg');
  });
  it('averages the views of the last posts', () => {
    const html = ['1.2K', '800', '3.8K'].map((v) => `<span class="tgme_widget_message_views">${v}</span>`).join('');
    assert.equal(parseTelegramPreviewViews(html), Math.round((1200 + 800 + 3800) / 3));
    assert.equal(parseTelegramPreviewViews('<html></html>'), undefined);
  });
});
