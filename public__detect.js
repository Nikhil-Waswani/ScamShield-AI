import { claimChecks, claimRefs, claimSources, identifyClaim, ncciaCheck, outsideNccia } from './claims.js';
import model from './model.js';
export function classify(input) {
  let normalized = input.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
  const chars = Array.from(normalized),
    counts = new Map();
  for (let n = 3; n < 6; n++)
    for (let i = 0; i + n <= chars.length; i++) {
      const term = chars.slice(i, i + n).join('');
      if (Object.hasOwn(model.weights, term)) counts.set(term, (counts.get(term) || 0) + 1);
    }
  let norm = 0,
    sum = 0;
  for (const [term, freq] of counts) {
    const [idf, coef] = model.weights[term],
      v = (1 + Math.log(freq)) * idf;
    norm += v * v;
    sum += v * coef;
  }
  const z = model.intercept + (norm > 0 ? sum / Math.sqrt(norm) : 0);
  return { strength: 1 / (1 + Math.exp(-z)), features: counts.size };
}
export const sources = {
  ...claimSources,
  hec: ['HEC · hec.gov.pk', 'https://www.hec.gov.pk/english/HECAnnouncements/Pages/Scam.aspx'],
  bisp: ['BISP · 8171', 'https://pid.gov.pk/site/press_detail/27761'],
  bank: ['State Bank of Pakistan', 'https://www.sbp.org.pk/press/2022/Pr-24-Sep-2022.pdf'],
  codes: [
    'FTC · Verification codes',
    'https://consumer.ftc.gov/consumer-alerts/2024/03/whats-verification-code-why-would-someone-ask-me-it',
  ],
  scholarships: [
    'FTC · Scholarship scams',
    'https://consumer.ftc.gov/articles/how-avoid-scholarship-and-financial-aid-scams',
  ],
  jobs: ['FTC · Job scams', 'https://consumer.ftc.gov/consumer-alerts/2026/04/job-offer-text-probably-scam'],
};
const waivedFee =
  /(?:\b(?:no|zero|0|no need to pay (?:a |the )?|without (?:an? )?)\s*(?:(?:registration|application|processing|internship|interview|form) )?(?:fees?|charges?)\b|\b(?:fees?|charges?)\s*(?:is |are )?(?::|=)?\s*(?:0\b|zero|waived|not required|nahi|nahin|maaf)|فیس (?:نہیں|معاف)|کوئی فیس نہیں)/iu;
const rules = [
  [
    'secret',
    69,
    /\b(?:otp|o[ .-]?t[ .-]?p|p[ .-]?i[ .-]?n|cvv|password|passcode|verification code|(?:one[- ]?time|login|security|6[- ]?digit|six[- ]?digit|sms|confirmation|recovery|authentication) (?:code|password)|seed phrase|recovery phrase)\b|او\s?ٹی\s?پی|پاس\s?ورڈ|پن کوڈ|تصدیقی کوڈ|خفیہ کوڈ|کوڈ/giu,
  ],
  [
    'id',
    33,
    /\b(?:cnic|bank (?:account )?details|credit card (?:number|details)|card (?:number|details)|identity card|shanakhti card|id card|photo of your id)\b|شناختی کارڈ|بینک کی معلومات|کارڈ نمبر/giu,
  ],
  [
    'fee',
    35,
    /\b(?:(?:processing|application|delivery|customs|activation|claim|insurance|unlock|release|verification|registration|advance|rescheduling|redelivery|refundable|security|training|courier|administrative|clearance|nominal|small|handling|shipping|dispatch|joining|service) (?:fee[s]?|charge[s]?|deposit|payment|costs?)|advance payment|pay (?:a |the )?fee|deposit first|refundable deposit|fee[s]? (?:jama|bhej\w*|pay|do|transfer))\b|فیس\s*(?:فوراً\s*)?(?:دیں|جمع|بھیجیں|ادا)|پروسیسنگ فیس|پہلے ادائیگی/giu,
  ],
  [
    'money',
    26,
    /\b(?:transfer (?:the |your |some )?(?:funds|money|amount|cash|rs|pkr)|(?:send|deposit|pay|wire|transfer|recharge|submit)\s+(?:me |us |only |just |a |the )?(?:cash|bitcoin|money|funds|pkr|rs\.?|rupees|[$£€]?\s?\d+|crypto|gift cards?)|buy (?:me )?(?:some )?gift cards?|(?:paisa|pese|pais[ay]e?|pais[ae]y|paise|paisay|pesay|ra(?:q|k)[am]+|amount|pkr|rs\.?)\s+(?:\d+[ ,]?\d* )?(?:chahiye|jama k\w*|bhej\w*|transfer|send|karo|de do)|(?:jazzcash|easypaisa) (?:kar\w*|bhej\w*)|safe account)\b|(?:رقم|پیسے|روپے)\s*(?:فوراً\s*)?(?:بھیج\p{L}*|دیں|جمع|ٹرانسفر|ادا)|ادائیگی کریں/giu,
  ],
  [
    'threat',
    28,
    /\b(?:suspended|suspension|deactivated|blocked|frozen|locked|account closure|legal action|arrest(?:ed)?|permanent ban|lose (?:your|access)|restricted|shut down|on hold|parcel (?:is )?(?:held|stuck|ruk gaya)|delivery failed|(?:band|block|suspend) (?:ho|kar|hai|hua|kr)\w*(?: ja\w*)?|zabt ho\w*)\b|بند ہو|بلاک|معطل|روک لیا|گرفتار|قانونی کارروائی/giu,
  ],
  [
    'rush',
    16,
    /\b(?:act now|right now|(?:only )?\d+ (?:minutes?|mins?|hours?|hrs?) (?:left|remaining)|(?:within|in|next) (?:the )?(?:\d+|ten|thirty|five) (?:minutes?|mins?|hours?|hrs?)|immediately|urgent(?:ly)?|limited time|last chance|final (?:notice|warning)|today only|expires? (?:today|soon|in \d+ minutes?)|hurry|asap|jaldi|abhi|for[ai]n|faur[ai]n|aaj hi|akhri mauqa|warna)\b|فوری|فوراً|ابھی|جلدی|آخری موقع|ورنہ/giu,
  ],
  [
    'lure',
    26,
    /\b(?:lucky draw|claim (?:the |a |your )?(?:prize|winnings|bonus|reward|cash|free|gift|refund)|(?:you(?:'ve| have)?|you are) (?:won|a winner|selected for (?:a |an )?(?:free|cash|prize|reward))|lottery|jackpot|cash (?:prize|reward)|guaranteed (?:visa|loan|scholarship|returns?|profits?|income|job)|scholarship (?:is )?(?:approved|guaranteed|manzoor|pakki)|(?:double|triple) your (?:investment|money)|risk[- ]?free (?:returns?|profit)|daily profit|earn (?:daily|(?:up to )?(?:pkr|rs|\$|\d))|no interview|ghar baithe|ina+a?m|inam|jeet (?:gaye|liya|chuk\w*)|rozana munafa)\b|انعام|نام نکلا|لاٹری|جیت لیا|وظیفہ منظور|گھر بیٹھے|مفت رقم|پیسے ڈبل/giu,
  ],
  [
    'privacy',
    31,
    /\b(?:do(?:n['’]t| not) (?:tell|call|inform|contact|discuss)|keep (?:it|this) (?:a secret|private|confidential|between us)|between us only|kisi ko (?:mat|na) (?:bata\w*|bol\w*))\b|کسی کو نہ بتا\p{L}*|راز رکھیں/giu,
  ],
  [
    'remote',
    54,
    /\b(?:screen[ -]?share|share (?:your |the )?screen|remote access|install (?:the |this )?(?:apk|app|software|anydesk|teamviewer)|allow access to your device|anydesk|teamviewer|download (?:the |this )?apk)\b|سکرین شیئر|اسکرین شیئر|ایپ انسٹال/giu,
  ],
  [
    'action',
    17,
    /\b(?:click (?:this |on |the )?(?:link|below|here)|follow (?:this |the )?link|confirm (?:your )?(?:card|identity|account)|verify (?:now|your (?:identity|account|details|information)|here|immediately|at)|log ?in (?:here|below|now)|tap (?:this|the) link|link (?:par |pe )?(?:click|kholo|open)|update your (?:payment|billing|details))\b|لنک (?:کھولیں|پر کلک)|تصدیق کریں/giu,
  ],
];
const ask =
  /\b(?:text|tell|forward|provide|reply|confirm|give|verify|enter|read|ask|demand|submit|send|share|need|whatsapp|upload|reveal|show|disclose|message|bata\w*|bhej\w*|bh[e]j\w*|likh\w*|dein|do|dena|chahiye|batay\w*|bol\w*|kar[oe]\w*|kro)\b|بتا\p{L}*|بھیج\p{L}*|شیئر|شئیر|دیں|درج|فراہم|دو|مانگ|اپلوڈ/iu;
const defensive =
  /\b(?:never (?:ever )?(?:ask|share|give|send|tell|disclose|forward|install|pay|click|enter|provide|reveal|request|transfer)|do(?:n['’]t| not) (?:ever )?(?:share|give|send|tell|forward|install|click|pay|reveal|provide|respond|disclose|transfer)|will not (?:ask|request)|keep (?:this|your|it).{0,27}(?:secret|private|safe)|avoid clicking|scam awareness|(?:mat|na|nahi|nahin|kabhi nahi) (?:bhej\w*|de\w*|bata\w*|share|kar\w*|do|mang\w*)|(?:share|send) (?:mat|na|nahi|nahin)|no (?:processing|registration|delivery|application) fees?)\b|نہ (?:کریں|کرنا|بتا\p{L}*|بھیج\p{L}*|دیں|کھولیں)|مت (?:کریں|بھیج\p{L}*)|نہیں مانگتا/iu;
const allUrls =
  /(?<![a-z0-9\p{L}.-])(?:(?:https?:\/\/|www\.)[^\s<>"'،۔]+|(?:[a-z0-9\p{L}-]+\.)+(?:com|net|pk|org|edu|site|xyz|info|online|top|link|click|ly|io|me|co|cc|gle|gov|vip|shop|app|example|test|invalid)\b(?:\/[^\s<>"'،۔]*)?)/giu;
const separator = /[.!?;،۔؟]/u;
function context(str, i, n) {
  return (
    str
      .slice(Math.max(0, i - 78), i)
      .split(separator)
      .pop() +
    str.slice(i, i + n) +
    str.slice(i + n, i + n + 80).split(separator)[0]
  );
}
function hostOf(u) {
  try {
    return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
}
const englishOrRoman = (s) =>
  /\b(apka|apki|aap|aapka|aapki|aapko|mera|mere|mujhe|hai|hain|ka|ke|apna|ki|ko|abhi|paise|karo|daalo|bhej\w*|batao|mat|krdo|aik|jaldi|se|wala|kya)\b/i.test(
    s,
  )
    ? 'roman'
    : 'en';
export function analyze(text) {
  if (!text.trim()) throw Error('Missing message');
  if (text.length > 5000) throw Error('Too long');
  let clean = '',
    map = [];
  for (let j = 0; j < text.length; j++) {
    if (/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/.test(text[j])) continue;
    clean += text[j].replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => c.normalize('NFKC'));
    map.push(j);
  }
  const flags = [],
    links = [],
    refs = new Set(),
    seen = new Set();
  let sensitiveMention;
  const add = (key, weight, start, end, host = '') => {
    if (seen.has(key)) return;
    seen.add(key);
    flags.push({ key, weight, start: map[start] ?? -1, end: (map[end - 1] ?? -1) + 1, host });
  };
  for (const [key, weight, rx] of rules) {
    for (const m of clean.matchAll(rx)) {
      const ctx = context(clean, m.index, m[0].length);
      if (
        key === 'privacy' &&
        /otp|code|pin|password|کوڈ|او ٹی پی|پاس ورڈ/i.test(ctx) &&
        !/money|send cash|transfer|amount|رقم|پیسے/i.test(ctx)
      )
        continue;
      if (
        defensive.test(ctx) &&
        !['rush', 'threat', 'privacy'].includes(key) &&
        !/but (send|pay|give|tell|forward|share)|except (me|us)/i.test(ctx)
      )
        continue;
      if (['secret', 'id'].includes(key) && !ask.test(ctx)) {
        if (
          key === 'secret' &&
          !/(?:code|otp) (?:is|for)|\d{4,8}|reset your|change your|update your|password reset|protect your/i.test(
            ctx,
          )
        )
          sensitiveMention = m;
        continue;
      }
      if (
        key === 'secret' &&
        /(?:code|otp) (?:is|for|to enter)|(?:your|the) (?:otp|verification code)[: ]+\d{4,8}/i.test(ctx) &&
        !/\b(send|forward|tell|share|reply|give|provide)\b/i.test(ctx)
      )
        continue;
      if (
        key === 'secret' &&
        /(?:reset|change|update|forgot) (?:your |my )?(?:password|pin)/i.test(ctx) &&
        !/(?:share|reply|send|tell|give|forward)/i.test(ctx)
      )
        continue;
      if (key === 'secret' && /enter .{0,18}(?:in|on) (?:the |your )?(?:app|official|device)/i.test(ctx))
        continue;
      if (
        key === 'fee' &&
        (waivedFee.test(ctx) ||
          /(?:no (?:registration|application|processing|internship) fee|(?:fee|fees) (?:is |are )?(?:zero|not required|nahi)|فیس نہیں|paid|received|waived|refunded|free of charge|receipt|is not required|university portal|has been processed|official portal)/i.test(
            ctx,
          ))
      )
        continue;
      if (
        key === 'threat' &&
        /we (?:blocked|suspended)|you (?:have )?blocked|transaction was blocked/i.test(ctx)
      )
        continue;
      add(key, weight, m.index, m.index + m[0].length);
      break;
    }
  }
  if (sensitiveMention && !seen.has('secret') && seen.has('rush') && seen.has('threat')) {
    const m = sensitiveMention;
    const close = flags
      .filter((f) => ['rush', 'threat'].includes(f.key))
      .every((f) => Math.abs(f.start - map[m.index]) < 160);
    if (close) add('pressureCode', 32, m.index, m.index + m[0].length);
  }
  const claim = identifyClaim(clean);
  const nccia = ncciaCheck(claim);
  for (const key of claimRefs(claim)) refs.add(key);
  const hec = /(?:\bhec\b|higher education commission|ایچ ای سی)/i.test(clean);
  const bisp = /(?:\bbisp\b|benazir income|بینظیر|بے نظیر انکم)/i.test(clean);
  if (hec) refs.add('hec');
  if (bisp) refs.add('bisp');
  for (const m of clean.matchAll(allUrls)) {
    const raw = m[0].replace(/[.:),;!?\]}]+$/, ''),
      host = hostOf(raw),
      pos = m.index;
    if (!host) continue;
    if (!links.includes(host) && links.length < 8) links.push(host);
    const near = context(clean, pos, raw.length);
    const isHEC = hec || /(^|[.-])hec([.-]|$)/i.test(host);
    if (isHEC) refs.add('hec');
    const expected = isHEC ? 'hec.gov.pk' : bisp ? 'bisp.gov.pk' : null;
    const mismatch = expected && host !== expected && !host.endsWith('.' + expected);
    const shortened =
      /^(?:www\.)?(?:bit\.ly|t\.co|tinyurl\.com|shorturl\.at|rb\.gy|cutt\.ly|is\.gd|tiny\.cc|rebrand\.ly|wa\.me)$/.test(
        host,
      );
    const suspect =
      /xn--|\d+\.\d+\.\d+\.\d+$/.test(host) ||
      /@/.test(raw.split('/').slice(0, 3).join('/')) ||
      /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/.test(
        text.slice(map[pos], map[pos + raw.length - 1] + 1),
      );
    if (nccia && outsideNccia(host)) {
      const lookalike = /(?:^|[.-])nccia(?:[.-]|$)/i.test(host);
      add(
        lookalike ? 'ncciaImpersonation' : 'ncciaExternal',
        lookalike ? 54 : 26,
        pos,
        pos + raw.length,
        host,
      );
    }
    if (mismatch) add(isHEC ? 'hecLink' : 'bispLink', 43, pos, pos + raw.length, host);
    if (shortened) add('short', 30, pos, pos + raw.length, host);
    if (suspect) add('masked', 47, pos, pos + raw.length, host);
    if (
      !shortened &&
      !mismatch &&
      !suspect &&
      !defensive.test(near) &&
      (seen.has('action') || seen.has('threat') || seen.has('lure') || seen.has('fee') || seen.has('rush'))
    )
      add('url', 17, pos, pos + raw.length, host);
    if (
      !shortened &&
      !mismatch &&
      !suspect &&
      /^(?:https?:\/\/)?(?:www\.)?[^/]*(?:login|verify|secure|claim|prize|refund|payment|reward|unlock)[-.]/i.test(
        raw,
      ) &&
      !host.endsWith('.gov.pk')
    )
      add('domain', 23, pos, pos + raw.length, host);
  }
  if (nccia && !seen.has('fee')) {
    const charge =
      /\b(?:pay (?:a |the )?(?:non[- ]?refundable )?fees?|(?:registration|application|internship|form|processing|interview) (?:fees?|charges?)|fee[s]? (?:of |is |[:=-] ?)?(?:rs\.?|pkr|\d)|fees? (?:deni|lazmi|lazmi hai|jama|bhej\w*))\b|(?:فارم|رجسٹریشن|انٹرن\s*شپ) (?:کی )?فیس|فیس (?:لازمی|دینا|جمع)/giu;
    for (const m of clean.matchAll(charge)) {
      const ctx = context(clean, m.index, m[0].length);
      if (
        defensive.test(ctx) ||
        waivedFee.test(ctx) ||
        /no fee|waived|free of charge|(?:fee|fees) (?:is |are )?(?:zero|not required|nahi)|فیس نہیں|کوئی فیس نہیں/i.test(
          ctx,
        )
      )
        continue;
      add('fee', 35, m.index, m.index + m[0].length);
      break;
    }
  }
  if (bisp) {
    const m =
      /(?:\+?92[\s-]?|0)3\d{2}[\s-]?\d{7}\b|(?:sms|message|from|text|contact|call|number|رابطہ|نمبر)\s*(?:at|on|to|from|is)?[:\s-]*(?!8171\b)\d{4,12}\b/i.exec(
        clean,
      );
    if (m) add('bispNum', 54, m.index, m.index + m[0].length);
  }
  if (seen.has('secret') || seen.has('pressureCode')) refs.add('codes');
  if (/\bbank\b|jazzcash|easypaisa|بینک/i.test(clean)) refs.add('bank');
  if (/scholarship|financial aid|وظیفہ/i.test(clean)) refs.add('scholarships');
  if (
    !nccia &&
    (claim === 'opening' ||
      /\b(job|salary|vacancy|hiring|naukri|internship|recruiter)\b|نوکری|ملازمت/i.test(clean))
  )
    refs.add('jobs');
  const ml = classify(clean);
  const useful = ml.features >= 7;
  let score = flags.reduce((s, x) => s + x.weight, 0);
  if (useful) score += Math.round(Math.max(0, ml.strength - 0.4) * 42);
  if (!flags.length && useful && ml.strength > 0.76 && !defensive.test(clean)) {
    add('model', 0, -1, -1);
    score = Math.max(32, score);
  }
  if (
    (seen.has('money') || seen.has('fee')) &&
    (seen.has('lure') || seen.has('privacy') || seen.has('threat'))
  )
    score = Math.max(score, 70);
  if (links.length && !flags.length && !claim) score = Math.max(30, score);
  if (
    nccia &&
    (seen.has('money') ||
      seen.has('fee') ||
      (seen.has('id') &&
        (seen.has('ncciaExternal') ||
          seen.has('ncciaImpersonation') ||
          /whats\s*app|telegram|واٹس ایپ/i.test(clean))))
  )
    score = Math.max(score, 75);
  if (seen.has('bispNum')) score = Math.max(68, score);
  if (score > 70) score = 70 + Math.round(29 * (1 - Math.exp(-(score - 70) / 40)));
  const level =
    score >= 65
      ? 'high'
      : score >= 25
        ? 'medium'
        : claim
          ? 'unverified'
          : !useful && !flags.length
            ? 'unknown'
            : 'low';
  const actions = [];
  if (seen.has('secret') || seen.has('pressureCode') || seen.has('id')) actions.push('noShare');
  if (seen.has('fee') || seen.has('money') || seen.has('lure')) actions.push('noPay');
  if (links.length) actions.push('noLink');
  if (seen.has('remote')) actions.push('noInstall');
  if (claim) {
    actions.push(claimChecks[claim].action);
    if (level === 'unverified') actions.push('rescanFull');
  } else actions.push('independent');
  if (level === 'high' || level === 'medium') actions.push('acted');
  flags.sort((a, b) => b.weight - a.weight);
  return {
    score: level === 'unverified' ? null : score,
    claim,
    level,
    flags,
    links,
    refs: [...refs],
    actions,
    ml: !useful ? 'sparse' : ml.strength > 0.65 ? 'matches' : ml.strength < 0.36 ? 'routine' : 'mixed',
    lang: /[\u0600-\u06ff]/.test(clean) ? 'ur' : englishOrRoman(clean),
  };
}
