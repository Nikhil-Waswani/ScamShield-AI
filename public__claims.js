export const claimSources = {
  nccia: ['NCCIA · Internships', 'https://www.nccia.gov.pk/careers.html'],
  ncciaJobs: ['NCCIA · Jobs', 'https://www.nccia.gov.pk/jobs.html'],
  ncciaContact: ['NCCIA · Office directory', 'https://nccia.gov.pk/contact.html'],
  karachiNews: ['Times of Karachi', 'https://timesofkarachi.pk/100962-nccia-karachi-internship-2026/'],
};
export const claimChecks = {
  karachiDec26: {
    title: 'karachiTitle',
    summary: 'karachiSummary',
    action: 'contactNccia',
    reviewed: 'reviewDate',
    evidence: [
      ['nccia', 'noListedIntake'],
      ['karachiNews', 'newsIntake'],
    ],
    links: ['ncciaContact'],
  },
  ncciaIntern: {
    title: 'ncciaTitle',
    summary: 'ncciaSummary',
    action: 'contactNccia',
    reviewed: 'reviewDate',
    evidence: [['nccia', 'noListedIntake']],
    links: ['ncciaContact'],
  },
  ncciaRole: {
    title: 'ncciaRoleTitle',
    summary: 'ncciaSummary',
    action: 'contactNccia',
    reviewed: 'reviewDate',
    evidence: [['ncciaJobs', 'noListedRoles']],
    links: ['ncciaContact'],
  },
  opening: { title: 'openingTitle', summary: 'checkOpening', action: 'findListing', evidence: [], links: [] },
  award: { title: 'awardTitle', summary: 'checkAward', action: 'findAward', evidence: [], links: [] },
};

const agency =
  /\bn[\s.-]*c[\s.-]*c[\s.-]*i[\s.-]*a\b|\bnational cyber[\s-]*crime investigation agency\b|این\s*سی\s*سی\s*آئی\s*اے|نیشنل سائبر\s*کرائم انویسٹی\s*گیشن ایجنسی/iu;
const internship = /\b(?:intern[\s-]*sh[i1]?ps?|interns?|intermship)\b|انٹرن\s*شپ|انٹرن\s*شپس|انٹرن\s*شپوں/iu;
const hiring =
  /\b(?:jobs?|vacanc(?:y|ies)|recruit(?:ing|ment)|hiring|positions?|openings?|nau?kr[iy]|bhart[iy]|asamia[n]?)\b|اسامیاں|آسامیاں|نوکری|ملازمت|بھرتی/iu;
const award = /\b(?:scholarships?|fellowships?|stipends?|wazifa|wazeefa)\b|اسکالرشپ|سکالرشپ|وظیفہ/iu;
const advertised =
  /\b(?:announc(?:e[sd]?|ing|ements?)|launch(?:ed|es)?|opens?|opened|opening|available|apply|applications? (?:invited|open)|invites?|intake|recruiting|hiring|vacanc(?:y|ies)|registration|enrol(?:l)? now|offer(?:s|ed)?|deadline|last date|shortlisted|selected|approved|awarded|guaranteed|elaan|ailan|elan|aayi|ayi|nikli|nikalin|shuru|khul(?:i|e)?|jari|manzoor)\b|اعلان|درخواستیں|درخواست دیں|درخواست جمع|اپلائی|مواقع|شروع|جاری|منظور|انتخاب|آخری تاریخ|بھرتی/iu;
const retrospective =
  /\b(?:i|we|she|he) (?:have |had |just )?(?:completed|finished|left|started|did|attended|applied for) (?:my |our |an? |the |her |his )?|\b(?:my|our) (?:old|previous|last) (?:job|internship)|\b(?:completed my|finished my|khatam ho|mukammal kar)|مکمل (?:کی|کر)|ختم ہو/iu;
const precaution =
  /\b(?:never pay|don't pay|do not pay|no (?:application|registration|processing) fee|beware of|anti[- ]scam|scam awareness|never share|do not share|never asks? for)\b|کبھی نہ|احتیاط کریں|نہ دیں|فیس نہیں|پیسے مت/iu;

export function identifyClaim(text) {
  const s = text.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  const isAgency = agency.test(s);
  const isIntern = internship.test(s);
  const isJob = hiring.test(s);
  const isAward = award.test(s);
  if (!isIntern && !isJob && !isAward) return null;
  const announced = advertised.test(s);
  if (
    !announced &&
    (retrospective.test(s) ||
      /\b(?:my|our) (?:internship|job|position)\b.{0,70}\b(?:ended|was|finished|is over|went well|starts|started)\b/i.test(
        s,
      ))
  )
    return null;
  if (isAgency && isIntern) return /\b(?:karachi|khi)\b|کراچی/iu.test(s) ? 'karachiDec26' : 'ncciaIntern';
  if (isAgency && isJob) return 'ncciaRole';
  if (!announced && precaution.test(s)) return null;
  if (isAward && (announced || /\bhec\b|ایچ ای سی/iu.test(s))) return 'award';
  if (
    (isIntern || isJob) &&
    (announced ||
      (isIntern &&
        s.split(' ').length <= 7 &&
        !/\b(?:my|your|mera|meri|resume|cv|report|certificate|tips|interview)\b|میری|میرا/iu.test(s)))
  )
    return 'opening';
  return null;
}

export const ncciaCheck = (key) => claimChecks[key]?.action === 'contactNccia';
export const outsideNccia = (host) => host !== 'nccia.gov.pk' && !host.endsWith('.nccia.gov.pk');
export function claimRefs(key) {
  const check = claimChecks[key];
  return check ? [...check.evidence.map(([ref]) => ref), ...check.links] : [];
}
