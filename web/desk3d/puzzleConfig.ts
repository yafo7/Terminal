// Source of truth for command matching, packaged documents and texture slots.
// To change the code on the reverse of the paper, run npm run puzzle:qr.
export const PUZZLE_CONFIG = {
  labPhone: '11098',
  roomPhone: '82460',
  targetRadioChannel: 'FM 97.5',
  targetMicPhrase: 'draw ur dream',
  dreamDiaryName: '2026-12-25',
  dreamPaintingFile: 'dream.png',
  qrDecodeText: '07-03-4',
  finalDeleteAddress: '114514',
  finalDeleteCommand: 'del all',
  dreamNormalTexture: '/assets/puzzle/dream_normal.png',
  dreamQrLitTexture: '/assets/puzzle/dream_qr_lit.png',
  printRegistration: [.494,.49,.326], // centre in board UVs and local paper tone
  printWidth: .27,
  printDensity: .022,
  printSmallDensity: .036,
  portfolio: ['forest.png','street.png','tree.png'],
  durationSeconds: 7 * 60,
  clearedKey: 'terminal_ok_cleared',
  openingCallKey: 'terminal_ok_opening_calls',
  openingCalls: [
    'The world will end in seven minutes. All we can do is stay at home. I hope you can save the world in the time we have left.',
    '快去拯救这个世界吧，还有7min就要毁灭！',
  ],
} as const;

export function bookLocation(coordinate:string){
  const parts=/^(\d{2})-(\d{2})-(\d+)$/.exec(coordinate);
  if(!parts)throw Error('Invalid shelf coordinate');
  return 'x'+parts[1]+'-y'+parts[2]+'/'+parts[3]+'.txt';
}
