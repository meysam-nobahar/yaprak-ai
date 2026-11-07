/**
 * Browser features that polyfills.io-style core-js does not cover and the app calls without checking, for old iPads only.
 * `import.meta.env.LEGACY` is false in the modern build, so all of this disappears from it.
 */
if (import.meta.env.LEGACY) {
  // iOS before 13.1: measure on first sight and on window resize, which is enough for layout that follows the screen
  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class {
      private targets: Element[] = []
      private callback: ResizeObserverCallback
      constructor(callback: ResizeObserverCallback) { this.callback = callback }
      private fire = () => {
        const entries = this.targets.map((target) => ({ target, contentRect: target.getBoundingClientRect() })) as unknown as ResizeObserverEntry[]
        if (entries.length) this.callback(entries, this as unknown as ResizeObserver)
      }
      observe(el: Element) {
        if (!this.targets.length) window.addEventListener('resize', this.fire)
        this.targets.push(el)
        requestAnimationFrame(this.fire)
      }
      unobserve(el: Element) {
        this.targets = this.targets.filter((t) => t !== el)
        if (!this.targets.length) window.removeEventListener('resize', this.fire)
      }
      disconnect() {
        this.targets = []
        window.removeEventListener('resize', this.fire)
      }
    } as unknown as typeof ResizeObserver
  }

  // iOS before 14 only has addListener on a media query
  const mql = window.matchMedia('all') as MediaQueryList
  if (typeof mql.addEventListener !== 'function') {
    const proto = Object.getPrototypeOf(mql) as MediaQueryList
    proto.addEventListener = function (this: MediaQueryList, _type: string, fn: never) { this.addListener(fn) } as MediaQueryList['addEventListener']
    proto.removeEventListener = function (this: MediaQueryList, _type: string, fn: never) { this.removeListener(fn) } as MediaQueryList['removeEventListener']
  }

  // iOS before 14 has no scrollTo or scrollBy on elements
  if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = function (this: Element, a?: ScrollToOptions | number, b?: number) {
      if (typeof a === 'object') {
        if (a.left != null) this.scrollLeft = a.left
        if (a.top != null) this.scrollTop = a.top
      } else {
        this.scrollLeft = a ?? 0
        this.scrollTop = b ?? 0
      }
    } as Element['scrollTo']
    Element.prototype.scrollBy = function (this: Element, a?: ScrollToOptions | number, b?: number) {
      if (typeof a === 'object') {
        this.scrollLeft += a.left ?? 0
        this.scrollTop += a.top ?? 0
      } else {
        this.scrollLeft += a ?? 0
        this.scrollTop += b ?? 0
      }
    } as Element['scrollBy']
  }
}

export {}
