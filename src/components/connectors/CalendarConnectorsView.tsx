'use client'

import { useEffect, useState } from 'react'
import { TradiesPostCalendarConnectionsSection } from '@/components/tradiespost/connections/TradiesPostCalendarConnectionsSection'
import { TradiesPostAppPage, TradiesPostLoading } from '@/components/tradiespost/TradiesPostAppPage'
import { TradiesPostPageHeader } from '@/components/tradiespost/ui'
import { canManageTradiesPostConnections } from '@/lib/products/tradiesPostTeam'
import { CONNECTORS_PATH } from '@/lib/socialHost/hostConfig'

/** Google Calendar (and later Outlook) only — social accounts ship via a separate partner setup. */
export default function CalendarConnectorsView({
  integrationsPath = CONNECTORS_PATH,
  embedded = false,
}: {
  integrationsPath?: string
  /** Sync cards only — no page chrome (e.g. under the Calendar grid). */
  embedded?: boolean
}) {
  const [loading, setLoading] = useState(true)
  const [canManage, setCanManage] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/me/context')
        if (!res.ok) return
        const ctx = await res.json()
        setCanManage(
          Boolean(ctx.isImpersonating) ||
            canManageTradiesPostConnections(ctx.user?.role, ctx.user?.permissions),
        )
      } catch (err) {
        console.error('[Calendar connectors]', err)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (loading) {
    return embedded ? (
      <div className="h-24 animate-pulse rounded-xl bg-[var(--wash)]" aria-hidden />
    ) : (
      <TradiesPostLoading />
    )
  }

  const section = (
    <>
      {!canManage ? (
        <p className="mt-2 text-sm text-zinc-600">
          Only the owner or an admin can connect or disconnect calendars.
        </p>
      ) : null}
      <TradiesPostCalendarConnectionsSection
        canManageConnections={canManage}
        integrationsPath={integrationsPath}
      />
    </>
  )

  if (embedded) {
    return <div data-tp-theme>{section}</div>
  }

  return (
    <TradiesPostAppPage maxWidth="connections">
      <TradiesPostPageHeader
        title="Connectors"
        subtitle="Link Google Calendar so pick-ups and markets stay in step with your phone."
      />
      {section}
    </TradiesPostAppPage>
  )
}
