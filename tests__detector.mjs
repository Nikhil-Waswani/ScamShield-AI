import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, classify, sources } from '../public/detect.js';
import { examples, flags, strings } from '../public/words.js';
import model from '../public/model.js';
const run = (message) => {
  const r = analyze(message);
  if (r.level === 'unverified') assert.equal(r.score, null);
  else assert.ok(Number.isInteger(r.score) && r.score >= 0 && r.score <= 100);
  for (const id of r.actions) assert.ok(strings[id]?.every(Boolean));
  for (const id of r.refs) assert.match(sources[id][1], /^https:\/\//);
  for (const f of r.flags) {
    assert.ok(flags[f.key]);
    if (f.key !== 'model') assert.ok(f.start >= 0 && f.end > f.start && f.end <= message.length);
  }
  return r;
};
const has = (r, key) => r.flags.some((f) => f.key === key);
for (const [name, group] of Object.entries(examples)) {
  group.forEach((msg, i) =>
    test(name + ' sample ' + ['en', 'ur', 'roman'][i], () =>
      assert.equal(run(msg).level, name === 'ncciaTitle' ? 'unverified' : 'high'),
    ),
  );
}
const risks = [
  ['Lost access? Please send both your PIN and CVV to restore it.', 'secret'],
  ['آپ کا اکاؤنٹ بند ہو جائے گا۔ پاس ورڈ بتائیں', 'secret'],
  ['Apna OTP abhi mujhe bhej do.', 'secret'],
  ['Never share your code. Send me your OTP right now!', 'secret'],
  [
    'This is your bank, your account has been blocked, and your password and verification code immediately.',
    'pressureCode',
  ],
  ['BISP SMS from 03001234567', 'bispNum'],
  ['BISP payment. Send Rs 500 now to https://bisp-gifts.example', 'bispLink'],
  ['HEC scholarship approved, pay a fee at https://hec.gov.pk.offer.example/enroll', 'hecLink'],
  ['Your account is suspended. Click here to verify your account https://verify-login.example', 'domain'],
  ['You won a new phone, pay a refundable deposit to collect it.', 'fee'],
  ['Keep this between us. Please send money immediately.', 'privacy'],
  ['فوری رقم بھیجیں ورنہ اکاؤنٹ بلاک ہوگا', 'money'],
  ['Install AnyDesk immediately to avoid suspension.', 'remote'],
  ['Please share your\nverification code with our agent.', 'secret'],
  ['📩 Give me your ＯＴＰ now', 'secret'],
  ['Tell me your O\u200bTP right now.', 'secret'],
];
for (const [i, [msg, key]] of risks.entries())
  test('high-risk ' + key + ' ' + i, () => {
    const r = run(msg);
    assert.ok(has(r, key), msg + ' ' + JSON.stringify(r.flags));
    assert.equal(r.level, 'high');
  });
const benign = [
  'Your OTP is 654321. Never share this with anyone.',
  'Your bank will never ask you for your OTP or PIN.',
  'Never tell anyone your OTP, even our support team.',
  'Please reset your password in the official app.',
  'Your recent payment was received. Thanks!',
  'Your parcel is ready for pickup tomorrow',
  'Aap apna OTP kisi se share na karo',
  'Apka parcel kal aa jayega.',
  'Aap ko fee ki receipt mil gayi hai.',
  'اپنا او ٹی پی کسی سے شیئر نہ کریں',
  'آپ اپنا پاس ورڈ کسی کو نہ بتائیں',
  'آپ کا پارسل کل پہنچے گا',
  'BISP message from 8171',
  'Your class has moved to 3 PM today.',
  'I will be home in 10 minutes',
  'There is no application fee for this scholarship.',
];
for (const [i, msg] of benign.entries())
  test('routine or safety message ' + i, () => {
    const r = run(msg);
    assert.ok(['low', 'unknown'].includes(r.level), msg + ' ' + JSON.stringify(r.flags));
    assert.ok(!has(r, 'secret'));
  });
test('listed HEC subdomain still needs user verification', () => {
  const r = run('HEC https://eservices.hec.gov.pk/');
  assert.ok(!has(r, 'hecLink'));
  assert.deepEqual(r.links, ['eservices.hec.gov.pk']);
  assert.ok(r.refs.includes('hec'));
  assert.ok(r.actions.includes('noLink'));
});
test('hostname is read from the actual URL', () => {
  const r = run('HEC https://hec.gov.pk@elsewhere.example');
  assert.ok(has(r, 'hecLink'));
  assert.ok(has(r, 'masked'));
  assert.deepEqual(r.links, ['elsewhere.example']);
});
test('short link without threats', () => assert.ok(has(run('https://bit.ly/example'), 'short')));
test('zero width test retains highlight offsets', () => {
  const s = '📩 Send your O\u200bTP.';
  const f = run(s).flags.find((x) => x.key === 'secret');
  assert.equal(s.slice(f.start, f.end), 'O\u200bTP');
});
test('a threat alone cannot establish fraud', () =>
  assert.notEqual(run('Your login was blocked.').level, 'high'));
test('unsupported input', () => assert.equal(run('🌕🌘').level, 'unknown'));
test('limits', () => {
  assert.throws(() => analyze('   '));
  assert.throws(() => analyze('x'.repeat(5001)));
  run('x'.repeat(5000));
});
test('English, Urdu and Roman Urdu have complete translations', () => {
  for (const value of Object.values(strings)) {
    assert.equal(value.length, 3);
    assert.ok(value.every(Boolean));
  }
  for (const def of Object.values(flags))
    for (const name of ['title', 'info']) {
      assert.equal(def[name].length, 3);
      assert.ok(def[name].every(Boolean));
    }
});
test('training data metadata and classifier response', () => {
  assert.equal(model.count, 124);
  assert.ok(Object.keys(model.weights).length > 100);
  assert.ok(classify('Send your OTP immediately').strength > classify('Never share your OTP').strength);
});
test('nothing from suspicious inputs is fetched', () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = () => {
      throw Error('network access');
    };
    run('Please visit https://login.example/a');
  } finally {
    globalThis.fetch = original;
  }
});

import { claimChecks, claimRefs } from '../public/claims.js';
test('reported false reassurance no longer displays a low score', () => {
  const r = run('nccia karachi announce internship');
  assert.equal(r.level, 'unverified');
  assert.equal(r.score, null);
  assert.equal(r.claim, 'karachiDec26');
  assert.deepEqual(r.flags, []);
  assert.deepEqual(r.refs, ['nccia', 'karachiNews', 'ncciaContact']);
  assert.ok(r.actions.includes('contactNccia'));
  assert.ok(!r.actions.includes('acted'));
});
for (const [text, key] of [
  ['N.C.C.I.A. Karachi internships programme', 'karachiDec26'],
  ['National Cyber Crime Investigation Agency\nKarachi\nInternship 2026', 'karachiDec26'],
  ['NCCIA khi ne intern ship ka elaan kiya', 'karachiDec26'],
  ['این سی سی آئی اے کراچی میں انٹرن شپ شروع', 'karachiDec26'],
  ['NCCIA Karachi internship: no application fee', 'karachiDec26'],
  ['NCCIA Karachi internship has 0 application fee', 'karachiDec26'],
  ['NCCIA Karachi internship: never pay the registration fee.', 'karachiDec26'],
  ['NCCIA internship in Lahore', 'ncciaIntern'],
  ['NCCIA Karachi job vacancies announced', 'ncciaRole'],
  ['ABC company announces internship openings', 'opening'],
  ['Sukkur IBA announces internships', 'opening'],
  ['Lahore mein jobs ka elaan', 'opening'],
  ['درخواستیں مطلوب ہیں۔ سرکاری ملازمت کا اعلان', 'opening'],
  ['HEC scholarship applications open', 'award'],
  ['Scholarship announced at university', 'award'],
  ['NCCIA Karachi internship https://www.nccia.gov.pk/careers.html', 'karachiDec26'],
]) {
  test('unverified opportunity ' + text, () => {
    const r = run(text);
    assert.equal(r.claim, key);
    assert.equal(r.level, 'unverified');
    assert.equal(r.score, null);
    if (key !== 'karachiDec26') assert.ok(!r.refs.includes('karachiNews'));
  });
}
for (const text of [
  'My internship at NCCIA is over.',
  'I finished my internship at NCCIA Karachi.',
  'Is the NCCIA office in Karachi?',
  'The interview tips helped with my resume.',
  'I completed my job at the library.',
]) {
  test('no announcement inferred from ' + text, () => assert.equal(run(text).claim, null));
}
for (const text of [
  'NCCIA Karachi internship. Pay the registration fee.',
  'NCCIA Karachi internship fee is Rs 1000',
  'NCCIA Karachi ki internship k liye Rs 500 bhej do',
  'این سی سی آئی اے کراچی انٹرن شپ فیس جمع کروائیں',
  'Send your OTP to confirm the NCCIA internship',
  'NCCIA Karachi jobs: send your CNIC on WhatsApp',
  'NCCIA internship upload CNIC at https://forms.gle/EXAMPLE',
]) {
  test('independent danger remains high for ' + text, () => {
    const r = run(text);
    assert.equal(r.level, 'high');
    assert.ok(r.score >= 65);
    assert.ok(r.refs.includes('ncciaContact'));
  });
}
test('external form deserves checking but is not automatically fraud', () => {
  const r = run('NCCIA Karachi internship apply at forms.gle/Example');
  assert.ok(has(r, 'ncciaExternal'));
  assert.equal(r.level, 'medium');
  assert.deepEqual(r.links, ['forms.gle']);
});
test('lookalike hostname is not accepted as NCCIA', () => {
  const r = run('NCCIA internships https://nccia.gov.pk.other.example');
  assert.ok(has(r, 'ncciaImpersonation'));
});
test('a source comparison cannot relay the message to the internet', () => {
  const orig = globalThis.fetch;
  try {
    globalThis.fetch = () => {
      throw Error('No network');
    };
    run('NCCIA Karachi internship https://forms.gle/abc');
  } finally {
    globalThis.fetch = orig;
  }
});
test('all claim cards have translations and known evidence', () => {
  for (const [id, check] of Object.entries(claimChecks)) {
    for (const k of [
      check.title,
      check.summary,
      check.action,
      check.reviewed,
      ...check.evidence.map((x) => x[1]),
    ].filter(Boolean))
      assert.ok(strings[k]?.every(Boolean));
    for (const k of claimRefs(id)) assert.match(sources[k][1], /^https:\/\//);
  }
});
