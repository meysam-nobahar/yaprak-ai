import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import cascadeLayers from '@csstools/postcss-cascade-layers'
import { transform } from 'lightningcss'
import postcss from 'postcss'
import type { Plugin as PostcssPlugin, Rule } from 'postcss'
import type { Plugin } from 'vite'

/**
 * Old iPads (and any browser older than the modern build's target) get their own JS and CSS; everyone else gets the
 * modern build untouched, so nothing here can slow or restyle the site for them.
 *
 * Why plugin-legacy alone is not enough: its check only sends browsers without dynamic import to the legacy files, so
 * iOS 12 to 16.3 still take the modern files and die on `static {}` or `??=`, or lose all styling to `@layer`. Here one
 * inline test picks the path, and the modern entry is only added to the page when the test passes.
 */

/** Lightning CSS versions (major << 16 | minor << 8) of the oldest browsers the legacy CSS is written for. */
const LEGACY_CSS_TARGETS = { safari: 10 << 16, ios_saf: (10 << 16) | (3 << 8), chrome: 64 << 16 }

/** The site is always right-to-left, so start is right. Left to Lightning CSS, each of these becomes a long list of RTL languages. */
const PHYSICAL: Record<string, string> = {
  'padding-inline-start': 'padding-right',
  'padding-inline-end': 'padding-left',
  'margin-inline-start': 'margin-right',
  'margin-inline-end': 'margin-left',
  'inset-inline-start': 'right',
  'inset-inline-end': 'left',
  'border-inline-start': 'border-right',
  'border-inline-end': 'border-left',
  'border-inline-start-width': 'border-right-width',
  'border-inline-end-width': 'border-left-width',
  'border-inline-start-color': 'border-right-color',
  'border-inline-end-color': 'border-left-color',
  'border-inline-start-style': 'border-right-style',
  'border-inline-end-style': 'border-left-style',
  'border-start-start-radius': 'border-top-right-radius',
  'border-start-end-radius': 'border-top-left-radius',
  'border-end-start-radius': 'border-bottom-right-radius',
  'border-end-end-radius': 'border-bottom-left-radius',
}
const PHYSICAL_PAIRS: Record<string, [string, string]> = {
  'padding-inline': ['padding-right', 'padding-left'],
  'margin-inline': ['margin-right', 'margin-left'],
  'inset-inline': ['right', 'left'],
  'border-inline-width': ['border-right-width', 'border-left-width'],
  'border-inline-color': ['border-right-color', 'border-left-color'],
  'border-inline-style': ['border-right-style', 'border-left-style'],
}

/** The first features the modern build relies on, in Safari 16.4, Chrome 111 and Firefox 113. */
const GATE = `<script>
      window.__Y_MODERN = (function () {
        try {
          return CSS.supports('color', 'color-mix(in lab, red, red)') && !!new Function('class A { static {} }') && !!new RegExp('(?<=a)b')
        } catch (e) { return false }
      })()
      if (!window.__Y_MODERN) {
        var m = document.getElementById('css-main')
        m.parentNode.removeChild(m)
        document.write('<link rel="stylesheet" href="__LEGACY_CSS__">')
      }
    </script>`

/** Written for browsers with almost nothing: no modern syntax, and inline colours because the stylesheet may not have arrived. */
const LOADER = `<script>
      (function () {
        var failed = false
        function fail() {
          if (failed) return
          failed = true
          setTimeout(function () {
            var root = document.getElementById('root')
            if (!root || root.children.length) return
            root.innerHTML = '<div dir="rtl" style="max-width:360px;margin:96px auto;padding:0 24px;text-align:center;color:#1C1D18;font:16px/1.8 Tahoma,Arial,sans-serif">'
              + '<p style="font-weight:bold;font-size:20px;margin:0 0 8px">یاپراک در این مرورگر باز نشد</p>'
              + '<p style="margin:0 0 24px">نسخهٔ این مرورگر قدیمی است یا اتصال اینترنت ضعیف است. دوباره امتحان کنید؛ اگر باز نشد، مرورگر را به‌روز کنید یا با دستگاه دیگری وارد شوید.</p>'
              + '<a href="" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#4A5840;color:#fff;text-decoration:none">بارگیری دوباره</a></div>'
          }, 1500)
        }
        window.addEventListener('error', fail)
        var s = document.createElement('script')
        s.onerror = fail
        if (window.__Y_MODERN) {
          s.type = 'module'
          s.crossOrigin = ''
          s.src = '__MODERN_ENTRY__'
        } else {
          s.src = '__LEGACY_POLYFILLS__'
          s.onload = function () { System.import('__LEGACY_ENTRY__')['catch'](fail) }
        }
        document.body.appendChild(s)
      })()
    </script>`

/** `:where(a > b)` as a whole selector is plain `a > b`; browsers without :where drop the rule otherwise. */
function unwrapWholeSelector(selector: string): string {
  const open = /^:(?:where|is)\(/.exec(selector)
  if (!open || !selector.endsWith(')')) return selector
  let depth = 0
  for (let i = open[0].length - 1; i < selector.length; i++) {
    if (selector[i] === '(') depth++
    else if (selector[i] === ')' && --depth === 0 && i < selector.length - 1) return selector
    else if (selector[i] === ',' && depth === 1) return selector
  }
  return selector.slice(open[0].length, -1)
}

/** Flex `gap` arrived in Safari 14.1, the same release as `inset`, so that is the test; without it a page's rows collapse together. */
function addFlexGapFallback(rule: Rule) {
  const gap = rule.selector.match(/^\.(?:[\w-]|\\.)*gap-(?:[\w-]|\\.)*$/)?.[0]
  if (!gap) return
  const decl = (prop: string) => { let v: string | undefined; rule.walkDecls(prop, (d) => { v = d.value }); return v }
  const both = decl('gap')
  const col = both ?? decl('column-gap')
  const row = both ?? decl('row-gap')
  const fallback = postcss.atRule({ name: 'supports', params: 'not (inset: 0)' })
  if (col) fallback.append(postcss.rule({ selector: `.flex${gap}:not(.flex-col) > * + *, .inline-flex${gap}:not(.flex-col) > * + *` }).append({ prop: 'margin-inline-start', value: col }))
  if (row) fallback.append(postcss.rule({ selector: `.flex-col${gap} > * + *` }).append({ prop: 'margin-block-start', value: row }))
  if (col || row) rule.after(fallback)
}

/** What must change before the layers are flattened, while selectors still read as Tailwind wrote them. */
const tidyForOldBrowsers: PostcssPlugin = {
  postcssPlugin: 'yaprak-tidy-for-old-browsers',
  Once(root) {
    root.walkAtRules((at) => {
      if (at.name === 'property') at.remove()
      // Tailwind writes a plain colour before each of these
      else if (at.name === 'supports' && at.params.includes('color-mix')) at.remove()
    })
    root.walkRules((rule) => {
      // one selector a browser does not know drops the whole list, so nothing unknown may share a rule with the rest
      const selectors = rule.selectors.filter((s) => !/::(?:backdrop|file-selector-button)/.test(s)).map(unwrapWholeSelector)
      if (!selectors.length) return void rule.remove()
      addFlexGapFallback(rule)
      if (selectors.length > 1 && selectors.some((s) => /:(?:is|where|has|focus-visible)\b/.test(s))) {
        selectors.slice(0, -1).forEach((s) => rule.cloneBefore({ selector: s }))
        rule.selector = selectors[selectors.length - 1]
      } else rule.selectors = selectors
    })
    // after the gap fallback above, whose margins go through here too
    root.walkDecls((decl) => {
      if (PHYSICAL[decl.prop]) decl.prop = PHYSICAL[decl.prop]
      else if (PHYSICAL_PAIRS[decl.prop]) {
        const [start, end] = PHYSICAL_PAIRS[decl.prop]
        const values = postcss.list.space(decl.value)
        decl.cloneBefore({ prop: start, value: values[0] })
        decl.prop = end
        decl.value = values[1] ?? values[0]
      } else if ((decl.prop === 'float' || decl.prop === 'clear') && decl.value.startsWith('inline-')) {
        decl.value = decl.value === 'inline-start' ? 'right' : 'left'
      }
    })
  },
}

async function buildLegacyCss(css: string): Promise<string> {
  const flat = await postcss([tidyForOldBrowsers, cascadeLayers()]).process(css, { from: undefined })
  const { code } = transform({ filename: 'legacy.css', code: Buffer.from(flat.css), minify: true, targets: LEGACY_CSS_TARGETS, errorRecovery: true })
  // small, large and dynamic viewport units all arrived in iOS 15.4; before that only vh exists
  return code.toString().replace(/(\d)(?:dvh|svh|lvh)\b/g, '$1vh')
}

const grab = (html: string, re: RegExp, what: string) => {
  const found = re.exec(html)?.[1]
  if (!found) throw new Error(`legacyGate: ${what} not found in index.html`)
  return found
}

export function legacyGate(): Plugin {
  let outDir = 'dist'
  return {
    name: 'yaprak-legacy-gate',
    apply: 'build',
    enforce: 'post',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir) },
    async closeBundle() {
      const file = join(outDir, 'index.html')
      let html = readFileSync(file, 'utf8')
      const modernEntry = grab(html, /<script type="module" crossorigin src="([^"]+)"><\/script>/, 'modern entry')
      const polyfills = grab(html, /id="vite-legacy-polyfill" src="([^"]+)"/, 'legacy polyfills')
      const legacyEntry = grab(html, /id="vite-legacy-entry" data-src="([^"]+)"/, 'legacy entry')
      const cssHref = grab(html, /<link rel="stylesheet" crossorigin href="([^"]+)">/, 'stylesheet')

      const legacyCss = await buildLegacyCss(readFileSync(join(outDir, cssHref), 'utf8'))
      const legacyHref = cssHref.replace(/-[^-/]+\.css$/, `-legacy-${createHash('sha256').update(legacyCss).digest('hex').slice(0, 8)}.css`)
      writeFileSync(join(outDir, legacyHref), legacyCss)

      html = html
        .replace(/\s*<script nomodule[\s\S]*?<\/script>/g, '')
        // plugin-legacy's two inline module scripts: both are replaced by the test and the loader
        .replace(/\s*<script type="module">[\s\S]*?<\/script>/g, '')
        // the module is only fetched once the test has passed; this keeps the browser's early start on it
        .replace(/<script type="module" crossorigin src="[^"]+"><\/script>/, `<link rel="modulepreload" crossorigin href="${modernEntry}">`)
        .replace(/<link rel="stylesheet" crossorigin href="[^"]+">/, (tag) => `${tag.replace('<link ', '<link id="css-main" ')}\n    ${GATE.replace('__LEGACY_CSS__', legacyHref)}`)
        .replace('</body>', `  ${LOADER.replace('__MODERN_ENTRY__', modernEntry).replace('__LEGACY_POLYFILLS__', polyfills).replace('__LEGACY_ENTRY__', legacyEntry)}\n  </body>`)
      writeFileSync(file, html)
    },
  }
}
