const loaders = {
  technician: () => import('./pools/technician.json'),
  general: () => import('./pools/general.json'),
  extra: () => import('./pools/extra.json'),
};

/** Loads one pool as its own file, so a study page does not download the other two. */
export async function loadPool(level) {
  const load = loaders[level];
  if (!load) throw new Error(`Unknown pool ${level}`);
  const module = await load();
  return module.default;
}
