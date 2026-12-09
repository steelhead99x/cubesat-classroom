// Turns NCVEC question-pool paragraphs into the JSON the exam-prep pages use.
// The pool text is the NCVEC Question Pool Committee's public-domain release.
// This file does not add explanations.

const QID = /^([TGE][0-9][A-Z]\d{2})\b(.*)$/;
const QSTART = /^\s*\(([A-D])\)(?:\s*\[([^\]]+)\])?\s*$/;
const DELETED = /deleted|withdrawn|removed from use/i;
const CHOICE = /^([A-D])\.\s*(.*)$/;
const SUB = /^SUBELEMENT\s+([TGE][0-9])\s*[-–—]+\s*(.+?)\s*[-–—]*\s*\[\s*(\d+)\s+exam\s+questions?\s*[-–—]\s*(\d+)\s+groups?\s*\](?:\s+(\d+)\s+questions)?\s*$/i;
const GROUP = /^([TGE][0-9][A-Z])\s*[-–—]?\s+(.+)$/;
const TILDE = /^~+$/;
const FIGURE = /\b(?:figure|diagram)\s+([teg]-?\d+(?:-\d+)?)\b/gi;

// Two Extra questions omit the hyphen in the figure number (E73, E92). The
// surrounding questions use Figure E7-3 and Figure E9-2 for the same drawings.
const FIGURE_FIX = { E73: 'E7-3', E92: 'E9-2' };

const ACRONYM = /^(rf|fcc|hf|vhf|uhf|cw|ssb|fm|am|dc|ac|eme|dx|mf|led|aprs|races|ares)$/i;
const SMALL = new Set(['and', 'of', 'the', 'for', 'vs', 'a', 'an', 'in', 'on', 'to', 'with']);

/** Subelement titles arrive in capitals. Group titles are already mixed case. */
export function sentenceSub(raw) {
  const words = raw.trim().toLowerCase().split(/\s+/);
  return words.map((word, i) => {
    const bare = word.replace(/[^a-z0-9]/gi, '');
    if (ACRONYM.test(bare)) return word.replace(bare, bare.toUpperCase());
    if (i === 0) return word.charAt(0).toUpperCase() + word.slice(1);
    if (SMALL.has(bare)) return word;
    return word;
  }).join(' ');
}

export function figureIds(text) {
  const out = [];
  for (const match of String(text).matchAll(FIGURE)) {
    let token = match[1].toUpperCase();
    if (FIGURE_FIX[token]) token = FIGURE_FIX[token];
    if (!out.includes(token)) out.push(token);
  }
  return out;
}

function squash(text) {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * @param {string[]} lines Paragraphs in pool order, already trimmed.
 * @returns {{ subelements: object[], withdrawn: string[] }}
 */
export function parsePool(lines) {
  const withdrawn = new Set();
  /** @type {object[]} */
  const subelements = [];
  const subById = new Map();
  let sub = null;
  let group = null;
  let open = null;

  function ensureSub(id, title, examQuestions) {
    let found = subById.get(id);
    if (!found) {
      found = { id, title: sentenceSub(title), examQuestions, groups: [] };
      subById.set(id, found);
      subelements.push(found);
    } else {
      found.title = sentenceSub(title);
      found.examQuestions = examQuestions;
    }
    return found;
  }

  function ensureGroup(parent, id, title) {
    let found = parent.groups.find(item => item.id === id);
    if (!found) {
      found = { id, title: squash(title), examQuestions: 1, questions: [] };
      parent.groups.push(found);
    } else {
      found.title = squash(title);
    }
    return found;
  }

  function discard() {
    open = null;
  }

  function accept() {
    if (!open || !sub || !group) {
      open = null;
      return;
    }
    const usable = open.choices.length === 4
      && open.letters === 'ABCD'
      && open.prompt.length > 0
      && !withdrawn.has(open.id);
    if (usable) {
      const prompt = squash(open.prompt.join(' '));
      const choices = open.choices.map(choice => squash(choice.text));
      const figures = figureIds(`${prompt} ${choices.join(' ')}`);
      ensureGroup(ensureSub(sub.id, sub.title, sub.examQuestions), group.id, group.title).questions.push({
        id: open.id,
        rule: open.rule,
        prompt,
        choices,
        answer: open.answer,
        figure: figures[0] ?? null,
      });
    }
    open = null;
  }

  for (const raw of lines) {
    const line = squash(raw);
    if (!line) continue;

    const subMatch = line.match(SUB);
    if (subMatch) {
      if (open && open.choices.length < 4) discard();
      sub = {
        id: subMatch[1].toUpperCase(),
        title: subMatch[2],
        examQuestions: Number(subMatch[3]),
        groupsExpected: Number(subMatch[4]),
      };
      group = null;
      continue;
    }

    const idMatch = line.match(QID);
    if (idMatch) {
      const id = idMatch[1].toUpperCase();
      const rest = idMatch[2];
      if (DELETED.test(rest)) {
        withdrawn.add(id);
        if (open && open.choices.length < 4) discard();
        continue;
      }
      const start = rest.match(QSTART);
      if (start) {
        if (open && open.choices.length < 4) discard();
        else if (open) accept();
        open = {
          id,
          answer: start[1].charCodeAt(0) - 65,
          rule: start[2] ? squash(start[2]) : null,
          prompt: [],
          choices: [],
          letters: '',
        };
        continue;
      }
      if (open && open.choices.length < 4) discard();
      continue;
    }

    const groupMatch = line.match(GROUP);
    if (groupMatch && sub && groupMatch[1].toUpperCase().startsWith(sub.id)) {
      if (open && open.choices.length < 4) discard();
      group = { id: groupMatch[1].toUpperCase(), title: groupMatch[2] };
      continue;
    }

    if (TILDE.test(line)) {
      accept();
      continue;
    }

    if (!open) continue;

    const choiceMatch = line.match(CHOICE);
    if (choiceMatch && open.choices.length < 4 && choiceMatch[1] === 'ABCD'[open.choices.length]) {
      open.choices.push({ letter: choiceMatch[1], text: choiceMatch[2] });
      open.letters += choiceMatch[1];
      continue;
    }

    if (open.choices.length === 0) open.prompt.push(line);
    else open.choices[open.choices.length - 1].text += ` ${line}`;
  }

  if (open) accept();

  for (const item of subelements) {
    if (item.groups.length !== item.examQuestions) {
      throw new Error(`${item.id} has ${item.groups.length} groups; the syllabus says ${item.examQuestions} exam questions`);
    }
    for (const entry of item.groups) {
      if (entry.questions.length < 1) throw new Error(`${entry.id} has no questions to draw from`);
      for (const question of entry.questions) {
        if (!question.id.startsWith(entry.id)) throw new Error(`${question.id} is filed under ${entry.id}`);
        if (question.choices.length !== 4) throw new Error(`${question.id} does not have four choices`);
        if (question.choices.some(choice => !choice)) throw new Error(`${question.id} has an empty choice`);
        if (question.answer < 0 || question.answer > 3) throw new Error(`${question.id} has no answer`);
      }
    }
  }

  return { subelements, withdrawn: [...withdrawn].sort() };
}

/** Every question in pool order. */
export function flatQuestions(pool) {
  const out = [];
  for (const sub of pool.subelements) {
    for (const group of sub.groups) {
      for (const question of group.questions) {
        out.push({ ...question, subelement: sub.id, group: group.id });
      }
    }
  }
  return out;
}

/** Question ids that must never be offered. Checked against the parsed pool. */
export function questionIds(pool) {
  return flatQuestions(pool).map(question => question.id);
}
