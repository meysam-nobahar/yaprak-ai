const fs = require('fs');
const path = require('path');
const SP = 'C:/Users/hp/AppData/Local/Temp/claude/C--Users-hp-Desktop-YAPRAK-AI/86f96406-f554-4b88-8b29-328f9895e14d/scratchpad/build/node_modules';
const D = require(path.join(SP, 'docx'));
const { meta, sources, sections, unverified, questions, ACCESS } = require('./content.js');

const OUT = path.join(__dirname, '..');
const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = (s) => String(s).replace(/[0-9]/g, (d) => FA[d]);

// ---------------------------------------------------------------- inline tokenizer
const LATIN = /([A-Za-z][A-Za-z0-9.\-\/+]*(?: [A-Za-z0-9][A-Za-z0-9.\-\/+]*)*)/;
function tokenize(str, bold = false) {
  const out = [];
  const parts = str.split(/(\{\{.*?\}\}|\*\*.*?\*\*|\[\[\d+\]\])/);
  for (const p of parts) {
    if (!p) continue;
    if (p.startsWith('{{')) out.push({ k: 'ltr', v: p.slice(2, -2), b: bold });
    else if (p.startsWith('**')) out.push(...tokenize(p.slice(2, -2), true));
    else if (p.startsWith('[[')) out.push({ k: 'ref', v: p.slice(2, -2) });
    else {
      for (const q of p.split(LATIN)) {
        if (!q) continue;
        if (LATIN.test(q) && q.match(LATIN)[0] === q) out.push({ k: 'ltr', v: q, b: bold });
        else out.push({ k: 't', v: fa(q), b: bold });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- HTML
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function inl(str) {
  return tokenize(str).map((t) => {
    if (t.k === 't') return t.b ? `<strong>${esc(t.v)}</strong>` : esc(t.v);
    if (t.k === 'ltr') return `<bdi dir="ltr">${t.b ? '<strong>' : ''}${esc(t.v)}${t.b ? '</strong>' : ''}</bdi>`;
    return `<sup class="ref"><a href="#src-${t.v}">[${fa(t.v)}]</a></sup>`;
  }).join('');
}

const calloutIcon = { warn: '!', info: 'i', ok: '✓' };
function blockHtml(b) {
  switch (b.t) {
    case 'h3': return `<h3>${inl(b.x)}</h3>`;
    case 'p': return `<p>${inl(b.x)}</p>`;
    case 'ul': return `<ul>${b.items.map((i) => `<li>${inl(i)}</li>`).join('')}</ul>`;
    case 'ol': return `<ol class="fa">${b.items.map((i) => `<li>${inl(i)}</li>`).join('')}</ol>`;
    case 'checklist': return `<ul class="check">${b.items.map((i) => `<li><span class="box"></span><span>${inl(i)}</span></li>`).join('')}</ul>`;
    case 'callout': return `<div class="callout ${b.kind}"><div class="ic">${calloutIcon[b.kind]}</div><div><div class="ct">${inl(b.title)}</div><div>${inl(b.x)}</div></div></div>`;
    case 'table': {
      const cg = b.widths ? `<colgroup>${b.widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : '';
      return `<div class="tw"><table>${cg}<thead><tr>${b.head.map((h) => `<th>${inl(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c, i) => `<td${i === 0 ? ' class="first"' : ''}>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    case 'signtable': return `<div class="tw"><table class="sign"><colgroup><col style="width:34%"><col style="width:33%"><col style="width:33%"></colgroup><thead><tr><th>سمت</th><th>نام</th><th>امضا و تاریخ</th></tr></thead><tbody>${b.rows.map((r) => `<tr><td class="first">${inl(r[0])}</td><td>${inl(r[1])}</td><td></td></tr>`).join('')}</tbody></table></div>`;
    case 'svg': return diagramSvg();
    default: throw new Error('unknown block ' + b.t);
  }
}

function diagramSvg() {
  const T = (x, y, s, cls = '') => `<text x="${x}" y="${y}" class="${cls}" text-anchor="middle" direction="rtl">${esc(fa(s))}</text>`;
  const box = (x, y, w, h, cls) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" class="${cls}"/>`;
  const ar = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="ln" marker-end="url(#arr)"/>`;
  let s = `<figure class="fig"><svg viewBox="0 0 760 382" role="img" aria-label="نمودار ساختار سامانه: کاربران، دروازهٔ امنیتی، سرور اختصاصی با نواحی جدا و سه لایه بکآپ">
<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah"/></marker></defs>`;
  s += box(585, 18, 160, 258, 'grp') + T(665, 40, 'کاربران', 'gt');
  [['حسابداران (تا ۶ نفر)', 54], ['گرافیست', 102], ['توسعه‌دهنده وب', 150], ['مدیر + توکن کلید', 198]].forEach(([t, y]) => { s += box(597, y, 136, 38, 'bx') + T(665, y + 24, t); });
  s += box(412, 100, 140, 110, 'gate') + T(482, 138, 'فایروال و VPN', 'gt') + T(482, 164, 'گواهی شخصی') + T(482, 186, '+ کد دومرحله‌ای TOTP', 'sm');
  s += ar(585, 155, 554, 155) + ar(412, 155, 384, 155);
  s += box(18, 18, 364, 258, 'grp') + T(200, 40, 'سرور فیزیکی اختصاصی (کولوکیشن)', 'gt');
  [[206, 54, 'ناحیهٔ حسابداری', 'هلو + SQL'], [32, 54, 'ناحیهٔ گرافیک', 'ماشین دارای GPU'], [206, 126, 'ناحیهٔ توسعه', 'بدون داده‌ی حسابداری'], [32, 126, 'ناحیهٔ مدیریت', 'لاگ و مدیریت سرور']].forEach(([x, y, a, b]) => { s += box(x, y, 162, 62, 'bx') + T(x + 81, y + 26, a, 'gt') + T(x + 81, y + 48, b, 'sm'); });
  s += box(32, 204, 336, 56, 'enc') + T(200, 228, 'رمزگذاری دیسک', 'gt') + T(200, 248, 'کلید اصلی روی توکن فیزیکی (نزد مدیر)', 'sm');
  s += `<line x1="200" y1="276" x2="200" y2="296" class="ln"/><line x1="129" y1="296" x2="616" y2="296" class="ln"/>`;
  s += ar(129, 296, 129, 318) + ar(365, 296, 365, 318) + ar(616, 296, 616, 318);
  [[490, 252, 'بکآپ ۱: دستگاه PBS جدا', 'همان دیتاسنتر'], [250, 230, 'بکآپ ۲: دیتاسنتر دوم', 'رمزگذاری‌شده'], [18, 222, 'بکآپ ۳: دیسک آفلاین', 'جدا از شبکه']].forEach(([x, w, a, b]) => { s += box(x, 320, w, 54, 'bk') + T(x + w / 2, 344, a, 'gt') + T(x + w / 2, 364, b, 'sm'); });
  s += `</svg><figcaption>شکل ۱ — ساختار پیشنهادی. ورود از بیرون فقط از دروازهٔ VPN انجام می‌شود.</figcaption></figure>`;
  return s;
}

const CSS = `
:root{--ink:#1c2430;--mut:#5b6674;--line:#cfd6de;--bg:#eef1f4;--paper:#fff;--navy:#1f3a4d;--teal:#2f6b8a;--soft:#f3f6f9;
--warn-bg:#fbf3e0;--warn:#a8710f;--info-bg:#eaf1f5;--info:#2f6b8a;--ok-bg:#e9f3ec;--ok:#2f7a4b}
@media (prefers-color-scheme:dark){:root{--ink:#e6ebf0;--mut:#a3adb9;--line:#3a4655;--bg:#12171d;--paper:#1a212a;--navy:#cfe0ec;--teal:#7fb2cf;--soft:#222b36;
--warn-bg:#352c17;--warn:#e0b25a;--info-bg:#1c2c38;--info:#7fb2cf;--ok-bg:#1b2f23;--ok:#7cc496}}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;font-family:Tahoma,"Segoe UI","Vazirmatn",Arial,sans-serif;color:var(--ink);line-height:1.85;font-size:10.5pt;-webkit-font-smoothing:antialiased}
.page{background:var(--paper);width:210mm;min-height:297mm;margin:16px auto;padding:16mm 15mm 18mm;box-shadow:0 1px 6px rgba(0,0,0,.12);position:relative}
h1,h2,h3{color:var(--navy);line-height:1.5;margin:0}
h2{font-size:17pt;margin:0 0 10px;padding-bottom:8px;border-bottom:2px solid var(--navy);display:flex;gap:10px;align-items:baseline}
h2 .num{background:var(--navy);color:var(--paper);min-width:30px;height:30px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:13pt;flex:none;transform:translateY(-2px)}
h3{font-size:12pt;margin:14px 0 4px}
p{margin:6px 0}
ul,ol{margin:6px 0;padding-inline-start:22px}
li{margin:3px 0}
ol.fa{list-style:persian}
sup.ref{font-size:7.5pt;line-height:0;margin-inline-start:1px}
sup.ref a{color:var(--teal);text-decoration:none}
.tw{margin:8px 0;overflow:visible}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9pt;line-height:1.65}
th{background:var(--navy);color:var(--paper);text-align:start;font-weight:700;padding:6px 8px;border:1px solid var(--navy)}
td{padding:6px 8px;border:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere;word-break:normal}
td.first{font-weight:700;background:var(--soft)}
tr{break-inside:avoid}
thead{display:table-header-group}
.callout{display:flex;gap:10px;padding:10px 12px;border-radius:10px;margin:10px 0;border-inline-start:5px solid;break-inside:avoid;font-size:9.8pt}
.callout .ic{flex:none;width:22px;height:22px;border-radius:50%;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;font-size:11pt;margin-top:2px}
.callout .ct{font-weight:700;margin-bottom:2px}
.callout.warn{background:var(--warn-bg);border-color:var(--warn)}.callout.warn .ic{background:var(--warn)}
.callout.info{background:var(--info-bg);border-color:var(--info)}.callout.info .ic{background:var(--info)}
.callout.ok{background:var(--ok-bg);border-color:var(--ok)}.callout.ok .ic{background:var(--ok)}
ul.check{list-style:none;padding:0}
ul.check li{display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-bottom:1px dashed var(--line)}
.box{flex:none;width:15px;height:15px;border:1.6px solid var(--navy);border-radius:3px;margin-top:6px}
table.sign td{height:44px}
.fig{margin:8px 0}
.fig svg{width:100%;height:auto;display:block;font-family:inherit}
.fig figcaption{font-size:8.5pt;color:var(--mut);text-align:center;margin-top:4px}
.fig .grp{fill:var(--soft);stroke:var(--line);stroke-width:1.2}
.fig .bx{fill:var(--paper);stroke:var(--teal);stroke-width:1.3}
.fig .gate{fill:var(--info-bg);stroke:var(--info);stroke-width:1.6}
.fig .enc{fill:var(--warn-bg);stroke:var(--warn);stroke-width:1.3}
.fig .bk{fill:var(--ok-bg);stroke:var(--ok);stroke-width:1.3}
.fig text{fill:var(--ink);font-size:13px}
.fig text.gt{font-weight:700;font-size:13.5px}
.fig text.sm{font-size:11.5px;fill:var(--mut)}
.fig .ln{stroke:var(--mut);stroke-width:1.5;fill:none}
.fig .ah{fill:var(--mut)}
.cover{display:flex;flex-direction:column;justify-content:space-between;padding:26mm 20mm 20mm}
.cover .tag{display:inline-block;border:1.5px solid var(--navy);color:var(--navy);padding:3px 12px;border-radius:999px;font-size:10pt;font-weight:700}
.cover h1{font-size:25pt;line-height:1.6;margin:26px 0 10px;text-wrap:balance}
.cover .sub{font-size:13pt;color:var(--mut);margin:0 0 30px}
.cover .rule{height:4px;width:90px;background:var(--navy);border-radius:2px;margin:6px 0 26px}
.cover table{font-size:11pt}
.cover td.first{width:32%}
.cover .toc{font-size:10pt;color:var(--mut);columns:2;column-gap:24px;margin:0;padding:0;list-style:none}
.cover .toc li{margin:2px 0}
.cover .toc a{color:inherit;text-decoration:none}
.src td{font-size:8.2pt}.src td.url{direction:ltr;text-align:left;font-size:7.4pt;word-break:break-all}
.small{font-size:9pt;color:var(--mut)}
.pgfoot{position:absolute;inset-inline:15mm;bottom:8mm;font-size:8pt;color:var(--mut);display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:4px}
@page{size:A4;margin:0}
@media print{
  html,body{background:#fff}
  :root{--ink:#1c2430;--mut:#5b6674;--line:#cfd6de;--paper:#fff;--navy:#1f3a4d;--teal:#2f6b8a;--soft:#f3f6f9;--warn-bg:#fbf3e0;--warn:#a8710f;--info-bg:#eaf1f5;--info:#2f6b8a;--ok-bg:#e9f3ec;--ok:#2f7a4b}
  body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .page{margin:0;box-shadow:none;width:auto;min-height:0;padding:14mm 14mm 16mm;break-before:page}
  .page:first-of-type{break-before:auto}
  .pgfoot{display:none}
  @page{margin:0 0 10mm 0}
}
@media (max-width:820px){.page{width:auto;min-height:0;margin:0;box-shadow:none;padding:20px 16px}.cover{padding:28px 16px}.cover h1{font-size:22pt}table{font-size:8.5pt}.cover .toc{columns:1}}
`;

function htmlDoc() {
  let h = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(meta.title)}</title><style>${CSS}</style></head><body>`;
  // cover
  h += `<section class="page cover"><div><span class="tag">${inl(meta.classification)} · ${inl(meta.status)}</span>
<h1>${inl(meta.title)}</h1><div class="rule"></div><p class="sub">${inl(meta.subtitle)}</p>
<div class="tw"><table><colgroup><col style="width:30%"><col style="width:70%"></colgroup><tbody>
<tr><td class="first">ویژهٔ</td><td><strong>${inl(meta.to)}</strong>، ${inl(meta.toRole)}</td></tr>
<tr><td class="first">تاریخ</td><td>${inl(meta.date)}</td></tr>
<tr><td class="first">طبقه‌بندی</td><td>${inl(meta.classification)}</td></tr>
<tr><td class="first">وضعیت</td><td>${inl(meta.status)} — ${inl(meta.version)}؛ در انتظار استعلام‌ها و بررسی حقوقی</td></tr>
<tr><td class="first">تهیه‌کننده</td><td>مشاور فنی</td></tr></tbody></table></div>
<p class="small">این سند توصیهٔ حقوقی نیست. هر ادعای فنی با منبع و تاریخ دسترسی در پیوست ثبت شده و هرجا منبع کافی نبوده، «تأییدنشده» یا «نیازمند استعلام» آمده است.</p></div>
<ul class="toc">${sections.map((s, i) => `<li><a href="#${s.id}">${fa(i + 1)}. ${esc(s.title)}</a></li>`).join('')}<li><a href="#appendix">پ. پیوست: منابع، موارد تأییدنشده و پرسش‌ها</a></li></ul></section>`;
  sections.forEach((s, i) => {
    h += `<section class="page" id="${s.id}"><h2><span class="num">${fa(i + 1)}</span><span>${esc(s.title)}</span></h2>${s.blocks.map(blockHtml).join('')}<div class="pgfoot"><span>${inl(meta.footer)}</span></div></section>`;
  });
  // appendix
  h += `<section class="page" id="appendix"><h2><span class="num">پ</span><span>پیوست: منابع، موارد تأییدنشده و پرسش‌ها</span></h2>
<h3>الف) منابع</h3><p class="small">تاریخ دسترسی همهٔ منابع: ${inl(ACCESS)}. «ثانویه» یعنی فقط نشانه است و مرجع نیست.</p>
<div class="tw"><table class="src"><colgroup><col style="width:6%"><col style="width:40%"><col style="width:14%"><col style="width:12%"><col style="width:28%"></colgroup><thead><tr><th>#</th><th>منبع</th><th>نوع</th><th>تاریخ صفحه</th><th>پیوند</th></tr></thead><tbody>
${sources.map((r) => `<tr id="src-${r[0]}"><td class="first">${fa(r[0])}</td><td dir="auto">${inl(r[1])}</td><td>${inl(r[2])}</td><td>${inl(r[3] || '—')}</td><td class="url"><a href="${r[4]}">${esc(r[4])}</a></td></tr>`).join('')}
</tbody></table></div>
<h3>ب) موارد تأییدنشده (نیازمند استعلام)</h3><ol class="fa">${unverified.map((u) => `<li>${inl(u)}</li>`).join('')}</ol>
<h3>پ) پرسش‌هایی که باید کتباً پرسیده شود</h3>
${questions.map(([who, qs]) => `<p><strong>${esc(who)}</strong></p><ul>${qs.map((q) => `<li>${inl(q)}</li>`).join('')}</ul>`).join('')}
</section></body></html>`;
  return h;
}

fs.writeFileSync(path.join(OUT, 'yaprak-infrastructure-plan.html'), htmlDoc(), 'utf8');

// ---------------------------------------------------------------- DOCX
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, AlignmentType, HeadingLevel, Footer, PageNumber, Tab, ExternalHyperlink, VerticalAlign, TableLayoutType } = D;

const FONT = 'Tahoma';
const NAVY = '1F3A4D';
const W = 9638; // A4 width 11906 - 2*1134
const CALL = { warn: ['FBF3E0', 'A8710F'], info: ['EAF1F5', '2F6B8A'], ok: ['E9F3EC', '2F7A4B'] };

function runs(str, o = {}) {
  return tokenize(str).map((t) => {
    const base = { font: FONT, size: o.size || 21, bold: t.b || o.bold, color: o.color };
    if (t.k === 't') return new TextRun({ ...base, text: t.v, rightToLeft: true });
    if (t.k === 'ltr') return new TextRun({ ...base, text: t.v, rightToLeft: false });
    return new TextRun({ ...base, text: `[${fa(t.v)}]`, rightToLeft: true, superScript: true, color: '2F6B8A' });
  });
}
const para = (str, o = {}) => new Paragraph({ bidirectional: true, spacing: { before: o.before ?? 60, after: o.after ?? 80, line: o.line ?? 340 }, alignment: o.align, keepNext: o.keepNext, indent: o.indent, children: runs(str, o), pageBreakBefore: o.pbb });
const item = (mark, str, o = {}) => new Paragraph({ bidirectional: true, spacing: { before: 30, after: 50, line: 330 }, indent: { start: 540, hanging: 360 }, children: [new TextRun({ text: mark, font: FONT, size: o.size || 21, rightToLeft: true, color: NAVY, bold: true }), new TextRun({ children: [new Tab()], font: FONT }), ...runs(str, o)] });

const border = (c = 'CFD6DE', sz = 4) => ({ style: BorderStyle.SINGLE, size: sz, color: c });
const allB = (c, sz) => ({ top: border(c, sz), bottom: border(c, sz), left: border(c, sz), right: border(c, sz) });
function cell(children, w, o = {}) {
  return new TableCell({ width: { size: w, type: WidthType.DXA }, margins: { top: 70, bottom: 70, left: 110, right: 110 }, borders: allB(o.bc || 'CFD6DE', 4), verticalAlign: VerticalAlign.TOP, shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined, children });
}
function tbl(b) {
  const total = b.widths.reduce((a, c) => a + c, 0);
  let acc = 0;
  const cw = b.widths.map((w, i) => { const v = i === b.widths.length - 1 ? W - acc : Math.round((w / total) * W); acc += v; return v; });
  const head = new TableRow({ tableHeader: true, cantSplit: true, children: b.head.map((h, i) => cell([para(h, { size: 18, bold: true, color: 'FFFFFF', before: 0, after: 0, line: 300 })], cw[i], { fill: NAVY, bc: NAVY })) });
  const rows = b.rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell([para(c, { size: 18, bold: i === 0, before: 0, after: 0, line: 310 })], cw[i], { fill: i === 0 ? 'F3F6F9' : undefined })) }));
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, visuallyRightToLeft: true, layout: TableLayoutType.FIXED, rows: [head, ...rows] });
}
function callout(b) {
  const [fill, bc] = CALL[b.kind];
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W], visuallyRightToLeft: true, rows: [new TableRow({ cantSplit: true, children: [new TableCell({ width: { size: W, type: WidthType.DXA }, margins: { top: 100, bottom: 100, left: 160, right: 160 }, shading: { type: ShadingType.CLEAR, color: 'auto', fill }, borders: { top: border(fill), bottom: border(fill), left: border(fill), right: border(bc, 24) }, children: [para(b.title, { bold: true, color: bc, before: 0, after: 40 }), para(b.x, { size: 20, before: 0, after: 0 })] })] })] });
}
const gap = () => new Paragraph({ spacing: { before: 0, after: 60 }, children: [] });

function blockDocx(b) {
  switch (b.t) {
    case 'h3': return [para(b.x, { bold: true, size: 24, color: NAVY, before: 200, after: 60, keepNext: true })];
    case 'p': return [para(b.x)];
    case 'ul': return b.items.map((i) => item('•', i));
    case 'ol': return b.items.map((i, n) => item(fa(n + 1) + '.', i));
    case 'checklist': return b.items.map((i) => item('☐', i));
    case 'callout': return [gap(), callout(b), gap()];
    case 'table': return [gap(), tbl(b), gap()];
    case 'signtable': return [gap(), tbl({ head: ['سمت', 'نام', 'امضا و تاریخ'], widths: [34, 33, 33], rows: b.rows.map((r) => [r[0], r[1], '\u00A0\n']) }), gap()];
    case 'svg': return [para('نمودار تصویری ساختار در نسخهٔ HTML/چاپی آمده است. خلاصهٔ متنی آن:', { bold: true }), ...b.alt.map((a) => item('◂', a))];
    default: throw new Error('unknown block ' + b.t);
  }
}

const kids = [];
// cover
kids.push(new Paragraph({ bidirectional: true, spacing: { before: 1400, after: 120 }, children: [new TextRun({ text: `${meta.classification} · ${meta.status}`, font: FONT, size: 22, bold: true, color: '2F6B8A', rightToLeft: true })] }));
kids.push(new Paragraph({ bidirectional: true, spacing: { before: 200, after: 160, line: 420 }, children: [new TextRun({ text: meta.title, font: FONT, size: 52, bold: true, color: NAVY, rightToLeft: true })] }));
kids.push(new Paragraph({ bidirectional: true, spacing: { after: 500 }, border: { bottom: { style: BorderStyle.SINGLE, size: 24, color: NAVY, space: 8 } }, children: [new TextRun({ text: meta.subtitle, font: FONT, size: 26, color: '5B6674', rightToLeft: true })] }));
kids.push(tbl({ head: ['مورد', 'شرح'], widths: [28, 72], rows: [
  ['ویژهٔ', `**${meta.to}**، ${meta.toRole}`], ['تاریخ', meta.date], ['طبقه‌بندی', meta.classification],
  ['وضعیت', `${meta.status} — ${meta.version}؛ در انتظار استعلام‌ها و بررسی حقوقی`], ['تهیه‌کننده', 'مشاور فنی'] ] }));
kids.push(gap());
kids.push(para('این سند توصیهٔ حقوقی نیست. هر ادعای فنی با منبع و تاریخ دسترسی در پیوست ثبت شده و هرجا منبع کافی نبوده، «تأییدنشده» یا «نیازمند استعلام» آمده است.', { size: 19, color: '5B6674' }));
kids.push(para('فهرست بخش‌ها', { bold: true, size: 24, color: NAVY, before: 300 }));
sections.forEach((s, i) => kids.push(item(fa(i + 1) + '.', s.title, { size: 20 })));
kids.push(item('پ.', 'پیوست: منابع، موارد تأییدنشده و پرسش‌ها', { size: 20 }));

function h2(num, title) {
  return new Paragraph({ heading: HeadingLevel.HEADING_1, bidirectional: true, pageBreakBefore: true, keepNext: true, spacing: { before: 0, after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: NAVY, space: 6 } }, children: [new TextRun({ text: `${num}. ${title}`, font: FONT, size: 34, bold: true, color: NAVY, rightToLeft: true })] });
}
sections.forEach((s, i) => { kids.push(h2(fa(i + 1), s.title)); s.blocks.forEach((b) => kids.push(...blockDocx(b))); });

// appendix
kids.push(h2('پ', 'پیوست: منابع، موارد تأییدنشده و پرسش‌ها'));
kids.push(para('الف) منابع', { bold: true, size: 24, color: NAVY, before: 120, keepNext: true }));
kids.push(para(`تاریخ دسترسی همهٔ منابع: ${ACCESS}. «ثانویه» یعنی فقط نشانه است و مرجع نیست.`, { size: 19, color: '5B6674' }));
{
  const widths = [6, 38, 14, 12, 30];
  const cw = widths.map((w, i) => (i === widths.length - 1 ? W - widths.slice(0, -1).reduce((a, c) => a + Math.round(c / 100 * W), 0) : Math.round(w / 100 * W)));
  const head = new TableRow({ tableHeader: true, cantSplit: true, children: ['#', 'منبع', 'نوع', 'تاریخ صفحه', 'پیوند'].map((h, i) => cell([para(h, { size: 17, bold: true, color: 'FFFFFF', before: 0, after: 0 })], cw[i], { fill: NAVY, bc: NAVY })) });
  const rows = sources.map((r) => new TableRow({ cantSplit: true, children: [
    cell([para(fa(r[0]), { size: 16, bold: true, before: 0, after: 0 })], cw[0], { fill: 'F3F6F9' }),
    cell([(() => { const p = para(r[1], { size: 16, before: 0, after: 0, line: 290 }); return /^[A-Za-z]/.test(r[1]) ? new Paragraph({ bidirectional: false, alignment: AlignmentType.LEFT, spacing: { before: 0, after: 0, line: 290 }, children: runs(r[1], { size: 16 }) }) : p; })()], cw[1]),
    cell([para(r[2], { size: 16, before: 0, after: 0, line: 290 })], cw[2]),
    cell([para(r[3] || '—', { size: 16, before: 0, after: 0, line: 290 })], cw[3]),
    cell([new Paragraph({ spacing: { before: 0, after: 0 }, children: [new ExternalHyperlink({ link: r[4], children: [new TextRun({ text: r[4], font: 'Arial', size: 13, color: '2F6B8A', underline: {} })] })] })], cw[4]),
  ] }));
  kids.push(gap(), new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, visuallyRightToLeft: true, layout: TableLayoutType.FIXED, rows: [head, ...rows] }), gap());
}
kids.push(para('ب) موارد تأییدنشده (نیازمند استعلام)', { bold: true, size: 24, color: NAVY, before: 200, keepNext: true }));
unverified.forEach((u, n) => kids.push(item(fa(n + 1) + '.', u)));
kids.push(para('پ) پرسش‌هایی که باید کتباً پرسیده شود', { bold: true, size: 24, color: NAVY, before: 200, keepNext: true }));
questions.forEach(([who, qs]) => { kids.push(para(who, { bold: true, keepNext: true })); qs.forEach((q) => kids.push(item('•', q))); });

const doc = new Document({
  creator: 'مشاور فنی', title: meta.title, description: `${meta.classification} — ${meta.status}`,
  styles: { default: { document: { run: { font: FONT, size: 21 } } } },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } }, bidi: true },
    footers: { default: new Footer({ children: [new Paragraph({ bidirectional: true, alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CFD6DE', space: 4 } }, children: [new TextRun({ text: meta.footer + ' — صفحهٔ ', font: FONT, size: 16, color: '5B6674', rightToLeft: true }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '5B6674' })] })] }) },
    children: kids,
  }],
});
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(path.join(OUT, 'yaprak-infrastructure-plan.docx'), buf); console.log('built', buf.length); });
