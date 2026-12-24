const SHARE_URL = 'https://www.truthmarket.dev';

export async function shareTruthMarket(t: (s: string) => string): Promise<void> {
  const text = t('Truth Market - buy and sell social accounts and websites in Ethiopia safely, in birr, with escrow protection. (Beta test, no real money yet.) Try it:');
  const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
  try {
    if (nav.share) {
      await nav.share({ title: 'Truth Market', text, url: SHARE_URL });
      return;
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text + ' ' + SHARE_URL);
    window.alert(t('Link copied!'));
  } catch {
    window.prompt('Truth Market', text + ' ' + SHARE_URL);
  }
}
