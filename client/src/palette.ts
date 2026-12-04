// tm-palette: ?palette=navy turns the optional navy/emerald palette on (remembered); ?palette=classic turns it off.
try {
  const q = new URLSearchParams(window.location.search).get('palette');
  if (q === 'navy') localStorage.setItem('tm-palette', 'navy');
  if (q === 'classic') localStorage.removeItem('tm-palette');
  if (localStorage.getItem('tm-palette') === 'navy') document.documentElement.dataset.palette = 'navy';
} catch {
  /* storage blocked: the classic palette stays */
}
export {};
