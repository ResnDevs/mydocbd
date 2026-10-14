#!/usr/bin/env node
/**
 * Generate the Android Compose design tokens from the web's tokens.css.
 *
 * Why generate instead of hand-writing: the Compose palette had already drifted
 * from the web before this existed — orange was #F3B78C against the web's
 * #FF7A3D, the danger red was #D64545 against #EF4444, and the five per-portal
 * accents and the whole dark palette were simply absent. Hand-matching two
 * design systems does not hold, so tokens.css is the single source of truth and
 * this file mechanically restates it for Compose.
 *
 * Run:  node scripts/gen-compose-tokens.mjs
 * Out:  android/mydocbd/core/designsystem/.../CcTokens.kt
 *
 * Re-run it whenever tokens.css changes; the output is checked in so a build
 * never depends on node.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CSS = resolve(root, 'frontend/packages/ui/src/theme/tokens.css');
const OUT = resolve(
  root,
  'android/mydocbd/core/designsystem/src/main/java/com/mydocbd/designsystem/CcTokens.kt',
);

const css = readFileSync(CSS, 'utf8');

/** Collect `--name: value;` pairs from every block whose selector matches. */
function block(selectorRe) {
  const out = {};
  const re = new RegExp(`(${selectorRe})\\s*\\{([^}]*)\\}`, 'g');
  let m;
  while ((m = re.exec(css))) {
    for (const d of m[2].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
      out[d[1]] = d[2].trim();
    }
  }
  return out;
}

const rootVars = block('^\\s*:root|\\n:root');
const dark = block("html\\[data-theme='dark'\\]");

const PORTALS = ['doctor', 'assistant', 'admin', 'backend', 'patient', 'lab'];
const portalLight = {};
const portalDark = {};
for (const p of PORTALS) {
  // Anchor the light selector at line start. A bare `\\.portal-x` also matches
  // inside `html[data-theme='dark'] .portal-x`, and since the dark block comes
  // later in the file it silently overwrote the light accent — every portal
  // would have rendered its dark accent in light mode.
  portalLight[p] = block(`(?:^|\\n)\\.portal-${p}`);
  portalDark[p] = block(`html\\[data-theme='dark'\\]\\s+\\.portal-${p}`);
}

/** #RGB / #RRGGBB -> Kotlin 0xAARRGGBB. Non-hex values are skipped by the caller. */
function hexToArgb(v) {
  const m = String(v).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return `0xFF${h.toUpperCase()}`;
}

function pxOf(v) {
  const m = String(v).trim().match(/^(-?[\d.]+)px$/);
  return m ? Number(m[1]) : null;
}

// Handle digits too: `--color-surface-2` must become ColorSurface2, not the
// invalid Kotlin identifier `ColorSurface-2`.
const camel = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const pascal = (s) => {
  const c = camel(s);
  return c.charAt(0).toUpperCase() + c.slice(1);
};

/* ── colours ──────────────────────────────────────────────────────────────── */
const colorNames = Object.keys(rootVars).filter((k) => hexToArgb(rootVars[k]));
const colorLines = colorNames
  .map((k) => `    val ${pascal(k)} = Color(${hexToArgb(rootVars[k])})`)
  .join('\n');

const darkNames = Object.keys(dark).filter((k) => hexToArgb(dark[k]));
const darkLines = darkNames
  .map((k) => `    val ${pascal(k)} = Color(${hexToArgb(dark[k])})`)
  .join('\n');

/* ── spacing + type ───────────────────────────────────────────────────────── */
const spacing = Object.keys(rootVars)
  .filter((k) => /^sp-\d+$/.test(k) && pxOf(rootVars[k]) !== null)
  .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)))
  .map((k) => `    val s${k.slice(3)} = ${pxOf(rootVars[k])}.dp`)
  .join('\n');

const FS_ORDER = ['2xs', 'xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl'];
const type = FS_ORDER.filter((n) => rootVars[`fs-${n}`] && pxOf(rootVars[`fs-${n}`]) !== null)
  .map((n) => `    val ${camel(n.replace(/^(\d)/, 'x$1'))} = ${pxOf(rootVars[`fs-${n}`])}.sp`)
  .join('\n');

const radii = Object.keys(rootVars)
  .filter((k) => /^radius-/.test(k) && pxOf(rootVars[k]) !== null)
  .map((k) => `    val ${camel(k.replace('radius-', ''))} = ${pxOf(rootVars[k])}.dp`)
  .join('\n');

/* ── per-portal accents ───────────────────────────────────────────────────── */
function accentObj(map, name) {
  const rows = PORTALS.filter((p) => map[p] && map[p]['color-primary'])
    .map((p) => {
      const prim = hexToArgb(map[p]['color-primary']);
      const dark2 = hexToArgb(map[p]['color-primary-dark']) ?? prim;
      const tint = hexToArgb(map[p]['tint-primary']) ?? prim;
      return `        "${p}" to CcAccent(Color(${prim}), Color(${dark2}), Color(${tint})),`;
    })
    .join('\n');
  return `    val ${name}: Map<String, CcAccent> = mapOf(\n${rows}\n    )`;
}

const out = `package com.mydocbd.designsystem

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/*
 * GENERATED — do not edit by hand.
 *
 * Source: frontend/packages/ui/src/theme/tokens.css
 * Regenerate: node scripts/gen-compose-tokens.mjs
 *
 * The web and the Android app must not have two hand-maintained palettes. They
 * drifted before this file existed: Compose had orange as #F3B78C against the
 * web's #FF7A3D, danger as #D64545 against #EF4444, and carried none of the
 * per-portal accents or the dark palette at all. Everything below is restated
 * mechanically from the stylesheet, so a colour can only change in one place.
 */

/** One portal's accent triple, matching .portal-* in tokens.css. */
data class CcAccent(val primary: Color, val primaryDark: Color, val tint: Color)

/** Light palette — the \`:root\` block. */
object CcLight {
${colorLines}
}

/** Dark palette — the \`html[data-theme='dark']\` block. Only what it overrides. */
object CcDark {
${darkLines}
}

/** 4px spacing scale. Absolute: density changes semantic padding, not this. */
object CcSpace {
${spacing}
}

/** Type scale. Same sizes the web settled on, so a screen reads identically. */
object CcType {
${type}
}

object CcRadius {
${radii}
}

/**
 * Per-portal accents. A doctor and a lab technologist should never mistake
 * which system they are looking at, so each portal restains the primary.
 */
object CcAccents {
${accentObj(portalLight, 'light')}

${accentObj(portalDark, 'dark')}

    fun of(portal: String, dark: Boolean): CcAccent =
        (if (dark) this.dark else light)[portal]
            ?: CcAccent(CcLight.ColorPrimary, CcLight.ColorPrimaryDark, CcLight.TintPrimary)
}
`;

writeFileSync(OUT, out);
console.log(`wrote ${OUT}`);
console.log(
  `  ${colorNames.length} light colours, ${darkNames.length} dark overrides, ` +
    `${spacing.split('\n').filter(Boolean).length} spacing steps, ` +
    `${type.split('\n').filter(Boolean).length} type steps, ` +
    `${PORTALS.filter((p) => portalLight[p]?.['color-primary']).length} portal accents`,
);
