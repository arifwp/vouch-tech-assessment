import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { generateHandover } from '../src/server/handover/generate.ts'
import { handleHandover } from '../src/server/handover/http.server.ts'

const { hotel, events } = JSON.parse(
  readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'),
)
const proseText = readFileSync(
  new URL('../data/night-logs.md', import.meta.url),
  'utf8',
)

function fixture(morningDate) {
  return { hotel, events, proseText, morningDate }
}

function itemFor(result, ref) {
  const item = result.items.find(({ refs }) => refs.includes(ref))
  assert.ok(item, `Expected an item for ${ref}`)
  return item
}

test('May 29 reconciles the corridor leak and no-show dispute using both feeds', () => {
  const report = generateHandover(fixture('2026-05-29'))
  const leak = itemFor(report, 'evt_0013')
  assert.equal(leak.state, 'newly_resolved')
  assert.equal(leak.priority, 'fyi')
  assert.ok(leak.refs.includes('evt_0008'))
  assert.ok(
    leak.refs.some((ref) => report.sources[ref].text.includes('steady drip')),
  )

  const dispute = itemFor(report, 'evt_0012')
  assert.match(dispute.text, /investigate the disputed no-show charge/i)
  assert.match(dispute.text, /earlier night log records a one-night fee/i)
  assert.ok(
    dispute.refs.some((ref) =>
      report.sources[ref].text.includes('收了一晚的费用'),
    ),
  )
  assert.equal(report.sources.evt_0014, undefined)
  assert.equal(report.sources.evt_0018, undefined)
})

test('May 30 carries unresolved risks and keeps the deposit waiver and guest instructions distinct', () => {
  const report = generateHandover(fixture('2026-05-30'))
  assert.match(itemFor(report, 'evt_0018').text, /remains out of order/i)
  const passports = itemFor(report, 'evt_0019')
  assert.equal(passports.priority, 'act')
  assert.equal(passports.state, 'still_open')
  assert.match(passports.text, /backlog of 4 passports/i)
  for (const ref of ['evt_0003', 'evt_0009'])
    assert.ok(passports.refs.includes(ref))

  const deposit = itemFor(report, 'evt_0014')
  assert.equal(deposit.state, 'still_open')
  assert.match(deposit.text, /verify the exact departure date.*room 309/i)
  assert.match(deposit.text, /tomorrow morning/i)
  assert.equal(itemFor(report, 'evt_0025').priority, 'fyi')
  assert.match(
    itemFor(report, 'evt_0023').text,
    /review evidence and approval/i,
  )
  assert.equal(
    itemFor(report, 'evt_0026').text,
    'Review the logged message for room 214.',
  )
  assert.match(report.sources.evt_0026.text, /goodwill credit/)
})

test('multilingual facts and uncertainty stay traceable in the supplied fixture', () => {
  const input = fixture('2026-05-29')
  const report = generateHandover(input)
  const safe = report.items.find(({ text }) =>
    /urgent safe assistance for room 208/i.test(text),
  )
  assert.equal(safe?.priority, 'act')
  assert.match(safe.text, /passport locked inside/i)
  assert.match(report.sources[safe.refs[0]].text, /护照/)
  assert.ok(
    report.items.some(({ text }) =>
      /verify occupancy for room 205/i.test(text),
    ),
  )
  assert.ok(
    report.warnings.some((warning) =>
      /Wi-Fi.*no confirmed room or resolution/.test(warning),
    ),
  )

  const descriptions = Object.fromEntries(
    events.map(({ id, description }) => [id, description]),
  )
  for (const { refs } of report.items) {
    assert.ok(refs.length)
    for (const ref of refs) {
      const { text } = report.sources[ref]
      if (ref.startsWith('prose:')) assert.ok(proseText.includes(text))
      else assert.equal(text, descriptions[ref])
    }
  }
  assert.deepEqual(generateHandover(input), report)
})

test('unseen issue updates use their hotel offset and timestamp order', () => {
  const open = {
    id: 'new-1',
    timestamp: '2026-06-14T16:00:00Z',
    type: 'maintenance',
    status: 'unresolved',
    room: '564',
    description: 'Sink drain blocked.',
  }
  const fixed = {
    ...open,
    id: 'new-2',
    timestamp: '2026-06-15T23:00:00Z',
    status: 'resolved',
    description: 'Sink drain fixed.',
  }
  const late = {
    ...open,
    id: 'new-3',
    timestamp: '2026-06-15T23:01:00Z',
    description: 'Sink reported blocked again.',
  }
  const report = generateHandover({
    hotel,
    events: [late, fixed, open],
    proseText: '',
    morningDate: '2026-06-16',
  })
  assert.equal(itemFor(report, 'new-2').state, 'newly_resolved')
  assert.deepEqual(itemFor(report, 'new-2').refs, ['new-1', 'new-2'])
  assert.equal(report.sources['new-3'], undefined)
})

test('a resolved status and contradictory description stay visible for review', () => {
  const event = {
    id: 'conflict',
    timestamp: '2026-05-30T06:00:00+08:00',
    type: 'maintenance',
    status: 'resolved',
    room: '444',
    description: 'Sink is still pending and not fixed.',
  }
  const result = generateHandover({
    ...fixture('2026-05-30'),
    events: [event],
    proseText: '',
  })
  assert.equal(itemFor(result, 'conflict').priority, 'pending')
  assert.ok(
    result.warnings.some((warning) =>
      /conflicts with the description/.test(warning),
    ),
  )
})

test('an open status and a reported fix need verification before closure', () => {
  const event = {
    id: 'opposite-conflict',
    timestamp: '2026-05-30T02:10:00+08:00',
    type: 'maintenance',
    status: 'unresolved',
    room: '501',
    description: 'The sink is fixed. Water is draining normally.',
  }
  const result = generateHandover({
    ...fixture('2026-05-30'),
    events: [event],
    proseText: '',
  })
  const item = itemFor(result, event.id)
  assert.equal(item.priority, 'pending')
  assert.equal(item.state, 'new_tonight')
  assert.match(item.text, /verify the maintenance status for room 501/i)
  assert.ok(
    result.warnings.some((warning) =>
      /room 501.*conflicts with the description/i.test(warning),
    ),
  )
  assert.equal(result.sources[event.id].text, event.description)
})

test('dated prose uses its shift heading and excludes entries after 07:00', () => {
  const result = generateHandover({
    ...fixture('2026-05-30'),
    events: [],
    proseText: [
      '## Night of 29 May 2026 → morning 30 May 2026',
      '- 23:30 Water leak near room 507. Still not fixed.',
      '- 07:01 Update on the leak near room 507. The leak stopped.',
    ].join('\n'),
  })
  assert.equal(result.items.length, 1)
  assert.equal(result.items[0].state, 'new_tonight')
  assert.equal(result.items[0].priority, 'act')
  assert.equal(Object.keys(result.sources).length, 1)
  assert.match(result.sources[result.items[0].refs[0]].text, /23:30/)
})

test('undated sibling sections raise a warning without losing dated entries', () => {
  const result = generateHandover({
    ...fixture('2026-05-30'),
    events: [],
    proseText: [
      '## 2026-05-30',
      '- Water leak near room 501. Still not fixed.',
      '### Maintenance',
      '- Room 502 is out of order. Maintenance is still pending.',
      '## Undated notes',
      '- Room 503 reported a door fault.',
      '- 2026-05-30T06:00:00+08:00 Room 504 reported a Wi-Fi problem.',
    ].join('\n'),
  })
  const sources = Object.values(result.sources)
    .map(({ text }) => text)
    .join('\n')
  assert.match(sources, /room 501/)
  assert.match(sources, /Room 502/)
  assert.doesNotMatch(sources, /Room 503/)
  assert.match(sources, /Room 504/)
  assert.ok(
    result.warnings.some((warning) =>
      /1 night-log excerpt\(s\) lacked a usable date/.test(warning),
    ),
  )
})

function request(body) {
  return new Request('http://localhost/handover', { method: 'POST', body })
}

test('HTTP validation, empty input, and a generation failure have distinct responses', async () => {
  const empty = { ...fixture('2026-05-30'), events: [], proseText: '' }
  for (const body of [
    '{',
    JSON.stringify({ ...empty, morningDate: '2026-02-30' }),
    JSON.stringify({ ...empty, proseText: false }),
    JSON.stringify({
      ...empty,
      events: [{ ...events[0], timestamp: '2026-05-30T25:00:00+08:00' }],
    }),
  ]) {
    assert.equal((await handleHandover(request(body))).status, 400)
  }
  const ok = await handleHandover(request(JSON.stringify(empty)))
  assert.equal(ok.status, 200)
  assert.match((await ok.json()).warnings[0], /verify the feed/i)

  const failure = await handleHandover(request(JSON.stringify(empty)), () => {
    throw new Error('simulated generator failure')
  })
  assert.equal(failure.status, 500)
  assert.match((await failure.json()).error, /could not generate/i)
})
