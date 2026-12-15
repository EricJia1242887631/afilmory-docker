import { ScrollArea } from '@afilmory/ui'
import { Outlet } from 'react-router'

import { Header } from '~/components/common/Header'

Object.entries(import.meta.glob('./**/*.tsx', { eager: false })).forEach(([_, importer]) => {
  importer()
})
export function Component() {
  return (
    <div className="flex h-dvh flex-col">
      {/* Top Navigation */}
      <Header />

      {/* Main Content Area */}
      <main className="bg-background min-h-0 flex-1 overflow-hidden">
        <ScrollArea rootClassName="h-full min-h-0" viewportClassName="h-full">
          <div className="mx-auto max-w-7xl px-3 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <Outlet />
          </div>
        </ScrollArea>
      </main>
    </div>
  )
}
