// tm-palette-default: the navy/emerald palette is the default. ?palette=classic switches to the old gold look (remembered); ?palette=navy switches back.
try {
  const q = new URLSearchParams(window.location.search).get('palette');
  if (q === 'classic') localStorage.setItem('tm-palette', 'classic');
  if (q === 'navy') localStorage.removeItem('tm-palette');
  if (localStorage.getItem('tm-palette') !== 'classic') document.documentElement.dataset.palette = 'navy';
} catch {
  /* storage blocked: the navy default applies */
  document.documentElement.dataset.palette = 'navy';
}
export {};
