import CalendarConnectorsView from '@/components/connectors/CalendarConnectorsView'
import { CONNECTORS_PATH } from '@/lib/socialHost/hostConfig'

export default function ConnectorsPage() {
  return <CalendarConnectorsView integrationsPath={CONNECTORS_PATH} />
}
