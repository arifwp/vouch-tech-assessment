import { ChevronDownIcon, FileTextIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '#/components/ui/alert'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#/components/ui/collapsible'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#/components/ui/empty'
import type {
  HandoverItem,
  HandoverResult,
  HandoverState,
  Priority,
} from '#/lib/handover'

const GROUPS: { priority: Priority; label: string }[] = [
  { priority: 'act', label: 'Act first' },
  { priority: 'pending', label: 'Pending' },
  { priority: 'fyi', label: 'FYI' },
]

const STATE_LABELS: Record<HandoverState, string> = {
  still_open: 'Still open',
  newly_resolved: 'Newly resolved',
  new_tonight: 'New tonight',
  resolved_earlier: 'Resolved earlier',
}

const REPORT_DATE = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeZone: 'UTC',
})

function Evidence({
  item,
  sources,
  title,
}: {
  item: HandoverItem
  sources: HandoverResult['sources']
  title: string
}) {
  return (
    <Collapsible className="w-full">
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`View sources for ${title}`}
        >
          <FileTextIcon data-icon="inline-start" />
          View sources
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-3 flex flex-col gap-2">
          {item.refs.map((ref) => (
            <li key={ref} className="min-w-0 rounded-md bg-muted p-3 text-sm">
              <p className="mb-1 font-mono text-xs font-medium text-muted-foreground">
                {ref}
              </p>
              <blockquote className="wrap-anywhere whitespace-pre-wrap">
                {sources[ref]?.text ?? 'Source unavailable.'}
              </blockquote>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}

function ItemCard({
  item,
  sources,
}: {
  item: HandoverItem
  sources: HandoverResult['sources']
}) {
  const firstStop = item.text.indexOf('. ')
  const title = firstStop === -1 ? item.text : item.text.slice(0, firstStop + 1)
  const detail = firstStop === -1 ? '' : item.text.slice(firstStop + 2)

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-baseline justify-between gap-2">
        <CardTitle
          role="heading"
          aria-level={4}
          className="min-w-0 wrap-anywhere"
        >
          {title}
        </CardTitle>
        <Badge variant="secondary">{STATE_LABELS[item.state]}</Badge>
      </CardHeader>
      {detail && (
        <CardContent className="wrap-anywhere text-sm leading-relaxed">
          {detail}
        </CardContent>
      )}
      <CardFooter>
        <Evidence item={item} sources={sources} title={title} />
      </CardFooter>
    </Card>
  )
}

export function HandoverReport({ report }: { report: HandoverResult }) {
  return (
    <section aria-labelledby="report-date" className="flex flex-col gap-6">
      <h2 id="report-date" className="text-xl font-semibold tracking-tight">
        {REPORT_DATE.format(new Date(report.morningDate))}
      </h2>
      {report.warnings.length > 0 && (
        <Alert>
          <AlertTitle>Items to verify</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {report.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {report.items.length === 0 && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No handover items</EmptyTitle>
            <EmptyDescription>
              Choose another morning or check the source feed.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {GROUPS.map(({ priority, label }) => {
        const items = report.items.filter((item) => item.priority === priority)
        if (items.length === 0) return null

        return (
          <section
            key={priority}
            aria-labelledby={`priority-${priority}`}
            className="flex flex-col gap-3"
          >
            <h3 id={`priority-${priority}`} className="text-lg font-semibold">
              {label}
            </h3>
            {items.map((item) => (
              <ItemCard
                key={JSON.stringify([item.state, item.refs])}
                item={item}
                sources={report.sources}
              />
            ))}
          </section>
        )
      })}
    </section>
  )
}
