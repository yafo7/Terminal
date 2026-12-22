// Crisp pixel-block CLI avatars, OneShot-inspired pale sky-blue low-pixel x86 icons,
// Zelda Sheikah-eye emblem for InterTime, Telegram paper-airplane for InterNet, PowerShell >_ for Terminal,
// and separated character headshot portrait URL resolver.

export type NaviMood = 'normal' | 'happy' | 'surprised';

export type PortraitId =
  | 'navi_normal'
  | 'navi_happy'
  | 'navi_sad'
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

/** Zelda Sheikah-inspired Eye Crest SVG used inside InterTime & its icon. */
export function sheikahEyeSvg(size = 112, active = false): string {
  const stroke = active ? '#79D4FF' : '#8BA4B8';
  const glow = active ? '#E8FAFF' : '#B7CBD9';
  const pupil = active ? '#38B6FF' : '#536A7D';
  const tear = active ? '#9BE2FF' : '#7C93A6';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 96" width="${size}" height="${Math.round(
    (size * 96) / 120
  )}" class="sheikah-svg${active ? ' lit' : ''}">
    <defs>
      <filter id="sheikahGlow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="3.5" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <g ${active ? 'filter="url(#sheikahGlow)"' : ''} fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="square">
      <!-- Three upper lashes -->
      <path d="M60 8 L60 22" />
      <path d="M34 15 L42 26" />
      <path d="M86 15 L78 26" />
      <!-- Almond eye contour -->
      <path d="M12 46 Q60 12 108 46 Q60 78 12 46 Z" fill="${active ? 'rgba(121,212,255,0.16)' : 'rgba(139,164,184,0.08)'}" />
      <!-- Concentric iris ring -->
      <circle cx="60" cy="46" r="18" stroke="${glow}" stroke-width="3.2" fill="${active ? 'rgba(56,182,255,0.22)' : 'rgba(16,32,48,0.5)'}"/>
      <!-- Glowing clickable pupil -->
      <circle cx="60" cy="46" r="9.5" fill="${pupil}" stroke="${glow}" stroke-width="2" class="sheikah-pupil"/>
      <circle cx="56.5" cy="42.5" r="2.8" fill="#FFFFFF" stroke="none" opacity="${active ? '0.98' : '0.45'}"/>
      <!-- Sheikah teardrop below eye -->
      <path d="M60 66 L60 73" stroke="${tear}" stroke-width="3"/>
      <path d="M60 75 Q66 84 60 90 Q54 84 60 75 Z" fill="${tear}" stroke="none"/>
    </g>
  </svg>`;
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
      // Zelda Sheikah eye emblem pixel icon
      return wrap(`
        <rect x="3" y="3" width="26" height="26" fill="#14293D"/>
        <rect x="4" y="4" width="24" height="24" fill="#1F3E5C"/>
        <rect x="15" y="6" width="2" height="4" fill="#9BE2FF"/>
        <rect x="9" y="7" width="2" height="3" fill="#9BE2FF"/>
        <rect x="21" y="7" width="2" height="3" fill="#9BE2FF"/>
        <rect x="6" y="13" width="20" height="6" fill="#9BE2FF"/>
        <rect x="8" y="11" width="16" height="10" fill="#9BE2FF"/>
        <rect x="10" y="13" width="12" height="6" fill="#102235"/>
        <rect x="13" y="12" width="6" height="8" fill="#52C4F2"/>
        <rect x="15" y="14" width="2" height="4" fill="#EBF9FF"/>
        <rect x="15" y="22" width="2" height="4" fill="#9BE2FF"/>
        <rect x="14" y="24" width="4" height="2" fill="#9BE2FF"/>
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
