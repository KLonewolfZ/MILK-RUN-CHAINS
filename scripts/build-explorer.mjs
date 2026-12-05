// Builds explorer.html: one page with a plant picker that shows any of the milk-run maps.
// The plant data (plant, suppliers, map area, coast, towns, labels and page text) is read from
// each map page, so the explorer always shows the same plans as the single pages.
// Run with: npm run build:explorer
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = 'toyota-ban-pho.html';
const OUT = 'explorer.html';

const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const literal = (src) => new Function(`return (${src});`)();

function grab(html, re, file, what) {
  const m = html.match(re);
  if (!m) throw new Error(`${file}: could not find ${what}`);
  return m;
}

// Plant list, names and grouping come from index.html so the two pages never disagree.
const index = read('index.html');
const plants = literal(grab(index, /const PLANTS=(\[[\s\S]*?\n\]);/, 'index.html', 'PLANTS')[1]);

const data = plants.map((p) => {
  const html = read(p.file);
  const g = (re, what) => grab(html, re, p.file, what);
  const coast = literal(g(/const COAST=(\[.*?\]);/, 'COAST')[1]);
  // Some pages close the sea polygon with two extra points written into the SVG code instead of COAST.
  const extra = html.match(/\$\{px\(([\d.]+)\)\},\$\{py\(([\d.]+)\)\} \$\{px\(([\d.]+)\)\},\$\{py\(([\d.]+)\)\}" fill="var\(--sea\)"/);
  if (extra) coast.push([+extra[2], +extra[1]], [+extra[4], +extra[3]]);
  const la = g(/for\(let la=([\d.]+);la<=([\d.]+);/, 'latitude grid');
  const lo = g(/for\(let lo=([\d.]+);lo<=([\d.]+);/, 'longitude grid');
  const sea = html.match(/<text x="\$\{px\(([\d.]+)\)\}" y="\$\{py\(([\d.]+)\)\}"[^`]*?>อ่าวไทย<\/text>/);
  return {
    key: p.file.replace(/\.html$/, ''),
    file: p.file,
    brand: p.brand,
    name: p.name,
    tag: p.tag,
    h1: g(/<h1>([^<]+)<\/h1>/, 'h1')[1],
    sub: g(/<p class="sub">([^<]+)<\/p>/, 'subtitle')[1],
    notice: g(/<div class="notice" role="note">([\s\S]*?)<\/div>/, 'notice')[1],
    plant: literal(g(/const PLANT=(\{.*?\});/, 'PLANT')[1]),
    sup: literal(g(/const SUP=(\[[\s\S]*?\n\]);/, 'SUP')[1]),
    B: literal(g(/const B=(\{[^}]*\});/, 'map bounds')[1]),
    clLat: +g(/const CL=Math\.cos\(([\d.]+)\*toR\)/, 'projection latitude')[1],
    coast,
    towns: literal(g(/const TOWNS=(\[.*?\]);/, 'TOWNS')[1]),
    grid: { la0: +la[1], la1: +la[2], lo0: +lo[1], lo1: +lo[2] },
    sea: sea ? [+sea[2], +sea[1]] : null,
    label: g(/stroke-width="\$\{f\(3\.5\)\}" paint-order="stroke">([^<]+)<\/text>/, 'plant label')[1],
  };
});

let out = read(TEMPLATE);
function swap(from, to) {
  const n = typeof from === 'string' ? out.split(from).length - 1 : (out.match(new RegExp(from.source, from.flags + 'g')) || []).length;
  if (n !== 1) throw new Error(`${TEMPLATE}: expected exactly one match for ${from}, found ${n}`);
  out = out.replace(from, to);
}

swap(/<title>[^<]+<\/title>/, '<title>Milk-Run Plant Explorer</title>');
swap('</style>', '.sub a{color:var(--accent)}\n</style>');
swap(/<h1>[^<]+<\/h1>/, '<h1 id="h1"></h1>');
swap(
  /<p class="sub">[^<]+<\/p>/,
  '<p class="sub" id="sub"></p>\n    <p class="sub"><a id="single" href="#">เปิดโรงงานนี้เป็นหน้าแยก</a> · <a href="index.html">กลับหน้ารวม</a></p>',
);
swap(/<div class="notice" role="note">[\s\S]*?<\/div>/, '<div class="notice" role="note" id="notice"></div>');
swap(
  '<section class="controls" aria-label="ตั้งค่าการจัดเส้นทาง">',
  '<section class="controls" aria-label="ตั้งค่าการจัดเส้นทาง">\n    <div class="field">\n      <label for="plant">โรงงาน</label>\n      <select id="plant"></select>\n    </div>',
);
swap(/const PLANT=\{.*?\};\nconst SUP=\[[\s\S]*?\n\];\n/, `let PLANT,SUP,PLANT_LABEL,SEA,GRID;\nconst PLANTS=${JSON.stringify(data)};\n`);
swap(/const B=\{[^}]*\};/, 'let B;');
swap(/const CL=Math\.cos\([\d.]+\*toR\),K=1000;/, 'let CL;const K=1000;');
swap('const W=px(B.lonMax),H=py(B.latMin);', 'let W,H;');
swap(/const COAST=\[.*?\];/, 'let COAST;');
swap(/const TOWNS=\[.*?\];/, 'let TOWNS;');
swap('let vb={x:0,y:0,w:W,h:H};', 'let vb;');
swap("svg.style.aspectRatio=W+' / '+H;", '');
swap(/ \$\{px\([\d.]+\)\},\$\{py\([\d.]+\)\} \$\{px\([\d.]+\)\},\$\{py\([\d.]+\)\}" fill="var\(--sea\)"/, '" fill="var(--sea)"');
swap(/for\(let la=[\d.]+;la<=[\d.]+;/, 'for(let la=GRID.la0;la<=GRID.la1;');
swap(/for\(let lo=[\d.]+;lo<=[\d.]+;/, 'for(let lo=GRID.lo0;lo<=GRID.lo1;');
swap(/s\+=`<text x="\$\{px\([\d.]+\)\}" y="\$\{py\([\d.]+\)\}"/, 'if(SEA)s+=`<text x="${px(SEA[1])}" y="${py(SEA[0])}"');
swap(/(stroke-width="\$\{f\(3\.5\)\}" paint-order="stroke">)[^<]+(<\/text>)/, '$1${esc(PLANT_LABEL)}$2');
swap(
  /\nrecompute\(\);\n/,
  `
// plant picker
const plantSel=document.getElementById('plant');
plantSel.innerHTML=[...new Set(PLANTS.map(p=>p.brand))].map(b=>'<optgroup label="'+esc(b)+'">'+PLANTS.filter(p=>p.brand===b).map(p=>'<option value="'+p.key+'">'+esc(p.name)+' · '+esc(p.tag)+'</option>').join('')+'</optgroup>').join('');
function loadPlant(key){
  const d=PLANTS.find(p=>p.key===key)||PLANTS[0];
  PLANT=d.plant;SUP=d.sup;B=d.B;CL=Math.cos(d.clLat*toR);COAST=d.coast;TOWNS=d.towns;GRID=d.grid;SEA=d.sea;PLANT_LABEL=d.label;
  W=px(B.lonMax);H=py(B.latMin);vb={x:0,y:0,w:W,h:H};svg.style.aspectRatio=W+' / '+H;
  document.getElementById('h1').textContent=d.h1;
  document.getElementById('sub').textContent=d.sub;
  document.getElementById('notice').innerHTML=d.notice;
  document.getElementById('single').href=d.file;
  svg.setAttribute('aria-label','แผนที่เส้นทาง milk-run '+d.label);
  plantSel.value=d.key;st.sel=null;tip.hidden=true;
  recompute();
}
plantSel.addEventListener('change',()=>{location.hash=plantSel.value;});
window.addEventListener('hashchange',()=>loadPlant(location.hash.slice(1)));
loadPlant(location.hash.slice(1));
`,
);

writeFileSync(path.join(ROOT, OUT), out);
console.log(`${OUT}: ${data.length} plants`);
