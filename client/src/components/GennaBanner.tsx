import { useState } from 'react';
import './GennaBanner.css';

// Holiday greeting for Genna. It removes itself after two weeks (end of 16 January 2027, Ethiopia time).
const ENDS = Date.parse('2027-01-16T23:59:59+03:00');
const KEY = 'tm-genna-closed';

// Fixed decorative markup written here: no user or server data goes into it.
const ART = `<svg class="genna-bg" viewBox="0 0 360 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle class="tw" cx="169" cy="23" r="1.3" style="animation-delay:2.0s"/><circle class="tw" cx="41" cy="72" r="0.9" style="animation-delay:1.1s"/><circle class="tw" cx="33" cy="68" r="0.9" style="animation-delay:0.1s"/><circle class="tw" cx="226" cy="57" r="0.9" style="animation-delay:0.7s"/><circle class="tw" cx="286" cy="58" r="0.9" style="animation-delay:2.5s"/><circle class="tw" cx="67" cy="32" r="1.8" style="animation-delay:1.9s"/><circle class="tw" cx="35" cy="77" r="1.8" style="animation-delay:1.2s"/><circle class="tw" cx="117" cy="9" r="1.8" style="animation-delay:2.6s"/><circle class="tw" cx="152" cy="57" r="0.9" style="animation-delay:1.6s"/><circle class="tw" cx="296" cy="43" r="1.8" style="animation-delay:2.4s"/><circle class="tw" cx="96" cy="17" r="1.8" style="animation-delay:1.7s"/><circle class="tw" cx="100" cy="51" r="0.9" style="animation-delay:1.6s"/><circle class="tw" cx="36" cy="76" r="0.9" style="animation-delay:1.9s"/><circle class="tw" cx="258" cy="91" r="1.8" style="animation-delay:1.3s"/><circle class="tw" cx="164" cy="63" r="1.8" style="animation-delay:2.8s"/><circle class="tw" cx="189" cy="42" r="0.9" style="animation-delay:2.4s"/><circle class="tw" cx="128" cy="14" r="1.8" style="animation-delay:0.9s"/><circle class="tw" cx="257" cy="47" r="1.8" style="animation-delay:1.3s"/><circle class="tw" cx="315" cy="13" r="0.9" style="animation-delay:1.5s"/><circle class="tw" cx="88" cy="100" r="1.3" style="animation-delay:0.5s"/><circle class="tw" cx="254" cy="57" r="0.9" style="animation-delay:2.9s"/><circle class="tw" cx="43" cy="101" r="1.8" style="animation-delay:1.7s"/><circle class="tw" cx="164" cy="47" r="1.8" style="animation-delay:1.1s"/><circle class="tw" cx="258" cy="78" r="1.3" style="animation-delay:0.2s"/><circle class="tw" cx="51" cy="38" r="1.3" style="animation-delay:2.1s"/><circle class="tw" cx="37" cy="11" r="1.8" style="animation-delay:2.1s"/><circle class="tw" cx="335" cy="77" r="1.8" style="animation-delay:2.5s"/><circle class="tw" cx="149" cy="95" r="1.3" style="animation-delay:2.7s"/><circle class="tw" cx="181" cy="6" r="1.3" style="animation-delay:1.1s"/><circle class="tw" cx="316" cy="18" r="1.3" style="animation-delay:0.2s"/><circle class="tw" cx="151" cy="20" r="1.8" style="animation-delay:0.7s"/><circle class="tw" cx="204" cy="67" r="0.9" style="animation-delay:0.5s"/><circle class="tw" cx="209" cy="74" r="1.3" style="animation-delay:2.7s"/><circle class="tw" cx="224" cy="74" r="1.3" style="animation-delay:2.1s"/></svg><svg class="genna-side" viewBox="0 0 64 110" aria-hidden="true"><polygon points="32.0,7.0 35.8,24.8 51.1,14.9 41.2,30.2 59.0,34.0 41.2,37.8 51.1,53.1 35.8,43.2 32.0,61.0 28.2,43.2 12.9,53.1 22.8,37.8 5.0,34.0 22.8,30.2 12.9,14.9 28.2,24.8" fill="#F3C98B"/><circle cx="32" cy="34" r="6" fill="#fff6df"/><path d="M12 100h40" stroke="#F3C98B" stroke-width="3" stroke-linecap="round"/><g><rect x="20" y="78" width="7" height="22" rx="2" fill="#f4e6c8"/><path class="fl" style="animation-delay:0s" d="M23.5 65c4 5 4 10 0 11c-4-1-4-6 0-11z" fill="#FFC857"/></g><g><rect x="37" y="70" width="7" height="30" rx="2" fill="#f4e6c8"/><path class="fl" style="animation-delay:0.5s" d="M40.5 57c4 5 4 10 0 11c-4-1-4-6 0-11z" fill="#FFC857"/></g></svg><div class="genna-text"><p class="genna-am">መልካም ገና!</p><p class="genna-en">Happy Christmas</p><p class="genna-sub">ከTruth Market ቤተሰብ · በዓሉ የሰላም ይሁንልዎ</p></div>`;

const wasClosed = (): boolean => {
  try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; }
};

export default function GennaBanner() {
  const [closed, setClosed] = useState(wasClosed);
  if (closed || Date.now() > ENDS) return null;
  const close = () => {
    setClosed(true);
    try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ }
  };
  return (
    <aside className="genna" aria-label="Happy Christmas">
      <div className="contents" dangerouslySetInnerHTML={{ __html: ART }} />
      <button type="button" className="genna-x" onClick={close} aria-label="Close">×</button>
    </aside>
  );
}
