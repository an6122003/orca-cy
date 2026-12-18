// Motion the panel starts on an event rather than a render: the page it leaves slides away as a copy
// while the next one slides in, and a refused answer shakes.
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'

export type PageDirection = 'forward' | 'back'

const PAGE_IN = ['orca-action-pill-page-in-forward', 'orca-action-pill-page-in-back']

/** Slides a still copy of `page` out of `layer`; the live page is about to be replaced. */
export function slidePageOut(
  page: HTMLElement | null,
  layer: HTMLElement | null,
  direction: PageDirection
): void {
  const ghost = page?.cloneNode(true)
  if (!page || !layer || !(ghost instanceof HTMLElement)) {
    return
  }
  for (const node of ghost.querySelectorAll('[id]')) {
    node.removeAttribute('id')
  }
  ghost.classList.remove(...PAGE_IN)
  ghost.classList.add(
    'orca-action-pill-ghost',
    direction === 'forward' ? 'orca-action-pill-page-out-forward' : 'orca-action-pill-page-out-back'
  )
  // The copy does not keep the scroll position, so it is drawn where the page was scrolled to.
  ghost.style.top = `${-page.scrollTop}px`
  ghost.inert = true
  ghost.addEventListener('animationend', (event) => {
    if (event.target === ghost) {
      ghost.remove()
    }
  })
  layer.replaceChildren(ghost)
}

const SHAKE: Keyframe[] = [
  { transform: 'translateX(0)' },
  { transform: 'translateX(-5px)' },
  { transform: 'translateX(4px)' },
  { transform: 'translateX(-3px)' },
  { transform: 'translateX(2px)' },
  { transform: 'translateX(0)' }
]

/** A short shake that says the answer did not go; still under reduced motion. */
export function shake(element: HTMLElement | null): void {
  if (element && !readPrefersReducedMotion()) {
    element.animate(SHAKE, { duration: 320, easing: 'ease-in-out' })
  }
}
