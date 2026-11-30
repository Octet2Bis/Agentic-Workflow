// Contrôles par le code d'une planche de design (aucun appel de modèle).
// Usage : node check.mjs <dossier-planche> [page.html ...]
//         node check.mjs --self-test   (prouve que chaque contrôle attrape sa faute connue)
// Règles vérifiées :
//  T1 tokens calculés = trames et surimpressions recalculées depuis le bloc à personnaliser
//  T2 aucune couleur écrite en dur hors de tokens.css (CSS, <style>, style="")
//  T3 aucune bordure de contour (border:…) : surfaces en aplats
//  D1 toute couleur rendue (texte, fond) est une valeur de tokens.css
//  D2 contraste texte/fond ≥ 4,5 (≥ 3 pour le gros texte), WCAG 2.2
//  D3 le rose et le rouge de surimpression ne portent pas de texte courant
//  D4 trois familles de polices au plus
//  D5 aucun débordement : un élément ne sort pas de son conteneur
//  D6 rayons d'angle limités à ceux de la planche (si planche.json le demande)
//  D7 aucun texte centré (si planche.json le demande : "texte_centre": false)
// Les règles propres à chaque planche viennent de planche.json → "controles" :
//  modele "riso" (trames et surimpressions recalculées) ou "palette" (couleurs_max),
//  bordures true/false, texte_interdit [tokens], rayons [valeurs calculées], polices_max.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const toHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const near = (a, b, tol = 1.5 / 255) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

function parseTokens(css) {
  const t = {};
  for (const m of css.matchAll(/--([\w-]+)\s*:\s*(#[0-9A-Fa-f]{6})\b/g)) t[m[1]] = m[2].toUpperCase();
  return t;
}

// T1 : trames (ink sur papier, multiplication) et surimpressions
function checkPalette(t, max) {
  const n = new Set(Object.values(t)).size;
  return n > max ? [`T1 ${n} couleurs dans tokens.css, la planche en permet ${max}`] : [];
}

function checkTokenMath(t) {
  const out = [];
  const paper = hex(t.paper);
  const tint = (ink, k) => paper.map((p, i) => p * (1 - k * (1 - ink[i])));
  for (const ink of ['a', 'b', 'c']) {
    const src = t['ink-' + ink];
    if (!src) { out.push(`T1 encre --ink-${ink} absente`); continue; }
    for (const k of [100, 60, 30, 15]) {
      const want = toHex(tint(hex(src), k / 100)), got = t[`${ink}-${k}`];
      if (!got || !near(hex(got), hex(want))) out.push(`T1 --${ink}-${k} vaut ${got} au lieu de ${want}`);
    }
  }
  for (const [name, inks] of [['over-ac', 'ac'], ['over-bc', 'bc'], ['over-ab', 'ab']]) {
    let c = paper;
    for (const k of inks) c = c.map((v, i) => v * hex(t['ink-' + k])[i]);
    const want = toHex(c), got = t[name];
    if (!got || !near(hex(got), hex(want))) out.push(`T1 --${name} vaut ${got} au lieu de ${want}`);
  }
  return out;
}

const NAMED = /(?<![\w-])(red|blue|green|yellow|pink|black|white|gray|grey|orange|purple|navy|teal)(?![\w-])/i;
// T2 + T3 sur une source CSS (hors tokens.css)
function checkSource(label, css, ctl) {
  const out = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("data:[^"]*"\)/g, 'url(data)');
  for (const decl of clean.split(/[;{}]/)) {
    const m = decl.match(/^\s*([\w-]+)\s*:\s*(.+)$/s);
    if (!m) continue;
    const [, prop, val] = m;
    if (/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i.test(val) || (/color|background|fill|stroke|shadow/.test(prop) && NAMED.test(val)))
      out.push(`T2 ${label} : couleur en dur « ${prop}: ${val.trim().slice(0, 60)} »`);
    if (!ctl.bordures && /^border(-(top|right|bottom|left))?(-width)?$/.test(prop) && !/^\s*(0|none)\b/.test(val))
      out.push(`T3 ${label} : bordure de contour « ${prop}: ${val.trim()} »`);
  }
  return out;
}

async function checkRendered(page, tokens, ctl) {
  return page.evaluate(([tk, ctl]) => {
    const out = [];
    const parse = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { c: p.slice(0, 3).map(v => v / 255), a: p.length > 3 ? p[3] : 1 }; };
    const hexs = Object.entries(tk).map(([k, v]) => [k, [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16) / 255)]);
    const tokenOf = c => (hexs.find(([, h]) => h.every((v, i) => Math.abs(v - c[i]) < 1.5 / 255)) || [null])[0];
    const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const name = el => (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : el.tagName.toLowerCase()) + ' « ' + (el.textContent || '').trim().slice(0, 28) + ' »';
    const exempt = el => el.closest('[aria-hidden="true"], .is-disabled, img, svg');
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = parse(getComputedStyle(e).backgroundColor); if (b && b.a > 0.5) return b.c; } return null; };
    const fams = new Set();
    const seen = new Set();
    for (const el of document.querySelectorAll('body *')) {
      if (exempt(el)) continue;
      const cs = getComputedStyle(el);
      // D1 : couleurs de fond rendues
      const bg = parse(cs.backgroundColor);
      if (bg && bg.a > 0 && !tokenOf(bg.c)) out.push(`D1 fond hors encres sur ${name(el)} (${cs.backgroundColor})`);
      const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || (el.matches('input,textarea') && el.value);
      if (!hasText || parseFloat(cs.fontSize) === 0 || cs.visibility === 'hidden') continue;
      fams.add(cs.fontFamily.split(',')[0].replace(/["']/g, '').trim());
      const fg = parse(cs.color);
      const tok = fg && tokenOf(fg.c);
      if (!tok) { out.push(`D1 texte hors encres sur ${name(el)} (${cs.color})`); continue; }
      if (ctl.texte_centre === false && cs.textAlign === 'center') out.push(`D7 texte centré sur ${name(el)}`);
      const size = parseFloat(cs.fontSize), weight = +cs.fontWeight;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      // D3 : le rose et le rouge ne portent pas de texte courant
      if ((ctl.texte_interdit || []).includes(tok) && !large) out.push(`D3 texte en ${tok} sur ${name(el)}`);
      const back = bgOf(el);
      if (!back) continue;
      const r = ratio(fg.c, back), min = large ? 3 : 4.5;
      const key = name(el) + r.toFixed(2);
      if (r < min && !seen.has(key)) { seen.add(key); out.push(`D2 contraste ${r.toFixed(2)} < ${min} sur ${name(el)}`); }
    }
    // D4
    const maxF = ctl.polices_max || 3;
    if (fams.size > maxF) out.push(`D4 ${fams.size} familles de polices : ${[...fams].join(', ')}`);
    // D6 : rayons d'angle permis par la planche
    if (ctl.rayons) for (const el of document.querySelectorAll('.page *')) {
      if (exempt(el) || (ctl.rayons_exempt || []).some(s => el.matches(s))) continue;
      const cs = getComputedStyle(el);
      for (const k of ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius']) {
        const v = cs[k].split(' ')[0];
        if (!ctl.rayons.includes(v)) { out.push(`D6 rayon ${v} sur ${name(el)} (permis : ${ctl.rayons.join(', ')})`); break; }
      }
    }
    // D5 : débordement d'un enfant hors de son parent (blocs et flex, positions normales)
    for (const el of document.querySelectorAll('.page *')) {
      if (exempt(el)) continue;
      const cs = getComputedStyle(el), p = el.parentElement;
      if (!p || cs.position === 'absolute' || cs.position === 'fixed' || cs.display === 'inline' || cs.display === 'contents') continue;
      const pcs = getComputedStyle(p);
      if (pcs.display === 'inline' || pcs.display === 'contents') continue;
      const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
      if (r.width === 0) continue;
      const pad = parseFloat(pcs.paddingRight) || 0;
      if (r.right > pr.right + 1 && pcs.overflowX === 'visible') out.push(`D5 ${name(el)} déborde de ${name(p)} de ${Math.round(r.right - pr.right)} px`);
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX === 'visible' && !['inline-flex', 'inline-grid', 'inline-block'].includes(cs.display) && el.children.length === 0 && el.clientWidth > 0 && el.textContent.trim())
        out.push(`D5 texte coupé dans ${name(el)}`);
      void pad;
    }
    return [...new Set(out)];
  }, [tokens, ctl]);
}

async function checkPlanche(dir, pages) {
  const tokensCss = fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8');
  const tokens = parseTokens(tokensCss);
  const cfgPath = path.join(dir, 'planche.json');
  const ctl = { modele: 'riso', bordures: false, polices_max: 3, texte_interdit: [], rayons: null,
    ...(fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, 'utf8')).controles : {}) };
  const out = ctl.modele === 'riso' ? [...checkTokenMath(tokens)] : [...checkPalette(tokens, ctl.couleurs_max || 8)];
  const sheets = fs.readdirSync(dir).filter(f => f.endsWith('.css') && f !== 'tokens.css').map(f => path.join(dir, f));
  const commun = path.join(dir, '..', 'commun', 'mise-en-page.css');
  if (fs.existsSync(commun)) sheets.push(commun);
  for (const f of sheets) out.push(...checkSource(path.basename(f), fs.readFileSync(f, 'utf8'), ctl));
  const b = await chromium.launch();
  for (const pg of pages) {
    const html = fs.readFileSync(path.join(dir, pg), 'utf8');
    for (const m of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) out.push(...checkSource(pg + ' <style>', m[1], ctl));
    for (const m of html.matchAll(/style="([^"]*)"/g)) out.push(...checkSource(pg + ' style=""', '{' + m[1] + '}', ctl));
    const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
    await page.goto('file://' + path.resolve(dir, pg), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    out.push(...(await checkRendered(page, tokens, ctl)).map(s => `${pg} · ${s}`));
    await page.close();
  }
  await b.close();
  return out;
}

if (process.argv[2] === '--self-test') {
  // Chaque faute connue doit être attrapée par son contrôle.
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'fautes');
  const got = await checkPlanche(dir, ['page.html']);
  const want = ['T1', 'T2', 'T3', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7'];
  const missing = want.filter(code => !got.some(v => v.includes(code + ' ')));
  console.log(got.map(v => '  attrapée : ' + v).join('\n'));
  if (missing.length) { console.log(`ÉCHEC : fautes non attrapées ${missing.join(', ')}`); process.exit(1); }
  console.log(`OK : les ${want.length} fautes connues sont attrapées.`);
} else {
  const [dir, ...pages] = process.argv.slice(2);
  const list = pages.length ? pages : ['planche.html', 'refonte.html'].filter(f => fs.existsSync(path.join(dir, f)));
  const out = await checkPlanche(dir, list);
  if (out.length) { console.log(out.join('\n')); console.log(`\n${out.length} violation(s).`); process.exit(1); }
  console.log(`OK : ${list.join(', ')} · tokens, couleurs, bordures, contraste, encres, polices, débordements.`);
}
