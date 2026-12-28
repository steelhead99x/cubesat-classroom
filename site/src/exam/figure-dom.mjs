import { h } from './dom.mjs';
import { FIGURE_SIZE, figureCaption, figureUrl } from './figures.mjs';

/** The pool drawing for a question, or null when the question has none. */
export function poolFigure(question, base) {
  if (!question?.figure) return null;
  const src = figureUrl(base, question.figure);
  if (!src) return null;
  const caption = figureCaption(question.figure, question.prompt);
  const size = FIGURE_SIZE[question.figure];
  const fig = h('figure', { class: 'pool-figure' });
  fig.append(
    h('a', { href: src, target: '_blank', rel: 'noopener', 'aria-label': `Enlarge ${caption} in a new tab` }, [
      h('img', { src, alt: caption, decoding: 'async', width: size?.[0], height: size?.[1] }),
    ]),
    h('figcaption', { text: `${caption} · Open full size in a new tab`, 'aria-hidden': 'true' }),
  );
  return fig;
}

/** Question, drawing, and the correct choice. `picks` is null when we did not store the choice. */
export function appendReview(parent, question, { picks = null, base = '' } = {}) {
  const item = h('article', { class: 'read-q' });
  item.append(h('p', { class: 'q-meta', text: question.id }), h('p', { text: question.prompt }));
  const fig = poolFigure(question, base);
  if (fig) item.append(fig);
  const picked = picks ? picks[question.id] : undefined;
  if (picks && picked == null) item.append(h('p', { class: 'hint', text: 'Not answered.' }));
  const list = h('ol', { class: 'read-choices', type: 'A' });
  question.choices.forEach((choice, index) => {
    const li = h('li');
    if (index === question.answer) {
      li.className = 'correct';
      li.append(h('strong', { text: 'Correct. ' }));
    } else if (picked === index) {
      li.className = 'yours';
      li.append(h('strong', { text: 'Your pick. ' }));
    }
    li.append(choice);
    list.append(li);
  });
  item.append(list);
  parent.append(item);
}
