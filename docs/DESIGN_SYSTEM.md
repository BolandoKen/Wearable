# Wearable Design System

Extracted from the **Wearable** Figma file (`XRqjh7KTDhW6vC2mBQvvUR`, Page 1 `0:1`) using Figma MCP.

- **Tokens:** [src/styles/tokens.css](../src/styles/tokens.css)
- **Typography:** [src/styles/typography.css](../src/styles/typography.css)
- **Global Styles:** [src/app/globals.css](../src/app/globals.css)

---

## 1. Color Palette & Semantic Tokens

### Brand & Accent (Figma Variables)

| Token | Hex | Usage |
| --- | --- | --- |
| `--color-brand-olive-grey` | `#3e3226` | Primary button background (`Branding/Olive Grey`) |
| `--color-text-on-brand` | `#e7dbc3` | Primary button label (`Text/text-secondary`) |

### Surfaces

| Token | Hex | Usage |
| --- | --- | --- |
| `--color-bg-canvas` | `#ffffff` | Main page background, card surfaces, secondary button background |
| `--color-bg-sidebar` | `#f7f7f7` | Persistent desktop sidebar background |
| `--color-bg-nav-active` | `#dedede` | Active sidebar navigation item background |
| `--color-bg-placeholder` | `#ededed` | Garment image placeholder fill |

### Text Hierarchy

| Token | Hex | Usage |
| --- | --- | --- |
| `--color-text-nav-active` | `#1a1a1a` | Active navigation item label |
| `--color-text-primary` | `#1f1f1f` | Brand wordmark, page display title, section headings, featured outfit title |
| `--color-text-heading-secondary` | `#242424` | Summary card headings |
| `--color-text-emphasis` | `#292929` | Garment titles, secondary button label, profile name |
| `--color-text-compatibility` | `#2e2e2e` | Compatibility percentage (`94% compatible`) |
| `--color-text-tertiary` | `#333333` | Category counts, saved outfit link |
| `--color-text-link` | `#4d4d4d` | Section-level action links (`View recommendations →`, `View wardrobe →`) |
| `--color-text-muted` | `#616161` | Default nav items, brand subtitle, outfit description |
| `--color-text-subtle` | `#666666` | Eyebrows, timestamps, account metadata |
| `--color-text-placeholder` | `#6e6e6e` | Image placeholder labels (`TOP IMAGE`, etc.) |

### Borders & Dividers

| Token | Hex | Usage |
| --- | --- | --- |
| `--color-border-primary-btn` | `#242424` | `1px solid` primary button border |
| `--color-border-secondary-btn` | `#b8b8b8` | `1px solid` secondary button border |
| `--color-border-card` | `#d1d1d1` | `1px solid` card container border |
| `--color-border-sidebar` | `#dbdbdb` | `1px solid` persistent sidebar border |
| `--color-border-divider` | `#d9d9d9` | `1px` horizontal divider above profile block |

---

## 2. Typography

- **Font Family (`--font-sans`):** `Inter` (`400` Regular, `500` Medium, `600` SemiBold)
- **Line Height (`--leading-default`):** `1.45` across all text styles
- **Letter Spacing (`--tracking-default`):** `normal`

| Token | Size | Weights Observed | Usage |
| --- | --- | --- | --- |
| `--text-2xs` | `9px` | `500` | Brand subtitle (`YOUR PERSONAL WARDROBE`) |
| `--text-xs` | `10px` | `500` | Eyebrows (`YOUR EVERYDAY, RECONSIDERED`, `01 / DAILY EDIT`), placeholder labels |
| `--text-caption` | `11px` | `400` | Garment metadata (`Tops · Added this week`), account subtitle |
| `--text-sm` | `12px` | `400` | Category summary stats, inline card links |
| `--text-md` | `13px` | `400` | Section action links, card subtitles |
| `--text-base` | `14px` | `400`, `500`, `600` | Body copy, navigation items, button labels, garment titles, compatibility score |
| `--text-lg` | `18px` | `500` | Summary card headings |
| `--text-xl` | `20px` | `500` | Section headings (`An outfit for today`, `Recently added`) |
| `--text-2xl` | `22px` | `500` | Featured outfit title (`The effortless everyday`) |
| `--text-brand` | `23px` | `600` | Sidebar brand wordmark (`Wearable`) |
| `--text-display` | `34px` | `400` | Page header greeting (`Good morning, Alex.`) |

---

## 3. Spacing, Radii, Borders & Shadows

- **Spacing Scale:** `4px` (`--space-1`), `8px` (`--space-2`), `12px` (`--space-3`), `14px` (`--space-3-5`), `16px` (`--space-4`), `20px` (`--space-5`), `24px` (`--space-6`), `32px` (`--space-8`), `40px` (`--space-10`), `48px` (`--space-12`).
- **Border Radii:**
  - `--radius-none` (`0px`): Cards, garment image placeholders, dividers.
  - `--radius-sm` (`4px`): `Primary button`, `Secondary button`, `Primary navigation` item.
- **Borders:** `1px solid` (`--border-width-thin`).
- **Shadows:** `none` (`--shadow-none`). Depth and separation rely on `1px solid` borders and subtle surface contrast (`#ffffff` vs `#f7f7f7`).

---

## 4. Layout Dimensions & Responsive Behavior

### Desktop (`1440px` wide)

- **Persistent Sidebar (`240px`):** Fixed/shrink-0 left rail, `padding: 40px 24px`, `gap: 48px`. Navigation items `190px` wide (`padding: 14px 16px`, `gap: 8px`).
- **Main Content (`1200px`):** `padding: 48px` (inner content width `1104px`), vertical section `gap: 32px`.
- **Grids:**
  - Featured outfit composition: 3-column garment slots (`200×224px`, `gap: 16px`) + description column (`flex: 1`, `gap: 16px`).
  - Recently added row: 4-column grid (`258×144px` images, `gap: 24px`).
  - My Wardrobe grid: 5-column garment rows (`201.6×208px` images).
  - Bottom summary row: 2-column split (`540px` + `flex: 1`, `gap: 24px`).
- **Desktop Modals:** `Outfit detail` (`960×880px`, `padding: 41px`).

### Mobile (`390px` wide)

- **Top Chrome:** Status bar (`42px`) + Brand header (`76px`, `px: 20px`) with `Wearable` wordmark and `44×44px` Preferences settings icon button (`22×22px` icon).
- **Content Area:** `20px` horizontal padding (`350px` inner width).
- **Responsive Adaptations:**
  - Persistent sidebar collapses into a fixed **Bottom Navigation** (`91px` height, 5 destinations: `Overview`, `Wardrobe`, `For you`, `Saved`, `Preferences`, `22×22px` icons).
  - Primary CTA (`Generate Outfit`) spans full `350px` width at the top of mobile content.
  - Featured outfit stacks vertically (`padding: 17px`), with 3 garment slots (`100×128px`, `gap: 8px`) above the title, description, compatibility score, and equal-width action buttons (`154×46px` each).
  - Recently added adapts from 4 columns to a 2×2 grid (`169×144px` images, `gap: 12px`).
  - Wardrobe summary & Saved preview stack vertically (`350px` wide, `padding: 17px`).

---

## 5. Component Inventory & Variants

| Component | Variants / States Observed | Key Specs |
| --- | --- | --- |
| **Persistent Sidebar** | `Overview` (and per-route active states) | `240×1080px`, `#f7f7f7`, `1px solid #dbdbdb` |
| **Primary Navigation Item** | `Default` (`#616161`, `400`), `Selected` (`#dedede` bg, `#1a1a1a`, `600`) | `190px` width, `padding: 14px 16px`, `radius: 4px` |
| **Primary Button** | Default (`Generate Outfit`, etc.) | `#3e3226` bg, `#e7dbc3` text, `1px solid #242424`, `padding: 12px 20px`, `radius: 4px` |
| **Secondary Button** | Default (`View outfit`, `Save`, etc.) | `#ffffff` bg, `#292929` text, `1px solid #b8b8b8`, `padding: 12px 20px`, `radius: 4px` |
| **Garment Image Placeholder** | Sizes: `200×224`, `258×144`, `201.6×208`, `96×96`, `276.67×280`, mobile `100×128`, `169×144` | `#ededed` bg, `10px` `#6e6e6e` centered label |
| **Featured Outfit Card** | Desktop horizontal / Mobile vertical | `1px solid #d1d1d1`, `p: 24px` (desktop) / `17px` (mobile) |
| **Garment Card** | Overview (`258×196`), Wardrobe (`201.6×261` with menu) | Image + title (`14px`) + category/meta (`11px`) |
| **Wardrobe Summary Card** | Desktop (`540×144`) / Mobile (`350×138`) | `1px solid #d1d1d1`, category count row |
| **Saved Outfit Preview Card** | Desktop (`flex: 1 × 146`) / Mobile (`350×123`) | `1px solid #d1d1d1`, `96×96` preview + copy |
| **Mobile Bottom Navigation** | 5 destinations (`Default`, `Selected`) | `390×91px`, `22×22` icons + labels |
| **Modals / Detail Views** | `Overview - Generate Outfit`, `My Wardrobe - Add Clothing`, `Outfit detail` | Desktop `960×880px` / Mobile dedicated screens |

---

## 6. Icons & Assets

- **Icons:** Use `lucide-react` for UI icons (e.g., mobile bottom navigation `home`, `wardrobe`/shirt, `edit`, `saved`/bookmark, `settings`, plus action/menu icons at `22×22px` or sized per slot).
- **Static Assets:** `public/images/`, `public/icons/`, `public/fonts/` are prepared; garment images will be dynamic user/wardrobe assets rather than static Figma placeholder SVGs.

---

## 7. Missing or Ambiguous Design Specifications

1. **Figma MCP Starter Plan Rate Limit:** Full `get_design_context` calls succeeded for `Overview` (`4:2`) and `Persistent sidebar` (`1:352`), while `Overview · Mobile` (`15:454`) hit the Starter plan tool-call limit. All remaining Desktop screens (`My Wardrobe`, `Recommendations`, `Saved Outfits`, `Preferences`, modals) and Mobile screens were inspected via `get_metadata` XML (`1649` lines), so exact CSS/color overrides for secondary screens (e.g., filter chips, upload dropzone, preference toggles, modal backdrop) should be confirmed via Figma MCP when implementing Phase 3.2/3.3.
2. **Interactive States:** Hover, focus-visible, active, and disabled states for buttons, links, and form controls are not explicitly defined in the inspected frames.
3. **Typography Label Typo in Figma:** The Figma sidebar component (`1:343`) spells `"Reccommendations"` with two `c`s; code implementation should use `"Recommendations"`.
4. **Font Loading:** `Inter` is specified throughout Figma; `next/font/google` (`Inter`) should be wired in `src/app/layout.tsx` during Phase 3.2/3.3 when UI pages are built.
