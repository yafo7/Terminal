// Terminal pixel avatars, desktop icons and dialogue portraits.
export type NaviMood = 'normal' | 'happy' | 'surprised';

export type PortraitId =
  | 'navi_normal'
  | 'navi_happy'
  | 'navi_sad'
  | 'navi_angry'
  | 'mako_crying'
  | 'sakura_shocked'
  | 'fyy_distant'
  | 'fyy_normal'
  | 'fyy_panic'
  | 'mako'
  | 'sakura'
  | 'gfish'
  | 'monv'
  | 'crab'
  | 'ms_tian';

export function portraitUrl(id: PortraitId): string {
  return `/tok/art/portraits/${id}.png`;
}

const NAVI_GRIDS: Record<NaviMood, string[]> = {
  normal: [
    '..11........11..',
    '.1221..33..1221.',
    '.12221344312221.',
    '..122345543221..',
    '...1345555431...',
    '....34505043....',
    '..113455554311..',
    '.12234566543221.',
    '..11.345543.11..',
    '......3443......',
    '.......33.......',
  ],
  happy: [
    '..11........11..',
    '.1221..33..1221.',
    '.12221344312221.',
    '..122345543221..',
    '...1340550431...',
    '....34500543....',
    '..113455554311..',
    '.12234055043221.',
    '..11.340043.11..',
    '......3443......',
    '.......33.......',
  ],
  surprised: [
    '.11..........11.',
    '1221...33...1221',
    '12221.3443.12221',
    '.12223455432221.',
    '..113405504311..',
    '....34055043....',
    '..113455554311..',
    '.12234500543221.',
    '..11.340043.11..',
    '......3443......',
    '.......33.......',
  ],
};

const NAVI_PALETTE: Record<string, string> = {
  '0': '#0B2430',
  '1': '#5BC8F5',
  '2': '#B9EEFF',
  '3': '#47B7EA',
  '4': '#7CE4FF',
  '5': '#D4F8FF',
  '6': '#338FB8',
};

const FYY_GRID = [
  '................',
  '..11........11..',
  '..121......121..',
  '..121111111121..',
  '..111111111111..',
  '.11112222221111.',
  '.11122222222111.',
  '.11121222212111.',
  '.11122222222111.',
  '.11112211221111.',
  '..111122221111..',
  '..11.111111.11..',
  '....11122111....',
  '...1111111111...',
];

function gridToSvg(grid: string[], palette: Record<string, string>, bg?: string, size = 48): string {
  const rows = grid.length;
  const cols = grid[0].length;
  let rects = bg ? `<rect width="${cols}" height="${rows}" fill="${bg}"/>` : '';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const fill = palette[grid[y][x]];
      if (fill) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols} ${rows}" width="${size}" height="${Math.round(
    (size * rows) / cols
  )}" shape-rendering="crispEdges">${rects}</svg>`;
}

export function naviAvatarSvg(mood: NaviMood = 'normal', size = 56): string {
  return gridToSvg(NAVI_GRIDS[mood], NAVI_PALETTE, undefined, size);
}

export function fyyAvatarSvg(size = 56): string {
  return gridToSvg(FYY_GRID, { '1': '#0B0C0E', '2': '#ECE8DD' }, '#D6D2C6', size);
}

export function contactAvatarHtml(kind: string, size = 38): string {
  const map: Record<string, PortraitId> = {
    navi: 'navi_normal',
    fyy: 'fyy_normal',
    sakura: 'sakura',
    gfish: 'gfish',
    mako: 'mako',
    monv: 'monv',
  };
  const pid = map[kind];
  if (pid) {
    return `<img class="tok-portrait-thumb" src="${portraitUrl(pid)}" width="${size}" height="${size}" alt="${kind}" draggable="false" />`;
  }
  return fyyAvatarSvg(size);
}

/** A clock iris in an interrupted orbit. The pupil is the portal's actual origin. */
export function timeEyeSvg(size = 156, active = false): string {
  const rim = active ? '#8bf3ff' : '#9bb4c7';
  const fill = active ? '#2fd7fa' : '#455f74';
  const graduations = Array.from({length: 36}, (_,i) =>
    `<path transform="rotate(${i*10} 90 64)" d="M90 6v${i % 3 ? 3 : 7}"/>`).join('');
  return `<svg width="${size}" height="${size*128/180}" viewBox="0 0 180 128" fill="none" xmlns="http://www.w3.org/2000/svg">
    <g stroke="${rim}" stroke-width="2">${graduations}
      <path d="M5 64h170M63 26a47 47 0 0 1 54 0M63 102a47 47 0 0 0 54 0" opacity=".6"/>
      <path d="M17 64 43 44 70 33H110L137 44 163 64 137 84 110 95H70L43 84Z" stroke-width="3" fill="#0b2138"/>
      <circle cx="90" cy="64" r="30" fill="${fill}" fill-opacity=".32"/>
      <circle cx="90" cy="64" r="24" stroke-dasharray="3 4"/>
      <circle cx="90" cy="64" r="15" fill="${fill}"/>
      <path d="m90 54 8 10-8 10-8-10z" fill="${active?'white':'#d4e1ea'}" stroke="none"/>
      <path d="M43 64h10m74 0h10M90 15v13m0 72v13"/>
    </g></svg>`;
}

/** Crisp OneShot-style low-pixel pale sky-blue x86 desktop icons. */
export function desktopIconSvg(
  kind:
    | 'computer'
    | 'recycle'
    | 'terminal'
    | 'internet'
    | 'intertime'
    | 'note'
    | 'eyeball'
    | 'painting'
    | 'card'
    | 'jade'
    | 'badge'
    | 'hdd'
    | 'letter',
  size = 44
): string {
  const wrap = (body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}" shape-rendering="crispEdges">${body}</svg>`;

  switch (kind) {
    case 'computer':
      return wrap(`
        <rect x="4" y="4" width="24" height="17" fill="#1E3A54"/>
        <rect x="5" y="5" width="22" height="15" fill="#EBF6FD"/>
        <rect x="7" y="7" width="18" height="11" fill="#1E3A54"/>
        <rect x="8" y="8" width="16" height="9" fill="#5CA8D6"/>
        <rect x="9" y="9" width="6" height="2" fill="#D5F1FF"/>
        <rect x="10" y="13" width="6" height="1" fill="#EBF6FD"/>
        <rect x="13" y="21" width="6" height="3" fill="#89B9D8"/>
        <rect x="8" y="24" width="16" height="4" fill="#1E3A54"/>
        <rect x="9" y="25" width="14" height="2" fill="#EBF6FD"/>
        <rect x="20" y="25" width="2" height="1" fill="#52C4F2"/>
      `);
    case 'recycle':
      return wrap(`
        <rect x="9" y="4" width="14" height="2" fill="#1E3A54"/>
        <rect x="12" y="3" width="8" height="2" fill="#8CC5E8"/>
        <rect x="6" y="6" width="20" height="3" fill="#1E3A54"/>
        <rect x="7" y="7" width="18" height="1" fill="#EBF6FD"/>
        <rect x="8" y="9" width="16" height="19" fill="#1E3A54"/>
        <rect x="9" y="10" width="14" height="17" fill="#CBE7F8"/>
        <rect x="11" y="12" width="2" height="13" fill="#4682A9"/>
        <rect x="15" y="12" width="2" height="13" fill="#4682A9"/>
        <rect x="19" y="12" width="2" height="13" fill="#4682A9"/>
      `);
    case 'terminal':
      // Windows PowerShell >_ icon
      return wrap(`
        <rect x="3" y="5" width="26" height="22" fill="#14293D"/>
        <rect x="4" y="6" width="24" height="20" fill="#1E4B78"/>
        <rect x="5" y="7" width="22" height="3" fill="#9BD1F2"/>
        <rect x="5" y="10" width="22" height="15" fill="#0B1929"/>
        <rect x="8" y="13" width="2" height="2" fill="#DDF3FF"/>
        <rect x="10" y="15" width="2" height="2" fill="#DDF3FF"/>
        <rect x="12" y="17" width="2" height="2" fill="#DDF3FF"/>
        <rect x="10" y="19" width="2" height="2" fill="#DDF3FF"/>
        <rect x="8" y="21" width="2" height="2" fill="#DDF3FF"/>
        <rect x="16" y="21" width="7" height="2" fill="#6CD0FF"/>
      `);
    case 'internet':
      // Telegram-style crisp pixel paper airplane
      return wrap(`
        <rect x="3" y="3" width="26" height="26" fill="#1E3A54"/>
        <rect x="4" y="4" width="24" height="24" fill="#63BCEB"/>
        <rect x="5" y="5" width="22" height="22" fill="#82CEF5"/>
        <!-- Paper airplane polygon in crisp pixel blocks -->
        <polygon points="7,16 25,8 21,24 15,19 12,22 12,18" fill="#FFFFFF"/>
        <polygon points="12,18 25,8 15,19" fill="#C4E8FA"/>
        <polygon points="12,22 15,19 12,18" fill="#478AB5"/>
      `);
    case 'intertime':
      // Clock ticks around a diamond pupil, matching the dial.
      return wrap(`
        <rect x="3" y="3" width="26" height="26" fill="#14293D"/>
        <circle cx="16" cy="16" r="11" stroke="#7ac1ee" stroke-width="2" stroke-dasharray="1.4 2.05" fill="#1F3E5C"/>
        <path d="M4 16 Q16 2 28 16 Q16 30 4 16 Z" fill="#9BE2FF"/>
        <circle cx="16" cy="16" r="6" fill="#102235"/>
        <path d="M16 12 L19 16 16 20 13 16 Z" fill="#EBF9FF"/>
      `);
    case 'note':
      // Smartphone silhouette icon
      return wrap(`
        <rect x="8" y="3" width="16" height="26" fill="#14293D"/>
        <rect x="9" y="4" width="14" height="24" fill="#EBF6FD"/>
        <rect x="10" y="6" width="12" height="18" fill="#5CA8D6"/>
        <rect x="14" y="25" width="4" height="2" fill="#1E3A54"/>
      `);
    case 'eyeball':
      return wrap(`
        <rect x="3" y="10" width="26" height="12" fill="#14293D"/>
        <rect x="6" y="8" width="20" height="16" fill="#14293D"/>
        <rect x="6" y="11" width="20" height="10" fill="#F2FAFF"/>
        <rect x="8" y="9" width="16" height="14" fill="#F2FAFF"/>
        <rect x="12" y="11" width="8" height="10" fill="#47B7EA"/>
        <rect x="14" y="13" width="4" height="6" fill="#0B202A"/>
        <rect x="13" y="12" width="2" height="2" fill="#FFFFFF"/>
      `);
    case 'jade':
      return wrap(`
        <rect x="15" y="3" width="2" height="7" fill="#C94C4C"/>
        <rect x="10" y="9" width="12" height="12" fill="#1E3A54"/>
        <rect x="11" y="10" width="10" height="10" fill="#9AE0C6"/>
        <rect x="14" y="13" width="4" height="4" fill="#D9EFFA"/>
        <rect x="14" y="21" width="4" height="7" fill="#C94C4C"/>
      `);
    case 'painting':
      return wrap(`
        <rect x="3" y="5" width="26" height="22" fill="#3A2D23"/>
        <rect x="5" y="7" width="22" height="18" fill="#E4D7BE"/>
        <rect x="6" y="8" width="20" height="16" fill="#599EC4"/>
        <rect x="11" y="10" width="10" height="9" fill="#DCEEF8"/>
        <rect x="6" y="18" width="20" height="6" fill="#FFFFFF"/>
      `);
    case 'badge':
      return wrap(`
        <rect x="9" y="4" width="14" height="22" fill="#1E3A54"/>
        <rect x="10" y="5" width="12" height="20" fill="#DFB84B"/>
        <rect x="12" y="8" width="8" height="12" fill="#23486A"/>
        <rect x="14" y="11" width="4" height="4" fill="#FFF0A8"/>
      `);
    case 'hdd':
      return wrap(`
        <rect x="5" y="4" width="22" height="24" fill="#1E3A54"/>
        <rect x="6" y="5" width="20" height="22" fill="#A9C1D1"/>
        <rect x="9" y="8" width="14" height="11" fill="#2A465C"/>
        <rect x="13" y="11" width="6" height="5" fill="#EBF6FD"/>
        <rect x="8" y="23" width="5" height="2" fill="#4FD4A0"/>
      `);
    case 'letter':
      return wrap(`
        <rect x="4" y="7" width="24" height="18" fill="#1E3A54"/>
        <rect x="5" y="8" width="22" height="16" fill="#F2E4C8"/>
        <rect x="6" y="9" width="20" height="2" fill="#DAC6A0"/>
        <rect x="14" y="14" width="4" height="4" fill="#C4453E"/>
      `);
    case 'card':
    default:
      return wrap(`
        <rect x="3" y="7" width="26" height="18" fill="#1E3A54"/>
        <rect x="4" y="8" width="24" height="16" fill="#FFFFFF"/>
        <rect x="4" y="8" width="24" height="4" fill="#70BBE6"/>
        <rect x="7" y="15" width="12" height="2" fill="#2B5270"/>
        <rect x="7" y="19" width="8" height="2" fill="#7FA4BE"/>
      `);
  }
}
