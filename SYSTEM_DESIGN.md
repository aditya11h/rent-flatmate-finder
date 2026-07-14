# System Design Write-Up

## Compatibility Scoring Design

Every tenant carries a `TenantProfile` (preferred location, budget range,
move-in date). Every `Listing` carries location, rent, availability, room
type and furnishing. Rather than scoring on every browse request, the system
treats a **score as a derived, cacheable fact about a `(tenantProfile,
listing)` pair** — not something recomputed per page view.

A `Match` table enforces a unique constraint on `(tenantProfileId,
listingId)`. When a tenant browses listings (`GET /listings`) or opens a
listing detail page, the backend first checks `Match` for an existing row. If
found, it's returned as-is — no LLM call, no latency, no cost. If absent, the
system calls the compatibility service once, persists the result, and returns
it. This means: (1) browsing is fast after the first pass, since most
listings a tenant sees repeatedly are already scored; (2) LLM/API costs scale
with the number of *unique* pairs, not page views; (3) scores are stable and
auditable — an owner or admin can trust that a score shown today matches what
was computed and stored.

Cache invalidation is deliberate and narrow: only *editing a listing*
(`PUT /listings/:id`) deletes its cached `Match` rows, since the listing's
facts (rent, location, dates) changed and old scores no longer reflect
reality. Tenant profile edits do **not** currently invalidate existing
matches automatically — a pragmatic trade-off documented as a known
limitation, since Match rows are cheap to keep and a full recompute-on-edit
policy would multiply LLM calls when it's not always needed for this MVP.

## LLM Integration and Fallback

`llmService.js` owns the whole scoring contract. It builds a strict prompt
that asks Claude to return **only** JSON of shape `{ score, explanation }`,
then validates the response: is it parseable JSON, is `score` a number in
[0,100], is `explanation` a string? Any violation — malformed JSON, missing
key, out-of-range score — is treated as a failure, not a partial success.

Failure handling is centralized in one function, `computeCompatibility()`,
which **never throws**. It tries the LLM path (guarded by a 10-second
`AbortController` timeout) and on *any* exception — missing API key, network
error, timeout, non-2xx response, or shape-validation failure — falls through
to `ruleBasedScore()`. This fallback is deterministic and transparent about
its own limits: it weights budget fit at 60% (linear penalty the further rent
strays outside the tenant's range), location match at 30% (exact string
match scores highest, substring match scores partial, no match scores zero),
and move-in-date proximity at 10% (within 14 days full credit, within 30 days
partial). The `Match.source` column records whether a score came from `LLM`
or `RULE_BASED`, so the discrepancy is visible in the data — useful for
debugging or later re-scoring once the LLM is back online.

Because the caller (`scoringService.js`) is agnostic to *which* path produced
the result, the rest of the application — ranking, interest emails, the UI
badge — works identically regardless of whether Claude answered or the
fallback did. The user experience degrades gracefully in accuracy, never in
availability.

## Chat Implementation

Chat is intentionally scoped to *accepted* interests only: an `Interest` row
with `status = ACCEPTED` is the sole unit that unlocks a conversation, and it
maps 1:1 to a Socket.io room named `interest:<id>`. This piggybacks on data
that already encodes who the two legitimate participants are (the tenant and
the listing's owner), so no separate "conversation" or "participants" table
is needed.

On the client, `socket.io-client` connects once per session with the JWT
passed via the `auth` handshake payload; the server verifies it in Socket.io
middleware before any event handler runs. Two events carry the whole
protocol: `join_conversation` (re-validates participant + ACCEPTED status,
then joins the room) and `send_message` (re-validates the same, **persists
the message to the `Message` table**, then broadcasts `new_message` to the
room). Persisting before broadcasting means the REST history endpoint
(`GET /chat/:interestId/messages`) is always consistent with what connected
clients see — a page refresh or a late-joining client sees exactly the same
transcript.

## Notification Flow

Two email triggers are wired directly into the request handlers that cause
them, not into a separate queue/worker (acceptable at this scale, and
simpler to reason about): expressing interest with a cached score at or
above `HIGH_MATCH_THRESHOLD` (default 80) emails the owner immediately after
the `Interest` row is created; an owner's accept/decline emails the tenant
immediately after the status update. Both calls are fire-and-forget
(`.catch(console.error)`) so a slow or failing mail provider never blocks or
fails the underlying API response — the same "never break the core feature"
philosophy applied to LLM fallback is applied to email delivery. `USE_ETHEREAL=true`
auto-provisions a free disposable inbox and logs preview links, so the whole
notification flow is testable without any real email credentials.
