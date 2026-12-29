import type { RailState } from '../core/optics.js'
export interface Thumb extends RailState {
  element: HTMLElement
  /** Only a new interaction may take the shared canvas from another control. */
  claim: boolean
}
export const lensEvent = 'vq-lens'

/** Resolve the local CSS rail, including aliases, named colors and HSL.
 * A fully clear slider over an approved texture has no paper pigment.
 * Its placeholder uniform is unused by substrate(). Other translucent
 * colours must stay on the CSS path with their original blending. */
export function readRail(bend: Element, backedSlider = false) {
  let key = '';
  const read = (pseudo?: string) => {
    const value = getComputedStyle(bend, pseudo).backgroundColor;
    key += value;
    if (!pseudo && backedSlider && value === 'rgba(0, 0, 0, 0)') return [0,0,0];
    const channels = value.startsWith('rgb(') && value.match(/\d+/g);
    return channels ? channels.map(Number) : undefined;
  };
  const on = read('::after'), off = read('::before'), paper = read();
  return on && off && paper && { key, on, off, paper, dark: paper[0]! < 128 };
}

