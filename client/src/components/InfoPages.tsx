import { Link } from 'react-router-dom';
import { useI18n, type Lang } from '../i18n/I18nContext';

/* tm-infopages: public information pages (How it works, FAQ, Trust, Refunds, Disputes, Contact).
   No prices, fees or commission numbers are shown here on purpose: fees are shown at checkout. */

export type InfoKey = 'how' | 'faq' | 'trust' | 'refund' | 'dispute' | 'contact';

interface Block {
  heading: string;
  body?: string;
  points?: string[];
}

interface Page {
  title: string;
  intro: string;
  blocks: Block[];
}

const UPDATED: Record<Lang, string> = {
  en: 'Last updated: 3 December 2026',
  am: 'መጨረሻ የተሻሻለው፦ ታኅሣሥ 3 ቀን 2026',
};

const MORE: Record<Lang, string> = { en: 'More', am: 'ተጨማሪ' };

export const INFO_LINKS: { key: InfoKey; path: string; label: Record<Lang, string> }[] = [
  { key: 'how', path: '/how-it-works', label: { en: 'How it works', am: 'እንዴት ይሰራል' } },
  { key: 'faq', path: '/faq', label: { en: 'FAQ', am: 'ተደጋግመው የሚጠየቁ' } },
  { key: 'trust', path: '/trust', label: { en: 'Trust & Safety', am: 'እምነትና ደህንነት' } },
  { key: 'refund', path: '/refund-policy', label: { en: 'Refund policy', am: 'የገንዘብ መመለስ ፖሊሲ' } },
  { key: 'dispute', path: '/dispute-policy', label: { en: 'Dispute policy', am: 'የክርክር ፖሊሲ' } },
  { key: 'contact', path: '/contact', label: { en: 'Contact', am: 'ያግኙን' } },
];

const COPY: Record<InfoKey, Record<Lang, Page>> = {
  how: {
    en: {
      title: 'How Truth Market works',
      intro:
        'Truth Market is a marketplace in Ethiopian Birr (ETB) where people buy and sell social media accounts, channels, websites and web apps. Payment is held in escrow until the buyer is satisfied, so neither side has to trust the other blindly.',
      blocks: [
        {
          heading: 'If you are buying',
          points: [
            'Browse the marketplace and open a listing to read the details.',
            'Press buy. The full amount you pay, including the service fee, is shown before you pay.',
            'You pay through the secure Chapa checkout. We confirm the payment with Chapa on our server before the order moves on.',
            'Your money is held in escrow and the seller is told to hand over the account or website.',
            'You check what you received. If everything is as described, you confirm. If not, you open a dispute.',
            'The seller is paid only after you confirm or after an administrator decides. Money is never released just because time has passed.',
          ],
        },
        {
          heading: 'If you are selling',
          points: [
            'Verify your identity once (National ID, phone number and an SMS code). Only verified sellers can sell.',
            'Create a listing and type the price you want to receive. That is the amount you get.',
            'When a buyer pays, you hand over the account or website as agreed in the order chat.',
            'After the buyer confirms (or an administrator decides), the money goes to your wallet. Withdrawals are reviewed by an administrator.',
          ],
        },
        {
          heading: 'Something went wrong?',
          body: 'Open a dispute from the order page, or use Chat with Admin. A real person reviews every dispute.',
        },
      ],
    },
    am: {
      title: 'Truth Market እንዴት ይሰራል',
      intro:
        'Truth Market ሰዎች የማህበራዊ ሚዲያ አካውንቶችን፣ ቻናሎችን፣ ድረ-ገጾችንና የድር መተግበሪያዎችን በኢትዮጵያ ብር (ETB) የሚገዙበትና የሚሸጡበት ገበያ ነው። ገዢው እስኪረካ ድረስ ክፍያው በescrow ተይዞ ይቆያል፤ ስለዚህ ሁለቱም ወገኖች በጭፍን መተማመን አያስፈልጋቸውም።',
      blocks: [
        {
          heading: 'ገዢ ከሆኑ',
          points: [
            'ገበያውን ይመልከቱ፤ ዝርዝሩን ለማንበብ አንድ ዝርዝር ይክፈቱ።',
            '"ግዛ" ይጫኑ። የአገልግሎት ክፍያን ጨምሮ የሚከፍሉት ጠቅላላ መጠን ከመክፈልዎ በፊት ይታያል።',
            'በደህንነቱ የተጠበቀው የChapa ገጽ ይከፍላሉ። ትዕዛዙ ወደ ቀጣዩ ደረጃ ከመሄዱ በፊት ክፍያውን በሰርቨራችን ከChapa ጋር እናረጋግጣለን።',
            'ገንዘብዎ በescrow ይያዛል፤ ሻጩም አካውንቱን ወይም ድረ-ገጹን እንዲያስረክብ ይነገረዋል።',
            'የተቀበሉትን ይፈትሻሉ። ሁሉም እንደተገለጸው ከሆነ ያረጋግጣሉ፤ ካልሆነ ክርክር ይከፍታሉ።',
            'ሻጩ የሚከፈለው እርስዎ ሲያረጋግጡ ወይም አስተዳዳሪ ሲወስን ብቻ ነው። ጊዜ በማለፉ ብቻ ገንዘብ በፍጹም አይለቀቅም።',
          ],
        },
        {
          heading: 'ሻጭ ከሆኑ',
          points: [
            'ማንነትዎን አንድ ጊዜ ያረጋግጡ (ብሔራዊ መታወቂያ፣ ስልክ ቁጥርና የSMS ኮድ)። መሸጥ የሚችሉት የተረጋገጡ ሻጮች ብቻ ናቸው።',
            'ዝርዝር ይፍጠሩ፤ ለመቀበል የሚፈልጉትን ዋጋ ይጻፉ። የሚያገኙት ይህንኑ መጠን ነው።',
            'ገዢው ሲከፍል በትዕዛዙ ውይይት በተስማማችሁት መሠረት አካውንቱን ወይም ድረ-ገጹን ያስረክባሉ።',
            'ገዢው ካረጋገጠ በኋላ (ወይም አስተዳዳሪ ከወሰነ በኋላ) ገንዘቡ ወደ ቦርሳዎ ይገባል። ገንዘብ ማውጣት በአስተዳዳሪ ይገመገማል።',
          ],
        },
        {
          heading: 'ችግር ተፈጠረ?',
          body: 'ከትዕዛዙ ገጽ ክርክር ይክፈቱ፣ ወይም "ከአስተዳዳሪ ጋር ተወያዩ" ይጠቀሙ። እያንዳንዱን ክርክር ሰው ይገመግመዋል።',
        },
      ],
    },
  },
  faq: {
    en: {
      title: 'Frequently asked questions',
      intro: 'Short answers to the questions we hear most.',
      blocks: [
        {
          heading: 'Is my money safe?',
          body: 'Your payment is held in escrow in the Truth Market system until the handover is confirmed. Payments are checked with Chapa on our server, and money is never released only because time passed. Please also read "Trust & Safety" for the limits of this protection.',
        },
        { heading: 'Which currency do you use?', body: 'Ethiopian Birr (ETB).' },
        {
          heading: 'How do I pay?',
          body: 'Through the hosted Chapa checkout. Card and mobile money details are handled by Chapa, not by Truth Market.',
        },
        {
          heading: 'Who can sell?',
          body: 'Only sellers who completed identity verification. Buyers are not asked for an ID.',
        },
        {
          heading: 'What if the seller does not deliver, or the account is not as described?',
          body: 'Open a dispute from the order page. An administrator reviews the chat, screenshots and receipts and decides on a refund or release.',
        },
        {
          heading: 'Can I get a refund?',
          body: 'Yes, when a dispute shows the order was not delivered as described. Refunds are always approved by an administrator. See the Refund policy.',
        },
        {
          heading: 'Are account sales allowed by the social platforms?',
          body: 'Some platforms forbid selling accounts. Check each platform’s rules before you buy or sell. You are responsible for following them and the law.',
        },
        {
          heading: 'How do I contact support?',
          body: 'Use Chat with Admin in the app, or message our Telegram bot. More options are on the Contact page.',
        },
      ],
    },
    am: {
      title: 'ተደጋግመው የሚጠየቁ ጥያቄዎች',
      intro: 'ብዙ ጊዜ ለምንሰማቸው ጥያቄዎች አጫጭር መልሶች።',
      blocks: [
        {
          heading: 'ገንዘቤ ደህንነቱ የተጠበቀ ነው?',
          body: 'ክፍያዎ ርክክቡ እስኪረጋገጥ ድረስ በTruth Market ሥርዓት ውስጥ በescrow ይያዛል። ክፍያዎች በሰርቨራችን ከChapa ጋር ይረጋገጣሉ፤ ጊዜ በማለፉ ብቻ ገንዘብ በፍጹም አይለቀቅም። የዚህን ጥበቃ ገደቦች ለማወቅ "እምነትና ደህንነት" ገጽን ያንብቡ።',
        },
        { heading: 'የትኛውን ገንዘብ ትጠቀማላችሁ?', body: 'የኢትዮጵያ ብር (ETB)።' },
        {
          heading: 'እንዴት እከፍላለሁ?',
          body: 'በChapa የክፍያ ገጽ። የካርድና የሞባይል ገንዘብ መረጃ የሚያዘው በChapa ነው፣ በTruth Market አይደለም።',
        },
        {
          heading: 'ማን መሸጥ ይችላል?',
          body: 'የማንነት ማረጋገጫ ያጠናቀቁ ሻጮች ብቻ። ገዢዎች መታወቂያ አይጠየቁም።',
        },
        {
          heading: 'ሻጩ ባያስረክብ ወይም አካውንቱ እንደተገለጸው ባይሆንስ?',
          body: 'ከትዕዛዙ ገጽ ክርክር ይክፈቱ። አስተዳዳሪ ውይይቱን፣ ስክሪንሾቶችንና ደረሰኞችን ገምግሞ ገንዘብ መመለስ ወይም መልቀቅ ይወስናል።',
        },
        {
          heading: 'ገንዘቤን መመለስ እችላለሁ?',
          body: 'አዎ፣ ክርክር ትዕዛዙ እንደተገለጸው እንዳልደረሰ ካሳየ። ገንዘብ መመለስ ሁልጊዜ በአስተዳዳሪ ይጸድቃል። "የገንዘብ መመለስ ፖሊሲ" ይመልከቱ።',
        },
        {
          heading: 'የማህበራዊ ሚዲያ መድረኮች አካውንት መሸጥን ይፈቅዳሉ?',
          body: 'አንዳንድ መድረኮች አካውንት መሸጥን ይከለክላሉ። ከመግዛትዎ ወይም ከመሸጥዎ በፊት የእያንዳንዱን መድረክ ደንብ ይመልከቱ። ደንቦቹንና ሕጉን የመከተል ኃላፊነት የእርስዎ ነው።',
        },
        {
          heading: 'ድጋፍ እንዴት አገኛለሁ?',
          body: 'በመተግበሪያው ውስጥ "ከአስተዳዳሪ ጋር ተወያዩ" ይጠቀሙ፣ ወይም ለTelegram ቦታችን ይጻፉ። ሌሎች መንገዶች በ"ያግኙን" ገጽ ላይ አሉ።',
        },
      ],
    },
  },
  trust: {
    en: {
      title: 'Trust & Safety',
      intro: 'What we do to protect buyers and sellers, and what we cannot promise.',
      blocks: [
        {
          heading: 'Verified sellers',
          body: 'Every seller completes an identity check: a National ID photo, a matching phone number and an SMS code. An administrator reviews it by hand. We never approve identity checks automatically.',
        },
        {
          heading: 'Escrow-style payments',
          body: 'Your payment is held in the Truth Market system until the handover is confirmed. Money is not released only because time passed.',
        },
        {
          heading: 'Payments are verified by our server',
          body: 'We never trust a browser message that says "paid". Our server confirms the payment with Chapa and matches the reference, amount and currency before an order is marked paid.',
        },
        {
          heading: 'Human review',
          body: 'Disputes, refunds and withdrawals are decided by administrators, and their actions are written to an audit log.',
        },
        {
          heading: 'Your data',
          body: 'ID photos are encrypted and only opened by authorised reviewers. Read the Privacy Policy for details.',
        },
        {
          heading: 'Honest limits',
          points: [
            'Our escrow is a service operated by Truth Market. It is not a bank account and Truth Market is not a licensed escrow agent.',
            'Some social platforms forbid selling accounts. Following their rules and the law is the responsibility of the buyer and the seller.',
            'Never share your password or one-time codes with anyone, including people who say they work for Truth Market.',
          ],
        },
      ],
    },
    am: {
      title: 'እምነትና ደህንነት',
      intro: 'ገዢዎችንና ሻጮችን ለመጠበቅ የምናደርገውና ቃል መግባት የማንችለው።',
      blocks: [
        {
          heading: 'የተረጋገጡ ሻጮች',
          body: 'እያንዳንዱ ሻጭ የማንነት ማረጋገጫ ያጠናቅቃል፦ የብሔራዊ መታወቂያ ፎቶ፣ የሚመሳሰል ስልክ ቁጥርና የSMS ኮድ። አስተዳዳሪ በእጅ ይገመግመዋል። የማንነት ማረጋገጫን በራስ-ሰር በፍጹም አናጸድቅም።',
        },
        {
          heading: 'እንደ escrow ያሉ ክፍያዎች',
          body: 'ክፍያዎ ርክክቡ እስኪረጋገጥ ድረስ በTruth Market ሥርዓት ውስጥ ይያዛል። ጊዜ በማለፉ ብቻ ገንዘብ አይለቀቅም።',
        },
        {
          heading: 'ክፍያዎች በሰርቨራችን ይረጋገጣሉ',
          body: '"ተከፍሏል" የሚል የአሳሽ መልእክትን በፍጹም አናምንም። ትዕዛዝ እንደተከፈለ ምልክት ከመደረጉ በፊት ሰርቨራችን ክፍያውን ከChapa ጋር አረጋግጦ ማጣቀሻውን፣ መጠኑንና ገንዘቡን ያመሳስላል።',
        },
        {
          heading: 'የሰው ግምገማ',
          body: 'ክርክሮች፣ ገንዘብ መመለስና ገንዘብ ማውጣት በአስተዳዳሪዎች ይወሰናሉ፤ ድርጊታቸውም በኦዲት መዝገብ ይጻፋል።',
        },
        {
          heading: 'የእርስዎ መረጃ',
          body: 'የመታወቂያ ፎቶዎች ይመሰጠራሉ፤ ፈቃድ ባላቸው ገምጋሚዎች ብቻ ይከፈታሉ። ዝርዝሩን በግላዊነት ፖሊሲ ያንብቡ።',
        },
        {
          heading: 'ሐቀኛ ገደቦች',
          points: [
            'escrow የሚባለው በTruth Market የሚሰራ አገልግሎት ነው። የባንክ ሂሳብ አይደለም፤ Truth Market ፈቃድ ያለው escrow ወኪልም አይደለም።',
            'አንዳንድ የማህበራዊ ሚዲያ መድረኮች አካውንት መሸጥን ይከለክላሉ። ደንቦቻቸውንና ሕጉን የመከተል ኃላፊነት የገዢውና የሻጩ ነው።',
            'የይለፍ ቃልዎን ወይም የአንድ ጊዜ ኮዶችን ለማንም አያጋሩ፤ የTruth Market ሠራተኛ ነኝ ለሚሉም ጭምር።',
          ],
        },
      ],
    },
  },
  refund: {
    en: {
      title: 'Refund policy',
      intro: 'When and how buyers can get their money back.',
      blocks: [
        {
          heading: 'When a refund is possible',
          body: 'When an order is not delivered, or what you received is not as described in the listing, and a dispute confirms it.',
        },
        {
          heading: 'How to ask',
          points: [
            'Open a dispute from the order page during the inspection period shown on your order.',
            'Explain what is wrong and add screenshots or receipts where you can.',
          ],
        },
        {
          heading: 'How refunds work',
          points: [
            'Every refund is approved by an administrator. Refunds are never automatic.',
            'After approval the money is sent back to you through the payment channel and recorded in our system. You get a notification.',
            'If the dispute does not support a refund, the administrator explains the decision.',
          ],
        },
        {
          heading: 'Good to know',
          body: 'A refund is only possible while the money is still held in escrow. After you confirm the handover, the order is complete. Payment provider fees may apply as explained at checkout.',
        },
      ],
    },
    am: {
      title: 'የገንዘብ መመለስ ፖሊሲ',
      intro: 'ገዢዎች ገንዘባቸውን መቼና እንዴት መመለስ እንደሚችሉ።',
      blocks: [
        {
          heading: 'ገንዘብ መመለስ መቼ ይቻላል',
          body: 'ትዕዛዝ ሳይደርስ ሲቀር፣ ወይም የተቀበሉት በዝርዝሩ እንደተገለጸው ካልሆነ፣ እና ክርክር ይህንን ካረጋገጠ።',
        },
        {
          heading: 'እንዴት መጠየቅ',
          points: [
            'በትዕዛዝዎ ላይ በሚታየው የፍተሻ ጊዜ ውስጥ ከትዕዛዙ ገጽ ክርክር ይክፈቱ።',
            'ምን እንደተበላሸ ያብራሩ፤ ከቻሉ ስክሪንሾቶችን ወይም ደረሰኞችን ያክሉ።',
          ],
        },
        {
          heading: 'ገንዘብ መመለስ እንዴት ይሰራል',
          points: [
            'ማንኛውም ገንዘብ መመለስ በአስተዳዳሪ ይጸድቃል። ገንዘብ መመለስ በራስ-ሰር በፍጹም አይሆንም።',
            'ከጸደቀ በኋላ ገንዘቡ በክፍያ መንገዱ ተመልሶ ይላክልዎታል፤ በሥርዓታችንም ይመዘገባል። ማሳወቂያ ይደርስዎታል።',
            'ክርክሩ ገንዘብ መመለስን የማይደግፍ ከሆነ አስተዳዳሪው ውሳኔውን ያብራራል።',
          ],
        },
        {
          heading: 'ማወቅ ጥሩ ነው',
          body: 'ገንዘብ መመለስ የሚቻለው ገንዘቡ አሁንም በescrow ሲያዝ ብቻ ነው። ርክክቡን ካረጋገጡ በኋላ ትዕዛዙ ይጠናቀቃል። የክፍያ አቅራቢ ክፍያዎች በክፍያ ጊዜ እንደሚገለጸው ሊተገበሩ ይችላሉ።',
        },
      ],
    },
  },
  dispute: {
    en: {
      title: 'Dispute policy',
      intro: 'How we settle problems between buyers and sellers fairly.',
      blocks: [
        {
          heading: 'Opening a dispute',
          body: 'Either side can open a dispute from the order page while the money is still in escrow. The order is then paused.',
        },
        {
          heading: 'Evidence',
          points: [
            'Both sides can write in the dispute chat and add screenshots or receipts.',
            'Please stay on the platform: do not hand over or accept anything outside the order while a dispute is open.',
          ],
        },
        {
          heading: 'Decision',
          points: [
            'An administrator reads everything and decides: refund the buyer, or release the money to the seller.',
            'The decision and the reason are recorded in the audit log, and both sides are notified.',
          ],
        },
        {
          heading: 'Fair play',
          body: 'False claims, fake screenshots or abuse can lead to a suspended account.',
        },
      ],
    },
    am: {
      title: 'የክርክር ፖሊሲ',
      intro: 'በገዢዎችና በሻጮች መካከል ያሉ ችግሮችን በፍትሐዊ መንገድ እንዴት እንደምንፈታ።',
      blocks: [
        {
          heading: 'ክርክር መክፈት',
          body: 'ገንዘቡ አሁንም በescrow እያለ ከሁለቱም ወገን ማንኛውም ሰው ከትዕዛዙ ገጽ ክርክር መክፈት ይችላል። ከዚያ ትዕዛዙ ይቆማል።',
        },
        {
          heading: 'ማስረጃ',
          points: [
            'ሁለቱም ወገኖች በክርክር ውይይቱ ላይ መጻፍና ስክሪንሾቶችን ወይም ደረሰኞችን ማከል ይችላሉ።',
            'እባክዎ በመድረኩ ላይ ይቆዩ፤ ክርክር ክፍት ሆኖ ሳለ ከትዕዛዙ ውጭ ምንም አያስረክቡ ወይም አይቀበሉ።',
          ],
        },
        {
          heading: 'ውሳኔ',
          points: [
            'አስተዳዳሪ ሁሉንም አንብቦ ይወስናል፦ ለገዢው ገንዘብ መመለስ፣ ወይም ገንዘቡን ለሻጩ መልቀቅ።',
            'ውሳኔውና ምክንያቱ በኦዲት መዝገብ ይመዘገባል፤ ሁለቱም ወገኖች ይነገራቸዋል።',
          ],
        },
        {
          heading: 'ፍትሐዊ አጨዋወት',
          body: 'የውሸት ክሶች፣ የሐሰት ስክሪንሾቶች ወይም ስድብ አካውንት እንዲታገድ ሊያደርጉ ይችላሉ።',
        },
      ],
    },
  },
  contact: {
    en: {
      title: 'Contact us',
      intro: 'We are happy to help. Choose what is easiest for you.',
      blocks: [
        {
          heading: 'In the app',
          body: 'Sign in and open Chat with Admin. This is the fastest way, and the reply arrives as a notification.',
        },
        {
          heading: 'Telegram and WhatsApp',
          points: [
            'Telegram bot: @Truthmarketapp_bot (connect your account in Account > Telegram alerts to get replies there).',
            'Telegram: @wodlabs',
            'WhatsApp: +251 987 811 955',
          ],
        },
        {
          heading: 'Please never send',
          body: 'Your password, one-time codes, or full card details. We will never ask for them.',
        },
      ],
    },
    am: {
      title: 'ያግኙን',
      intro: 'ልንረዳዎ ደስተኞች ነን። ለእርስዎ በጣም ቀላሉን ይምረጡ።',
      blocks: [
        {
          heading: 'በመተግበሪያው ውስጥ',
          body: 'ይግቡና "ከአስተዳዳሪ ጋር ተወያዩ" ይክፈቱ። ይህ ፈጣኑ መንገድ ነው፤ መልሱም በማሳወቂያ ይደርስዎታል።',
        },
        {
          heading: 'Telegram እና WhatsApp',
          points: [
            'የTelegram ቦት፦ @Truthmarketapp_bot (መልሶችን እዚያ ለማግኘት በAccount > Telegram alerts ውስጥ አካውንትዎን ያገናኙ)።',
            'Telegram፦ @wodlabs',
            'WhatsApp፦ +251 987 811 955',
          ],
        },
        {
          heading: 'እባክዎ በፍጹም አይላኩ',
          body: 'የይለፍ ቃልዎን፣ የአንድ ጊዜ ኮዶችን ወይም ሙሉ የካርድ መረጃን። እኛ በፍጹም አንጠይቅም።',
        },
      ],
    },
  },
};

function Section({ block }: { block: Block }) {
  return (
    <section className="mt-6">
      <h2 className="text-xl font-extrabold">{block.heading}</h2>
      {block.body && <p className="mt-2 leading-relaxed text-slate-700">{block.body}</p>}
      {block.points && (
        <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed text-slate-700">
          {block.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function InfoPage({ page }: { page: InfoKey }) {
  const { lang, setLang } = useI18n();
  const t = COPY[page][lang];
  return (
    <main lang={lang} className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t.title}</h1>
        <div role="group" aria-label="Language" className="inline-flex overflow-hidden rounded-full border-[1.5px] border-slate-900 text-sm font-bold">
          {(['am', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              className={`px-4 py-1.5 transition-colors ${lang === l ? 'bg-blue-600 text-white' : 'hover:bg-slate-100'}`}
            >
              {l === 'am' ? 'አማ' : 'EN'}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-500">{UPDATED[lang]}</p>
      <p className="mt-4 leading-relaxed text-slate-700">{t.intro}</p>

      {t.blocks.map((b) => (
        <Section key={b.heading} block={b} />
      ))}

      <nav aria-label={MORE[lang]} className="mt-10 border-t border-slate-200 pt-5">
        <p className="text-sm font-bold text-slate-500">{MORE[lang]}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {INFO_LINKS.filter((x) => x.key !== page).map((x) => (
            <li key={x.key}>
              <Link to={x.path} className="inline-block rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100">
                {x.label[lang]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}

/** Small link row for the site footer. */
export function InfoFooterLinks() {
  const { lang } = useI18n();
  return (
    <>
      {INFO_LINKS.map((x) => (
        <span key={x.key}>
          {' · '}
          <Link to={x.path} className="font-semibold underline">
            {x.label[lang]}
          </Link>
        </span>
      ))}
    </>
  );
}
