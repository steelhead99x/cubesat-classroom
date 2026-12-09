import { getCollection } from 'astro:content';
import { siteOrigin } from '../origin';
import { glossary } from '../lib/glossary';
import { missions } from '../missions.mjs';
import { FIELD_GAMES } from '../games/field-games.mjs';
import { examPrepPaths } from '../exam/paths.mjs';

// Canonical URLs only. The GitHub Pages mirror points here too, so one sitemap
// covers the public site whether it is served by the Worker or by Pages.
export async function GET() {
  const quests = (await getCollection('quests')).sort((a, b) => a.data.order - b.data.order);
  const terms = await glossary();
  const paths = [
    '/',
    '/mission/',
    '/missions/',
    ...missions.map(mission => `/missions/${mission.id}/`),
    '/quests/',
    ...examPrepPaths(),
    ...quests.map(quest => `/quests/${quest.id}/`),
    '/patches/',
    '/games/',
    '/games/catch-the-pass/',
    '/games/rockoon-wars/',
    '/games/keep-the-lights-on/',
    '/games/make-the-link/',
    '/games/hold-the-point/',
    '/games/read-the-beacon/',
    '/games/pick-the-orbit/',
    ...FIELD_GAMES.map(game => `/games/${game.id}/`),
    '/rockoon/workbook/',
    '/hardware/',
    '/wiki/',
    ...terms.map(term => `/wiki/${term.id}/`),
    '/plans/',
    '/open-source/',
    '/volunteer/',
    '/privacy/',
    '/terms/',
    '/support/',
    '/hub/mobile/',
    '/hub/lessons/',
    '/hub/station/',
    '/hub/develop/',
  ];
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map(path => `  <url><loc>${siteOrigin}${path}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
}
