# Assessment decisions

## Scope

The TanStack Start app exposes `POST /handover` and a Tailwind and shadcn browser view on the same Node server. The browser submits the public assessment fixtures. API callers supply their own hotel, structured events, and prose. I deferred persistence, scheduled jobs, hotel integrations, and admin screens to focus on reconciliation, evidence, and request failures.

Local implementation tracking on 28 December 2026 ran from fixture import at 14:07:23 WIB to the final Nitro smoke check at 14:24:46 WIB.

The pre-deployment review found that an undated section following a dated one could be omitted silently. The parser now warns about those undated excerpts, retains any explicitly timestamped entries in the same section, and preserves the inherited date for nested headings. A regression test covers the mixed input.

## Reconciliation and grounding

- The requested morning ends at 07:00 in the supplied UTC offset. The preceding 23:00 starts the reporting shift. Older observations still inform open threads. The parser uses explicit dates and entry timestamps when available. For a dated section with no entry time, it uses the shift as a whole. A yearless heading is anchored to the structured feed or, for prose-only input, the requested morning.
- Structured records and prose observations are sorted and linked using an issue category plus the available entity, such as a room and equipment, a location, or a guest identity. Passport work is tracked by room and consolidated for display when an update covers multiple rooms. A closure needs a supported update. Conflicting entries or unclear ordering stay visible for review.
- Original descriptions and verbatim excerpts are retained under source IDs. The summary uses quoted source details and templates based on the observed issue. Relative departure wording stays in context and triggers a date-verification warning. Logged guest instructions stay in the source disclosure and the service makes no changes to any hotel system. React renders evidence as text.
- The deterministic parser handles explicit dates, familiar English hospitality wording, and a small set of Simplified and Traditional Chinese cues. Unrecognized dated prose remains available for staff review. Undated or unparseable excerpts raise a warning. Unseen languages, unusual heading formats, and issues without reliable identifiers need more coverage. The request accepts a numeric UTC offset and uses that offset throughout the supplied history.

## AI use and verification

AI helped most with turning the brief into fixture assertions and wiring the endpoint into the TanStack Start scaffold. I checked the initial departure-warning rule against `evt_0014`. The first HTTP response carried the deposit issue forward, but its pattern matched “check out” and missed “checks out tomorrow morning”. I updated the matcher and verified that May 30 keeps the original relative wording, flags the departure date for confirmation, and leaves the deposit `still_open`.

```sh
node --test --test-name-pattern 'May 30' tests/handover.test.mjs
```

The targeted test passed. The departure-warning correction is in [commit `88c9a56`](https://github.com/arifwp/vouch-tech-assessment/commit/88c9a56ff0a2913aa899a2fbc4edef1fe9994b89).

The submission audit also checked both directions of a status conflict. An open maintenance event whose description says the issue was fixed now asks staff to verify the status and produces a warning. The original description remains available as evidence.

## Hours 3–6

Expand multilingual and malformed-log coverage first, explore structured extraction with human-labeled examples, and add explicit stay IDs where the upstream data supports them. Then add IANA timezone support and operational metrics before testing with live hotel feeds.

The surprising part was how much the record changed when both feeds were combined. The no-show began as an uncollected fee, the Chinese note recorded the charge, and a later structured event opened a dispute. Each source supported a different next action at a different cutoff.
