# Currency screen reader

This is a partial fixed-layout reader, not general item recognition. An explicit button click obtains one transient BGRA image through the existing Windows capture pipeline. No image is retained. The game window can be 1080 to 2880 px high, 4K and ultrawide included (see "Other window heights"). Other heights, failed layouts, unnamed slots and absent/unreadable counters remain unknown.

Layout, frame and glyph data and segmentation methods derive from greesyB/Exiled-Exchange-2-stashvalue, pinned at `6c88b48e6702f85fee52ff73da7b3e070540cd45`. See the accompanying upstream MIT license and Payton notice. `glyphs.ts` replaces OpenCV resampling with local area resampling; `small-digits.ts` supports the original 1080 template size only; `tall-digits.ts` uses the same templates for every other height. No external executable, OCR service or OpenCV dependency is used. Only Currency layout data is bundled; unnamed free slots are not assigned an identity from their artwork.

Public reference measurement is reproducible on Windows with `powershell -File scripts/wealth-fixtures.ps1`, then `WEALTH_FIXTURES` pointing to the resulting private directory and `npx vitest run src/wealth --silent=false`. These are public upstream images, not user captures. The script downloads data only. Seven images cover normal/large text at 1080/1440 and art near/under counters. Accepted exact counters: 31, 27, 12, 32, 32, 24, 20 of 52 respectively; zero wrong accepted quantities on this set. Rejections include unnamed slots and empty-looking counters. These measurements do not prove universal accuracy. Approximate K parsing has separate tests; K image recognition has not been validated by these Currency samples.

Reference policy: https://www.pathofexile.com/developer/docs (screen/clipboard reading once per manual press). No game inputs, memory, network interception, scheduled capture or automatic retry.

## Patch 1.0.1 (23 December 2026)
GGG's notes say "Updated the Currency Stash Tab art", nothing about its slots. No capture of the new tab was available: the layout, frame and empty-slot data are still those of the previous one. The reader checks the frames, not which item is in each slot, so a tab whose slots had been swapped would be read under the wrong names: the panel says so until a real capture has been compared. New art that hides the frames refuses the read, and an empty slot that no longer matches is unreadable, never zero.

## Other window heights (`tall-digits.ts`)
1080 and 1440 keep their own readers, unchanged. Every other height from 1080 to 2880 goes through `tall-digits.ts`. Below 1080 or above 2880, `wealth.rs` refuses before any capture. For these heights it captures only the left part of the window, where the cells are: 9 MB at 3840x2160 instead of 33, less than a full 1440 capture.

The game scales its interface with the window height, so the cells are found with the 1440 layout times the scale. The digits are different: shrinking a real 4K capture to 1440 and reading it with the 1440 templates gave wrong counts (digits lost at the start or the end), and so did reading it at its own size. Instead, the 1080 grayscale templates are compared with the image at every quarter of a pixel, on each glyph's strokes and outline only. One text size, in-between ones included, is chosen for the whole tab.

A count is kept only if every glyph matches at 0.75 or more, its strokes are all white, and no further digit could be hidden in the art after it (a place where 70 % of some digit's strokes would be white). Otherwise it is unreadable. Empty slots are always unreadable at these heights: the empty templates are for 1080 and 1440.

Measured, counters read / unreadable / wrong:

| Image | Read | Unreadable | Wrong |
|---|---|---|---|
| Real 3840x2160 capture (private, strong HDR-like colours), 25 counters | 20 | 5 | 0 |
| Real 3439x1439 ultrawide capture (public), 27 counters | 26 | 1 | 0 |
| The captures above and the public samples resized to 1100-2880, some brightened: simulated, not real captures | about 2,900 | - | 0 |

The rule's limits were set with the real 4K capture and the resized samples in view; only the ultrawide capture was kept apart until the end. "21.6K" counters have not been seen on a real capture at these heights, nor has a real 5120x2160 one.

Wealth shows a notice after a read at these heights (`new-size.ts`): the reading is new, compare the counts, report a wrong one on Discord. LazyPoe2 neither saves nor sends the image.

## Refresh
One click on Refresh = one screen read, with no timer and no retry (`refresh.ts`). The league is the one of the options (`prices.league`, "" = the current softcore league). The tab read is the one the user says is open in the game; a Refresh sends nothing to the game. If the read, the layout check or the prices fail, nothing is saved.

Our windows are not hidden for the read: `wealth.rs` leaves the visible ones out of screen captures (`SetWindowDisplayAffinity`, `WDA_EXCLUDEFROMCAPTURE`, Windows 10 2004 or later) for about 0.1 s, then restores them, errors included. A screen recorder misses them during that time too. The game must be running and not minimized; it doesn't need the focus. `cargo test wealth -- --ignored` checks this with real windows.

## History (`history.ts`)
Local WebView storage, key `lazypoe2-wealth-v2`, last 200 points. A point holds the tab just read, the latest reading of the league's other tabs, and the prices of that moment: totals are in divines at each point's archived rates and are never recomputed. Unreadable counters and missing prices are left out of the total and counted next to it. Abbreviated counters ("21.6K") count for their lower bound. Tabs are read at different times: something moved between two tabs can be counted twice until both are read again.

Removing a tab deletes its readings from every point, and the points that held nothing else.

The first format (`lazypoe2-wealth-v1`: profiles, modes, surveys) is converted once (`migrate.ts`). Its entry is never written to: it stays as the copy of the old data, until "Delete all". A tab removed afterwards is therefore still in that old copy. All profiles of a league come together; an unfinished survey becomes a point like the others.

## Divines per hour (`played.ts`)
Gain between the last reading and the same tab's previous one, divided by the time played between them. With one tab, that is the previous Refresh; with several, only the tab just read is compared, as the others didn't change. Only counters readable and priced in both readings are compared. Prices are each point's own, so a price change is part of the gain.

The time comes from a `PlayedSource`. The only one today reads the game's answers to `/played` in the end of `Client.txt` (`played.rs`, read-only, only those lines): `2026/12/13 20:50:08 166149328 3ef23181 [INFO Client 13532] : You have played for 1 day, 6 hours, 48 minutes, and 50 seconds.` Checked in an English client only; other languages are not recognized. The log is looked for in the game's own install folder and in Steam's libraries.

`/played` is typed by the user, or sent by the "Send /played" button. That button is off by default, with its own switch in Options → Chat commands: it opens the chat, pastes the command and sends it, like `/hideout`. One click sends the fixed command once (`send_played` takes no text): the game is brought to the front, checked to be there and to be the game's own program, and nothing is typed otherwise. There is no retry. It then waits up to 5 seconds for a new answer in the log, and never reads the screen. Refresh is a separate click and never sends it. If the game's chat is already open with text in it, that text is sent instead, as with `/hideout`.

The answer doesn't name the character. Another one is recognized when the time goes down or grows faster than the clock, at any answer since the previous reading; another character whose time happens to fit would not be. "—" with its reason is also shown for: no answer in the 2 minutes before the Refresh, the same answer as before, no time played, or a period too short for the answers' delay (over 10 % of it).

## Recognized empty fixed slots
Fixed identities remain known even when unreadable. A separate conservative matcher compares slot-specific grey empty placeholders from the pinned public reference samples, including their counter region. Only a close visual match produces exact zero. Missing OCR, darkness alone, masks and unmatched placeholders remain unknown. Public samples provide 15 templates (some share the same slot); this is not complete empty-state coverage of all 37 fixed identities. The 14 flexible slots and crafting target are filtered from reader output and coverage, while their frames may assist layout validation. Empty known counters do not need a quote to be classified as known; unavailable unit prices remain unavailable. Comparisons still exclude unknown-to-zero transitions from comparable exact quantities.

`icons.json` holds the paths of the 37 icons on the official CDN (`node scripts/wealth-icons.mjs`, from the trade site's data).
