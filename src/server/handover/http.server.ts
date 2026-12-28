import { generateHandover } from './generate.ts'
import { InvalidHandover, isRecord, readInput } from './input.ts'

export async function handleHandover(
  request: Request,
  generate = generateHandover,
) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    console.warn(
      JSON.stringify({
        event: 'handover',
        outcome: 'invalid',
        reason: 'malformed_json',
      }),
    )
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 })
  }

  const hotel = isRecord(body) && isRecord(body.hotel) ? body.hotel : undefined
  const context = {
    event: 'handover',
    hotelId: typeof hotel?.id === 'string' ? hotel.id : undefined,
    morningDate:
      isRecord(body) && typeof body.morningDate === 'string'
        ? body.morningDate
        : undefined,
  }

  try {
    const input = readInput(body)
    const result = generate(input)
    const outcome = result.warnings.length
      ? 'completed_with_warnings'
      : 'completed'
    console.info(
      JSON.stringify({
        ...context,
        outcome,
        itemCount: result.items.length,
        warnings: result.warnings,
      }),
    )
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof InvalidHandover) {
      console.warn(
        JSON.stringify({
          ...context,
          outcome: 'invalid',
          reason: error.message,
        }),
      )
      return Response.json({ error: error.message }, { status: 400 })
    }

    console.error(
      JSON.stringify({
        ...context,
        outcome: 'failed',
        reason: 'generation_failed',
        errorType: error instanceof Error ? error.name : 'UnknownError',
      }),
    )
    return Response.json(
      { error: 'Could not generate the handover. Try again.' },
      { status: 500 },
    )
  }
}
