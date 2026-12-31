# Realtime 2.0 (Phase 21)

Live voice (Gemini Live) made robust for school networks.

## Audio backpressure (`shared/audioFlow.ts`)

Live audio only helps when it is fresh. Each hop drops audio instead of queueing it once the link
is backed up, with hysteresis (drop above the limit, resume below half) so it does not stutter:

| Hop | Limit | Where |
|---|---|---|
| Teacher mic → server | ~2 s (96 KB on the socket) | `useRealtimeLumina` (socket down = dropped, never queued) |
| Server → Gemini | ~3 s (128 KB) | `RealtimeSession.audio` |
| Gemini → teacher screen | ~4 s (256 KB) | `RealtimeSession` via `host.buffered()` |
| Playback queue | 20 s ahead | `useRealtimeLumina.play` |

## Session recovery

When the teacher's socket drops while Lumina is listening, the server parks the session for
20 s (`REALTIME_RECOVER_MS`) instead of closing it. The screen reconnects, re-joins and sends
`rt:start`; the server hands it the same session (same Gemini conversation, same pending calls)
and re-announces its state and a fresh board summary. After 20 s the session is closed as before.
Gemini's own GoAway/resumption handling is unchanged.

## Event-driven perception

Lumina's board summary used to be checked every 3 s. Now any room change Lumina can see (board
edits, strokes finished, class state, presence, polls; not pointers, audio or transcript chatter)
triggers a check 400 ms later, batched so a burst sends one update, and only if the summary changed.
The timer remains as an 8 s fallback.

## Latency tracing

Each session keeps p50/p95 for: teacher speech → first reply audio, teacher speech → tool call,
tool call → board result (per lane). Counts: tool calls, cancellations, upstream reconnects,
dropped audio up and down. Totals across sessions are in `/api/health` under `realtime` (numbers
only, no words or names).

## What the pen wrote

A picture of the slide is read 1.2 seconds after the pen stops, or at once when the teacher starts to
speak ("how much is this?"). A question about the writing waits up to 5 seconds for that reading; an
instant command never waits. The live voice is told as soon as the reading is ready.

## In a full class

- **Pause** (the button, "Lumina, stop listening" or the M key) switches the microphone itself off. After
  about 100 quiet seconds the session closes; Resume opens it again.
- **"Act without hearing Lumina" off**: the server carries out only what is said with her name (or the
  answer to her own question), whatever the voice model decides. A student calling out «σβήσε τον πίνακα»
  changes nothing.

## Tests

`tests/phase21.test.ts` (gate hysteresis, trace, perceived changes, downstream drop + stats,
debounced updates and re-announce) and the browser-free probe `p21-recover` (drop and rejoin keeps
the same Gemini connection, board edit reaches Lumina within a second, health numbers).
