// Names that were used without being defined — each one crashed a feature
// at the moment it ran:
//   - `required` in the four self-continuing background functions (removed
//     by the Bot API auth change): every AEO report, AEO scan, tech scan
//     and content autopilot that needed a second pass failed with
//     "required is not defined".
//   - `esc` in approval.js: a client's "Request changes" click.
//   - `setErr` in GoogleConnectionsPicker: Sign in / Switch account.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const code = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('PASS', name); pass++; } catch (e) { console.log('FAIL', name, '->', e.message); fail++; } }
function ok(v, label) { if (!v) throw new Error((label || 'assertion') + ' falsy'); }

for (const f of ['aeoreport-run-background', 'aeoscan-run-background', 'autopilot-run-background', 'techscan-run-background']) {
  t(f + ' continues with the internal auth header', () => {
    const src = code(read('netlify/functions/' + f + '.js'));
    ok(!/\brequired\b/.test(src.replace(/'[^']*'/g, '')), 'no bare `required`');
    ok(/\.\.\.internalHeaders\(\)/.test(src), 'uses internalHeaders()');
    ok(/import \{[^}]*\binternalHeaders\b[^}]*\} from '\.\/lib\/requireAuth\.js'/.test(src), 'imports it');
  });
}

t('startAutoFixes sends the internal auth header itself', () => {
  const src = read('netlify/functions/lib/runNotify.js');
  ok(/startAutoFixes\(fnName, clientId, base\)/.test(src));
  ok(/import \{ internalHeaders \} from '\.\/requireAuth\.js'/.test(src));
});

t('approval.js defines esc before using it', () => {
  const src = read('netlify/functions/approval.js');
  ok(/const esc = /.test(src) && src.indexOf('const esc = ') < src.indexOf('esc(row'));
});

t('GoogleConnectionsPicker defines setErr', () => {
  ok(/\[authErr, setErr\] = useState/.test(read('src/components/GoogleConnectionsPicker.jsx')));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
