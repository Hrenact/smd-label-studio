# Attribution and third-party notices

- Original magazine sticker design, dimensions, Barlow font asset, and example parts: im-AMS, [smd-tape-magazine](https://github.com/im-AMS/smd-tape-magazine), CC BY-NC-SA 4.0. This application is a browser implementation with new UI, data import, SVG/PDF output, font fallback, and QR quiet-zone handling. See `LICENSE`.
- Barlow Semi Condensed Bold: SIL Open Font License 1.1. See `assets/fonts/Barlow-OFL.txt`.
- SMD Label CJK Regular: modified static weight-500 subset of Noto Sans SC from [google/fonts](https://github.com/google/fonts/tree/main/ofl/notosanssc). Renamed for this application; SIL Open Font License 1.1. See `assets/fonts/NotoSansSC-OFL.txt`. Unicode ranges are documented in `scripts/prepare-font.py`.
- OpenType.js 2.0.0: MIT, `assets/vendor/opentype-LICENSE.txt`.
- qrcode-generator 2.0.4, Copyright (c) 2009 Kazuhiko Arase: MIT notice retained in `assets/vendor/qrcode.mjs`. QR Code is a registered trademark of DENSO WAVE INCORPORATED.
- @bwip-js/generic 4.11.4 (Mark Warren), including BWIPP 2026-05-28 (Terry Burton), generates Micro QR: MIT, `assets/vendor/bwip-js-LICENSE.txt` and license headers in `bwip-js-gen.mjs` / `bwipp.mjs`.
- jsPDF 4.2.1: MIT, `assets/vendor/jspdf-LICENSE.txt`.
- SheetJS Community Edition 0.20.3: Apache 2.0, `assets/vendor/SheetJS-LICENSE.txt`. Downloaded from the authoritative versioned SheetJS CDN.

All browser dependencies are vendored locally; the application does not request them from a CDN at runtime. Bundled dependency headers retain their own license and copyright notices.
