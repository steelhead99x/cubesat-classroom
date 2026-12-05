#!/usr/bin/env node
// Submit-day gate for the Grok catalog entry. The catalog pins the plugin folder
// (listing.json pluginPathInRepo, mcp/plugin/cubesat-class) at one commit, and that folder only
// exists once #145 is merged. This check passes only for the exact merge commit of #145 on main,
// and only if the plugin folder at that commit matches the listing. No dependencies.
//
//   node plugin/store/scripts/check-pin.mjs                # print the SHA to pin (the #145 merge commit)
//   node plugin/store/scripts/check-pin.mjs <40-char sha>  # check a SHA before pasting it anywhere
//
// Reads the public GitHub API. GITHUB_TOKEN is used if set (only for the rate limit).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_PR = 145;
const SHA = /^[0-9a-f]{40}$/;

// main's history was rewritten once (a stray author identity was replaced), so GitHub's record of
// #145 still names the pre-rewrite merge commit. Map it to the same merge commit on today's main.
export const REWRITTEN = { '404a2073d0a4dd8914a04a5be29b53cee7e51dad': '5d4af30231eaf5240ee50b91c721e985be0603ab' };

/**
 * Pure check, so it can be tested without the network.
 * facts: { pr: { merged, merge_commit_sha, base }, onMain: boolean,
 *          files: { 'plugin.json'?: string, '.mcp.json'?: string } } read at `sha`.
 * Returns a list of problems; empty means the pin is good.
 */
export function pinProblems(sha, facts, listing) {
  const problems = [];
  const { pr } = facts;
  const notMerged = `#${PLUGIN_PR} is not merged yet, so there is nothing to pin. Merge it first (needs Kyle's OK).`;
  // No SHA was supplied and #145 has no merge commit to suggest: say why, not that `null` is malformed.
  if (sha == null && (!pr?.merged || !pr.merge_commit_sha)) return [notMerged];
  if (typeof sha !== 'string' || !SHA.test(sha)) return [`"${sha}" is not a full 40-character lowercase commit SHA`];
  if (!pr?.merged || !pr.merge_commit_sha) return [notMerged];
  if (pr.base !== 'main') problems.push(`#${PLUGIN_PR} was merged into ${pr.base}, not main`);
  if (sha !== pr.merge_commit_sha) problems.push(`${sha} is not the merge commit of #${PLUGIN_PR} (${pr.merge_commit_sha}). Pin exactly that commit.`);
  if (!facts.onMain) problems.push(`${sha} is not on main on GitHub`);
  let manifest = null, mcp = null;
  try { manifest = JSON.parse(facts.files?.['plugin.json'] ?? 'null'); } catch { /* reported below */ }
  try { mcp = JSON.parse(facts.files?.['.mcp.json'] ?? 'null'); } catch { /* reported below */ }
  if (!manifest) problems.push(`${listing.pluginPathInRepo}/plugin.json is missing or not JSON at ${sha.slice(0, 7)}`);
  else if (manifest.name !== listing.id) problems.push(`plugin.json name is "${manifest.name}", the listing id is "${listing.id}"`);
  const server = mcp?.mcpServers?.[listing.mcpServerKey];
  if (!mcp) problems.push(`${listing.pluginPathInRepo}/.mcp.json is missing or not JSON at ${sha.slice(0, 7)}`);
  else if (!server || server.type !== 'http' || server.url !== listing.mcpUrl || server.headers) {
    problems.push(`.mcp.json at ${sha.slice(0, 7)} must have "${listing.mcpServerKey}" as type http, no headers, url ${listing.mcpUrl}`);
  }
  return problems;
}

async function gh(url) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'cubesat-store-check' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return fetch(`https://api.github.com/repos/${url}`, { headers });
}

async function facts(repo, sha, listing) {
  const prRes = await gh(`${repo}/pulls/${PLUGIN_PR}`);
  if (!prRes.ok) throw new Error(`GitHub answered ${prRes.status} for #${PLUGIN_PR}`);
  const p = await prRes.json();
  const pr = { merged: p.merged === true, merge_commit_sha: p.merged ? (REWRITTEN[p.merge_commit_sha] ?? p.merge_commit_sha) : null, base: p.base?.ref };
  const ref = sha ?? pr.merge_commit_sha;
  if (!ref || !SHA.test(ref)) return { pr };
  // The candidate is on main when comparing it to main shows main as identical or ahead.
  const cmp = await gh(`${repo}/compare/${ref}...main`);
  const onMain = cmp.ok && ['identical', 'ahead'].includes((await cmp.json()).status);
  const files = {};
  for (const name of ['plugin.json', '.mcp.json']) {
    const r = await gh(`${repo}/contents/${listing.pluginPathInRepo}/${name}?ref=${ref}`);
    if (r.ok) files[name] = Buffer.from((await r.json()).content ?? '', 'base64').toString('utf8');
  }
  return { pr, onMain, files };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const listing = JSON.parse(fs.readFileSync(path.join(root, 'listing.json'), 'utf8'));
  const repo = new URL(listing.repo).pathname.replace(/^\/|\.git$/g, '');
  const supplied = process.argv[2];
  const f = await facts(repo, supplied, listing);
  const sha = supplied ?? f.pr.merge_commit_sha;
  const problems = pinProblems(sha, f, listing);
  for (const p of problems) console.log(`FAIL  ${p}`);
  if (problems.length) console.log('\nNo verified store pin.');
  else if (supplied === undefined) console.log(`Pin this SHA (the verified merge commit of #${PLUGIN_PR}): ${sha}`);
  else console.log(`ok    ${sha} is the #${PLUGIN_PR} merge commit on main, and its plugin folder matches the listing.`);
  process.exit(problems.length ? 1 : 0);
}
