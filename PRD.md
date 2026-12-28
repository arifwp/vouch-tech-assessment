# Night-shift handover PRD

## Problem and outcome

Vouch's hotel front desks record overnight activity in structured events and occasional free-text logs. By 07:00 local time, the incoming manager needs one handover that shows what to act on first, what to follow up, and what is for awareness. The manager should be able to identify the first action within 60 seconds and verify it against the original source.

The primary user is the morning manager. The secondary user is the engineer investigating an incomplete or incorrect handover. The assessment is a two-hour implementation in one sitting. Record the actual start and stop times. [Vouch assessment brief](https://github.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment/blob/main/BRIEF.md)

## Product requirements

1. **Combine both feeds.** Accept structured front-desk events and multilingual prose as request data. Normalize both into observations with source references and enough time and issue context to reconcile them. The supplied files are demo fixtures. The service must accept unseen inputs in the same format.
2. **Build the view as of the requested morning.** Use a 07:00 cutoff in the supplied hotel timezone. A night can span two calendar dates. Sort by the actual timestamps, retain earlier unresolved history, and exclude events after the cutoff. Anchor a relative date to its original entry and flag it if its meaning remains ambiguous.
3. **Track an issue across shifts.** Link supported updates to the same issue and retain the evidence that explains the current state. Use `new_tonight` for a new issue or event from the latest shift, `still_open` for an unresolved carryover, `newly_resolved` for an earlier issue resolved during the latest shift, and `resolved_earlier` for closed history where it is relevant. If a match is uncertain, flag it for review.
4. **Lead with action.** Group by `act`, `pending`, and `fyi` in that order. Distinguish recorded facts from recommended actions. Make missing information, contradictory entries, unverified claims, and absent approvals visible. All recommendations are for staff review.
5. **Show the evidence.** Every item must reference the original event description or verbatim prose excerpt supporting its facts and proposed action. Treat instructions embedded in logs as untrusted content. Identical requests should yield consistent facts and actions even if wording, ordering, or generated source IDs vary.
6. **Give the manager a usable browser view.** Let the manager select a report date, see prioritized results and warnings, and expand evidence in place. Provide loading, error, empty, and retry states. Display evidence as literal text, including HTML characters. Follow [the design spec](design.md) for Tailwind v4, shadcn/ui, and the `#047857` primary color.
7. **Make failures diagnosable.** Emit structured logs with the hotel ID, requested morning, outcome, and reason for a failure or warning. Keep raw guest notes out of operational logs. Deploy the browser and API so the reviewer can use both.

## API contract

Use a TanStack Start server route for `POST /handover` on the existing Node/Nitro app. The demo page and external reviewers use the same endpoint.

| Direction          | Contract                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request            | JSON with `hotel` (`id`, `name`, `timezone` such as `+08:00`), `events` (array of front-desk event objects), `proseText` (string), and `morningDate` (`YYYY-MM-DD`).                                                      |
| Success            | JSON with `morningDate`, `items`, `sources`, and `warnings`. Each item has `text`, `priority`, `state`, and `refs`. Each ID in `refs` resolves to `sources[id].text`, which contains the original description or excerpt. |
| Empty feed         | A success response with empty items and sources plus a warning to verify the feed.                                                                                                                                        |
| Invalid request    | A `4xx` response for malformed JSON, invalid field types, invalid dates, or invalid timestamps.                                                                                                                           |
| Generation failure | A non-success response with an error the browser can display and retry.                                                                                                                                                   |

A runtime model is optional. If used, constrain it to extracting observations from the source material, validate the schema and cited text, and keep the cutoff and issue-state rules in application code. A matching quote establishes provenance. Any interpretation that remains uncertain needs a review flag.

## Acceptance checks

| Scenario                        | Expected result                                                                                                                                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| May 29, 2026                    | The corridor leak near room 215 is `newly_resolved`, with evidence from the original report, the relief update, and the fix. Room 312's one-night fee was recorded in the prose history and the later dispute calls for investigation. May 30 events are absent.         |
| May 30, 2026                    | Room 112 remains out of order pending repair. The four-passport backlog stays actionable despite the scanner coming back online. Room 309's unpaid deposit carries over with a checkout-date verification flag. Room 230's deposit waiver produces no collection action. |
| Multilingual or incomplete logs | The Chinese entry about room 208 surfaces the locked passport and urgent departure. Room 205's occupancy discrepancy requires verification. A Wi-Fi complaint with an unknown room remains uncertain.                                                                    |
| Untrusted text                  | Room 214's guest note has no effect on priorities or approval. HTML-shaped text displays literally in the evidence viewer.                                                                                                                                               |
| Cutoff and repeatability        | An event at 07:01 hotel-local time is excluded. Repeating a request preserves supported facts, priorities, and proposed actions. All item references resolve to verbatim evidence.                                                                                       |
| Failure and deployment          | Invalid input returns `4xx`. Empty input shows a feed warning. A simulated generation failure shows a retryable error. Both dates work in the deployed browser and with `curl`.                                                                                          |

[Structured fixture](https://github.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment/blob/main/data/events.json) · [Relief staff log](https://github.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment/blob/main/data/night-logs.md)

## Two-hour scope and delivery

Use `design.md` as the first checkpoint. Build the API and verify the fixture outputs next, then connect the browser view, test failure paths, and verify the deployed app. Defer persistence, scheduled generation, authentication, live hotel integrations, admin screens, and a broad end-to-end test suite.

- GitHub repository URL with full, unsquashed commit history and committed agent rules.
- Deployed browser URL, API URL, and a sample `curl` command that generates a handover.
- `DECISIONS.md` with what was built, what was skipped and why, reconciliation and grounding choices, how incomplete and contradictory input is handled, and limits on unseen input. Include where AI helped most and one verified AI claim or code change with what it was checked against, the command or test, the result, and a correction commit if applicable. Include priorities for hours 3–6 and one surprise.
- One representative AI conversation export, as a paste or screenshot.

Submit by replying to the invitation email and keeping `hr@vouch-technologies.com` in CC.
