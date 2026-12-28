import { useQuery } from '@tanstack/react-query'
import demo from '../../data/events.json'
import proseText from '../../data/night-logs.md?raw'
import type { HandoverResult } from './handover'

export const demoHotel = demo.hotel

export function useHandover(morningDate: string) {
  return useQuery({
    queryKey: ['handover', demoHotel.id, morningDate],
    queryFn: async ({ signal }): Promise<HandoverResult> => {
      const response = await fetch('/handover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hotel: demoHotel,
          events: demo.events,
          proseText,
          morningDate,
        }),
        signal,
      })

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null)
        const message =
          payload && typeof payload === 'object' && 'error' in payload
            ? payload.error
            : undefined
        throw new Error(
          typeof message === 'string'
            ? message
            : 'Could not load the handover.',
        )
      }

      return response.json()
    },
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
