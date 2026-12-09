// Download the current NCVEC question pools and write site/src/exam/pools/*.json.
// A new pool is a new entry in POOLS below, then: node scripts/import-exam-pools.mjs
//
// The Question Pool Committee releases each pool into the public domain.
// The same Word file includes the drawings. This script copies them into
// public/exam-prep/figures/ and crops the blank margin.
// Run from site/: node scripts/import-exam-pools.mjs

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FIGURE_FILES, FIGURE_ORDER } from '../src/exam/figures.mjs';
import { parsePool } from '../src/exam/parse-pool.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '../src/exam/pools');

const CREDIT = 'NCVEC Question Pool Committee. The question pool is released into the public domain.';

/** Pinned to the errata files that were current on 9 December 2026. */
const POOLS = [
  {
    id: 'technician',
    name: 'Technician',
    element: 2,
    pool: '2026-2030',
    effective: '2026-07-01',
    expires: '2030-06-30',
    release: 'Public release with the 19 February 2026 errata',
    examQuestions: 35,
    passing: 26,
    docx: 'https://ncvec.org/downloads/2026-2030%20Technician%20Pool%20and%20Syllabus%20Public%20Release%20Feb%2019%202026.docx',
    pdf: 'https://ncvec.org/downloads/2026-2030%20Technician%20Pool%20and%20Syllabus%20Public%20Release%20Feb%2019%202026.pdf',
    page: 'https://ncvec.org/index.php/2026-2030-technician-question-pool',
  },
  {
    id: 'general',
    name: 'General',
    element: 3,
    pool: '2023-2027',
    effective: '2023-07-01',
    expires: '2027-06-30',
    release: 'Public release with the 6th errata of 4 February 2026',
    examQuestions: 35,
    passing: 26,
    docx: 'https://ncvec.org/downloads/General%20Class%20Pool%20and%20Syllabus%202023-2027%20Public%20Release%20with%206th%20Errata%20Feb%204%202026.docx',
    pdf: 'https://ncvec.org/downloads/General%20Class%20Pool%20and%20Syllabus%202023-2027%20Public%20Release%20with%206th%20Errata%20Feb%204%202026.pdf',
    page: 'https://www.ncvec.org/index.php/2023-2027-general-question-pool-release',
  },
  {
    id: 'extra',
    name: 'Extra',
    element: 4,
    pool: '2024-2028',
    effective: '2024-07-01',
    expires: '2028-06-30',
    release: 'Public release with the 4th errata of 4 February 2026',
    examQuestions: 50,
    passing: 37,
    docx: 'https://ncvec.org/downloads/2024-2028%20Extra%20Class%20Question%20Pool%20and%20Syllabus%20Public%20Release%20with%204th%20Errata%20Feb%204%202026.docx',
    pdf: 'https://ncvec.org/downloads/2024-2028%20Extra%20Class%20Question%20Pool%20and%20Syllabus%20Public%20Release%20with%204th%20Errata%20Feb%204%202026.pdf',
    page: 'https://www.ncvec.org/index.php/2024-2028-extra-class-question-pool-release',
  },
];

function decodeXml(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)));
}

const SUPER = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻' };
const SUBSCRIPT = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋' };

function alignText(text, align) {
  const map = align === 'superscript' ? SUPER : align === 'subscript' ? SUBSCRIPT : null;
  if (!map) return text;
  return [...text].map(char => map[char] ?? char).join('');
}

/** Paragraphs of word/document.xml, in order. Superscripts stay superscripts. */
export function paragraphsFromDocumentXml(xml) {
  const paras = [];
  for (const part of xml.split(/<\/w:p>/)) {
    let text = '';
    const runs = part.match(/<w:r[ >][\s\S]*?<\/w:r>/g) ?? [];
    for (const run of runs) {
      const align = /<w:vertAlign[^>]*w:val="(superscript|subscript)"/.exec(run)?.[1] ?? '';
      for (const match of run.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)) {
        text += alignText(decodeXml(match[1]), align);
      }
      if (/<w:tab\/>/.test(run) || /<w:br\/>/.test(run)) text += ' ';
    }
    text = text.replace(/\s+/g, ' ').trim();
    if (text) paras.push(text);
  }
  return paras;
}

/** Drawing targets in document order. Targets are paths inside the docx. */
export function mediaOrderFromParts(documentXml, relsXml) {
  const idmap = {};
  for (const match of relsXml.matchAll(/Id="(rId\d+)"[^>]*Target="([^"]+)"/g)) idmap[match[1]] = match[2];
  const order = [];
  for (const match of documentXml.matchAll(/<a:blip[^>]*r:embed="(rId\d+)"/g)) {
    const target = idmap[match[1]];
    if (target) order.push(target.replace(/^\/+/, ''));
  }
  return order;
}

function canonFigure(token) {
  const text = String(token).toUpperCase();
  const plain = text.match(/^([TGE])(\d+)$/);
  return plain ? `${plain[1]}-${plain[2]}` : text;
}

/** Copy the pool drawings out of a .docx, in the order the file stores them. */
export function extractFigures(docx, levelId) {
  const ids = FIGURE_ORDER[levelId];
  if (!ids) throw new Error(`No figure list for ${levelId}`);
  const documentXml = execFileSync('unzip', ['-p', docx, 'word/document.xml'], { maxBuffer: 32 * 1024 * 1024 }).toString('utf8');
  const relsXml = execFileSync('unzip', ['-p', docx, 'word/_rels/document.xml.rels'], { maxBuffer: 4 * 1024 * 1024 }).toString('utf8');
  const media = mediaOrderFromParts(documentXml, relsXml);
  if (media.length !== ids.length) {
    throw new Error(`${levelId} has ${media.length} drawings; expected ${ids.join(', ')}`);
  }
  const labels = [...documentXml.matchAll(/<pic:cNvPr\b[^>]*\bdescr="([^"]+)"/g)].map(match => canonFigure(match[1]));
  if (labels.length && (labels.length !== ids.length || labels.some((label, index) => label !== ids[index]))) {
    throw new Error(`${levelId} drawing labels ${labels.join(', ')} do not match ${ids.join(', ')}`);
  }
  const dir = join(here, '../public/exam-prep/figures');
  mkdirSync(dir, { recursive: true });
  const temp = mkdtempSync(join(tmpdir(), 'ncvec-fig-'));
  media.forEach((target, index) => {
    const id = ids[index];
    const filename = FIGURE_FILES[id];
    if (!filename) throw new Error(`No filename for ${id}`);
    const member = target.startsWith('word/') ? target : `word/${target}`;
    const raw = join(temp, `raw-${index}`);
    writeFileSync(raw, execFileSync('unzip', ['-p', docx, member], { maxBuffer: 32 * 1024 * 1024 }));
    const dest = join(dir, filename);
    const args = [
      raw, '-fuzz', '4%', '-trim', '+repage',
      '-bordercolor', 'white', '-border', '18',
      '-background', 'white', '-alpha', 'remove', '-alpha', 'off', '-strip',
    ];
    if (filename.endsWith('.jpg')) args.push('-quality', '90', '-sampling-factor', '4:4:4');
    args.push(dest);
    execFileSync('convert', args);
  });
}

/** Paragraphs of a downloaded pool .docx. */
export function paragraphsFromDocx(path) {
  const xml = execFileSync('unzip', ['-p', path, 'word/document.xml'], { maxBuffer: 32 * 1024 * 1024 }).toString('utf8');
  const paras = paragraphsFromDocumentXml(xml);
  if (paras.length < 50) throw new Error(`No pool text in ${path}`);
  return paras;
}

function download(url, dest) {
  execFileSync('curl', ['-fsSL', '--retry', '3', '-A', 'CubeSatClassroom pool import', '-o', dest, url], { stdio: 'inherit' });
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
mkdirSync(outDir, { recursive: true });
const pools = [];
const temp = mkdtempSync(join(tmpdir(), 'ncvec-'));
for (const spec of POOLS) {
  const file = join(temp, `${spec.id}.docx`);
  process.stderr.write(`Fetching ${spec.name} ${spec.pool}\n`);
  download(spec.docx, file);
  const bytes = readFileSync(file);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const parsed = parsePool(paragraphsFromDocx(file));
  const questionCount = parsed.subelements.reduce((sum, sub) => sum + sub.groups.reduce((inner, group) => inner + group.questions.length, 0), 0);
  const examSum = parsed.subelements.reduce((sum, sub) => sum + sub.examQuestions, 0);
  if (examSum !== spec.examQuestions) {
    throw new Error(`${spec.id} syllabus draws ${examSum} questions; expected ${spec.examQuestions}`);
  }
  const figures = [];
  for (const sub of parsed.subelements) {
    for (const group of sub.groups) {
      for (const question of group.questions) {
        if (question.figure && !figures.includes(question.figure)) figures.push(question.figure);
      }
    }
  }
  figures.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const expected = FIGURE_ORDER[spec.id];
  if (figures.length !== expected.length || expected.some(id => !figures.includes(id))) {
    throw new Error(`${spec.id} figures ${figures.join(', ') || '(none)'} do not match ${expected.join(', ')}`);
  }
  extractFigures(file, spec.id);
  const pool = {
    id: spec.id,
    name: spec.name,
    element: spec.element,
    pool: spec.pool,
    effective: spec.effective,
    expires: spec.expires,
    release: spec.release,
    sourceUrl: spec.docx,
    sourcePdf: spec.pdf,
    sourcePage: spec.page,
    sourceSha256: sha256,
    credit: CREDIT,
    examQuestions: spec.examQuestions,
    passing: spec.passing,
    questionCount,
    withdrawn: parsed.withdrawn,
    figures,
    subelements: parsed.subelements,
  };
  writeJson(join(outDir, `${spec.id}.json`), pool);
  pools.push(pool);
  process.stderr.write(`${spec.id}: ${questionCount} questions, ${parsed.withdrawn.length} withdrawn, exam ${spec.examQuestions}, pass ${spec.passing}\n`);
  process.stderr.write(`  withdrawn: ${parsed.withdrawn.join(', ') || '(none)'}\n`);
  process.stderr.write(`  figures: ${figures.join(', ') || '(none)'}\n`);
  for (const sub of parsed.subelements) {
    const count = sub.groups.reduce((sum, group) => sum + group.questions.length, 0);
    process.stderr.write(`  ${sub.id} ${sub.title}: ${sub.groups.length} groups, ${count} questions\n`);
  }
}

const catalog = {
  storageKey: 'cubesat.exam-prep',
  passFraction: 0.74,
  targetFraction: 0.88,
  credit: CREDIT,
  levels: pools.map(pool => ({
    id: pool.id,
    name: pool.name,
    element: pool.element,
    pool: pool.pool,
    effective: pool.effective,
    expires: pool.expires,
    release: pool.release,
    sourceUrl: pool.sourceUrl,
    sourcePdf: pool.sourcePdf,
    sourcePage: pool.sourcePage,
    sourceSha256: pool.sourceSha256,
    credit: pool.credit,
    examQuestions: pool.examQuestions,
    passing: pool.passing,
    questionCount: pool.questionCount,
    withdrawn: pool.withdrawn,
    figures: pool.figures,
    subelements: pool.subelements.map(sub => ({
      id: sub.id,
      title: sub.title,
      examQuestions: sub.examQuestions,
      groups: sub.groups.map(group => ({
        id: group.id,
        title: group.title,
        count: group.questions.length,
        ids: group.questions.map(question => question.id),
      })),
    })),
  })),
};
writeJson(join(outDir, 'catalog.json'), catalog);
process.stderr.write('Wrote catalog.json\n');
}
