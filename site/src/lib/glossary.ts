import { getCollection, type CollectionEntry } from 'astro:content';

export type Term = CollectionEntry<'glossary'>;

/** Every glossary entry, A–Z by term, with `related` checked so a typo fails the build. */
export async function glossary(): Promise<Term[]> {
  const entries = (await getCollection('glossary')).sort((a, b) => a.data.term.localeCompare(b.data.term, 'en', { sensitivity: 'base' }));
  const ids = new Set(entries.map(entry => entry.id));
  for (const entry of entries) {
    if (entry.id !== entry.data.slug) throw new Error(`glossary/${entry.id}: slug "${entry.data.slug}" must match the file name`);
    for (const slug of entry.data.related) if (!ids.has(slug)) throw new Error(`glossary/${entry.id}: related "${slug}" is not an entry`);
    for (const slide of entry.data.deck) if (!(slide in deckSlides)) throw new Error(`glossary/${entry.id}: deck slide "${slide}" is not in deckSlides`);
  }
  return entries;
}

/** First letter for the A–Z index; digits go under "#". */
export const letterOf = (term: string) => {
  const c = term.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};

/** The deck lives behind a password at hikd.ai/tis/deck/; each slide has a slug. */
export const deckUrl = (slide: string) => `https://hikd.ai/tis/deck/#${slide}`;

/** JSON for a <script type="application/ld+json"> block, safe inside HTML. */
export const ldJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** Deck slide slugs and titles (hikd.ai/tis/deck/#<slug>). Keep in step with the deck repo. */
export const deckSlides: Record<string, string> = {
  'mission': "A satellite lab for the classroom",
  'teachers-waiting': "Teachers who already build CubeSats",
  'where-it-started': "From Teacher in Space to classroom radio",
  'where-its-going': "From classroom radio to flight",
  'build-step-by-step': "Take your first sensor readings",
  'rockoons': "What can we learn on the ground?",
  'fly-without-permit': "Who reviews a proposed flight?",
  'rockoon-simulation': "Where might a balloon from Sacramento go?",
  'live-video-915': "Sending video over 915 MHz",
  'live-demo': "Classroom downlink simulator",
  'safe-by-default': "What a teacher needs for the first lab",
  'swag': "Patches, stickers and kit ideas",
  'roadmap': "What we’d test after the first lab",
  'use-cases': "Three questions to try in class",
  'watch-it-live': "Follow a Moon mission from plan to flight",
  'why-you': "How we’d know the pilot worked",
  'the-ask': "Fund the first 3–5 classrooms",
  'cost-per-school': "What one school budgets",
  'flight-tier': "What one orbital mission could cost",
  'example-1000-schools': "What it could cost to reach 1,000 schools",
  '915-to-students': "How a radio reading reaches a student",
};
