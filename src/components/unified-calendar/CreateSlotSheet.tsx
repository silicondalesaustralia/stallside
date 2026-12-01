'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createCalendarNoteAction } from '@/app/dashboard/(gated)/calendar/actions'
import { useToast } from '@/components/ui/Toast'
import { formatCompactDayHeader, formatHourLabel } from '@/lib/social/socialCalendarGrid'
import type { UnifiedSlot } from '@/lib/unified-calendar/types'

type Props = {
  slot: UnifiedSlot
  timeZone: string
  standId: string | null
  onClose: () => void
}

export default function CreateSlotSheet({ slot, timeZone, standId, onClose }: Props) {
  const router = useRouter()
  const { toast } = useToast()
  const [pending, startTransition] = useTransition()
  const [title, setTitle] = useState('')
  const [comment, setComment] = useState('')
  const [notes, setNotes] = useState('')
  const header = formatCompactDayHeader(slot.dayKey, timeZone, false)

  function saveNote() {
    startTransition(async () => {
      const result = await createCalendarNoteAction({
        dayKey: slot.dayKey,
        title,
        comment,
        notes,
        standId,
      })
      if (!result.ok) {
        toast(result.error, 'error')
        return
      }
      toast('Note added', 'success')
      onClose()
      router.refresh()
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-labelledby="cal-create-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id="cal-create-title" className="text-lg font-black text-[#18181B]">Add to calendar</h2>
        <p className="mt-1 text-sm text-zinc-500">
          {header.weekday} {header.date}
          {slot.hour !== null ? ` · ${formatHourLabel(slot.hour)}` : ''}
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-zinc-200 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">Custom note</p>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-sm"
          />
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Comment tag (like a sheet cell)"
            className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-sm"
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes"
            rows={3}
            className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-sm"
          />
          <button
            type="button"
            disabled={pending || !title.trim()}
            onClick={saveNote}
            className="w-full rounded-lg bg-[#18181B] py-2 text-xs font-black text-white disabled:opacity-40"
          >
            {pending ? 'Saving…' : 'Add note'}
          </button>
        </div>

        <ul className="mt-4 flex flex-col gap-2">
          <li>
            <Link
              href="/dashboard/social/create"
              onClick={onClose}
              className="block rounded-xl border border-zinc-200 px-4 py-3 hover:border-[#F5C518] hover:bg-[#FFFBEB]"
            >
              <span className="text-sm font-semibold text-[#18181B]">Social post</span>
              <span className="mt-0.5 block text-xs text-zinc-500">Schedule a post for this day</span>
            </Link>
          </li>
          <li>
            <Link
              href="/dashboard/pre-order-pages/new"
              onClick={onClose}
              className="block rounded-xl border border-zinc-200 px-4 py-3 hover:border-[#F5C518] hover:bg-[#FFFBEB]"
            >
              <span className="text-sm font-semibold text-[#18181B]">Pre-order page</span>
              <span className="mt-0.5 block text-xs text-zinc-500">
                Batches appear here once they have paid orders
              </span>
            </Link>
          </li>
        </ul>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-lg py-2 text-sm font-semibold text-zinc-500 hover:bg-zinc-50"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
