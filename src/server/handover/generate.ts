import type {
  HandoverItem,
  HandoverRequest,
  HandoverResult,
  Priority,
} from '#/lib/handover'
import { previousDate } from './input.ts'
import { fromEvent, fromProse } from './observations.ts'
import type { Observation } from './observations'

interface Thread {
  guest?: string
  entries: Observation[]
}

const PRIORITY_ORDER: Record<Priority, number> = { act: 0, pending: 1, fyi: 2 }
const SHIFT_LENGTH = 8 * 60 * 60 * 1000

function getThreads(entries: Observation[]) {
  const threads = new Map<string, Thread[]>()

  for (const entry of entries) {
    const threadKey =
      entry.key === entry.ref ? `source:${entry.ref}` : `issue:${entry.key}`
    const candidates = threads.get(threadKey) ?? []
    const guest = entry.guest?.toLowerCase().trim()
    const named = guest && candidates.find((thread) => thread.guest === guest)
    const onlyCandidate = candidates.length === 1 ? candidates[0] : undefined
    const match =
      named ||
      (onlyCandidate && (!guest || !onlyCandidate.guest)
        ? onlyCandidate
        : undefined)
    if (match) {
      match.entries.push(entry)
      match.guest ??= guest
      continue
    }

    candidates.push({ guest, entries: [entry] })
    threads.set(threadKey, candidates)
  }

  return [...threads.values()].flat().map((thread) => thread.entries)
}

function hasUnclearOrder(earlier: Observation, latest: Observation) {
  const clashes =
    (earlier.status === 'closed' && latest.status === 'open') ||
    (earlier.status === 'open' && latest.status === 'closed')
  if (!clashes) return false
  if (earlier.at === latest.at) return true
  return !latest.hasExactTime && latest.at - earlier.at < SHIFT_LENGTH
}

function getReport(
  entries: Observation[],
  shiftStart: number,
  priorShiftStart: number,
) {
  const latest = entries[entries.length - 1]
  const beforeShift = entries.filter((entry) => entry.at < shiftStart).at(-1)
  const orderedConflict = entries
    .slice(0, -1)
    .some((entry) => hasUnclearOrder(entry, latest))
  const closed = latest.status === 'closed' && !orderedConflict
  const isCurrent = latest.at >= shiftStart
  const previouslyOpen = entries
    .slice(0, -1)
    .some((entry) => entry.status !== 'closed')

  if (!isCurrent && closed && (!previouslyOpen || latest.at < priorShiftStart))
    return

  let state: HandoverItem['state'] = 'new_tonight'
  if (closed && !isCurrent) state = 'resolved_earlier'
  else if (closed && previouslyOpen && entries.at(-2)?.status !== 'closed')
    state = 'newly_resolved'
  else if (
    !closed &&
    (!isCurrent || (beforeShift && beforeShift.status !== 'closed'))
  )
    state = 'still_open'

  const priorCharge =
    latest.topic === 'no_show' &&
    !closed &&
    entries.some(
      (entry) =>
        entry !== latest &&
        entry.status === 'closed' &&
        entry.headline.startsWith('One-night no-show fee recorded'),
    )
  const warning = orderedConflict
    ? 'Two updates disagree without a reliable order. Verify the current status.'
    : latest.warning
  const headline = orderedConflict
    ? 'Verify the conflicting updates.'
    : latest.headline
  const timeNote = latest.warning?.startsWith('Verify the exact departure date')
    ? latest.warning
    : undefined
  const text = [
    headline,
    priorCharge ? 'The earlier night log records a one-night fee.' : undefined,
    latest.details,
    timeNote,
  ]
    .filter(Boolean)
    .join(' ')

  return {
    latest,
    warning,
    item: {
      text,
      state,
      priority: (closed
        ? 'fyi'
        : orderedConflict
          ? 'pending'
          : latest.priority) satisfies Priority,
      refs: [...new Set(entries.map((entry) => entry.ref))],
    },
  }
}

export function generateHandover(input: HandoverRequest): HandoverResult {
  const { events, hotel, morningDate, proseText } = input
  const cutoff = Date.parse(`${morningDate}T07:00:00${hotel.timezone}`)
  const shiftStart = Date.parse(
    `${previousDate(morningDate)}T23:00:00${hotel.timezone}`,
  )
  const priorShiftStart = Date.parse(
    `${previousDate(previousDate(morningDate))}T23:00:00${hotel.timezone}`,
  )
  const lastDatedEvent = events.reduce<(typeof events)[number] | undefined>(
    (latest, event) =>
      !latest || Date.parse(event.timestamp) > Date.parse(latest.timestamp)
        ? event
        : latest,
    undefined,
  )
  const parsed = fromProse(
    proseText,
    lastDatedEvent?.timestamp.slice(0, 10) ?? morningDate,
    hotel.timezone,
    new Set(events.map((event) => event.id)),
  )
  const entries = [...events.flatMap(fromEvent), ...parsed.entries]
    .filter((entry) => entry.at <= cutoff)
    .sort((a, b) => a.at - b.at || a.ref.localeCompare(b.ref))

  const warnings = new Set<string>()
  if (!events.length && !proseText.trim())
    warnings.add('No input received. Verify the feed.')
  else if (!entries.length)
    warnings.add(
      'No dated entries were available at this morning’s cutoff. Verify the feed.',
    )
  if (parsed.undatedCount)
    warnings.add(
      `${parsed.undatedCount} night-log excerpt(s) lacked a usable date and were excluded. Verify the log dates.`,
    )

  const reports = new Map<string, { item: HandoverItem; at: number }>()
  for (const thread of getThreads(entries)) {
    const report = getReport(thread, shiftStart, priorShiftStart)
    if (!report) continue
    const { item, latest, warning } = report
    if (warning) warnings.add(warning)

    // A single compliance entry can update several separately tracked rooms.
    const key = JSON.stringify([latest.ref, item.state, item.text])
    const previous = reports.get(key)
    if (previous) {
      previous.item.refs = [...new Set([...previous.item.refs, ...item.refs])]
    } else {
      reports.set(key, { item, at: latest.at })
    }
  }

  const items = [...reports.values()]
    .sort(
      (a, b) =>
        PRIORITY_ORDER[a.item.priority] - PRIORITY_ORDER[b.item.priority] ||
        b.at - a.at,
    )
    .map(({ item }) => item)
  const refs = new Set(items.flatMap((item) => item.refs))
  const sources = Object.fromEntries(
    entries
      .filter((entry) => refs.has(entry.ref))
      .map(({ ref, source }) => [ref, { text: source }]),
  )

  return { morningDate, items, sources, warnings: [...warnings] }
}
