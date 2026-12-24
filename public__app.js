import { livePanel, mountLive } from './verify.js';
import { claimChecks, claimRefs } from './claims.js';
import { analyze, sources } from './detect.js';
import { strings, examples, langNames, flags } from './words.js';
import { icons } from './icons.js';
import { extract, sampleImage, markImage } from './media.js';
const $ = (s) => document.querySelector(s);
const I = (name, cls = '') =>
  `<svg class="ico ${cls}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${icons[name] || ''}</svg>`;
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
function get(k) {
  try {
    return localStorage.getItem('scamshield.' + k);
  } catch {
    return null;
  }
}
function put(k, v) {
  try {
    localStorage.setItem('scamshield.' + k, v);
    return true;
  } catch {
    return false;
  }
}
let L = Number(get('lang')) || 0;
if (!langNames[L]) L = 0;
const t = (k) => strings[k]?.[L] || k;
const modeIcon = { text: 'MessageSquareText', image: 'Image', voice: 'AudioLines' };
const sampleIcon = { bank: 'Landmark', parcel: 'Package', scholar: 'GraduationCap', prize: 'Trophy' };
const views = { scanner: 'ScanLine', history: 'History', guide: 'BookOpen' };
let mode = 'text',
  view = 'scanner',
  result,
  logs = [],
  busy = false,
  abort,
  toastTimer,
  job = 0,
  recorder,
  recordTime,
  stream,
  starting = false;
const storeLogs = () => {
  if (!put('history', JSON.stringify(logs))) toast(t('storageFail'));
};
function summary(r) {
  const { level, type, time, score, ml, refs, actions } = r;
  return {
    level,
    type,
    time,
    score,
    ml,
    refs,
    claim: r.claim || null,
    actions,
    saved: true,
    flags: r.flags.map(({ key, weight }) => ({ key, weight })),
  };
}
function validSummary(r) {
  return (
    r &&
    typeof r.type === 'string' &&
    Object.hasOwn(modeIcon, r.type) &&
    (r.claim == null || (typeof r.claim === 'string' && Object.hasOwn(claimChecks, r.claim))) &&
    (r.level === 'unverified'
      ? !!r.claim && r.score === null
      : ['low', 'medium', 'high', 'unknown'].includes(r.level) &&
        Number.isInteger(r.score) &&
        r.score >= 0 &&
        r.score <= 100) &&
    Number.isFinite(r.time) &&
    ['sparse', 'matches', 'routine', 'mixed'].includes(r.ml) &&
    Array.isArray(r.refs) &&
    r.refs.every((k) => typeof k === 'string' && Object.hasOwn(sources, k)) &&
    Array.isArray(r.actions) &&
    r.actions.every((k) => typeof k === 'string' && Object.hasOwn(strings, k)) &&
    Array.isArray(r.flags) &&
    r.flags.every(
      (f) => f && typeof f.key === 'string' && Object.hasOwn(flags, f.key) && Number.isFinite(f.weight),
    )
  );
}
try {
  logs = JSON.parse(get('history') || '[]')
    .filter(validSummary)
    .slice(0, 30)
    .map(summary);
} catch {
  logs = [];
}
const blank = () => ({ text: '', language: 'auto', manual: false, error: '' });
const draft = { text: blank(), image: blank(), voice: blank() };
const data = () => draft[mode];
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}
function modal(title, body, ask = false) {
  const el = $('#modal');
  el.innerHTML = `<div class="toprow"><h2 id="dlgTitle">${title}</h2><button class="iconbtn" data-action="close" aria-label="${t('close')}">${I('X')}</button></div>${body}${ask ? `<div class="actions"><button class="secondary" data-action="close">${t('cancel')}</button><button class="primary" data-action="erase">${t('delete')}</button></div>` : ''}`;
  el.setAttribute('aria-labelledby', 'dlgTitle');
  el.showModal();
}
function paint() {
  const lines = Array.from({ length: 36 }, (_, i) => {
    const n = i / 35;
    return `<path d="M-30 ${156 + 195 * n} C180 ${115 + 228 * n} 283 ${518 - 126 * n} 635 ${302 + n * 160} S1050 ${76 + n * 692} 1490 ${253 - 135 * n}" stroke="url(#thread)" stroke-width="1" fill="none"/>`;
  }).join('');
  $('#backdrop').innerHTML = `<svg viewBox="0 0 1440 620" preserveAspectRatio="none"><defs>
    <linearGradient id="thread"><stop stop-color="#76acff" stop-opacity=".53"/><stop offset=".3" stop-color="#91afff" stop-opacity=".15"/><stop offset=".51" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#adb1ff" stop-opacity=".28"/><stop offset="1" stop-color="#a383ff" stop-opacity=".49"/></linearGradient>
    <pattern id="dots" width="19" height="19" patternUnits="userSpaceOnUse"><circle cx="1.3" cy="1.3" r="1.1" fill="#657ff8" opacity=".24"/></pattern>
    <linearGradient id="fade"><stop stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".96"/></linearGradient>
    <linearGradient id="vertical" x2="0" y2="1"><stop stop-color="white" stop-opacity="0"/><stop offset=".3" stop-color="white"/><stop offset=".7" stop-color="white" stop-opacity=".75"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
    <mask id="fadeY"><rect width="1440" height="620" fill="url(#vertical)"/></mask><mask id="fadeX"><rect width="1440" height="620" fill="url(#fade)"/></mask></defs>
    <g mask="url(#fadeX)"><rect width="1440" height="620" mask="url(#fadeY)" fill="url(#dots)"/></g>${lines}</svg>`;
}
function header() {
  document.documentElement.lang = ['en', 'ur', 'ur-Latn'][L];
  document.documentElement.dir = L === 1 ? 'rtl' : 'ltr';
  $('#top').innerHTML =
    `<div class="topbar"><button class="brand" data-view="scanner" aria-label="ScamShield AI"><img src="./assets/logo.svg" alt=""><b>ScamShield <span>AI</span></b></button>
 <nav class="nav">${Object.entries(views)
   .map(
     ([name, icon]) =>
       `<button data-view="${name}" ${(view === 'report' ? (result.saved ? 'history' : 'scanner') : view) === name ? 'class="current" aria-current="page"' : ''}>${I(icon)}${t(name)}</button>`,
   )
   .join('')}</nav>
 <div class="lang">${I('Globe')}<select aria-label="${t('language')}" id="language">${langNames.map((l, i) => `<option value="${i}" ${i === L ? 'selected' : ''}>${l}</option>`).join('')}</select>${I('ChevronDown')}</div></div>`;
}
const iconButton = (icon, key, act) =>
  `<button type="button" class="iconbtn" data-action="${act}" aria-label="${t(key)}" title="${t(key)}">${I(icon)}</button>`;
function writer() {
  return `<div class="writer"><textarea id="message" dir="auto" maxlength="5000" rows="4" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${t(mode === 'text' ? 'text' : 'review')}" placeholder="${t('placeholder')}">${esc(data().text)}</textarea>
 <div class="tools"><button class="secondary" data-action="paste">${I('Clipboard')}${t('paste')}</button><div class="flex"><button id="clear" data-action="clear" class="plain" ${data().text ? '' : 'hidden'}>${t('clear')}</button><span id="counter" dir="ltr">${data().text.length.toLocaleString('en-US')} / 5,000</span></div></div></div>`;
}
function media() {
  const m = data(),
    im = mode === 'image',
    choices = im
      ? [
          ['auto', 'English + اردو'],
          ['eng', 'English / Roman Urdu'],
          ['urd', 'اردو'],
        ]
      : [
          ['auto', t('auto')],
          ['english', 'English'],
          ['urdu', 'اردو'],
        ];
  let content = `<input id="upload" type="file" hidden accept="${im ? 'image/jpeg,image/png,image/webp' : 'audio/*,.ogg,.opus,.m4a,.mp3,.wav,.webm'}">`;
  if (m.url)
    content += `<div class="mediaBox"><div class="toprow"><span dir="auto">${esc(m.name)}</span>${iconButton('X', 'remove', 'resetMedia')}</div>
 ${im ? `<img src="${m.url}" alt="${t('image')}">` : `<audio controls preload="metadata" src="${m.url}"></audio>`}</div>`;
  if (busy) {
    return (
      content +
      `<div class="status flex" role="status">${I('LoaderCircle', 'spin')}<span>${recorder ? t('record') : t(im ? 'loadingImg' : 'loadingAud')} <b id="percent"></b></span></div><div class="actions">${recorder ? `<button data-action="stop" class="secondary">${I('CircleStop')}${t('stop')}</button>` : ''}<button class="secondary" data-action="cancel">${t('cancel')}</button></div>`
    );
  }
  if (!m.url && !m.manual)
    content += `<button data-action="upload" class="upload" id="dropzone"><span class="tile">${I(im ? 'ImageUp' : 'FileAudio')}</span><b>${t(im ? 'uploadImg' : 'uploadAud')}</b><small>${im ? 'PNG, JPEG, WebP · 10 MB' : t('audioType')}</small></button>`;
  if (!m.manual || m.url)
    content += `<div class="mediaRow"><label class="picker">${t(im ? 'ocr' : 'speech')} <select id="mediaLang">${choices.map(([v, l]) => `<option ${m.language === v ? 'selected' : ''} value="${v}">${l}</option>`).join('')}</select>${I('ChevronDown')}</label>${m.url ? `<button class="secondary" data-action="retry">${I('RefreshCw')}${t('retry')}</button>` : im ? `<button class="secondary" data-action="paste">${I('Clipboard')}${t('paste')}</button>` : `<button class="secondary" data-action="record">${I('Mic')}${t('record')}</button>`}</div>`;
  if (!im && !m.manual) content += `<p class="notice">${t('audioLoad')}</p>`;
  if (m.manual)
    content +=
      `<div class="sectiontitle"><h3>${t('review')}</h3>${!m.url ? iconButton('X', 'close', 'resetMedia') : ''}</div><p class="hint" style="margin-bottom:10px">${t('read')}</p>` +
      writer();
  else if (!m.url)
    content += `<button class="plain" style="margin:9px auto 0" data-action="manual">${t('manual')}</button>`;
  return content;
}
function entry() {
  $('#entry').innerHTML = mode === 'text' ? writer() : media();
  $('#scan').hidden = busy;
  $('#scan').innerHTML = I('ScanLine') + t('scan');
  $('#error').hidden = !data().error;
  $('#error').textContent = data().error ? t(data().error) : '';
  $('#examples').hidden = busy;
}
function scanner() {
  $('#app').innerHTML =
    `<section class="hero"><img alt="" src="./assets/shield.svg"><h1>${t('hero')}</h1><p>${t('intro')}</p></section>
 <section class="panel scanner"><div class="tabs" role="tablist" aria-label="${t('scanner')}">${Object.entries(
   modeIcon,
 )
   .map(
     ([key, icon]) =>
       `<button class="tab" role="tab" aria-selected="${mode === key}" tabindex="${mode === key ? 0 : -1}" aria-controls="entry" data-tab="${key}">${I(icon)}${t(key)}</button>`,
   )
   .join('')}</div>
 <div id="entry" role="tabpanel" aria-label="${t(mode)}"></div><div role="alert" id="error" class="error" hidden></div>
 <button id="scan" data-action="scan" class="primary"></button>
 <div class="privacy">${I('LockKeyhole')}<button data-action="privacy">${t('privacy')}</button></div></section>
 <div id="examples" class="examples">${
   mode === 'text'
     ? `<span>${t('examples')}</span>` +
       Object.entries(sampleIcon)
         .map(([k, i]) => `<button class="sample ${k}" data-example="${k}">${I(i)}${t(k)}</button>`)
         .join('')
     : `<button class="sample bank" data-action="sampleMedia">${I(modeIcon[mode])}${t(mode === 'image' ? 'previewImg' : 'previewAud')}</button>`
 }</div>${livePanel(L)}`;
  mountLive();
  entry();
}
function annotate(text, findings) {
  let ptr = 0,
    html = '';
  for (const f of findings
    .filter((x) => x.start >= 0)
    .sort((a, b) => a.start - b.start || b.weight - a.weight)) {
    if (f.start < ptr) continue;
    html +=
      esc(text.slice(ptr, f.start)) +
      `<mark class="${f.weight >= 30 ? 'strong' : ''}" title="${flags[f.key].title[L]}">${esc(text.slice(f.start, f.end))}</mark>`;
    ptr = f.end;
  }
  return html + esc(text.slice(ptr));
}
const ref = (k) =>
  sources[k]
    ? `<a class="sourcelink" href="${sources[k][1]}" rel="noopener noreferrer" target="_blank">${sources[k][0]}${I('ExternalLink')}</a>`
    : '';
const noScore = (r) => r.level === 'unverified' || r.level === 'unknown';
const assessment = (r) => (r.level === 'unverified' ? t(claimChecks[r.claim].summary) : t(r.level + 'Info'));
const modelContext = (r) => (r.claim ? t('claimLimit') : t(r.ml));
const nextText = (r) => r.actions.map((a) => t(a)).join('\n');
function claimText(r) {
  const c = claimChecks[r.claim];
  if (!c) return [];
  return [
    t(c.title),
    ...(r.level === 'unverified' ? [] : [t('claimNotice'), t(c.summary)]),
    ...(c.reviewed ? [t(c.reviewed)] : []),
    ...c.evidence.map(([ref, copy]) => sources[ref][0] + ' — ' + t(copy)),
  ];
}
function claimPanel(r) {
  const c = claimChecks[r.claim];
  if (!c || (!c.evidence.length && r.level === 'unverified')) return '';
  const strong = r.level !== 'unverified';
  return `<section class="claim-panel">
    <h2>${I('BookOpen')}${t(c.title)}</h2>
    ${strong ? `<p><strong>${t('claimNotice')}.</strong> ${t(c.summary)}</p>` : ''}
    ${c.reviewed ? `<p class="reviewed">${t(c.reviewed)}</p>` : ''}
    ${c.evidence.map(([source, copy]) => `<div class="evidence">${ref(source)}<p>${t(copy)}</p></div>`).join('')}
    ${c.links.length ? `<div class="direct">${c.links.map(ref).join('')}</div>` : ''}
    </section>`;
}
function scoreGraphic(r) {
  if (r.level === 'unverified') return `<span class="claim-symbol">${I('ShieldQuestionMark')}</span>`;
  return `<div class="score" style="--percent:${r.level === 'unknown' ? 0 : r.score}%"><div><b dir="ltr">${r.level === 'unknown' ? '?' : r.score}</b><small>/ 100</small></div></div>`;
}
function report() {
  const r = result;
  const back = r.saved ? 'back' : 'edit';
  const noRaw = r.saved || !r.text;
  const guidance = r.refs.filter((k) => !claimRefs(r.claim).includes(k));
  $('#app').innerHTML = `<article class="report ${r.level}"><div class="toprow space">
 <button class="plain" data-action="${back}">${I('ChevronLeft', 'rtlflip')}${t(back)}</button>
 <button class="secondary" data-action="new">${I('ScanLine')}${t('scanAgain')}</button></div>
 <section class="panel detail"><div class="summary">${scoreGraphic(r)}
 <div><h1>${t(r.level)}</h1><p>${assessment(r)}</p></div></div>
 ${claimPanel(r)}
 <div class="sectiontitle"><h2>${t(noRaw ? 'summary' : 'analyzed')}</h2><span class="tag">${I(modeIcon[r.type])}${t(r.type)}</span></div>
 ${noRaw ? `<p>${when(r.time)} · ${t('historyIntro')}</p>` : `<div class="annotated" dir="auto">${annotate(r.text, r.flags)}</div>`}
 ${!noRaw && r.type === 'image' && data().lines?.length ? `<details id="marked" class="guideItem"><summary>${I('Image')}${t('showImage')}${I('ChevronDown')}</summary><canvas class="overlay" id="markedCanvas"></canvas><p class="hint">${t('imageNote')}</p></details>` : ''}
 ${r.flags.length ? `<div class="sectiontitle"><h2>${t('flags')} (${r.flags.length})</h2></div>` : ''}
 ${r.flags
   .map((f) => {
     const def = flags[f.key];
     return `<div class="flag"><span class="tile ${f.weight >= 30 ? 'strong' : ''}">${I(def.icon)}</span><div><h3>${def.title[L]}</h3>${!noRaw && f.start >= 0 ? `<blockquote dir="auto">“${esc(r.text.slice(f.start, Math.min(f.end, f.start + 110)))}”</blockquote>` : ''}<p>${def.info[L]}</p></div></div>`;
   })
   .join('')}
 ${!noRaw && r.links.length ? `<div class="sectiontitle"><h3>${t('links')}</h3></div><div class="annotated" dir="ltr">${r.links.map(esc).join('<br>')}</div><p class="hint">${t('noLinks')}</p>` : ''}
 <div class="hint2">${I('Info')}<div>${modelContext(r)} <button style="display:inline;color:var(--blue)" data-action="explain">${t('explain')}</button></div></div></section>
 ${livePanel(L)}
 <section class="panel detail"><h2>${t('next')}</h2><ul class="reading">${r.actions.map((a) => `<li>${t(a)}</li>`).join('')}</ul>
 ${guidance.length ? `<div class="refs"><h3>${t('sources')}</h3><p>${t('reference')}</p>${guidance.map(ref).join('')}</div>` : ''}
 <div class="actions" style="margin-top:22px"><button class="secondary" data-action="copy">${I('Copy')}${t('copy')}</button>
 <button class="primary" data-action="save">${I('Download')}${t('download')}</button></div></section></article>`;
  mountLive(r);
  if ($('#marked'))
    $('#marked').addEventListener('toggle', async (e) => {
      if (e.target.open)
        await markImage($('#markedCanvas'), data(), analyze(data().original.slice(0, 5000)).flags);
    });
}
const when = (time) =>
  new Date(time).toLocaleString(L === 1 ? 'ur-PK' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
function historyPage() {
  $('#app').innerHTML =
    `<section class="pagehead"><div class="toprow"><h1>${t('historyTitle')}</h1>${logs.length ? `<button class="secondary" data-action="clearHistory">${I('Trash2')}${t('clearHistory')}</button>` : ''}</div><p>${t('historyIntro')}</p></section>
 <section class="panel detail">${
   logs.length
     ? logs
         .map(
           (r, i) => `<div class="logrow report ${r.level}"><span class="tile">${I(modeIcon[r.type])}</span>
 <button class="review" data-review="${i}">${t(r.type)} · ${r.claim ? t(claimChecks[r.claim].title) : t('flags') + ' (' + r.flags.length + ')'}<small>${when(r.time)}</small></button>
 <span class="tag">${t(r.level)} ${noScore(r) ? '' : r.score}</span><button class="iconbtn" data-remove="${i}" aria-label="${t('delete')}">${I('Trash2')}</button></div>`,
         )
         .join('')
     : `<div class="empty"><span class="tile">${I('History')}</span><h2>${t('empty')}</h2><p>${t('emptyText')}</p><button class="primary" data-action="new">${t('scanAgain')}</button></div>`
 }</section>`;
}
function guidePage() {
  const tips = [
    ['bank', 'Landmark', 'noShare', 'bank', 'codes'],
    ['scholar', 'GraduationCap', 'hecTip', 'hec', 'scholarships'],
    ['bisp', 'MessageSquareText', 'bispTip', 'bisp'],
    ['ncciaTitle', 'Landmark', 'contactNccia', 'nccia', 'ncciaContact'],
    ['parcel', 'Package', 'noLink'],
    ['prize', 'Trophy', 'noPay', 'jobs'],
    ['privacyTitle', 'LockKeyhole', 'privacyNote'],
    ['explain', 'ScanText', 'scoreNote'],
  ];
  $('#app').innerHTML =
    `<section class="pagehead"><h1>${t('guide')}</h1><p>${t('guideIntro')}</p></section><div class="panel detail">${tips.map(([title, icon, tip, ...refs]) => `<details class="guideItem"><summary><span class="tile">${I(icon)}</span>${t(title)}${I('ChevronDown')}</summary><div class="answer"><p>${t(tip)}</p>${refs.map(ref).join('')}${examples[title] ? `<button class="secondary" style="margin-top:12px" data-example="${title}">${I('MessageCircle')}${t('examples')}</button>` : ''}</div></details>`).join('')}</div><div class="panel detail"><h3>${t('next')}</h3><p>${t('acted')}</p></div>`;
}
function render(scroll = true) {
  header();
  ({ scanner, history: historyPage, guide: guidePage, report })[view]();
  if (scroll) {
    window.scrollTo(0, 0);
    $('#app').focus({ preventScroll: true });
  }
}
function cancelJob() {
  ++job;
  abort?.abort();
  abort = null;
  busy = false;
  starting = false;
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  stream?.getTracks().forEach((tr) => tr.stop());
  recorder = null;
  clearInterval(recordTime);
}
function reset(key = mode) {
  if (draft[key].url) URL.revokeObjectURL(draft[key].url);
  draft[key] = blank();
}
function switchView(page) {
  if (busy || starting) {
    cancelJob();
    if (data().url) data().manual = true;
  }
  view = page;
  render();
}
function input(s) {
  if (s.length > 5000) {
    showError('tooLong');
    return;
  }
  data().text = s;
  data().error = '';
  $('#message').value = s;
  $('#error').hidden = true;
  $('#clear').hidden = !s;
  $('#counter').textContent = s.length.toLocaleString('en-US') + ' / 5,000';
}
function showError(k) {
  data().error = k;
  $('#error').textContent = t(k);
  $('#error').hidden = false;
}
function scan() {
  if (busy) return;
  const m = data(),
    text = m.text;
  if (!text.trim()) {
    showError(mode === 'text' || m.manual ? 'noText' : 'emptyMedia');
    $('#message')?.focus();
    return;
  }
  if (text.length > 5000) {
    showError('tooLong');
    return;
  }
  const r = analyze(text);
  r.type = mode;
  r.time = Date.now();
  logs.unshift(summary(r));
  logs = logs.slice(0, 30);
  storeLogs();
  result = { ...r, text };
  view = 'report';
  render();
}
function exportSummary() {
  const r = result;
  const lines = [
    'ScamShield AI',
    when(r.time),
    t(r.type),
    t(r.level) + (noScore(r) ? '' : '  ' + r.score + '/100'),
    assessment(r),
    ...claimText(r),
    '',
    ...r.flags.map((f) => flags[f.key].title[L] + ' — ' + flags[f.key].info[L]),
    '',
    modelContext(r),
    ...(noScore(r) ? [] : [t('scoreNote')]),
    '',
    t('next'),
    nextText(r),
    '',
    ...r.refs.map((k) => sources[k].join(' • ')),
  ];
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + lines.join('\n')], { type: 'text/plain;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ScamShield-' + r.time + '.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function loadMedia(file) {
  if (!file || busy) return;
  const im = mode === 'image';
  if (
    !file.size ||
    file.size > (im ? 10 : 15) * 1024 * 1024 ||
    !(im
      ? /^image\/(png|jpeg|webp)$/i.test(file.type)
      : /^audio\//.test(file.type) || /\.(webm|wav|mp3|ogg|m4a|opus)$/i.test(file.name))
  ) {
    showError('fileError');
    return;
  }
  const old = data().language;
  reset();
  let m = data();
  m.language = old;
  m.name = file.name;
  m.file = file;
  m.url = URL.createObjectURL(file);
  await runMedia();
}
async function runMedia() {
  const m = data(),
    id = ++job;
  busy = true;
  m.error = '';
  m.lines = null;
  m.text = '';
  m.manual = false;
  abort = new AbortController();
  entry();
  try {
    const r = await extract(mode, m.file, m.language, abort.signal, (p) => {
      if (id === job && $('#percent')) $('#percent').textContent = p;
    });
    if (id !== job) return;
    if (!r.text?.trim()) throw Error('failed');
    Object.assign(m, r);
    if (r.text.length > 5000) m.error = 'tooLong';
  } catch (e) {
    if (id !== job) return;
    m.error = e.message === 'fileError' ? 'fileError' : 'failed';
  } finally {
    if (id === job) {
      busy = false;
      m.manual = true;
      entry();
    }
  }
}
async function record() {
  if (starting || busy) return;
  starting = true;
  const id = ++job;
  try {
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (job !== id || mode !== 'voice' || view !== 'scanner') {
      acquired.getTracks().forEach((x) => x.stop());
      return;
    }
    stream = acquired;
    let parts = [],
      rec = new MediaRecorder(stream);
    recorder = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    rec.onstop = () => {
      acquired.getTracks().forEach((x) => x.stop());
      if (id !== job) return;
      recorder = null;
      clearInterval(recordTime);
      busy = false;
      entry();
      loadMedia(
        new File(parts, ['recording.' + (rec.mimeType.includes('mp4') ? 'm4a' : 'webm')], {
          type: rec.mimeType || 'audio/webm',
        }),
      );
    };
    rec.start();
    busy = true;
    entry();
    let seconds = 0;
    recordTime = setInterval(() => {
      seconds++;
      if ($('#percent')) $('#percent').textContent = seconds + ' s';
      if (seconds >= 88 && rec.state === 'recording') rec.stop();
    }, 1000);
  } catch {
    if (id === job) {
      cancelJob();
      entry();
      showError('micError');
    }
  } finally {
    if (job === id) starting = false;
  }
}
async function paste() {
  const id = job;
  try {
    if (mode === 'image' && !data().manual) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        let type = item.types.find((x) => x.startsWith('image/'));
        if (type) {
          const blob = await item.getType(type);
          if (id === job && view === 'scanner')
            await loadMedia(new File([blob], ['clipboard.png'], { type }));
          return;
        }
      }
      throw Error();
    }
    const s = await navigator.clipboard.readText();
    if (!s) throw Error();
    if (id === job && $('#message')) input(s);
  } catch {
    if (id === job && view === 'scanner') {
      showError('pasteHelp');
      $('#message')?.focus();
    }
  }
}
const actions = {
  scan,
  paste,
  record,
  retry: runMedia,
  save: exportSummary,
  clear: () => {
    input('');
    $('#message').focus();
  },
  new: () => {
    cancelJob();
    Object.keys(draft).forEach(reset);
    mode = 'text';
    result = null;
    switchView('scanner');
  },
  edit: () => switchView('scanner'),
  back: () => switchView('history'),
  upload: () => $('#upload').click(),
  manual: () => {
    data().manual = true;
    data().error = '';
    entry();
    $('#message').focus();
  },
  cancel: () => {
    cancelJob();
    reset();
    entry();
  },
  resetMedia: () => {
    cancelJob();
    reset();
    entry();
  },
  stop: () => {
    if (recorder?.state === 'recording') recorder.stop();
  },
  sampleMedia: async () => {
    const k = mode;
    const file =
      k === 'image'
        ? await sampleImage()
        : new File([await (await fetch('./assets/example.wav')).blob()], ['example.wav'], {
            type: 'audio/wav',
          });
    if (k === mode && view === 'scanner') await loadMedia(file);
  },
  clearHistory: () => modal(t('clearHistory'), `<p>${t('confirm')}</p>`, true),
  close: () => $('#modal').close(),
  erase: () => {
    logs = [];
    storeLogs();
    $('#modal').close();
    historyPage();
  },
  privacy: () => modal(t('privacyTitle'), `<p>${t('privacyNote')}</p>`),
  explain: () => modal(t('explain'), `<p>${t('scoreNote')}</p>`),
  copy: async () => {
    try {
      await navigator.clipboard.writeText(
        [
          t(result.level),
          ...claimText(result),
          nextText(result),
          ...claimRefs(result.claim).map((k) => sources[k].join(' • ')),
        ].join('\n'),
      );
      toast(t('copied'));
    } catch {
      modal(t('next'), `<p style="white-space:pre-line">${esc(nextText(result))}</p>`);
    }
  },
};
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.view) {
    switchView(d.view);
    return;
  }
  if (d.tab) {
    if (d.tab !== mode) {
      cancelJob();
      if (data().url) data().manual = true;
      mode = d.tab;
      scanner();
      $('.tab[aria-selected=true]').focus({ preventScroll: true });
    }
    return;
  }
  if (d.example) {
    cancelJob();
    mode = 'text';
    draft.text = { ...blank(), text: examples[d.example][L] };
    view = 'scanner';
    render(false);
    if (!$('#message').getBoundingClientRect().top || $('#message').getBoundingClientRect().top < 0)
      $('#message').scrollIntoView({ block: 'center' });
    $('#message').focus({ preventScroll: true });
    return;
  }
  if (d.review != null) {
    result = logs[Number(d.review)];
    switchView('report');
    return;
  }
  if (d.remove != null) {
    logs.splice(Number(d.remove), 1);
    storeLogs();
    historyPage();
    return;
  }
  if (d.action && actions[d.action]) {
    try {
      await actions[d.action]();
    } catch {
      toast(t('failed'));
    }
  }
});
document.addEventListener('keydown', (e) => {
  if (e.target.dataset.tab && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    const ix = Object.keys(modeIcon).indexOf(mode),
      d = (e.key === 'ArrowRight' ? 1 : -1) * (L === 1 ? -1 : 1);
    document.querySelectorAll('.tab')[(ix + d + 3) % 3].click();
  }
  if (e.target.id === 'message' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    scan();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'message') {
    data().text = e.target.value;
    data().error = '';
    $('#clear').hidden = !e.target.value;
    $('#counter').textContent = e.target.value.length.toLocaleString('en-US') + ' / 5,000';
    $('#error').hidden = true;
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'language') {
    L = +e.target.value;
    put('lang', L);
    render(false);
  }
  if (e.target.id === 'upload') loadMedia(e.target.files[0]);
  if (e.target.id === 'mediaLang') {
    data().language = e.target.value;
    if (data().file) runMedia();
  }
});
document.addEventListener('paste', (e) => {
  if (view !== 'scanner' || busy) return;
  const file = e.clipboardData?.files?.[0];
  if (file?.type?.startsWith('image/')) {
    e.preventDefault();
    mode = 'image';
    scanner();
    loadMedia(file);
    return;
  }
  if (
    e.target.id === 'message' &&
    e.clipboardData.getData('text').length +
      e.target.value.length -
      (e.target.selectionEnd - e.target.selectionStart) >
      5000
  ) {
    e.preventDefault();
    showError('tooLong');
  }
});
for (const event of ['dragover', 'dragleave', 'drop'])
  document.addEventListener(event, (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    if (view !== 'scanner' || busy) return;
    $('#dropzone')?.classList.toggle('drag', event === 'dragover');
    if (event === 'drop') {
      const f = e.dataTransfer?.files[0];
      if (!f) return;
      if (mode === 'text') {
        mode = f.type.startsWith('audio/') ? 'voice' : 'image';
        scanner();
      }
      loadMedia(f);
    }
  });
window.addEventListener('pagehide', () => cancelJob());
paint();
render(false);
