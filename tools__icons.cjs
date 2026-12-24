const lib = require('lucide');
const list =
  'ScanLine ScanText History BookOpen Globe ChevronDown MessageSquareText Image Mic AudioLines Clipboard ClipboardCheck ShieldCheck ShieldAlert Check CheckCheck Shield X Trash2 Search CircleHelp ShieldQuestionMark CloudUpload Upload FileText RotateCcw Copy Download FileDown ExternalLink Info Landmark Package GraduationCap Trophy CircleCheck CircleAlert TriangleAlert LockKeyhole Lock Eye EyeOff Inbox XCircle ChevronRight Languages Link Bell Megaphone Smartphone RefreshCw Clock Clock3 CircleStop PhoneOff Hand Coins AlertOctagon Ban MessageCircle MoreHorizontal Settings2 ArrowLeft ScanFace Headphones FileAudio LoaderCircle ImagePlus FileImage Wallet UserRound Volume2 BookMarked ListChecks ListFilter BadgeCheck FileCheck2 ListVideo ImageUp ChevronLeft ChevronUp'.split(
    ' ',
  );
let icons = {};
for (let name of list) {
  if (!lib[name]) {
    console.warn(name);
    continue;
  }
  icons[name] = lib[name]
    .map(
      ([type, attrs]) =>
        '<' +
        type +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('');
}
require('fs').writeFileSync(
  require('fs').existsSync('public/index.html') ? 'public/icons.js' : 'icons.js',
  'export const icons = ' +
    JSON.stringify(icons, null, 2) +
    ';\n',
);
