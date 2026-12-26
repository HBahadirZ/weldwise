# Weldwise

A Windows app (installable PWA) that prices a welding job and prints a quote.

Two ways to price labour:

- **Hours you enter.** Your billable hours, filler, and gas.
- **From the weld size.** An equal-leg fillet (leg, length, passes, process) becomes weld-metal weight, filler, arc time, then the same quote.

The hourly rate is what you charge the customer. Materials are what you paid, plus a markup. A trip fee covers mobile work. Pro is a one-time purchase through the Microsoft Store.

## What's in the folder

| Path | What it is |
| --- | --- |
| `index.html` | The app shell |
| `css/styles.css` | Layout, including the printed quote |
| `js/calc.js` | Cost engine (pure functions, tested) |
| `js/app.js` | Interface |
| `js/storage.js` | Local quotes and rate cards |
| `js/pro.js` | Weldwise Pro via the Microsoft Store |
| `js/config.js` | **Fill in after reserving the app in Partner Center** |
| `sw.js` | Offline support |
| `manifest.webmanifest` | Name, icons, screenshots |
| `privacy.html` | Privacy policy |
| `icons/` | App icons |
| `store-assets/` | 1920×1080 screenshots and the 300×300 logo |
| `tests/` | Unit tests and the screenshot generator |

## Run it locally

```bash
cd weldwise
npm test
python -m http.server 8080
```

Open http://localhost:8080. Add `?pro=1` on localhost to preview Pro.

## Before publishing

1. In [Partner Center](https://partner.microsoft.com/dashboard), create the app and reserve the name **Weldwise: Welding Cost Calculator**.
2. Copy the Store ID into `storeProductId` in `js/config.js`.
3. Add a durable add-on with product ID `weldwise_pro`, priced at $5.99. The app itself stays free.
4. Host this folder on HTTPS. GitHub Pages works.
5. Package that URL with [PWABuilder](https://www.pwabuilder.com/) for Windows and upload the package.
6. Set the privacy policy URL to `privacy.html` on the host, the category to Productivity, and upload the screenshots in `store-assets/`.
7. Submit. Purchases through the Store keep 15% as the Store fee.

`supportEmail` in `js/config.js` is already set. The purchase button only appears when the app is installed from the Store.

## Screenshots

With the local server running:

```bash
npx playwright install chromium
node tests/screens.mjs
```

## Updating

Changes to HTML, CSS or JS go live on the next launch without a Store resubmission. Bump `VERSION` in `sw.js` when you ship, so the offline cache refreshes. Changes to `manifest.webmanifest` need a new package.

## What the numbers assume

Weld metal is an equal-leg fillet: area = leg² / 2, times length, times passes. Each pass is another bead of that leg size. Mild steel is 0.283 lb/in³. Deposition defaults are shop starting points for steel (MIG 8 lb/h at 95% efficiency, flux-core 10 at 85%, stick 3 at 65%, TIG 1.5 at 98%). Gas is arc time × flow × cylinder price / cylinder volume. None of this is a welding procedure.
