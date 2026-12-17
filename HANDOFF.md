# jcvd.com.br: handoff

A hand-built site with no framework and no build step. Plain HTML, one CSS file and two JS files, hosted on **GitHub Pages** from the `main` branch of this repo. When you push to `main`, the live site updates in 1–3 minutes (see the Actions tab).

Checkout is handled by **Shopify** (store `nrx7q2-b4.myshopify.com`). The site sends the cart there; it doesn't have its own store backend.

---

## 1. Run it locally

```bash
cd jcvd-site
python3 -m http.server 4300
# open http://localhost:4300/  (deep links work too: http://localhost:4300/outono26)
```

The layout switches between **phone** and **desktop** by window width, so check both. Use the browser's device toolbar for phone.

## 2. What's where

| Path | What it is |
|---|---|
| `index.html` | The only real page. Every route folder (`about/`, `outono26/`, `necklace-001/` …) holds an identical copy so the short URLs load on GitHub Pages. `404.html` is another copy, as a fallback. |
| `assets/content.js` | **Everything editable**: products, prices, collections, case studies, links, policies, care text, the Shopify variant map. Start here for copy or product changes. |
| `assets/engine.js` | The layout and animation engine (routing, scroll choreography, carousels, product pages, cart). |
| `assets/scenes.js` | Generated geometry exported from the original Figma frames (desktop `d` and phone `m`). Don't hand-edit it. The engine adjusts on top of it. |
| `assets/engine.css` | All styles. |
| `assets/img/` | All images. |
| `tools/` | Three small helper scripts (section 6). |
| `CNAME` | The custom domain. |

## 3. Editing content (`assets/content.js`)

- **Products.** Each entry in `products` has `name`, `num`, `collection`, `price`, `soldOut`, `images`, `desc`, `materials`, `dimensions`, `care`, and optional `options` (colors or styles, each with its own image list).
- **Prices.** A price change must also be made in Shopify (admin → Products). Checkout charges the Shopify price, not the website number.
- **Shopify link.** `shop.variants` maps each site product (and each option) to its Shopify variant ID. A new product needs a Shopify product first, then its variant ID added here.
- **Collections.** In `collections`: label, description, hero images, and `pieces`. `pieces` is the product cutouts shown when you scroll a collection page. Each piece is positioned on the phone grid (402 wide): `x, y, w, h` for the image and `lx, ly` for the label. Desktop scales that same arrangement 1.5×.
- **Case studies.** In `cases`. Desktop photo layouts are in `layout` and phone photos in `mobile`.

## 4. Image rules (agreed with João)

- **Product photos stay unedited.** They keep the natural camera look, with no brightness or color edits. Exception: the background-removed cutouts (`cut-*.webp`) used on collection pages.
- **Cutout pages.** Cutouts are transparent `.webp` files, about 700 px on the long side. On eie. pages, the V of each necklace points up and the earrings sit at the top of the page.
- **Shown uncropped.** A filename containing `-whole.` (e.g. `p016-1c-whole.jpg`) is shown uncropped; every other photo fills its frame. Cutout files (`cut-*`) are also shown whole.
- **Naming.** Use the brand spellings **eie.**, **Arewà Basit** and **Nathalyn Nunoo**.

## 5. Desktop layout system (1440 × 900 design frame)

Key numbers are in `SYS.d` near the top of `engine.js`:

- **Menu:** top at 116.
- **Text column:** x 72, 376 wide. Its last line sits on the **790** bottom line.
- **Main photo:** 3:4, right edge at 1362, top level with the menu top, bottom on 790.
- **Product pages** (`pdpM`, which uses `heroCarousel`):
  - **Portrait photo:** fills the 3:4 frame. Price and ADD TO CART sit just left of it, level with its bottom.
  - **Landscape or square photo:** same bottom-right corner but ~1.145× wider. Price and ADD TO CART move above it, right-aligned to the photo.
  - **Photo order:** photos are reordered so the main photo's shape comes first, so the layout switches only once while swiping. This needs the photo sizes in `JCVD.dims` (see `tools/dims.py`).
- **Collection pages** (`collectionD`): the text stays fixed and the photo scrolls away. Product cutouts follow, and the page ends with the last row on 790.
- **Wide screens:** everything on the right side moves with the right margin (`ralign`). Test at 1440×900 and at a wide, short window such as a 13–14" laptop.

Phone pages are built separately: `collectionM`, `pdpM` (phone branch), `partnersM`, `landing()` (phone branch).

## 6. Helper scripts (run from the repo root)

| When | Run |
|---|---|
| After adding or replacing any product photo | `python3 tools/dims.py .` (needs Pillow: `pip install pillow`). Refreshes the photo-size table at the end of `content.js`. |
| After adding a product or collection | `node tools/routes.js .`. Creates its short-URL folder (`/necklace-012`, `/verao27` …) and rebuilds `sitemap.xml`. |
| **Before every push that changes css/js** | `bash tools/bump-version.sh`. Puts a new `?v=` tag on the asset links in every `index.html`, so visitors don't keep an old cached copy. |

## 7. URLs

These short addresses are generated from the content, so you don't maintain them by hand:

- **Main pages:** `/about`, `/projects`, `/products`, `/partners`, `/contact`.
- **Collections:** the label without spaces, e.g. `/outono26`, `/primavera26`, `/inverno26`, `/oca`.
- **Partners:** `/arewa`, `/eie`.
- **Products:** the shown title, e.g. `/020-tattooed-carta`, `/necklace-003`, `/hoop-earrings`.

Old addresses (`/product-020`, `/c-outono-2026`) still work and redirect.

## 8. Shipping changes

1. Edit, then check locally on phone and desktop widths.
2. `bash tools/bump-version.sh`
3. Commit and push to `main`. Allow 1–3 min. If it still looks stale, hard-reload (Cmd+Shift+R).

## 9. Known open items

- Cutouts for eie. necklaces 002, 004, 010 and 011 still use the older photos. Their white shells and cream beads didn't separate cleanly from the white background, so these need a manual background removal.
- Shopify setup still to do in admin: remove the storefront password, payments, NY sales tax, shipping rates, policies, a test order.
- Product photos aren't uploaded to Shopify yet. Checkout pages show no image until they are.
