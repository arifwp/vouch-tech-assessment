export interface HandoverRequest {
  hotel: { id: string; name: string; timezone: string }
  events: FrontDeskEvent[]
  proseText: string
  morningDate: string
}

export interface FrontDeskEvent {
  id: string
  timestamp: string
  type: string
  room?: string | null
  guest?: string | null
  description: string
  status: string
}

export type Priority = 'act' | 'pending' | 'fyi'
export type HandoverState =
  'still_open' | 'newly_resolved' | 'new_tonight' | 'resolved_earlier'

export interface HandoverItem {
  text: string
  priority: Priority
  state: HandoverState
  refs: string[]
}

export interface HandoverResult {
  morningDate: string
  items: HandoverItem[]
  sources: Partial<Record<string, { text: string }>>
  warnings: string[]
}
