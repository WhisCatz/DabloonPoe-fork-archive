<p align="center">
  <img src="src-tauri/icons/128x128.png" width="96" alt="LazyPoe2 icon">
</p>

<h1 align="center">LazyPoe2</h1>

<p align="center">
  <b>A crafting and price check overlay for Path of Exile 2: hover an item, press a key, and see its tiers, what every currency can still add, and what it's worth.</b>
</p>

<p align="center">
  <a href="../../releases/latest"><img src="https://img.shields.io/badge/Download-Windows%2010%20%2F%2011-4C8DFF?style=for-the-badge&logo=windows" alt="Download"></a>
  &nbsp;
  <a href="https://discord.gg/97XVhFRtr5"><img src="https://img.shields.io/badge/Discord-Join%20us-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Join the Discord"></a>
  &nbsp;
  <a href="https://paypal.me/ANTHOINEAndy"><img src="https://img.shields.io/badge/Donate-PayPal-FF6E8C?style=for-the-badge&logo=paypal&logoColor=white" alt="Donate with PayPal"></a>
</p>

<p align="center">
  <sub>Free and open source (GPL-3.0) · English, French and Spanish · inspired by Exiled Exchange 2 · a small donation of any amount removes the donate bar (<a href="#support-the-project-">how</a>)</sub>
</p>

## Screenshots

Rendered by the actual Vue frontend of LazyPoe2 0.3.39 and 0.3.40 with a simulated backend and generic sample data. These are browser captures of the development build (the main window's title says Beta), not live game captures; items, sellers, prices and Wealth amounts are illustrative. Native window behaviour is not demonstrated here.

| Advanced Crafting | Saved crafts |
|:---:|:---:|
| ![Advanced Crafting: a pair of gloves after one simulated Greater Chaos Orb, with the added modifier in blue, the step, its cost and the omens that change it](docs/advanced-crafting-glass.png) | ![Three crafts saved by name, with their steps and cost, and buttons to open, replace, rename or delete them](docs/saved-crafts-glass.png) |

| Advanced Crafting: click the modifier to remove, then pick its replacement |
|:---:|
| ![Advanced Crafting on a pair of gloves: a modifier marked To be removed, struck through, an added one, the step and its cost, and the possible results with their tiers and chances](docs/mark-modifier-glass.png) |

| Amulet instilling: a passive skill, its three emotions and their total price |
|:---:|
| ![Instilling an amulet: the passive skill Cataclysm found by name, with its three Liquid Emotions in order, the price of each and the total](docs/instilling-glass.png) |

| Advanced Trading |
|:---:|
| ![Advanced Trading: active filters, filter sections, modifier groups and sample listings, started from a crossbow](docs/advanced-trading-glass.png) |

| Saved trades | Bulk exchange |
|:---:|:---:|
| ![Three searches saved by name in Advanced Trading, with buttons to open, replace, rename or delete them](docs/saved-trades-glass.png) | ![Bulk exchange: what I want, what I have, the options and five sample offers](docs/bulk-exchange-glass.png) |

| Stained glass (default) | Slate and gold (optional) | Minimal (optional) |
|:---:|:---:|:---:|
| ![Main window in Stained glass](docs/main-glass.png) | ![Main window in Slate and gold](docs/main-slate.png) | ![Main window in Minimal](docs/main-minimal.png) |

| Item and crafting | Price check |
|:---:|:---:|
| ![Item tiers and crafting choices](docs/item-glass.png) | ![Editable trade search with sample listings](docs/price-glass.png) |

| Theme and window options | Map check |
|:---:|:---:|
| ![Theme selector and startup options](docs/options-glass.png) | ![Waystone modifier rules](docs/map-glass.png) |

| Notepad | Screen note | Wealth |
|:---:|:---:|:---:|
| ![Notepad with a generic checklist](docs/notepad-glass.png) | ![Unlocked screen note](docs/note-glass.png) | ![Wealth with illustrative local history](docs/wealth-glass.png) |

[Features](#features) · [Download](#download) · [Getting started](#getting-started) · [FAQ](#faq) · [Release history](CHANGELOG.md)

## Game interaction and privacy

LazyPoe2 uses clipboard text, screen reading and online data rather than game memory. No third-party tool can guarantee freedom from sanctions.

- it **never reads or writes the game's memory**, injects nothing and doesn't touch network traffic;
- the normal item checks request **one item copy per key press**; optional chat commands are described below;
- it only uses the **clipboard** (the game's own item copy, read once per key press), the **Client.txt** log file (read only), online data from **the official trade site and poe.ninja** and, on manual screen reads, a **capture of the game window** (Windows OCR for Alt + B; a fixed-layout Currency reader for Wealth and for Alt + B on the Currency tab) (read only, nothing sent to the game).

The trade site's addresses that LazyPoe2 uses for prices and searches are the ones its own pages use: they are **not in [GGG's list of documented APIs](https://www.pathofexile.com/developer/docs/reference)**. LazyPoe2 only asks them when you check a price or press Search, follows the limits the site sends back, and names itself in each request.

Two optional chat commands are **off by default**, each with its own switch: F5 sends `/hideout` (your own hideout), and Wealth can offer **Send /played**. One key press or one click opens the chat, pastes the command and sends it, once.

**Travel to a seller's hideout** is optional and **off by default**: ⚠ use it at your own risk. Its button uses a part of the Path of Exile website that GGG has not documented for other apps, with your own trade-site login (POESESSID). [GGG's rules](https://www.pathofexile.com/developer/docs) forbid reverse-engineering those parts and say that breaking the rules can get the accounts of the developer and of the users closed. LazyPoe2 can't protect you from that and can't be held responsible. The safest choice is to leave it off and use the button on the official trade site. Options → Price check gives GGG's own words, with links, before you can turn it on.

## Features

**Notes, Wealth and appearance**

- **Notepad** — save local text with titles, bullet lists or tasks and per-line priorities. Copy saved content, edit it or delete it; the configurable shortcut is unassigned by default. The [poe.re](https://poe.re) link helps prepare regex; notes never execute regex or send text to the game.
- **Screen notes** — show a saved note with an optional title, font, size, text colour and background opacity. While the main menu has focus, drag or resize the note by its edges/corner, double-click to edit in Notepad, or use × to hide it. Otherwise notes lock and clicks pass through. Hiding preserves the saved note; Delete erases it, after a confirmation. A note stays on its monitor when you use several.
- **Wealth** — manually open your Currency tab, select its matching tab in Wealth and click **Refresh** once per read. Local history (the last 200 readings of each league), sortable quantities and totals use archived prices. Unknown counters and missing prices are excluded and reported; game windows from 1080 to 2880 px high are read, 4K and ultrawide included; this is a partial fixed-layout reader, not support for every stash layout or interface scale. Refresh never sends a game command. Moving currency between tabs can temporarily double-count it until both tabs are refreshed.
- **Divines per hour** — uses comparable readings and a recent `/played` answer in Client.txt (English answers currently supported). Type the command yourself, or turn on the separate Send /played option. It returns to Wealth after the answer; Refresh remains a separate click.
- **Themes** — **Stained glass** is the default; **Slate and gold** (sober: dark stone, thin gold lines), **Amethyst and gold** and **Minimal** are available under Options → Language and window. The selection persists across windows; note styles and the colours you chose stay yours.

**Crafting**

- 🔍 **Mod check** — hover an item and press **Alt + V**: prefixes and suffixes with their tier, free affix slots, and every mod that can still roll, with its tier range at the item's level. Hover a line to see every tier.
- ⚔️ **Weapon DPS** — total, physical, elemental and chaos DPS of a weapon, and its physical DPS at 20% quality.
- 🎲 **Mod chances** *(experimental)* — the chance of each possible mod, from the real spawn weights, and the odds of each tier on hover.
- 🟥 **Destructive crafts in red** — when the listed mods come at the cost of existing ones (Chaos Orb, Annulment, Alchemy on a Magic item, an essence or a bone on a full Rare), the list title turns red.
- 🪙 **Currencies** — a side bar with the basic orbs (Transmutation, Augmentation, Regal, Alchemy, Exalted, Chaos) and the others (Divine, Annulment, Fracturing, Vaal). Tick some and the lists show only what they can add; Greater and Perfect versions filter by modifier level.
- 💎 **Essences** — the essences usable on the item and the modifier each one guarantees.
- 🦴 **Abyssal bones** — the desecrated modifiers (regular and Abyssal, ◆) the Well of Souls can offer for the item, without chances: their weights are not published.
- 🔮 **Omens** — tick an omen (Sinistral, Dextral, Greater, the Abyssal lords'…) and the lists follow it.
- 🔨 **Advanced Crafting** — every crafting method in one place, by family (orbs, omens, essences, desecration, reforging, emotions, alloys, fluxes, Runeforging, catalysts, sockets, runes, corruption, gems…), with a search. Each says whether it works on the item and why not. Chain steps on a simulated copy: click the modifier to remove, choose each result (what was added is in bright blue), undo, reset, and follow the total cost. Open it with the hammer on an item or in its price check, or give it a shortcut (none by default). It is a simulation: nothing is crafted in the game, you choose each result yourself, some methods or results can't be simulated, and what isn't known is said, not guessed. Save a craft under a name to open it again later, without the item.
- 🧭 **Method 1** *(experimental)* — a guided craft inside Advanced Crafting: choose the modifiers you want and the worst tier you accept, and it tells you the next step, why, its omens, its known cost, its risk and what to do if it fails. **Open this step** prepares it in the simulation. It follows a players' chart: no result is promised, and nothing is done in the game.
- 📿 **Amulet instilling** — in Advanced Crafting, search a passive skill by name or effect and see its three Liquid Emotions, their order and the total price, or place the emotions and see what they give. The 960 recipes come from GGG's own passive tree data. The passive skill already on the amulet is read, then replaced in the simulation; no official text confirms that rule, and LazyPoe2 says so. A Corrupted, Mirrored or Sanctified amulet is refused, from player guides.
- 🔎 **Advanced Trading** — the official trade site's whole search in the overlay: type, equipment, requirements, endgame, miscellaneous and trade filters, any modifier of the site in And / Not / If / Count / Weighted groups, open prefixes and suffixes, sort orders, and the bulk exchange. It starts from the copied item or empty, searches only when you press Search, and opens the same search on the trade site. Open it from the price check, or give it a shortcut (none by default). Live search and weighted sums need a login: they run on the trade site itself. Item and modifier names are in English for now, in every language. Save a search under a name to fill the form with it again.
- 💰 **Currency prices** — a ticked currency shows its price from poe.ninja, in Exalted, Chaos and/or Divine Orbs, for the league you play (the current one by default). Prices are never searched in a guessed league.

**Maps and builds**

- 🗺️ **Map check** — copy a waystone or tablet with **Alt + V** and it opens on its map check. Click a modifier to mark it ⛔ **brick** (you can't run the map with this build), ⚠ **dangerous** or ★ **wanted**: next time, the banner tells you at a glance ("Don't run this map", "1 dangerous modifier"…). The **Crafting** and **Price** tabs are one click away. Every waystone and tablet modifier is also listed in Options → Map check, with a search.
- 🎯 **Item check** — decide which tiers you want on each modifier: ★ green (wanted), ⚠ orange (fair), ⛔ red (too low), each with a tier range ("T1 only", "T8–T9") or every tier. The overlay colours your item's modifiers and sums them up ("★ 2 good modifiers · ⛔ 1 low tier"). Click a modifier in the overlay to set its rule on the spot.
- 🏆 **Gear score** — every modifier's tier is worth points (100 for T1, 90 for T2, 80 for T3…, all yours to change, per modifier or per tier), added up at the top of the item with a verdict: **Bad**, **Good** or **Awesome gear**, with the names, colours and score ranges you choose. The price check scores every listing in its verdict's colour (highlighted, normal or dimmed, your choice), and the overlay's title bar or border can take the verdict's colour.
- ⇄ **Compare with your gear** — copy your own item in game and click **This is my gear**: other items of that slot get a **Compare** button, side by side with yours (gear score, defences, damage, totals). Saved by hand only: reading what your character wears from the game would break GGG's rules.
- 🧩 **Rules your way** — pick how rules apply: **global** (one rule per modifier for every item), **global with exceptions** (other tiers for some item types, like life on helmets), or **by item type** only. Options → Item check lists every equipment modifier, with where it rolls and a search.
- 👤 **Build profiles** — one per character: each has its own map marks and item rules, and the overlay can switch between them.
- 💾 **Backup** — Options → Backup exports your settings to a file and imports them back (another PC, a reinstall), your saved crafts and trades included, or shares only your build profiles with a friend. Your account name and supporter code are left out unless you choose otherwise.

**Price check**

- 🏷️ **Price check** — hover an item and press **Alt + F**: the overlay lists its defences (at 20% quality), weapon DPS, totals (life, resistances, attributes) and modifiers, each with its tier, ticks the best ones, and shows the 10 or 20 cheapest offers from the official trade site. Untick, move a slider or type a min / max, and search again. **Similar**, **Exact**, **Base only**, **Tick all** and **Untick all** in one click; **Trade site ↗** (or **Alt + T**) opens the same search on pathofexile.com. Enchantments, instilled passive skills and sockets have their own rows, unticked at first.
- 🚦 **No item left out by its state** — Corrupted, Mirrored, Sanctified and Fractured all start on **With or without**, whatever your item. Choose **Yes** or **No** in their lists to filter, in the price check or in Advanced Trading.
- ⚙️ **Search your way** — the listings (Instant Buyout by default), the tiers ticked (T1 to T2, or the item's best ones), totals searched by total, by modifier or both, totals always ticked (defences, resistances, life, attributes, DPS), or everything / nothing ticked at first. Your own listings are hidden from the prices once you give your account name in the options.
- 🏠 **Travel to a seller's hideout** *(optional, off by default, at your own risk: see [Game interaction and privacy](#game-interaction-and-privacy))* — a house button next to the Instant Buyout offers and the exchange's sellers. One click sends one travel request; nothing is sent without your click or tried again by itself, and it stops when the site refuses. Your login is encrypted on your PC, sent only to www.pathofexile.com, never in the logs or the exported files, and deleted when you turn it off or sign out.
- 💎 **Uniques** — the lines whose value was rolled are ticked (or all, or none), with runes and granted skills listed.
- 🪙 **Currency and stackables** — currency, essences, runes, soul cores, fragments, omens…: **Alt + V** shows the poe.ninja price for one and for the stack, its last 7 days and the volume traded; **Alt + F** also lists the currency exchange's sellers.

**Reading the screen** *(experimental, can be turned off)*

- 👁️ **Alt + B** reads the game window with Windows' own text recognition, only when you press it: on the **Runeshape tome**, each rune's poe.ninja price appears beside its line until you press a key, click or scroll (10 seconds at most; press again to read the page again); on the game's **Currency tab**, the price of each stack is written in its cell, with the total above ("?" when an amount can't be read for certain); on the **Well of Souls**, the tier of each option, for the item whose name is on screen (it is named above the tiers). If the item isn't recognised, a message says what to do. OCR can miss or misread lines; verify the item type and result before choosing.

**Everything else**

- 📌 **An overlay that stays out of the way** — it never takes the focus (the game's "mute in background" keeps the sound on), closes when you click elsewhere, move away or leave the game, and can be pinned, moved and resized. Every view has a close button (×). Its ⚙ button opens the options.
- 🎨 **Make it yours** — text size, background opacity, text colours, and which parts of the overlay are shown.
- ⌨️ **Every shortcut is configurable**, keyboard keys or mouse buttons, with modifiers, and each one can have an alternate key. They follow the letter you really type, on AZERTY, QWERTZ and other layouts.
- 📍 **A pin** keeps the main window above the game, and a **What's new** page shows once after each update.
- 🧭 Equipment, jewels, flasks, charms, waystones and tablets.
- 💬 **Tooltips that stay out of the way** — hover a line for every tier and more, in the app's own style, never over the text you're pointing at.
- ⬆️ **Updates in one click**, a log and a "Copy diagnostic info" button for bug reports.
- 🎙️ **Record a problem** — something goes wrong? Start a recording in Options → About, do it again, stop, and copy the report: it shows what LazyPoe2 did (shortcuts, the game window, the item read, what the overlay showed). Questions and reports are welcome on [Discord](https://discord.gg/97XVhFRtr5).
- 🇫🇷 **English, French and Spanish** — the interface (⚙ Options → Language, English by default), and copied-item support for French and Spanish clients. Some names or crafting explanations can remain in English; Spanish has not had a native-speaker review.
- 🪶 **Lives in the system tray**, offers opt-in Start with Windows in the installed app, opens from a hot corner or a shortcut, and only one copy runs at a time. Optional quit with Path of Exile 2 is off by default and waits 10 seconds after the game closes.
- 🔄 **Up to date without new versions** — the mod data is refreshed every day and downloaded by the app.

Craft previews cover supported currencies, quality, sockets/augments, Flux and Runeforging recipes with explicit limits. They do not predict random outcomes or fully recalculate every resulting stat; unavailable weights or results remain unknown.

The main window’s **What LazyPoe2 does** and **Detailed help** explain each workflow. Options provides search, collapsible/reorderable sections, shortcuts, profiles and backup.

Wealth’s Currency layout and recognition data derive from [greesyB/Exiled-Exchange-2-stashvalue](https://github.com/greesyB/Exiled-Exchange-2-stashvalue); see [reader details and attribution](src/wealth/README.md).

Mod data comes from [RePoE PoE2](https://repoe-fork.github.io/poe2/) (extracted from the game files), essences and mod spawn weights from [poe2db](https://poe2db.tw/) (read once a day by the data build, never by the app itself), French texts from [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2)'s data (MIT licence, built from the game and the official trade site).

## Download

Get the installer from the [**latest release**](../../releases/latest) (`LazyPoe2_x.y.z_x64-setup.exe`) and run it. No administrator rights needed.

> **"Windows protected your PC"?** The installer isn't code-signed (certificates are expensive for a free tool). Click **More info → Run anyway**.

## Getting started

1. Start LazyPoe2: an icon appears in the system tray, near the clock. Click it to open the window, and the ⚙ button for the options (tick *Start with Windows* there).
2. In Path of Exile 2, hover an item and press **Alt + V** for the mod check, or **Alt + F** for the price check (change them in the settings).
3. Click the coin button in the overlay to show the currency bar, and tick the currencies you want to use.
4. For the price check, pick your league at the top of the options, and the way it searches under *Price check*.

## FAQ

**Does it send any data?** No personal data. LazyPoe2 talks to GitHub once a day, to check for a new version (turn it off in the options, under *About*) and to download the latest mod data; to poe.ninja for prices (at most once an hour); and to the official trade site when you run a price check or press Search in Advanced Trading. They see your IP address, like any visit to these sites. If you turn on travel to a seller's hideout, your trade-site login is sent to www.pathofexile.com only: with a travel, and with the offers your price checks and searches ask for. Settings, saved crafts and saved trades are stored in `%APPDATA%\com.lazypoe2.app`.

**Will the price check get me rate-limited?** Each price check or Advanced Trading search is one search, plus one request per 10 prices; a bulk exchange search is a single request. LazyPoe2 follows the trade site's limits and tells you when to wait.

**Are the mod chances exact?** They are the game's spawn weights as published by [poe2db](https://poe2db.tw/), so they are as good as that data. A few mods have no known weight (shown as **?**), and desecrated mods have none at all, so no chance is shown for abyssal bones. For a few item classes (swords, axes, daggers, claws, flails, traps, some shields) poe2db has no weights yet: the chances use the same mods' weights on other items, and the tooltip says so. Flasks, charms and jewels have none. It's marked experimental: turn it off in ⚙ Options → Experimental if you prefer.

**Does it need an update after each game patch?** Usually not: the mod data is refreshed every day on this repository, and LazyPoe2 downloads it by itself (once a day). New versions of the app are only needed for new features.

**How do I update it?** When a new version is out, a banner appears at the top of the main window: one click downloads it from this page's releases, checks its signature, installs it and restarts, keeping your settings.

**Something went wrong, is there a log?** Yes: `lazypoe2.log` in `%LOCALAPPDATA%\com.lazypoe2.app\logs`. It stays on your PC and never grows past about 512 KB. Open it with **Open the log** in the settings. The easiest way to share it: **Copy diagnostic info**, then paste it in a [bug report](../../issues/new). It has your settings and the end of the log, but no donor name or code.

**How do I uninstall it?** From Windows' *Installed apps*, then delete the `%APPDATA%\com.lazypoe2.app` folder if you want your settings, saved crafts and saved trades gone too.

## Feedback, bugs and ideas 💬

- 🐞 **Found a bug?** [Report it here](../../issues/new), with the diagnostic info if you can.
- 💡 **Have an idea?** [Suggest it](../../issues/new).
- 💬 **Questions, or just want to share a craft?** Head to [Discussions](../../discussions).

## Support the project 💛

LazyPoe2 is free, with no ads and no tracking. If it saves you time, you can [**make a donation with PayPal**](https://paypal.me/ANTHOINEAndy), any amount helps.

**Removing the donate bar:** after a donation, you get a personal code by e-mail, at the address of your PayPal account. Click **♥ Support LazyPoe2 → I have a code** at the bottom of the window (or ⚙ Options → *About*), and enter that e-mail and the code. The bar disappears for good.

Never post your e-mail or payment details in a public issue: if your code doesn't arrive, open an issue with only your first name and the date of the donation.

## Building from source

Needs [Node.js](https://nodejs.org/) and [Rust](https://rustup.rs/).

```
npm install
npm run tauri dev      # development
npm test               # tests
npm run data           # refresh the mod data from RePoE and poe2db
npm run tauri build    # installer
```

Builds made from the public source use a placeholder key for donor codes, so codes only work in the official releases.

## Licence

[GPL-3.0](LICENSE). Path of Exile is a trademark of Grinding Gear Games. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

Interface action and navigation icons use [Lucide](https://lucide.dev), licensed under ISC, with inherited Feather icons under MIT. Both notices are included in [public/lucide-LICENSE.txt](public/lucide-LICENSE.txt) and distributed with the frontend.

The text of every window uses [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) by the Braille Institute, bundled under the SIL Open Font License 1.1: [public/atkinson-hyperlegible-next-LICENSE.txt](public/atkinson-hyperlegible-next-LICENSE.txt).

The stone of the Slate and gold theme is made from [rock_face_04](https://polyhaven.com/a/rock_face_04) and [worn_concrete_floor](https://polyhaven.com/a/worn_concrete_floor) by [Poly Haven](https://polyhaven.com), dedicated to the public domain (CC0 1.0): [public/slate-stone-LICENSE.txt](public/slate-stone-LICENSE.txt).
