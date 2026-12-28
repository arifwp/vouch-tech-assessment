import type { HandoverRequest } from '#/lib/handover'

export class InvalidHandover extends Error {}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value)
}

function isOffset(value: string) {
  return /^[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)$/.test(value)
}

export function isTimestamp(value: string) {
  const parts =
    /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(
      value,
    )
  return Boolean(
    parts &&
    isCalendarDate(parts[1]) &&
    (parts[2] === 'Z' || isOffset(parts[2])) &&
    Number.isFinite(Date.parse(value)),
  )
}

function isOptionalText(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === 'string'
}

export function readInput(body: unknown): HandoverRequest {
  if (!isRecord(body)) throw new InvalidHandover('Expected a JSON object.')
  const { hotel, events, proseText, morningDate } = body

  if (
    !isRecord(hotel) ||
    typeof hotel.id !== 'string' ||
    !hotel.id.trim() ||
    typeof hotel.name !== 'string' ||
    !hotel.name.trim() ||
    typeof hotel.timezone !== 'string' ||
    !isOffset(hotel.timezone)
  ) {
    throw new InvalidHandover(
      'Provide a hotel ID, name and UTC offset such as +08:00.',
    )
  }

  if (typeof morningDate !== 'string' || !isCalendarDate(morningDate)) {
    throw new InvalidHandover(
      'Provide a valid morningDate in YYYY-MM-DD format.',
    )
  }

  if (!Array.isArray(events) || typeof proseText !== 'string') {
    throw new InvalidHandover('Provide an events array and a proseText string.')
  }

  const seen = new Set<string>()
  const validatedEvents = events.map((event: unknown, index) => {
    if (!isRecord(event))
      throw new InvalidHandover(`Invalid event at index ${index}.`)
    const { id, timestamp, type, description, status, room, guest } = event

    if (
      typeof id !== 'string' ||
      !id.trim() ||
      typeof timestamp !== 'string' ||
      !isTimestamp(timestamp) ||
      typeof type !== 'string' ||
      typeof description !== 'string' ||
      typeof status !== 'string' ||
      !isOptionalText(room) ||
      !isOptionalText(guest)
    ) {
      throw new InvalidHandover(
        `Invalid event fields or timestamp at index ${index}.`,
      )
    }

    if (seen.has(id))
      throw new InvalidHandover(`Duplicate event ID at index ${index}.`)
    seen.add(id)
    return { id, timestamp, type, description, status, room, guest }
  })

  return {
    hotel: { id: hotel.id, name: hotel.name, timezone: hotel.timezone },
    events: validatedEvents,
    proseText,
    morningDate,
  }
}

export function previousDate(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10)
}
