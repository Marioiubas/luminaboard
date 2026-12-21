# Intelligence runtime (Phase 20)

How Lumina runs what she decides to do, and how a step is proven.

## Execution lanes (server, realtime session)

`server/ai/liveSession.ts` sorts every tool call Gemini Live makes into one of three lanes
(`laneFor(name)`):

| Lane | Tools | Behaviour |
|---|---|---|
| instant | `look_up`, `cancel`, `confirm`, `undo`, `zoom_view`, `pause_listening`, timer pause/resume/stop | Runs at once, never waits behind other work. |
| interactive | board edits, navigation, class tools | Runs in order, one after another, so "write this, then go to the next slide" keeps its order. A failed step stops the steps that depended on it. |
| background | slow content (quizzes, simulations, exercises…) | Prepared detached; it does not hold up board edits that come after it. |

Each call gets our own id (`rt1`, `rt2`, …) and an `AbortController`. When Gemini sends
`toolCallCancellation` with its own ids, the session maps them to our ids, aborts the
preparation (the abort signal reaches the AI call through `withAbortSignal`), tells the browser
which cards to stop (`rt:tool_cancel` with **our** ids, which the browser knows) and does not answer
Gemini for a call it dropped. A cancelled call never reaches the board.

## Operations and receipts

Before Phase 20 every change the teacher's screen sent while any Lumina step was open carried that
step's ack id, so a manual drag during a Lumina step could decide whether the step "worked".

Now (`client/src/runtime/operations.ts`):

- A Lumina step is an **operation** with its own id.
- A change is tagged only when it is sent *while the operation's own code runs*: synchronously
  inside `runInOperation(id, fn)`, or from a later callback the step bound with `bindOperation(fn)`
  (a timer, a promise). Manual edits happen in their own event handlers and are never tagged.
- Two operations running at once keep their own changes.

The server answers each tagged change with a **receipt** (`action:ack`):

```
{ ackId, operationId, ok, applied, error?, affected?: ["element:e1", "page:p2", "poll"], revision }
```

`revision` is a per-room counter that goes up with every board change. `affected` lists what the
change touched.

## Step runner

`client/src/runtime/stepRunner.ts` holds the routine that used to be copied three times in
TeacherView: `runOperation(deps, id, run, { allowAsk })` opens the operation, runs the step inside
it, waits for its outcome (or its time limit, or a question to the teacher), and checks the
receipts of exactly that step's changes. It returns the status, the step's title and the proof
(`applied`, `unchanged`, `failed` or none). `planVerdict` turns a plan's step outcomes into the
plan's result. TeacherView only decides what to show.

## Stable element refs

The board summary names items `#1`, `#2`, … A ref now keeps meaning the same item while it is on
the board (`server/ai/voiceContext.ts`, per-room registry), so a ref from a summary a few seconds
old still points at the right item after something new is drawn above it. A step whose item has
since been removed becomes "That item is no longer on the board." instead of acting on the wrong
thing.

## Tests

`tests/phase20.test.ts`: lanes, background work not blocking board edits, cancelling during
preparation, operation-scoped tagging (including concurrent operations and bound callbacks),
receipt contents, stable refs, the step runner and the plan verdict.
