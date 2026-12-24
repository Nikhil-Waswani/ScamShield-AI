import { icons } from './icons.js';
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const icon = (n) =>
  `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${icons[n]}</svg>`;
const field = (name, label, placeholder) =>
  `<label>${label}<input name="${name}" maxlength="${['sender', 'offer', 'official'].includes(name) ? 253 : 90}" placeholder="${placeholder}" autocomplete="off" spellcheck="false" ${name === 'company' ? 'required' : ''}></label>`;
const domain = (value) => {
  if (!value.trim()) return '';
  const url = new URL(
    value
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^/, 'https://'),
  );
  if (!url.hostname.includes('.') || url.password || url.username) throw Error();
  return url.hostname.toLowerCase().replace(/^www\./, '');
};
export function livePanel(lang) {
  return `<details class="panel live"><summary>${icon('Globe')}<span>${['Verify a company or offer', 'کمپنی یا پیشکش کی جانچ', 'Company ya offer check karein'][lang]}<small>${['Live public sources', 'آن لائن ذرائع', 'Online hawalay'][lang]}</small>${icon('ChevronDown')}</summary>
 <form lang="en" dir="ltr" autocomplete="off">
 <p>Review these public search terms. Only the company name is required. Use a domain you found independently for comparison.</p>
 <div class="query">
 ${field('company', 'Company *', 'Employer name')}
 ${field('role', 'Role or programme', 'Software engineer')}
 ${field('official', 'Known company domain', 'company.com')}
 ${field('sender', 'Recruiter email domain', 'domain after @')}
 ${field('offer', 'Offer website domain', 'application host only')}
 ${field('person', 'Public recruiter name', 'Optional')}
 </div>
 <details class="extra"><summary>Greenhouse job board</summary>${field('boardId', 'Board ID if known', 'Otherwise estimated from company name')}</details>
 <p class="disclose">Run a live check to send these fields to ScamShield and relevant search, registry and job services. Never include private details. Searches use Bing or Brave, Google News, GLEIF, Greenhouse and domain registries. The original message stays here. Search results can include unsafe sites.</p>
 <button type="submit" class="primary">${icon('Search')} Run live check</button>
 <div class="checks" aria-live="polite"></div>
 </form></details>`;
}
const link = (label, url) =>
  `<a href="${esc(url)}" target="_blank" rel="noreferrer noopener">${esc(label)} ${icon('ExternalLink')}</a>`;
function manual(v) {
  const q = (x) => 'https://www.google.com/search?q=' + encodeURIComponent(x);
  const n = '"' + v.company + '"';
  return `<h3>Check independently</h3><div class="alternates">${[
    link('Business records', q(n + ' site:opencorporates.com')),
    link('Careers', q((v.official ? 'site:' + v.official : n) + ' careers ' + v.role)),
    link(
      'LinkedIn jobs',
      'https://www.linkedin.com/jobs/search/?keywords=' + encodeURIComponent(v.company + ' ' + v.role),
    ),
    link('Recruiter', q('site:linkedin.com/in ' + n + ' ' + v.person)),
    link('Scam reports', q(n + ' recruitment complaints fraud scam')),
    ...[...new Set([v.sender, v.offer, v.official].filter(Boolean))].map((d) =>
      link('ICANN · ' + d, 'https://lookup.icann.org/en/lookup?name=' + encodeURIComponent(d)),
    ),
  ].join('')}</div>`;
}
export function verdict(rows, localHigh) {
  if (rows.some((r) => r.signal === 'danger')) return 'Likely scam';
  if (localHigh || rows.some((r) => r.signal === 'caution')) return 'Suspicious';
  return 'Insufficient evidence';
}
export function mountLive(report) {
  const form = document.querySelector('.live form');
  if (!form) return;
  const out = form.querySelector('.checks'),
    btn = form.querySelector('button');
  let current;
  const message = report?.text || '';
  const email = message.match(/[\w.+-]+@([\w.-]+\.[a-z]{2,})/i);
  const website = message.match(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/i);
  if (email) form.elements.sender.value = email[1];
  if (website) form.elements.offer.value = website[1];
  for (const name of ['sender', 'offer', 'official'])
    form.elements[name].addEventListener('change', (e) => {
      const el = e.target;
      try {
        el.value = domain(el.value.split('@').pop());
      } catch {
        el.value = '';
        el.placeholder = 'Enter a valid domain';
      }
    });
  form.oninput = (event) => {
    if (out.contains(event.target)) return;
    current?.abort();
    btn.disabled = false;
    out.replaceChildren();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, x.trim()]));
    try {
      for (const k of ['sender', 'official', 'offer']) v[k] = domain(v[k].split('@').pop());
      if (v.company.length < 2 || [v.company, v.role, v.person].some((x) => /[<>"@:/\\]|\d{7}/.test(x)))
        throw Error();
    } catch {
      out.textContent =
        'Use a company name and public domains only. Remove phone numbers and private details.';
      return;
    }
    current?.abort();
    const ctrl = (current = new AbortController());
    btn.disabled = true;
    out.innerHTML = `<p role="status">Checking public records, jobs, domains and news…</p>`;
    const timer = setTimeout(() => ctrl.abort('timeout'), 24000);
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(v),
        signal: ctrl.signal,
        credentials: 'same-origin',
      });
      if (!res.ok) throw Error();
      const { rows, checked } = await res.json();
      if (ctrl !== current) return;
      const count = rows.filter((r) => r.signal === 'unavailable').length;
      const result = verdict(rows, report?.level === 'high');
      out.innerHTML = `<div class="decide"><h2>${result}</h2><p>${esc(v.company)} · ${esc(new Date(checked).toLocaleString())}</p>
 <p>${count} of ${rows.length} checks unavailable. Listings and profiles cannot authenticate an offer. Confirm the recruiter and exact vacancy with HR through an independent channel.</p>
 ${report?.level === 'high' ? '<p>Your local message scan also flagged high risk.</p>' : ''}</div>
 ${rows
   .map(
     (
       r,
     ) => `<details class="data ${r.signal}" ${['danger', 'caution'].includes(r.signal) || r.rows.length ? 'open' : ''}><summary>${esc(r.name)}<small>${r.signal === 'unavailable' ? 'Unavailable' : r.rows.length ? String(r.rows.length) + ' links' : r.signal === 'caution' ? 'Review' : 'Details'}</small>${icon('ChevronDown')}</summary><p>${esc(r.note)}</p>
 ${r.rows
   .filter((x) => x.url.startsWith('https://'))
   .map((x) => link(x.label + ' · ' + new URL(x.url).hostname, x.url))
   .join('')}</details>`,
   )
   .join('')}
 ${manual(v)}
 <p>Only confirm after you independently contact the employer. This decision applies to this check alone.</p>
 <label class="proof"><input type="checkbox"> I confirmed this specific offer and sender with the employer.</label>
 <button type="button" class="secondary" data-export>Save verification report</button>`;
      const decision = out.querySelector('h2'),
        proof = out.querySelector('.proof input');
      if (result === 'Likely scam' || report?.level === 'high') {proof.parentElement.previousElementSibling.remove();proof.parentElement.remove()}
      proof.onchange = () => {
        decision.textContent = proof.checked
          ? 'Verified by you · ' + result + ' from automated checks'
          : result;
      };
      out.querySelector('[data-export]').onclick = () => {
        const a = document.createElement('a');
        a.download = 'ScamShield-verification.txt';
        a.href = URL.createObjectURL(
          new Blob(
            [
              [
                decision.textContent,
                v.company, v.role, ...[v.official,v.sender,v.offer].filter(Boolean),
                checked,
                ...rows.flatMap((r) => [r.name, r.note, ...r.rows.map((x) => x.label + ' ' + x.url)]),
              ].join('\n'),
            ],
            { type: 'text/plain' },
          ),
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      };
    } catch {
      if (ctrl === current && (!ctrl.signal.aborted || ctrl.signal.reason === 'timeout'))
        out.innerHTML = 'Online checks unavailable. No verification was completed.' + manual(v);
    } finally {
      clearTimeout(timer);
      if (ctrl === current) btn.disabled = false;
    }
  };
}
