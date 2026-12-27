import type { FirebaseServices } from '../../lib/firebase'
import { AiKeysCard } from './AiKeysCard'
import { ComposeTest } from './ComposeTest'
import { TtsBatchCard } from './TtsBatchCard'

export function SettingsPage({ services }: { services: FirebaseServices }) {
  return (
    <>
      <h1 className="text-2xl font-bold">Cài đặt</h1>
      <AiKeysCard services={services} />
      <ComposeTest services={services} />
      <TtsBatchCard services={services} />
    </>
  )
}
