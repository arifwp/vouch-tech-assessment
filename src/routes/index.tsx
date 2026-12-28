import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { HandoverReport } from '#/components/handover-report'
import { Alert, AlertDescription, AlertTitle } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Field, FieldGroup, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { demoHotel, useHandover } from '#/lib/use-handover'

const DEFAULT_DATE = '2026-05-30'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const [morningDate, setMorningDate] = useState(DEFAULT_DATE)
  const handover = useHandover(morningDate)

  function loadHandover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const date = new FormData(event.currentTarget).get('morningDate')
    if (typeof date !== 'string' || !date) return
    if (date === morningDate) void handover.refetch()
    else setMorningDate(date)
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Night-shift handover
        </h1>
        <p className="text-sm text-muted-foreground">
          {demoHotel.name} · 07:00 local cutoff (UTC{demoHotel.timezone})
        </p>
      </header>

      <form
        onSubmit={loadHandover}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <FieldGroup className="sm:w-56">
          <Field>
            <FieldLabel htmlFor="morning-date">Handover morning</FieldLabel>
            <Input
              id="morning-date"
              name="morningDate"
              type="date"
              defaultValue={DEFAULT_DATE}
              required
            />
          </Field>
        </FieldGroup>
        <Button type="submit" disabled={handover.isFetching}>
          Load handover
        </Button>
      </form>

      {handover.isFetching && (
        <div
          role="status"
          className="flex flex-col gap-3 text-sm text-muted-foreground"
        >
          <p>Loading handover…</p>
          <Skeleton
            aria-hidden="true"
            className="h-20 w-full motion-reduce:animate-none"
          />
        </div>
      )}
      {!handover.isFetching && handover.isError && (
        <Alert variant="destructive">
          <AlertTitle>Could not load the handover</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>{handover.error.message}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handover.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {!handover.isFetching && !handover.isError && handover.data && (
        <HandoverReport
          key={handover.data.morningDate}
          report={handover.data}
        />
      )}
    </main>
  )
}
