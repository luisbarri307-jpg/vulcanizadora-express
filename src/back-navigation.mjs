/** Add an in-app parent to an initial deep link. Browser Back remains normal after that. */
export function addEntryParents(parents) {
  if (
    !parents.length ||
    history.state?.tallerEntry ||
    navigationType() === "back_forward"
  )
    return;
  const current = location.pathname + location.search + location.hash;
  const state = { ...history.state, tallerEntry: true };
  history.replaceState(state, "", parents[0]);
  for (const parent of parents.slice(1)) history.pushState(state, "", parent);
  history.pushState(state, "", current);
}

function navigationType() {
  return performance.getEntriesByType("navigation")[0]?.type;
}
