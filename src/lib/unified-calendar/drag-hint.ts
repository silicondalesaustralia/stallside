import type { UnifiedItem } from './types'

/** Native tooltip when a chip cannot be dragged. */
export function calendarDragHint(item: UnifiedItem): string | undefined {
  if (item.draggable) return undefined
  if (item.kind === 'post') {
    return 'Not draggable — only scheduled posts can be moved on the calendar.'
  }
  if (item.event.type === 'batch') {
    return 'Not draggable — this batch follows order pickup and delivery times. Open it for notes, or change dates in Pick Ups & Delivery.'
  }
  if (item.event.type === 'external') {
    return 'Not draggable — this comes from your connected calendar.'
  }
  return 'Not draggable — change this from its source page.'
}
