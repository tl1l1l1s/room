const eyes = {
  day: '<circle r="5.2"/>',
  dusk: '<path d="M-7 -1H7a7 6 0 0 1-14 0"/>',
  night: '<path d="M-7 -1Q0 10 7 -1" fill="none" stroke="#fff8e8" stroke-width="4.6"/>'
};
function catSvg(phase, outline, small) {
  const eye = eyes[phase];
  const paw = '<path d="M-10 0a10 10 0 0 1 20 0v2c0 8-20 8-20 0Z" stroke="#fff" stroke-width="2"/>' +
    (small ? '' : '<path d="M-3 1v6m6-6v6" stroke="#fff" stroke-width="2"/>');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 80" fill="#121113" stroke-linecap="round" stroke-linejoin="round">
    <g stroke="${outline ? '#fff8e8' : 'none'}" stroke-width="3" paint-order="stroke">
      <path d="M15 28Q16 13 21 5Q24 0 39 13Q54 9 69 13Q84 0 87 5Q92 13 93 28Q107 60 75 65H33Q1 60 15 28Z"/>
      <rect x="3" y="56" width="102" height="20" rx="5" fill="#8999f5"/>
    </g>
    <path d="M19 37L4 34M19 44L4 47M89 37L104 34M89 44L104 47" stroke="${outline ? '#fff8e8' : '#121113'}" stroke-width="4"/>
    <g fill="#fff8e8"><g transform="translate(36 34)">${eye}</g><g transform="translate(72 34)">${eye}</g>
      <ellipse cx="54" cy="43" rx="4" ry="2.7"/></g>
    <g transform="translate(30 55)">${paw}</g><g transform="translate(78 55)">${paw}</g>
  </svg>`;
}

export function installCat(readSlots) {
  const link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/svg+xml';
  link.sizes = 'any';
  const logo = document.getElementById('room-cat');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let previous;
  function refresh() {
    const slots = readSlots();
    const phase = slots.sunset + slots.dusk >= 0.5 ? 'dusk' :
      slots.day + slots.morning >= 0.5 ? 'day' : 'night';
    const key = phase + dark.matches;
    if (key === previous) return;
    previous = key;
    const old = link.href;
    link.href = URL.createObjectURL(new Blob([catSvg(phase, dark.matches, true)], {type:'image/svg+xml'}));
    document.head.append(link);
    if (logo) logo.innerHTML = catSvg(phase, dark.matches, false);
    if (old) URL.revokeObjectURL(old);
  }
  refresh();
  dark.addEventListener('change', refresh);
  addEventListener('pageshow', refresh);
  addEventListener('hashchange', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 60000);
}
