import type { RailState } from '../core/optics.js'
export interface Thumb extends RailState {
  element: HTMLElement
  /** Only a new interaction may take the shared canvas from another control. */
  claim: boolean
}
export const lensEvent = 'vq-lens'

/** Resolve the local CSS rail, including aliases, named colors and HSL.
 * Non-opaque colors stay on the CSS path with their original blending. */
export function readRail(bend: Element) {
  const read = (pseudo?: string) => {
    const value = getComputedStyle(bend, pseudo).backgroundColor;
    return value.startsWith('rgb(') ? value.match(/\d+/g)?.map(Number) : undefined;
  };
  const on = read('::after'), off = read('::before'), paper = read();
  return on && off && paper && { on, off, paper, dark: paper[0]! < 128 };
}

