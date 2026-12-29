# ChupCaller Design System (Paper & Signal)

Direction adapted from tactile utility cards (HyperCard Shoebox Stack + Technical Zine): calm, readable, high-contrast, built to look unmistakable in an Instagram Reel or Reddit screenshot.

- **Light palette (default for light preference):** Warm paper canvas `#faf8f4`, pure card `#ffffff`, soft tint `#f1ede5`, ink `#131a1f`, secondary `#3d4a54`, muted `#596670`, crisp border `#1b242a` (primary tactile frame) / `#d5cfc3` (subtle dividers).
- **Dark palette:** Deep charcoal `#101518`, card `#182026`, soft tint `#212b32`, ink `#f4f1ea`, secondary `#c7d0d6`, muted `#92a0aa`, border `#394650`.
- **Signal colors (meaning first):**
  - Safe / Interview calls: `#0d6e52` (light), `#34d399` (dark)
  - Primary action: `#131a1f` ink button (light) / `#f4f1ea` bone button (dark) OR `#0d6e52` signal green for key affirmative CTAs
  - Spam / Blocked / Action alert: `#c2410c` (light), `#fb923c` (dark)
- **Typography:** Self-hosted OFL `Bricolage Grotesque` (headings, bold tight tracking) + `Instrument Sans` (body, crisp legibility) + system monospace (1909 SMS codes and CLI). Use `clamp()` fluid scale (`max <= 2.5x min` per WCAG 1.4.4) and `text-wrap: balance` on headings.
- **Tactile chrome:** Crisp `1.5px` ink borders and hard `3px 3px 0` flat offset shadows on primary CTAs and the hero phone stack (no blurry SaaS glow, no purple gradients, no glassmorphism bleed on sticky header).
- **Touch targets:** Minimum `44px` height on touch/mobile controls; `dvh` viewport sizing; `safe-area-inset-*` padding; `scroll-padding-top` matching sticky header height so focused inputs never hide under the bar.
