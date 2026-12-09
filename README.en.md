# SMD Label Studio

A browser-based label editor for SMD tape magazines. Enter your component details, choose paper, then preview, print or export a PDF.

**[Open the studio](https://smd-label-studio.hrenact.net/)** · [简体中文](README.md)

![English workspace with a component list, multiple sheets and a floating label preview](docs/images/workspace-en.jpg)

## Get started

1. **Add components.** Enter the value or model, package, ratings and tape width. Values are optional; pick common units such as Ω or µF from the unit menu.
2. **Choose paper.** Set the size, orientation and layout in **Paper & style**. Labels use physical millimetres; preview zoom does not change their printed size.
3. **Print or export.** Use **Print**, or **Export / Save as** for PDF and SVG. Save a project JSON to continue editing later.

No account needed. Component data stays in your browser and is not uploaded. Use project files to move between computers, browsers or the local and hosted versions.

## Everyday tools

- Drag handles to reorder components. Keep mixed widths in list order, or separate widths into rows or pages.
- Browse sheets horizontally. Selecting a component reveals its label; drag the floating preview to a convenient spot.
- Choose A4, A5, ISO B5/B6/B7 or custom paper, in portrait or landscape.
- Use category or individual colors. Turn off **Color by category** for pure black-and-white printing.
- Switch between Chinese and English, or light and dark themes. The first visit defaults to dark; your choices are remembered.

## QR codes

Each component can use **No QR code**, **Standard QR**, or **Micro QR**.

| Type | Suitable content | Keep in mind |
| --- | --- | --- |
| Standard QR | Links and text | Longer content needs clearer printing |
| Micro QR | A few digits or a short part number | Requires a Micro QR-compatible scanner; ordinary camera apps may not support it |

Only the content you enter is encoded. Empty content produces no code. Standard and Micro QR content are saved separately, so switching types keeps both.

## Cut a smaller sheet first

Open **Paper & style → Cutting templates** to print cut marks before cutting a full sheet:

- A4 → 2 × A5
- B5 → 2 × B6
- B6 → 2 × B7
- B5 → 4 × B7

![Cutting templates showing the actual marks to print](docs/images/cutting-en.jpg)

Choose short edge marks or full dashed lines, then print or download PDF / SVG. After cutting, switch directly to the target paper size for your labels.

> Halving A4 gives 148.5×210 mm, 0.5 mm wider than nominal A5. Trim the extra width if an exact size is needed.

## Save and print

| Format | Use |
| --- | --- |
| Project JSON | Back up components, paper and color settings; import to keep editing |
| PDF | All sheets in one vector file |
| SVG | One vector file per sheet, numbered `01`, `02`, `03`, and so on |

Use full-sheet adhesive paper and cut after printing. Default label lengths are 11 mm for the front and 37 mm for the top strip; both are adjustable.

Print at **100% / Actual size**, turn off headers and footers, and match your printer's paper size to the studio. Test on plain paper first and measure the 50 mm calibration line. Use high-quality printing for small QR codes and test them with your scanner.

## Run locally

Install [Node.js](https://nodejs.org/), then double-click `Start-Local.cmd` on Windows, or run:

```sh
npm start
```

Open [localhost:4173](http://127.0.0.1:4173/). Runtime libraries and fonts are included; no dependency installation is required to start. Use the local server rather than opening `index.html` directly.

<details>
<summary>Development and tests</summary>

Plain HTML, CSS and JavaScript, with no build step. Run `npm test` for data, layout, QR, export and localization regression tests. To refresh dependencies, run `npm ci` and `npm run vendor`.

GitHub Pages serves the root of `main`. Translations live in `app/i18n.js` and `app/locales/en.js`; label content is independent of interface language.

</details>

## Credits and license

Label dimensions and the original layout come from [im-AMS/smd-tape-magazine](https://github.com/im-AMS/smd-tape-magazine). This project uses [CC BY-NC-SA 4.0](LICENSE). Font and library licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
