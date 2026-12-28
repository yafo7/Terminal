import opening from './opening-script.json' with {type:'json'};
import works from './studio-works.json' with {type:'json'};

const dreamPaintingFile='hometown.png';

// Source of truth for command matching, packaged documents and texture slots.
// Code 128 is generated from qrDecodeText when the board loads. The optional
// comparison QR uses the same text and can be rebuilt with npm run puzzle:qr.
export const PUZZLE_CONFIG = {
  labPhone: '11098',
  roomPhone: '82460',
  targetRadioChannel: 'FM 97.5',
  targetMicPhrase: 'draw ur dream',
  // The walkthrough uses the last entry. The easel accepts every authored date.
  dreamDiaryName: works[dreamPaintingFile].dates.at(-1)!,
  dreamPaintingFile,
  qrDecodeText: '07-03-4',
  finalDeleteAddress: '0x20020914',
  finalDeleteCommand: 'sudo del all',
  dreamNormalTexture: '/assets/puzzle/dream_normal.png',
  dreamQrLitTexture: '/assets/puzzle/dream_qr_lit.png',
  printRegistration: [.494,.49,.326], // centre in board UVs and local paper tone
  printWidth: .27,
  printDensity: .022,
  printSmallDensity: .036,
  portfolio: ['forest.png','road.png','tree.png'],
  durationSeconds: 7 * 60,
  clearedKey: 'terminal_ok_cleared',
  openingCallKey: 'terminal_ok_opening_calls',
  heardLinesKey: 'terminal_ok_heard_lines',
  openingRingDelayMs: 3000,
  cupInspectMs: 1000,
  cupHoldMs: 2000,
  phoneDialMs: 2000,
  phoneLineMs: {
    investigator:2586,researcher:1613,
    'researcher-return':1387,'investigator-return':1530,
  },
  painterLineMs: {'painter-echo':1540,'painter-puzzled':1630},
  studioBeatMs: 500,
  readVoiceDelayMs: 3000,
  boardVoiceDelayMs: 5000,
  scanCallDelayMs: 5000,
  paintingTitleDelayMs: 1000,
  paintMs: 5000,
  observePaintingMs: 5000,
  micPromptMs: 1000,
  broadcastMs: 1506,
  dvdReadMs: 2000,
  dvdReadyMs: 1000,
  openingCalls: opening.calls,
  openingAudio: [
    {file:'call',ms:7300},
    {file:'call2',ms:6500},
    {file:'call3',ms:5400},
  ],
} as const;

export function bookLocation(coordinate:string){
  const parts=/^(\d{2})-(\d{2})-(\d+)$/.exec(coordinate);
  if(!parts)throw Error('Invalid shelf coordinate');
  return 'x'+parts[1]+'-y'+parts[2]+'/'+parts[3]+'.txt';
}
