---
paths:
  - "web/**"
---

# Web design guideline (v2)

Applies to every screen in `web/`. Reference screens: `src/pages/Login.tsx`, `src/pages/Dashboard.tsx`, `src/pages/tracked-item/TrackedItemAlerts.tsx`, and the shell in `src/components/Sidebar.tsx` and `BottomNav.tsx`. When a new screen needs something these do not show, extend this file in the same change.

## 1. Tokens, never raw colours
- All colour comes from the CSS variables in `src/index.css`, used through Tailwind (`bg-surface`, `text-ink`, `text-muted`, `border-line`, `bg-brand`, `text-accent`, `text-income`, `text-expense`, `text-warn`) or `var(--token)` in inline styles.
- Do not write hex or `rgb()` values in components. The only allowed exceptions are data-semantic colours in `src/lib/categories.ts` and the account-type colours in `AccountForm.tsx`.
- Every token has a light and a dark value. Add a new token to both blocks and to `@theme inline`, or do not add it.
- Palette is sage pastel: `--brand` (fills that carry white text), `--accent` (text, icons, links), `--accent-2` (soft highlight only). `--income` green, `--expense` rose, `--warn` amber are for status only, never decoration.
- Text contrast is at least 4.5:1 in both themes, checked against the surface it sits on. State the ratio in a comment when you add a token.
- White text only on `--brand` or `--brand-2`.

## 2. Surfaces and shape
- Page background `bg-bg`. Cards `bg-surface` with `border border-line`, radius `rounded-[var(--radius-card)]` (20px) and `shadow-[var(--shadow-card)]`. Inset or secondary blocks use `bg-surface-2`.
- Controls (inputs, buttons) use `rounded-xl`, minimum height 44px (`min-h-11` or `min-h-12`).
- Shadow only on cards. No glow, no glass or backdrop blur, no gradients, no decorative blobs or grids, no emoji as icons, no coloured left stripes unless they mark a real state.
- Build with Tailwind classes. Do not add new inline `style={{}}` blocks except for values computed at runtime (chart coordinates, data-driven colours).

## 3. Type
- Font is Plus Jakarta Sans (`font-sans`), already loaded.
- Page title `text-2xl font-extrabold tracking-tight`. Section title `text-base font-extrabold`. Body `text-sm`. Meta text `text-xs font-medium text-muted`.
- Minimum text size is 12px for body and meta text. Chart axis and data labels may go down to 10px, because large chart text crowds the plot.
- Money and counts use `tabular-nums`. Currency is `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' })`, compact form `Rp 7,5 jt`.

## 4. Layout and responsive
- Breakpoints: phone below 768px, tablet 768 to 1023px, desktop 1024px and up. Check each screen at 390, 820 and 1440 wide in light and dark.
- Wrap pages in `PageContainer`. Use `wide` for dashboards and card grids, default width for forms and lists.
- Phone is one column. Tablet and desktop use `grid` with `md:` and `lg:` column spans. Never rely on horizontal scroll.
- Page header: title, optional back button (`PageHeader backTo`), one primary text `Button` on the right.

## 5. Navigation
- Single source of truth is `src/lib/nav.tsx`. Never hard-code nav items in components.
- Groups: **Utama** (Dashboard, Transaksi, Akun) and **Atur** (Anggaran, Kategori, Barang Pantau, Pengaturan).
- Sidebar: icons only on tablet, icons and labels on desktop. Phone bottom bar has four tabs (Dashboard, Transaksi, Akun, Lainnya) and `desktopOnly` items stay out of it.
- Active item is a solid `bg-brand text-white` pill in the sidebar and an accent tint in the bottom bar.
- Icons are 24px outline, stroke 1.9, round caps, one visual weight. Mark decorative icons `aria-hidden`.

## 6. Copy
- UI text is Indonesian, casual and short. Examples: Masuk, Kata sandi, Transaksi, Akun, Anggaran, Pengaturan, Isi ulang, Memuat…
- Data from the database (category names and so on) is shown as stored, not translated.
- Error text says what happened and what to do next. Empty states say why it is empty and give one action. Do not write "No data".
- Never show invented numbers, names or deltas. Use real data or an honest empty state.

## 7. Components and patterns
- Summary tile: icon chip, label (`text-xs text-muted`), value (`text-base font-extrabold tabular-nums`).
- Hero: one per screen, `bg-brand text-white`, big number, two sub-tiles `bg-white/15`.
- Status badge: pill `rounded-full px-2.5 py-1 text-xs font-bold` on a `-soft` token with the matching text token.
- Tabs and segmented controls: `role="tablist"` / `role="tab"`, selected is `bg-brand text-white`.
- Progress bars use `role="progressbar"` with `aria-valuenow`. Fill is `--accent`, or `--expense` when over budget.
- Budget status has three steps: `--accent` below 80%, `--warn` from 80%, `--expense` above 100%. Always write the amount next to the bar ("Sisa Rp …" or "Lewat Rp …"), never colour alone. Reference: `src/pages/budget/BudgetGroupCard.tsx`.
- Fold and unfold: a `button` with `aria-expanded` and a chevron that turns 90 degrees. Any other action in the same header is its own button.
- Group lists by meaning (urgency, category), not by default dates, and sort by the field the user decides on.
- Clickable rows are real `button` or `a` elements with a visible focus ring (the global `:focus-visible` rule), never a clickable `div`.

## 7a. Buttons (call to action)
- Every call to action uses `src/components/Button.tsx`: `Button` for actions, `LinkButton` for navigation. Do not hand-style a CTA with inline styles or ad-hoc Tailwind.
- A CTA is always a text label. Never an icon alone, and never an icon mixed in with the label.
- Icon-only buttons are for utilities only: back, close, theme, hide amounts, month steppers. They are 44px, outlined (`border-line bg-surface`), and always have an `aria-label`.
- Variants: `primary` (solid `bg-brand`, one per screen region), `secondary` (outlined, for Batal and the second choice), `danger` (soft rose, for Hapus).
- Size: `min-h-11` in page headers and toolbars, `block` (`min-h-12 w-full`) for form submit and dialogs. Radius `rounded-xl`.
- Standard verbs: Simpan, Simpan perubahan (edit forms), Tambah + noun (create), Ubah + noun, Hapus, Batal, Kembali, Lanjut. In loading state use "Menyimpan…" or "Menghapus…".
- Form action row: stacked on phone with primary first, side by side on `sm` and up with primary on the right (`flex flex-col gap-3 sm:flex-row-reverse`). Destructive action sits below in its own `danger` block button.
- No floating round "+" buttons. A create action is a labelled `Button` in the page header, or a fixed labelled `Button` when the screen has no header action.

## 7b. Forms
- Use `components/Field.tsx` for every field (bold label above, optional hint, error below) and `inputClass` from `components/fieldClass.ts` for text inputs. Use `StyledSelect` for dropdowns and `ToggleSwitch` for on/off. Do not hand-style inputs.
- Controls are 48px tall (`min-h-12`), `rounded-xl`, `border-line`, and the focus state is `border-accent`.
- A form sits in one card (`rounded-[var(--radius-card)] border bg-surface p-5 shadow-[var(--shadow-card)]`) at most `max-w-xl` wide and centred. A small preview card above it is fine when it helps.
- Labels are Indonesian nouns (Nama, Jenis, Kategori induk). Optional fields say "(opsional)". Hints explain what the value does. Errors appear under the field or in one `role="alert"` block above the buttons.
- Actions use the form action row from section 7a.

## 8. Motion and accessibility
- Motion is for state change only (hover, press, route). Duration 150 to 300ms. No endless loops. `prefers-reduced-motion` is already honoured globally and must stay.
- Every icon-only button has an `aria-label`. Form inputs have visible labels. Errors use `role="alert"`.
- Keyboard: every action reachable and visibly focused.

## 9. Before you call a screen done
1. `cd web && npm run build && npm run lint` pass.
2. Screens checked at 390, 820 and 1440 px, light and dark, with real data from the Docker API (`make start-dev`, web on `:5787`, api on `:8787`).
3. No raw hex, no new gradients, glass, glow or emoji, no body text under 12px or chart text under 10px.
4. Labels are Indonesian and nav comes from `lib/nav.tsx`.
5. Commit the design change separately from logic changes.
