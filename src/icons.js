const shapes = {
  moon: '<path d="M20.7 14.3a9.1 9.1 0 0 1-11-11.1 9 9 0 1 0 11 11.1z"/><path d="M17 3v6m-3-3h6"/>',
  case: '<path d="M3 8c0-2 1-3 3-3h12q3 0 3 3v10H3zm0 3h7m4 0h7M7 5v13M17 5v13M10 10h4v3h-4z"/>',
  crest:
    '<circle cx="12" cy="12" r="11.25" stroke-width=".75"/><path fill="currentColor" stroke="none" d="M11.5 3.4 11 14l-6.9 1.1zm1.4 2 .36 8.33 5.56.7z"/><path d="M4.8 16.25q1.7 1.2 3.6.12 1.7-1 3.5 0 1.8 1 3.5 0t3.5 0M7.4 18.6q1.3-1 3.2 0t3.4 0 2.6 0" stroke-width="1.05"/>',
  sun: '<circle cx="12" cy="12" r="4.65" fill="currentColor"/><path d="M2 12h2m16 0h2M12 2v2m0 16v2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/>',
  dusk: '<path d="M6 15a6 6 0 0 1 12 0M2 15h20M6 19h12M12 2v3M4 7l2 2m14-2-2 2"/>',
  storm:
    '<path d="M6 15a4.5 4.5 0 0 1-.42-9A6.1 6.1 0 0 1 17 7.3 4 4 0 0 1 18 15h-1"/><path d="m13.5 10-5 6h4L11 22l5-7h-4z" fill="currentColor"/>',
  wave: '<path d="M2 13q5-9 11-9c6 0 8 4 8 7-2-3-6-2-6 1s4 4 6 3M2 16q2 2 5 0t5 0 5 0M2 20q2 2 5 0t5 0 5 0 5 0"/>',
  auto: '<path d="M20.5 8A9 9 0 1 0 21 15M21 3v6h-6M12 7v5l-4 2"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  pause: '<path d="M8 6v12m8-12v12" stroke-width="3.25"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  anchor:
    '<circle cx="12" cy="5" r="2.7"/><path d="M12 8v13M8 11h8M2 14l3-1 1.2 3M22 14l-3-1-1.2 3M4.5 14c1 4 4 6 7.5 7 3.5-1 6.5-3 7.5-7"/>',
  flag: '<path d="M5 22V3m0 1c6-5 9 4 15-1v11c-6 5-10-4-15 1"/>',
  fish: '<path d="M6 12c5-8 12-7 16 0-4 7-11 8-16 0ZM6 12 2 8l.9 4L2 16zM16 6.8q-3.7 5.2 0 10.4"/><circle cx="18" cy="11.5" r=".68" fill="currentColor"/>',
  wind: '<path d="M2 8h10a3 3 0 1 0-3-3M3 12h16a2.5 2.5 0 1 0-2.5-2.5M5 16h9a2.5 2.5 0 1 1-2.5 2.5"/>',
  mouse: '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>',
  hook: '<circle cx="15" cy="4" r="2.41"/><path d="M15 6.6v9.1a5.6 5.6 0 0 1-11.2 0V11l3.4 4M15 9h2"/>',
  map: '<path d="M2 5l6-3 8 3 6-3v17l-6 3-8-3-6 3zM8 2v17m8-14v17"/>',
  book: '<path d="M12 6Q8 2 2 4v15q5-2 10 1 5-3 10-1V4q-6-2-10 2v14"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  check: '<path d="m4 12 5 5 11-11"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.3 7M3 4v7h7"/>',
  expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
}
export function icon(key, sz = 20) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="' +
    sz +
    '" height="' +
    sz +
    '" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
    shapes[key] +
    '</svg>'
  )
}
