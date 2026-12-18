import '@/styles/tradiespost.css'
import { ToastProvider } from '@/components/ui/Toast'
import ProFeatureGate from '@/components/dashboard/ProFeatureGate'

export const dynamic = 'force-dynamic'

export default function ConnectorsLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProFeatureGate feature="calendar">
      <ToastProvider>
        <div data-tp-theme className="min-h-full text-tradiespost-text">
          {children}
        </div>
      </ToastProvider>
    </ProFeatureGate>
  )
}
