const S = (body, extra = "") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;

export const icon = {
  home: S('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>'),
  diya: S('<path d="M3 14c2 3.5 5 5 9 5s7-1.5 9-5H3Z"/><path d="M12 13c-2-1.6-2.2-4.2 0-7.5 2.2 3.3 2 5.9 0 7.5Z"/><path d="M8 19.5h8"/>'),
  book: S('<path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5v-13Z"/><path d="M12 6v13"/>'),
  scroll: S('<path d="M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8"/><path d="M7 4a2 2 0 0 0-2 2v2h4V6a2 2 0 0 0-2-2Z"/><path d="M9 8v10a2 2 0 1 1-4 0"/><path d="M12 9h4M12 12.5h4M12 16h3"/>'),
  calendar: S('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor"/>'),
  mala: S('<circle cx="12" cy="10" r="6.5" stroke-dasharray="0.1 3.4" stroke-width="3.2"/><path d="M12 16.5v2.5"/><path d="M10.5 21h3l-1.5-2.2Z"/>'),
  compass: S('<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8Z"/>'),
  hand: S('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v8"/><path d="M8 13l-1.6-1.8a1.6 1.6 0 0 0-2.4 2.1l3.2 4.2A6 6 0 0 0 12 20h1a4 4 0 0 0 4-4v-2"/><path d="M10 15.5c1 .6 2 .7 3 .3"/>'),
  sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  sunrise: S('<path d="M5 18a7 7 0 0 1 14 0"/><path d="M2.5 18h19M12 4.5V9M9 7l3-2.5L15 7M4.8 11.3l1.4 1.1M19.2 11.3l-1.4 1.1"/>'),
  sunset: S('<path d="M5 18a7 7 0 0 1 14 0"/><path d="M2.5 18h19M12 9V4.5M9 6.5l3 2.5 3-2.5M4.8 11.3l1.4 1.1M19.2 11.3l-1.4 1.1"/>'),
  moon: S('<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10Z"/>'),
  bell: S('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="M12 3V2"/>'),
  conch: S('<path d="M4 15c0-5 4-9.5 9.5-10 2.5 0 5 1.5 6 4-1 4.5-5 9-11 10.5-2 .5-4.5-1.5-4.5-4.5Z"/><path d="M8 16c1-3 3.5-6 7-7.5M10 18c1-2 2.5-3.5 4.5-4.8"/>'),
  settings: S('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  search: S('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  play: S('<path d="M8 5.5v13l10.5-6.5Z" fill="currentColor"/>'),
  pause: S('<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" stroke="none"/>'),
  back: S('<path d="M15 5l-7 7 7 7"/>'),
  next: S('<path d="M9 5l7 7-7 7"/>'),
  star: S('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8Z"/>'),
  starFill: S('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8Z" fill="currentColor"/>'),
  share: S('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>'),
  textSize: S('<path d="M4 18 8.5 6 13 18M5.5 14h6"/><path d="M14.5 18l3-8 3 8M15.5 15.5h4"/>'),
  pin: S('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>'),
  clock: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  check: S('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 'stroke-width="3"'),
  ring: S('<circle cx="9" cy="13" r="5"/><circle cx="15" cy="13" r="5"/><path d="m9 6 1.5-2.5h3L15 6"/>'),
  festival: S('<path d="M12 3l2 4 4.5.6-3.3 3.1.8 4.5L12 13l-4 2.2.8-4.5L5.5 7.6 10 7Z"/><path d="M6 21h12M9 21v-3M15 21v-3"/>'),
  routine: S('<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5"/><path d="M12 7v5l3.5 2"/><path d="M17 3.5h4v4"/><path d="m21 3.5-5 5"/>'),
  lotus: S('<path d="M12 19c-4 0-7.5-2-9-5 3 0 5.5 1 7 2.5M12 19c4 0 7.5-2 9-5-3 0-5.5 1-7 2.5"/><path d="M12 19c-2.2-2.2-3-5-3-7.5 0-2.5 1.2-4.8 3-6.5 1.8 1.7 3 4 3 6.5S14.2 16.8 12 19Z"/><path d="M12 19c-3-1-5.5-4-6-8 2.5.5 4.5 2 5.5 4M12 19c3-1 5.5-4 6-8-2.5.5-4.5 2-5.5 4"/>'),
  flame: S('<path d="M12 21c-3.5 0-6-2.5-6-6 0-3.5 3-5.5 3.5-9 2 1.5 3 3 3.5 5 .8-1 1.2-2 1.2-3.2 2.3 1.8 3.8 4.5 3.8 7.2 0 3.5-2.5 6-6 6Z"/>'),
  awake: S('<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>'),
  reset: S('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4.5h4.5"/>'),
  sound: S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
  vibrate: S('<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 8.5v7M19.5 8.5v7M2 10.5v3M22 10.5v3"/>'),
  info: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5v.5"/>'),
  close: S('<path d="M6 6l12 12M18 6 6 18"/>'),
  list: S('<path d="M8 6.5h12M8 12h12M8 17.5h12"/><circle cx="4" cy="6.5" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="17.5" r="1" fill="currentColor"/>'),
  gps: S('<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22"/>'),
  repeat: S('<path d="M17 2.5 20.5 6 17 9.5"/><path d="M4 11.5V10a4 4 0 0 1 4-4h12.5"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20 12.5V14a4 4 0 0 1-4 4H3.5"/>')
};

export const omMark = `<svg viewBox="0 0 200 200" fill="currentColor"><text x="100" y="160" text-anchor="middle" font-family="Tiro, serif" font-size="190">ॐ</text></svg>`;

export const diyaArt = `<svg class="diya" viewBox="0 0 74 92">
  <defs>
    <radialGradient id="fl" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff7c2"/><stop offset="0.45" stop-color="#ffcf3f"/><stop offset="1" stop-color="#ff7a00" stop-opacity="0.9"/></radialGradient>
    <linearGradient id="bw" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f2a441"/><stop offset="1" stop-color="#9a3d0c"/></linearGradient>
  </defs>
  <g class="flame"><path d="M37 8c7 12 10 20 10 28a10 10 0 0 1-20 0c0-8 3-16 10-28Z" fill="url(#fl)"/><path d="M37 26c3 5 4 8 4 11a4 4 0 0 1-8 0c0-3 1-6 4-11Z" fill="#fffbe6"/></g>
  <path d="M4 58c4 18 16 26 33 26s29-8 33-26Z" fill="url(#bw)"/>
  <path d="M4 58h66" stroke="#ffd27a" stroke-width="3" stroke-linecap="round"/>
  <path d="M33 50h8v8h-8z" fill="#6b2a07"/>
</svg>`;

export const petalArt = (hue) => `<svg class="petal" viewBox="0 0 20 20"><path d="M10 1c5 4 6 10 0 18C4 11 5 5 10 1Z" fill="hsl(${hue},95%,55%)"/></svg>`;
