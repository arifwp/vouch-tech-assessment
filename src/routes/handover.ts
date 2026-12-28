import { createFileRoute } from '@tanstack/react-router'
import { handleHandover } from '#/server/handover/http.server'

export const Route = createFileRoute('/handover')({
  server: {
    handlers: {
      POST: ({ request }) => handleHandover(request),
    },
  },
})
