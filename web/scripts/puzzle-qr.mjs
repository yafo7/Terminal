import QRCode from 'qrcode';
import {mkdir} from 'node:fs/promises';
import {PUZZLE_CONFIG as config} from '../desk3d/puzzleConfig.ts';
import {fileURLToPath} from 'node:url';

// Plain monochrome stock. The renderer simulates its transmission through
// the illustration, so changing either the paper or the ink is independent.
const path=new URL('../desk3d/public'+config.dreamQrLitTexture,import.meta.url);
await mkdir(new URL('.',path),{recursive:true});
await QRCode.toFile(fileURLToPath(path),config.qrDecodeText,{
  errorCorrectionLevel:'H',margin:4,scale:36,
});
console.log(config.qrDecodeText, fileURLToPath(path));
