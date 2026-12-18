import { useLayoutEffect, useState } from 'react'

/** A ref for an element and its laid-out height, kept current as what is inside it changes. The first
 *  height is read before paint, so a shape sized from it starts at the right size. */
export function useElementHeight(): [ref: (node: HTMLElement | null) => void, height: number] {
  const [node, setNode] = useState<HTMLElement | null>(null)
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    if (!node) {
      return
    }
    setHeight(node.getBoundingClientRect().height)
    const observer = new ResizeObserver(([entry]) => {
      setHeight(entry?.borderBoxSize[0]?.blockSize ?? node.getBoundingClientRect().height)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])

  return [setNode, height]
}
