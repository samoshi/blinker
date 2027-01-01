# Frog & Palette slice for Blinker Checkpoint

One small painting, **Catnap** (16 drops), for the `gate=frog` gate on the static Blinker Checkpoint hub. The guest catches fireflies on the pond with a frog and swims to the palette to paint. The painting is finished at 16 / 16 drops.

- Files: `index.html` (one self-contained file, about 81 KB) and `OFL.txt` (Silkscreen font license).
- Static solo play needs no server, no network requests and no storage. The same folder works on GitHub Pages at `https://samoshi.github.io/blinker/frog/` and from any static host.
- Live two-device co-op uses `?room=CODE` and the local Blinker Checkpoint Node server (`blinker-pages/server.mjs`, port 8793) over WebSocket. It works when the hub and frog page are served by that local server on the same network, not on static GitHub Pages.
- Art and rules come from `firefly-pond/frog-palette.html`: same pond backdrop, frog, palette pad, Catnap sprite, 16 drops, 3 shades, firefly refill and one-drop catches.
- Dark theme. Phone-first layout at 390x844 and a wider layout at 1440x900. Reduced motion is respected.
- Source of record for the slice is `blinker-pages/frog/index.html`. The live co-op game in `firefly-pond` is unchanged by it.

## Embed the slice

Put it in an iframe that fills the gate area. The hub should show the iframe only when `gate=frog` is on the link.

```html
<iframe src="/blinker/frog/" title="Frog and Palette gate"
  style="width:100%;height:100%;min-height:560px;border:0;border-radius:18px"
  allow="autoplay"></iframe>
```

Use `https://samoshi.github.io/blinker/frog/` as the source if the hub is on another path. The slice needs no `sandbox` allowances, no cookies and no `localStorage`. It sends messages to `window.parent` with target origin `*`, so the hub must check `event.source === iframe.contentWindow` and `event.data.source === 'blinker-frog'` before it trusts a message. The frame receives no messages from the slice except through the hub.

## Controls and play

- The frog, shadow, trail, labels and reach match the live game at the original size (catch 15, palette 16).
- Pointer: click or drag on the pond. The frog swims to that spot. A firefly that touches the frog adds one drop to the basket; the frog swaps to the next needed color.
- Keyboard: WASD or arrow keys move the frog.
- **Add a friend here** puts a second frog on the same device. Both frogs share the same painting, the same basket and the same colors. Tap or click a frog to choose which one your finger or mouse steers, or use WASD for Player 1 and arrow keys for Player 2. The selected frog has a color ring; both have Player 1 and Player 2 labels. Press **Play with one frog** to remove the second frog.
- The basket holds up to 16 drops. The frog brings the basket home when the basket is full, when every drop is in the basket, or when a frog reaches the palette. **Paint again** on the finish card starts a new run and keeps both players' own stars and pets.
- A run starts when the player first clicks, taps or presses a move key. The finish card shows the time and the number of frogs.

## Shared and personal

- **Shared (together):** the Catnap painting in progress, the basket, the drop colors, the fireflies, the finish card and the hub messages. Both frogs fill the same painting.
- **Personal (per local frog):** each player has their own stars and their own starter pet, a Glowbug. A drop that lands pays 1 star to the player whose frog or Glowbug brought it. The finish bonus pays 4 stars to each frog in the run. Each own Glowbug adds 1 free drop for its player every 6 seconds during a run. Player 1's stars and pet are never spent or changed by Player 2, and the other way round.
- A small strip under the title shows Player 1 and Player 2 cards with **their own stars and pet** next to the shared **Catnap drops** number. Player 2's card is dimmed until **Add a friend here** is used.
- **Paint again** keeps both players' stars and Glowbugs. A `reset` from the hub also clears both personal star balances back to 0, so the gate starts clean.

## Solo, shared device and live co-op

- Solo play is unchanged and works offline and from static hosting.
- **Add a friend here** adds a second local frog on the same screen. Both frogs share the painting and colors (local two-player).
- **Live co-op**: a room link from the local server (`/frog/?room=CODE&name=...&handle=...`) opens one WebSocket at `/ws/frog`. The local Node server holds the room, both frog positions, the flying fireflies, shared drop count (16), start time and finish. It broadcasts state about 20 times a second plus `joined`, `started`, `drop`, `finish`, `reset` and `left` events. Each device controls one frog and sees both frogs with names and handles. Drops from either frog count into the same 16. The finish is shared with one server time, and the slice sends the hub `finished` message so each player's own gate link unlocks. If a friend closes the tab, the other sees a short left notice with **Play solo**. A reconnect with the same browser-tab pid reclaims the seat during the 30 second room grace. Wrong codes and full rooms close with a clear reason. Rooms live in memory only and nothing personal is logged.
- Without the local server (static site) the co-op buttons are disabled and the lobby says the local Blinker Checkpoint server is needed. Solo and local two-frog play still work.
- Co-op lobby: on the Frog arcade tile, game page and Frog gate card, **Play with a friend** can create a room (4-character code plus copyable LAN link) or join with a code. Logged-in friends also see **Join** next to a friend hosting on Friends, Home and in the lobby.
- No accounts inside this slice, no chat, no shop, no pet rolling, no Lulu paintings or mega paintings in this slice. The only pets are the two starters (one Glowbug per local frog) and the only stars are the personal stars shown in the strip.

## Messages the slice sends

The slice posts plain objects to `window.parent.postMessage(msg, '*')` only when it is inside an iframe. Every message has `source: 'blinker-frog'`.

| `type` | When | Fields |
| --- | --- | --- |
| `ready` | Slice loaded and first painting is on screen | `painting: 'Catnap'`, `total: 16` |
| `started` | First pointer or move-key input in a run | `players`: `1` or `2` |
| `progress` | After each drop lands on the painting, and after a reset | `value`: drops painted (`0` to `16`), `total: 16`, `percent`: `0` to `100`, `players`: `1` or `2` |
| `finished` | Once per run, when the 16th drop lands | `value`: `{ completed: true, painting: 'Catnap', drops: 16, total: 16, percent: 100, timeMs, players }` |
| `reset` | After the slice applies a reset request | No extra fields. A `progress` message with `value: 0` follows. |

Example `finished` message:

```json
{
  "source": "blinker-frog",
  "type": "finished",
  "value": {
    "completed": true,
    "painting": "Catnap",
    "drops": 16,
    "total": 16,
    "percent": 100,
    "timeMs": 61234,
    "players": 1
  }
}
```

`timeMs` counts from the first input of the run to the last drop landing. `players` is `2` when the second frog is on screen when the message is sent.

## Reset from the hub

The hub can ask the slice to start again at any time, for example when the link is reopened or the gate is retried:

```js
iframe.contentWindow.postMessage({type: 'reset'}, '*');
```

A plain string `'reset'` is also accepted. The slice accepts the message only from `window.parent`. A reset clears the painting, basket, fireflies, both frogs and both players' personal stars, sets the slice back to one frog, hides the finish card, and sends `reset` followed by `progress` with `value: 0`. The message format is unchanged. It does not reload the iframe, and the hub can ignore it when it only wants to send the reset. In live co-op the parent `reset` is ignored so the hub cannot wipe the shared room; **Paint again** and a room reset come from the server.

## Co-op server endpoints (local server only)

- `POST /api/frog/rooms` with `{name}` creates a room and returns `201` with a 4-character `code` (letters and digits, no ambiguous characters).
- `GET /api/frog/rooms` lists hosting rooms for logged-in friends (host handle and at least one connected frog).
- `GET /api/frog/rooms/<CODE>` returns the room summary or `404` with a clear message.
- `WS /ws/frog?room=CODE&pid=...&name=...&handle=...` joins the room. The client sends `{type:'move',x,y}` (server world 320x204, shore 54) and `{type:'restart'}`. The server sends `state`, `joined`, `started`, `drop`, `finish`, `reset` and `left`. Close codes: `4004` room not found, `4002` room full, `4008` too fast.

Suggested hub handling: on `started` show the game as in progress; on `progress` update any progress line; on `finished` check `msg.value.completed === true` and unlock the checkpoint, one time; on `reset` clear the hub's own gate play state if it keeps one.

## Checks, 1 January 2027 (local, not yet on live Pages)

Served from a plain static server on 127.0.0.1:8793 inside an iframe harness, in headless Edge at 390x844 and 1440x900, with real pointer clicks. 18 checks passed with zero console errors.

- 390x844: `ready` with `painting: 'Catnap'`, `total: 16`, then `progress` 0 (`players: 1`). The strip showed Player 1 with 0 stars and Glowbug, Player 2 dimmed as not in this run, and shared `Together: Catnap 0 / 16`. No horizontal overflow inside or outside the frame.
- 1440x900, one frog: real clicks painted Catnap 16 / 16 in about 24 seconds. Messages were only `ready`, `started` once (`players: 1`), `progress` 0 to 16 and `finished` once with exact fields `{completed: true, painting: 'Catnap', drops: 16, total: 16, percent: 100, timeMs, players: 1}`. Player 1 own stars were at least 16 drops plus the 4 star finish bonus. **Paint again** kept Player 1 stars and Glowbug and reset the shared painting to 0 / 16. A parent `reset` sent `reset` then `progress` 0 and cleared personal stars, shared progress and returned to one frog. No overflow.
- 1440x900, two local frogs: **Add a friend here** showed both Player cards active with their own stars and Glowbug. Player 1 and Player 2 each earned stars in their own wallet, and the shared Catnap count included both frogs.
- Start, finish and phone screenshots were viewed.

Timed runs used scripted clicks; real human play time was not measured. A remote friend still cannot join the static slice.

## Co-op checks, 1 January 2027

Two headless Edge sessions with logged-in accounts on a temporary loopback Node server (1440x900 and 390x844) created and joined one room from the Frog gate card and finished Catnap together. Both saw two frogs with names and handles, shared drops reached 16 on both, the same finish message and time showed on both, and both gates unlocked their own checkpoint link. The friend-left notice and Play solo, wrong code and full room messages, rename, guest static build, arcade, gacha, friends, feed and old pages were also checked. The static slice still cannot host co-op; it needs the local server. Physical phones and a real second device over LAN were not tested.

## Unverified

Not yet checked on the live GitHub Pages URL, on a physical phone, in browsers other than Edge on Windows, or inside the real hub page while it is being built. The embed here was checked with a plain iframe harness.

## License

The embedded Silkscreen typeface is Copyright 2001 The Silkscreen Project Authors and is licensed under the SIL Open Font License 1.1. See `OFL.txt`. The pond, frog and Catnap art come from the personal Firefly Pond project.
