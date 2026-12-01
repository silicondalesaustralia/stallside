import { requireOwner } from '@/lib/session'
import { resolveSelectedBusiness } from '@/lib/selected-business'
import { resolveStandTimezone } from '@/lib/stand-timezone'
import { loadCalendarEvents } from '@/lib/calendar/load'
import { dateKeyInTimeZone } from '@/lib/utils/australiaSydneyTime'
import { buildUnifiedItems } from './items'
import { loadSocialCalendarPosts } from './loadSocialCalendarPosts'
import { isDateKey, visibleRange } from './range'
import type { UnifiedItem, UnifiedView } from './types'

export type UnifiedCalendarSearchParams = Record<string, string | string[] | undefined>

export type UnifiedCalendarData = {
  items: UnifiedItem[]
  view: UnifiedView
  dateKey: string
  timeZone: string
  standId: string | null
  businessName: string | null
  initialSelectedId: string | null
}

function param(sp: UnifiedCalendarSearchParams, key: string): string | undefined {
  const value = sp[key]
  return typeof value === 'string' ? value : undefined
}

/** Deep links: `calendarPostId` (social), `calendarEventId` (batch/note chips). */
export async function loadUnifiedCalendar(
  sp: UnifiedCalendarSearchParams,
): Promise<UnifiedCalendarData> {
  const { owner } = await requireOwner()
  const { selected } = await resolveSelectedBusiness(owner.id)
  const timeZone = resolveStandTimezone(selected?.timezone ?? owner.defaultTimezone)
  const rawView = param(sp, 'view')
  const weekStart = param(sp, 'calendarWeekStart')
  const date = param(sp, 'date')
  const postId = param(sp, 'calendarPostId')
  const eventId = param(sp, 'calendarEventId')

  const view: UnifiedView =
    rawView === 'month' ? 'month' : rawView || isDateKey(weekStart) ? 'week' : 'month'
  const dateKey = isDateKey(date)
    ? date
    : isDateKey(weekStart)
      ? weekStart
      : dateKeyInTimeZone(new Date(), timeZone)

  const { start, end } = visibleRange(view, dateKey, timeZone)
  const [events, posts] = await Promise.all([
    loadCalendarEvents({
      ownerId: owner.id,
      start,
      end,
      timeZone,
      standId: selected?.id ?? null,
      includeExternal: true,
    }),
    loadSocialCalendarPosts(start, end),
  ])

  return {
    items: buildUnifiedItems(events, posts),
    view,
    dateKey,
    timeZone,
    standId: selected?.id ?? null,
    businessName: selected?.name ?? null,
    initialSelectedId: eventId
      ? eventId
      : postId
        ? `post:${postId}`
        : null,
  }
}
