import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useI18n, type Lang } from '../i18n/I18nContext';

interface Copy {
  title: string;
  notice: string;
  sections: { heading: string; points: string[] }[];
  privacy: string;
}

/**
 * TEMPLATE. These terms describe how Truth Market works today (escrow, fees, KYC, disputes). They are a starting point and are
 * NOT legal advice: have a lawyer licensed in Ethiopia review and adapt them before you launch to the public.
 */
const COPY: Record<Lang, Copy> = {
  en: {
    title: 'Terms of Service',
    notice: 'Draft template: to be reviewed by a qualified lawyer before public launch.',
    sections: [
      { heading: '1. What Truth Market is', points: ['Truth Market is a marketplace where people buy and sell social media accounts, channels, websites and web apps. We are an intermediary: we hold the buyer’s payment in escrow until the sale is confirmed. We are not the owner of any listing.'] },
      { heading: '2. Your account', points: ['You must give true details and keep your password and codes private. You are responsible for what happens under your account.', 'Sellers must complete ID verification (KYC) before they can list. We may refuse or remove any account or listing that breaks these terms.'] },
      { heading: '3. Fees', points: ['The price shown to a buyer is the final price they pay, and it includes Truth Market’s service charge. The amount shown to a seller is exactly what they receive when the sale is completed. The service charge on a completed sale is not refunded.'] },
      { heading: '4. How a sale works', points: ['The buyer pays through the Truth Market checkout. The money is held in escrow. The seller hands over the account or site. The buyer confirms, or the confirmation period ends, and the money is released to the seller’s wallet. Never pay or be paid outside the checkout.'] },
      { heading: '5. Problems and refunds', points: ['If something is wrong, the buyer opens a dispute before the money is released. We review the evidence from both sides and decide: release to the seller or refund the buyer. Our decision is final inside Truth Market, and does not remove your rights under the law.'] },
      { heading: '6. Withdrawals', points: ['Sellers can withdraw their released balance to a verified bank or mobile-money account. We may delay or refuse a withdrawal that looks fraudulent or that breaks the law.'] },
      { heading: '7. Rules for listings', points: ['List only what you own and may sell. Do not misrepresent followers, income or ownership. Do not list stolen, hacked or illegal accounts. Platforms may forbid selling accounts, and you must check each platform’s rules; the risk is yours.'] },
      { heading: '8. Our responsibility', points: ['We work to keep the service safe and available, but we cannot promise it will never be interrupted. To the extent the law allows, we are not responsible for losses caused by the platforms the accounts live on (for example a suspended account), or by things outside our control.'] },
      { heading: '9. Changes and contact', points: ['We may update these terms; the date of the latest version is on this page, and using the service after a change means you accept it. Questions can be sent to the support contact shown on the site.'] },
    ],
    privacy: 'Privacy Policy',
  },
  am: {
    title: 'የአገልግሎት ደንቦች',
    notice: 'ረቂቅ ናሙና፦ ለሕዝብ ከመከፈቱ በፊት ብቃት ባለው ጠበቃ መታየት አለበት።',
    sections: [
      { heading: '1. Truth Market ምንድን ነው', points: ['Truth Market ሰዎች የማኅበራዊ ሚዲያ አካውንቶችን፣ ቻናሎችን፣ ድረ-ገጾችንና የድር መተግበሪያዎችን የሚገዙበትና የሚሸጡበት ገበያ ነው። እኛ አስታራቂ ነን፤ ሽያጩ እስኪረጋገጥ የገዢውን ክፍያ በኤስክሮ እንይዛለን። የማናቸውም ዝርዝር ባለቤት አይደለንም።'] },
      { heading: '2. አካውንትዎ', points: ['እውነተኛ መረጃ መስጠትና የይለፍ ቃልዎን እና ኮዶችዎን በሚስጥር መያዝ አለብዎት። በአካውንትዎ ለሚደረገው ሁሉ እርስዎ ተጠያቂ ነዎት።', 'ሻጮች ከመዘርዘራቸው በፊት የመታወቂያ ማረጋገጫ (KYC) ማጠናቀቅ አለባቸው። ደንቦቹን የሚጥስ ማንኛውንም አካውንት ወይም ዝርዝር ልንከለክል ወይም ልናስወግድ እንችላለን።'] },
      { heading: '3. ክፍያዎች', points: ['ለገዢ የሚታየው ዋጋ የሚከፍሉት የመጨረሻ ዋጋ ነው፤ የTruth Market የአገልግሎት ክፍያን ያካትታል። ለሻጭ የሚታየው መጠን ሽያጩ ሲጠናቀቅ በትክክል የሚቀበሉት ነው። በተጠናቀቀ ሽያጭ ላይ የተከፈለ የአገልግሎት ክፍያ አይመለስም።'] },
      { heading: '4. ሽያጭ እንዴት ይከናወናል', points: ['ገዢው በTruth Market ቼክአውት ይከፍላል። ገንዘቡ በኤስክሮ ይያዛል። ሻጩ አካውንቱን ወይም ድረ-ገጹን ያስረክባል። ገዢው ያረጋግጣል፣ ወይም የማረጋገጫው ጊዜ ያበቃል፣ ከዚያም ገንዘቡ ወደ ሻጩ ዋሌት ይለቀቃል። ከቼክአውት ውጭ በፍጹም አይክፈሉ ወይም አይቀበሉ።'] },
      { heading: '5. ችግሮችና ተመላሾች', points: ['ችግር ካለ ገዢው ገንዘቡ ከመለቀቁ በፊት ክርክር ይከፍታል። የሁለቱንም ወገን ማስረጃ ተመልክተን እንወስናለን፦ ለሻጩ መልቀቅ ወይም ለገዢው መመለስ። ውሳኔያችን በTruth Market ውስጥ የመጨረሻ ነው፤ በሕግ ያለዎትን መብት አያስቀርም።'] },
      { heading: '6. ገንዘብ ማውጣት', points: ['ሻጮች የተለቀቀ ቀሪ ሂሳባቸውን ወደ የተረጋገጠ ባንክ ወይም የሞባይል ገንዘብ አካውንት ማውጣት ይችላሉ። አጭበርባሪ የሚመስል ወይም ሕግን የሚጥስ ገንዘብ ማውጣትን ልናዘገይ ወይም ልንከለክል እንችላለን።'] },
      { heading: '7. የዝርዝር ደንቦች', points: ['የሚሸጡት የራስዎ የሆነና መሸጥ የሚፈቀድልዎትን ብቻ ይዘርዝሩ። ተከታዮችን፣ ገቢንና ባለቤትነትን አያጣምሙ። የተሰረቁ፣ የተጠለፉ ወይም ሕገ-ወጥ አካውንቶችን አይዘርዝሩ። መድረኮች አካውንት መሸጥን ሊከለክሉ ይችላሉ፤ የእያንዳንዱን መድረክ ደንብ መፈተሽ አለብዎት፤ አደጋው የእርስዎ ነው።'] },
      { heading: '8. የእኛ ኃላፊነት', points: ['አገልግሎቱን ደህንነቱ የተጠበቀና ክፍት ለማድረግ እንሠራለን፤ ነገር ግን መቼም እንደማይቋረጥ ቃል መግባት አንችልም። ሕግ በሚፈቅደው መጠን፣ አካውንቶቹ በሚገኙባቸው መድረኮች (ለምሳሌ የታገደ አካውንት) ወይም ከቁጥጥራችን ውጭ በሆኑ ነገሮች ለሚደርስ ኪሳራ ተጠያቂ አይደለንም።'] },
      { heading: '9. ለውጦችና ግንኙነት', points: ['ደንቦቹን ልናሻሽል እንችላለን፤ የመጨረሻው ስሪት ቀን በዚህ ገጽ ላይ ነው፤ ከለውጥ በኋላ አገልግሎቱን መጠቀም መቀበልዎን ያሳያል። ጥያቄዎችን በድረ-ገጹ ላይ ወደሚታየው የድጋፍ አድራሻ መላክ ይችላሉ።'] },
    ],
    privacy: 'የግላዊነት መመሪያ',
  },
};

export default function TermsOfService() {
  const { lang } = useI18n();
  const c = COPY[lang];
  useEffect(() => {
    const prev = document.title;
    document.title = `${c.title} | Truth Market`;
    return () => { document.title = prev; };
  }, [c.title]);
  return (
    <main lang={lang} className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-extrabold tracking-tight">{c.title}</h1>
      <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">{c.notice}</p>
      {c.sections.map((s) => (
        <section key={s.heading} className="mt-6">
          <h2 className="text-lg font-bold">{s.heading}</h2>
          {s.points.map((p) => <p key={p} className="mt-2 text-sm leading-relaxed text-slate-700">{p}</p>)}
        </section>
      ))}
      <p className="mt-8 text-sm"><Link to="/privacy" className="font-semibold text-blue-700 underline">{c.privacy}</Link></p>
    </main>
  );
}
