/** Smooth-scroll to a heading id and sync the URL hash without navigation. */
export function scrollToHeading(id: string) {
  const el = document.getElementById(id);
  if (!el) {
    return;
  }
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const url = new URL(window.location.href);
  url.hash = id;
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}
