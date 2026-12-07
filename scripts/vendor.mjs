import { copyFile, mkdir } from 'node:fs/promises';
await mkdir('assets/vendor', { recursive: true });
const files = {
  'qrcode-generator/dist/qrcode.mjs': 'qrcode.mjs',
  '@bwip-js/generic/dist/bwip-js-gen.mjs': 'bwip-js-gen.mjs',
  '@bwip-js/generic/dist/bwipp.mjs': 'bwipp.mjs',
  '@bwip-js/generic/LICENSE': 'bwip-js-LICENSE.txt',
  'opentype.js/dist/opentype.min.mjs': 'opentype.mjs',
  'jspdf/dist/jspdf.umd.min.js': 'jspdf.umd.min.js',
  'opentype.js/LICENSE': 'opentype-LICENSE.txt',
  'jspdf/LICENSE': 'jspdf-LICENSE.txt'
};
for (const [src, dest] of Object.entries(files)) await copyFile(`node_modules/${src}`, `assets/vendor/${dest}`);
console.log('Browser dependencies copied to assets/vendor.');
