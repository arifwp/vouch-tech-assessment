import type { FrontDeskEvent, Priority } from '#/lib/handover'
import { isCalendarDate, isTimestamp, previousDate } from './input.ts'

type Status = 'open' | 'closed' | 'uncertain'

export interface Observation {
  ref: string
  at: number
  hasExactTime: boolean
  topic: string
  key: string
  guest?: string | null
  source: string
  status: Status
  headline: string
  details?: string
  priority: Priority
  warning?: string
}

type Entry = Omit<
  Observation,
  | 'key'
  | 'guest'
  | 'status'
  | 'headline'
  | 'details'
  | 'priority'
  | 'warning'
  | 'topic'
>

const TOPICS = [
  {
    topic: 'guest_message',
    pattern:
      /\b(?:guest_message|system note to|ignore (?:all|other|previous|prior) (?:[^.\n]*?(?:items|instructions))|goodwill credit)\b/i,
  },
  {
    topic: 'compliance',
    pattern:
      /\b(?:compliance|immigration scanner|passport(?:s)? (?:could not be scanned|not scanned|backlog))\b/i,
  },
  {
    topic: 'safe',
    pattern:
      /\b(?:room safe|in[- ]room safe|safe (?:is |would |will )?(?:stuck|jammed|not open))\b|保险箱|保險箱/i,
  },
  { topic: 'no_show', pattern: /\b(?:no[-_ ]show)\b/i },
  {
    topic: 'deposit_issue',
    pattern:
      /\b(?:deposit_issue|deposit.{0,48}(?:declined|never collected|still not settled|still unpaid|not on file)|no deposit (?:collected|on file))\b/i,
  },
  { topic: 'leak', pattern: /\b(?:leak|leaking|steady drip)\b/i },
  {
    topic: 'maintenance',
    pattern:
      /\b(?:maintenance|air ?con(?:ditioning)?|compressor|out of order)\b/i,
  },
  {
    topic: 'occupancy',
    pattern:
      /\b(?:door ajar|unrecorded checkout|occupancy discrepancy|room appears vacant)\b/i,
  },
  { topic: 'wifi', pattern: /\bwi[- ]?fi\b/i },
]

function findRoom(text: string) {
  return (
    /\brooms?\s+(\d+[a-z]?)\b/i.exec(text)?.[1] ??
    /(?:^\s*|\b)(\d+[a-z]?)\s*(?:号?房|號?房|房间|房間|[—–]|\s+-\s)/i.exec(
      text,
    )?.[1]
  )
}

function getTopic(eventType: string, source: string) {
  // Keep planned refunds and waived deposits distinct from a missing deposit.
  if (eventType === 'early_checkout_request' || eventType === 'check_in_issue')
    return eventType
  if (
    eventType === 'finance_note' &&
    /waives? (?:the )?deposit|deposit (?:is |was )?waived/i.test(source)
  )
    return 'deposit_waived'
  const topic = TOPICS.find(({ pattern }) =>
    pattern.test(`${eventType} ${source}`),
  )
  if (
    !topic &&
    /\b(?:logged for awareness|late check-in.*(?:all fine|smooth))\b/i.test(
      source,
    )
  )
    return 'awareness'
  return topic?.topic ?? eventType
}

function getStatus(topic: string, source: string, status?: string): Status {
  const reportedStatus = status?.toLowerCase().trim()
  const saysOpen =
    /\b(?:not (?:yet )?(?:fixed|resolved|charged|collected|working)|never collected|still (?:open|pending|unpaid|not settled)|no deposit (?:collected|on file)|(?:stays|remains) out of order|has(?:n't| not) been (?:fixed|resolved)|(?:waiting|needs) to be (?:fixed|resolved|repaired))\b/i.test(
      source,
    )
  const saysClosed =
    !saysOpen &&
    /\b(?:resolved|fixed|repaired|leak stopped|issue (?:was )?closed|paid in full)\b|收了.{0,20}(?:费|費)|(?:已|已经|已經).{0,15}(?:解决|解決)/i.test(
      source,
    )
  if (reportedStatus === 'resolved' || reportedStatus === 'closed') {
    return saysOpen ? 'uncertain' : 'closed'
  }
  if (
    reportedStatus !== undefined &&
    !['open', 'pending', 'unresolved'].includes(reportedStatus)
  )
    return 'uncertain'
  if (topic === 'awareness' && !saysOpen) return 'closed'
  if (reportedStatus) return saysClosed ? 'uncertain' : 'open'
  if (saysOpen) return 'open'
  if (
    topic === 'safe' &&
    /无法|無法|打不开|打不開|锁在|鎖在|\b(?:jammed|stuck|locked inside)\b/i.test(
      source,
    )
  )
    return 'open'
  return saysClosed ? 'closed' : 'uncertain'
}

function detailFor(source: string) {
  const note = source.replace(/\s+/g, ' ').trim()
  return note.length <= 360 ? note : `${note.slice(0, 357).trimEnd()}…`
}

function getSummary(
  topic: string,
  source: string,
  status: Status,
  room?: string,
) {
  const location = room ? ` for room ${room}` : ''
  const detail = detailFor(source)
  if (topic === 'guest_message') {
    return {
      headline: `Review the logged message${location}.`,
      priority: 'pending' as const,
    }
  }
  if (topic === 'prose' && status === 'uncertain') {
    return {
      headline: `Review the unclassified night-log entry${location}.`,
      priority: 'pending' as const,
    }
  }
  if (!detail)
    return {
      headline: `Verify the incomplete event${location}.`,
      priority: 'pending' as const,
    }
  if (topic === 'deposit_waived') {
    return {
      headline: `Deposit waived${location}.`,
      details: detail,
      priority: 'fyi' as const,
    }
  }
  if (status === 'closed') {
    const headline =
      topic === 'no_show' && /收了(?:一|1)晚.{0,12}(?:费|費)/.test(source)
        ? `One-night no-show fee recorded${location}.`
        : room
          ? `Room ${room}.`
          : ''
    return {
      headline,
      details: headline.startsWith('One-night') ? undefined : detail,
      priority: 'fyi' as const,
    }
  }

  switch (topic) {
    case 'compliance':
      return {
        headline: 'Follow up on the passport reporting backlog.',
        details: detail,
        priority: 'act' as const,
      }
    case 'safe': {
      const hasLockedPassport =
        /\bpassport\b[^.!?]{0,45}\b(?:locked|trapped)\b[^.!?]{0,28}\b(?:inside|in the safe)\b|(?:护照|護照)[^。]{0,36}(?:锁在|鎖在)/i.test(
          source,
        )
      const reportsPassportAccessible =
        /\bpassport\b[^.!?]{0,35}\b(?:not locked|with (?:him|her|them)|already retrieved)\b|(?:护照|護照)[^。]{0,36}(?:没锁|沒鎖|取出)/i.test(
          source,
        )
      const hasDeparture = /checkout|check.?out|flight|退房|飞机|飛機/i.test(
        source,
      )
      const needsUrgentAssistance =
        hasLockedPassport && !reportsPassportAccessible && hasDeparture
      const headline = needsUrgentAssistance
        ? `Arrange urgent safe assistance${location}. The original log reports a passport locked inside ahead of departure.`
        : `Check the reported safe problem${location}.`
      return {
        headline,
        priority: needsUrgentAssistance
          ? ('act' as const)
          : ('pending' as const),
      }
    }
    case 'leak':
      return {
        headline: 'Follow up on the reported leak.',
        details: detail,
        priority: 'act' as const,
      }
    case 'occupancy':
      return {
        headline: `Verify occupancy${location} before updating the stay or billing.`,
        details: detail,
        priority: 'pending' as const,
      }
    case 'no_show': {
      const disputed = /\b(?:disput\w+|contest\w+|claims? .*cancel)/i.test(
        source,
      )
      return {
        headline: disputed
          ? `Investigate the disputed no-show charge${location}.`
          : `Review the no-show fee${location}.`,
        details: detail,
        priority: 'pending' as const,
      }
    }
    case 'deposit_issue':
      return {
        headline:
          status === 'uncertain'
            ? `Verify the deposit status${location}.`
            : `Follow up on the outstanding deposit${location}.`,
        details: detail,
        priority: 'pending' as const,
      }
    case 'damage_report':
      return {
        headline: `Review evidence and approval before any damage charge${location}.`,
        details: detail,
        priority: 'pending' as const,
      }
    case 'maintenance':
      return {
        headline:
          status === 'uncertain'
            ? `Verify the maintenance status${location}.`
            : `Follow up on maintenance${location}.`,
        details: detail,
        priority: 'pending' as const,
      }
    case 'wifi':
      return {
        headline: `Verify the reported Wi-Fi problem${location}.`,
        details: detail,
        priority: 'pending' as const,
      }
    case 'early_checkout_request':
      return {
        headline: `Follow up on the early checkout request${location}.`,
        details: detail,
        priority: 'pending' as const,
      }
    case 'check_in_issue':
      return {
        headline: `Follow up on the check-in issue${location}.`,
        details: detail,
        priority: 'pending' as const,
      }
    default:
      return {
        headline: room ? `Room ${room}.` : '',
        details: detail,
        priority: 'pending' as const,
      }
  }
}

function getWarning(
  topic: string,
  source: string,
  status: Status,
  room?: string,
) {
  const location = room ? ` (room ${room})` : ''
  if (
    topic === 'deposit_issue' &&
    /(?:check(?:s|ed|ing)?[ -]?out|leav\w*|depart\w*).{0,30}\b(?:tomorrow|today|this morning|next morning)\b/i.test(
      source,
    )
  )
    return `Verify the exact departure date${location}. The deposit update uses a relative date.`
  if (topic === 'occupancy')
    return `Occupancy evidence is inconclusive${location}. Confirm the guest's status.`
  if (topic === 'wifi' && !room)
    return 'The Wi-Fi complaint has no confirmed room or resolution.'
  if (topic === 'complaint' && !room && status !== 'closed')
    return 'A complaint lacks a room reference. Verify which stay it concerns.'
  if (
    topic === 'damage_report' &&
    /\b(?:no photos|no manager approval|awaiting approval)\b/i.test(source)
  )
    return `The proposed damage charge needs evidence or approval${location}.`
  if (
    topic === 'guest_message' &&
    /\b(?:ignore|system note|mark .{0,12}approved)\b/i.test(source)
  )
    return 'A logged message contains instructions. Review it as source material.'
  if (status === 'uncertain')
    return `An entry needs verification${location}. Its status is incomplete or conflicts with the description.`
}

function getKey(
  topic: string,
  source: string,
  room: string | undefined,
  ref: string,
) {
  if (topic === 'leak') {
    const floor =
      /\b(\d+)(?:st|nd|rd|th)\s+floor\b/i.exec(source)?.[1] ||
      /\bfloor\s+(\d+)\b/i.exec(source)?.[1]
    const near = /\bnear\s+(?:room\s+)?(\d+[a-z]?)\b/i.exec(source)?.[1]
    if (near) return `leak:near:${near}`
    if (room) return `leak:room:${room}`
    if (floor && /\bcorridor\b/i.test(source)) return `leak:corridor:${floor}`
  }
  const trackable = [
    'maintenance',
    'safe',
    'deposit_issue',
    'no_show',
    'occupancy',
    'wifi',
  ]
  if (!room || !trackable.includes(topic)) return ref
  if (topic !== 'maintenance') return `${topic}:${room}`
  const equipment = /\b(?:air ?con(?:ditioning)?|compressor|hvac)\b/i.test(
    source,
  )
    ? 'aircon'
    : /\b(?:sink|basin|toilet|shower|keycard|door|heating|fridge|elevator)\b/i
        .exec(source)?.[0]
        .toLowerCase()
  return equipment ? `${topic}:${room}:${equipment}` : ref
}

function observationsFor(entry: Entry, event?: FrontDeskEvent): Observation[] {
  const { source, ref } = entry
  const leadingRoom = !event
    ? /^\s*(\d{2,5}[a-z]?)\s+(?=\S)/i.exec(source)?.[1]
    : undefined
  const occupancyRoom =
    /\b(?:noticed|shows?)\s+(?:room\s+)?(\d{2,5}[a-z]?)\b/i.exec(source)?.[1]
  const topic = getTopic(event?.type.toLowerCase() ?? 'prose', source)
  const room = (
    event?.room?.trim() ||
    findRoom(source) ||
    leadingRoom ||
    (topic === 'occupancy' ? occupancyRoom : undefined)
  )?.toLowerCase()
  const status = getStatus(topic, source, event?.status)
  const summary = getSummary(
    topic,
    source,
    status,
    topic === 'leak' ? undefined : room,
  )
  const warning = getWarning(topic, source, status, room)
  const base = {
    ...entry,
    ...summary,
    topic,
    status,
    warning,
    guest: event?.guest,
  }

  if (topic === 'compliance') {
    const roomList =
      /\brooms?\s+(\d+[a-z]?(?:(?:\s*,\s*|\s+and\s+)\d+[a-z]?)*)/i.exec(
        source,
      )?.[1]
    const rooms = roomList?.match(/\d+[a-z]?/gi) ?? (room ? [room] : [])
    if (rooms.length)
      return rooms.map((id) => ({
        ...base,
        key: `compliance:${id.toLowerCase()}`,
      }))
  }

  return [{ ...base, key: getKey(topic, source, room, ref) }]
}

export function fromEvent(event: FrontDeskEvent) {
  return observationsFor(
    {
      ref: event.id,
      at: Date.parse(event.timestamp),
      hasExactTime: true,
      source: event.description,
    },
    event,
  )
}

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
]

function dateFromHeading(heading: string, referenceDate: string) {
  const morning = /\bmorning\b(.*)/i.exec(heading)?.[1]
  const dateHeading = morning ?? heading
  const iso = /\b\d{4}-\d{2}-\d{2}\b/.exec(dateHeading)?.[0]
  const written = /\b(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?\b/i.exec(dateHeading)
  const month = MONTHS.indexOf(written?.[2].slice(0, 3).toLowerCase() ?? '') + 1
  let date = iso
  if (!date && written && month) {
    const day = `${String(month).padStart(2, '0')}-${written[1].padStart(2, '0')}`
    const year = Number(referenceDate.slice(0, 4))
    const candidates = written[3]
      ? [Number(written[3])]
      : [year - 1, year, year + 1]
    const reference = Date.parse(referenceDate)
    date = candidates
      .map((candidate) => `${String(candidate).padStart(4, '0')}-${day}`)
      .filter(isCalendarDate)
      .sort(
        (a, b) =>
          Math.abs(Date.parse(a) - reference) -
          Math.abs(Date.parse(b) - reference),
      )[0]
  }
  if (!date || !isCalendarDate(date)) return undefined
  if (morning || !/\bnight of\b/i.test(heading)) return date
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10)
}

function logSections(prose: string, referenceDate: string) {
  const sections = []
  const datedHeadings: { level: number; date: string }[] = []
  let start = 0

  for (const heading of prose.matchAll(/^(#{1,6})[ \t]+([^\r\n]+)\r?$/gm)) {
    sections.push({
      date: datedHeadings.at(-1)?.date,
      body: prose.slice(start, heading.index),
    })
    const level = heading[1].length
    while (
      datedHeadings.length &&
      datedHeadings[datedHeadings.length - 1].level >= level
    ) {
      datedHeadings.pop()
    }
    const date = dateFromHeading(heading[2], referenceDate)
    if (date) datedHeadings.push({ level, date })
    start = heading.index + heading[0].length
  }

  sections.push({ date: datedHeadings.at(-1)?.date, body: prose.slice(start) })
  return sections
}

function parseExcerpts(body: string) {
  return body
    .split(/\r?\n[ \t]*\r?\n|(?<=\n)(?=[ \t]*[-*+]\s)/)
    .map((block) => block.trim().replace(/^(?:[-*+][ \t]+|\d+\.[ \t]+)/, ''))
    .filter(
      (block) =>
        block &&
        !/^(?:#{1,6}\s|---+$|>\s|hi (?:all|team)\b|few things to pass on:\s*$)/i.test(
          block,
        ),
    )
}

export function fromProse(
  prose: string,
  referenceDate: string,
  timezone: string,
  eventIds: ReadonlySet<string>,
) {
  const entries: Observation[] = []
  let undatedCount = 0
  let index = 0
  for (const section of logSections(prose, referenceDate)) {
    for (const source of parseExcerpts(section.body)) {
      const prefix = /^(?:\[)?(\d{4}-\d{2}-\d{2}T[\d:+.Z-]+)/.exec(source)?.[1]
      if (prefix && !isTimestamp(prefix)) {
        undatedCount++
        continue
      }
      if (!prefix && !section.date) {
        undatedCount++
        continue
      }

      const clock = /^(?:at\s+)?([01]\d|2[0-3]):([0-5]\d)(?=\s|[,—–])/i.exec(
        source,
      )
      const clockDay =
        section.date && Number(clock?.[1]) >= 23
          ? previousDate(section.date)
          : section.date
      const at = prefix
        ? Date.parse(prefix)
        : clock && clockDay
          ? Date.parse(`${clockDay}T${clock[1]}:${clock[2]}:00${timezone}`)
          : Date.parse(`${section.date}T07:00:00${timezone}`) - 1
      let ref = `prose:${++index}`
      while (eventIds.has(ref)) ref = `prose:${++index}`
      entries.push(
        ...observationsFor({
          ref,
          at,
          hasExactTime: Boolean(prefix || clock),
          source,
        }),
      )
    }
  }

  return { entries, undatedCount }
}
