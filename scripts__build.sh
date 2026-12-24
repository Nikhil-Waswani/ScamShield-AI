#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/server dist/.openai
cp -R public/. dist/client/
if test -f .openai/hosting.json; then
  cp .openai/hosting.json dist/.openai/hosting.json
else
  printf '{}\n' > dist/.openai/hosting.json
fi
node --input-type=module <<'JS'
import fs from 'node:fs';
let js=fs.readFileSync('worker/index.js','utf8').replace('export async function investigate','async function investigate');
js=js.replace("'SCANNER_HTML_SLOT'",()=>JSON.stringify(fs.readFileSync('public/index.html','utf8')));
const files={};
for(const f of fs.readdirSync('public').filter(x=>/\.(css|js)$/.test(x))){
 files['/'+f]=[f.endsWith('css')?'text/css':'text/javascript',fs.readFileSync('public/'+f,'utf8')]
}
for(const name of ['logo.svg','shield.svg'])files['/assets/'+name]=['image/svg+xml',fs.readFileSync('public/assets/'+name,'utf8')];
js=js.replace('void "EMBED_FALLBACK";',()=>'const asset='+JSON.stringify(files)+'[u.pathname]; if(asset)return new Response(asset[1],{headers:{"content-type":asset[0]+"; charset=utf-8"}});');
fs.writeFileSync('dist/server/index.js',js);
JS
node scripts/validate-artifact.mjs
