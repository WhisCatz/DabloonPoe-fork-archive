<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
// Help page of the main window ("?" in the title bar): each feature, its shortcut (as set in the
// options) and how to use it, in a few steps.
import type { IconName } from "../icons";
import { computed } from "vue";
import { t } from "../i18n";
import type { Binding, Settings } from "../settings";

const props = defineProps<{ settings: Settings | null }>();
const emit = defineEmits<{ openOptions: [] }>();

interface Section {
  icon: IconName;
  title: string;
  /** The feature's shortcut, if it has one. */
  key?: Binding;
  steps: string[];
}

/** "Alt + V", or a placeholder when the shortcut isn't set. */
const keyLabel = (b?: Binding) => (b?.code ? b.label : t("(no key set)"));

const sections = computed<Section[]>(() => {
  const s = props.settings;
  const k = s?.shortcuts;
  const mod = keyLabel(k?.modCheck);
  const list: (Section | false)[] = [
    { icon: "palette", title: "Theme", steps: [t("Choose Stained glass (default), Slate and gold (sober: dark stone, thin gold lines), Amethyst and gold, or Minimal in Options > Language and window. The theme is saved for all windows; screen note styles and the colours you chose are preserved.")] },
    { icon: "notebook-pen", title: "Notepad", key: k?.notepad, steps: ["Give each note a title to recognize it in Notepad (untitled notes show as Note 1, Note 2…); tick Show title on screen note to add it as a header on the screen note. Choose plain text, bullets or tasks with a priority per line. Show screen note keeps it visible; while the main menu is focused, drag it to move it, or drag its edges or bottom-right corner to resize it (each note keeps its own size). Otherwise the whole note is locked and clicks pass through. Edit tasks and style in Notepad, or double-click an unlocked screen note to open it there; Hide screen note, the × on an unlocked screen note, or Delete removes it from the screen; only Delete, once confirmed, erases it from Notepad.","Open Notepad from the main window or assign its shortcut in Options → Shortcuts; no key is assigned by default.","Choose title, format and screen style under New text, then choose Save text. Background opacity is always available; new notes start at 0 (transparent background, visible text). Cancel discards unsaved changes. Edit text updates an entry; Delete asks for confirmation, then removes it. Saved entries persist locally on this device.","Copy puts the exact saved text on the clipboard. You can prepare regex rules with poe.re; Notepad never runs regex automatically or sends text to the game."].map(step => t(step)) },
    {
      icon: "coins", title: "Wealth",
      steps: [
        "Send /played sends the existing command once and waits up to 5 seconds for Client.txt. Wealth returns with success or an error while the game remains in front; Refresh stays a separate click.",
        "Closing, minimizing or leaving Wealth cancels the automatic return. Switching to another application prevents focus being taken: reopen Wealth manually to see the result. A late answer never reopens it or sends another command.",
        "The game window can be 1080 to 2880 px high, 4K and ultrawide included. An amount that can't be read for certain, often over bright item art, is shown as unreadable and left out of the total. Except at 1080 and 1440, empty slots are shown as unreadable too.",
        "The history keeps the last 200 readings of each league, on this PC only. Past that, the oldest reading of that league is removed; other leagues keep theirs.",
      ].map((step) => t(step)),
    },
    {
      icon: "search",
      title: "Mod check",
      key: k?.modCheck,
      steps: [
        "In game, hover an item and press {key}: the overlay shows its prefixes and suffixes with their tiers, and every modifier that can still roll.",
        "Click a currency in the bar on the right (Exalted, Chaos, essences, Abyssal bones…) to see what it can add or remove. Some have versions (Greater, Perfect) and omens.",
        "Your tier rules colour the modifiers: click a modifier to mark its tiers ★ good, ⚠ fair or ⛔ low, for every item or only this item type.",
      ].map((step) => t(step, { key: mod })),
    },
    {
      icon: "hammer",
      title: "Reforging (Forgemarks, Bloodvials)",
      steps: [
        "In the mod check, click the Reforging icon in the currency bar: only the materials your item can use show.",
        "Pick Forgemark, Greater, Perfect, Upgrading or Bloodmark: the modifiers you can mark are struck through, and the lists show what reforging can turn them into.",
      ].map((step) => t(step)),
    },
    {
      icon: "hammer",
      title: "Advanced Crafting",
      key: k?.advancedCrafting,
      steps: [
        "Open it with the hammer button on an item, with the Advanced Crafting button of its price check, or with its own shortcut: it has none until you choose one in Options → Shortcuts.",
        "Open a family or search a method. ✓ works on the item as it is now, ? depends on something the copy doesn't say, ✗ doesn't work and says why.",
        "Pick a method, its omens, then the result: the simulated item changes and the next methods follow it. Undo last step, Reset to the copied item, and the total cost are beside it.",
        "Two opposite omens can't be active together: the last one clicked stays. An omen that would do nothing on the item is greyed out, says why and isn't counted in the cost.",
        "When a method removes or changes a modifier, click that modifier on the item to mark it, then pick the result that takes its place. Click it again to unmark it.",
        "An amulet: open Instilling, search a passive skill by name or effect, or place three Liquid Emotions in order to see what they give. Its emotions and their total price are shown, then Add this step puts it on the simulated amulet, in the place of the one already there.",
        "Some results are yours to enter, and say so: which socketed augment is replaced, what a Vaal Orb did that LazyPoe2's data doesn't have, the tier a resistance Flux gave.",
        "After a quality change, Armour, Evasion Rating, Energy Shield and physical damage are recalculated, as long as no modifier changed before it.",
        "What the steps added or changed on the simulated item is lit, with a tag: Added, Upgraded, Rerolled… The modifiers of the copied item keep their colour.",
        "Method 1 (experimental): choose the modifiers you want, BIG MOD 1 and 2 first, then Guide me. It reads the item as it is, says the next step of the chart, why, and what to do if it fails. Open this step prepares its currency and omens; add the result you got, or copy the item again. The goal stays while the item is open, but isn't part of a saved craft.",
        "Saved crafts, at the top: Save keeps the item, every step and what you marked, under a name. Open one to go on with it, without copying the item again; its cost follows the current prices. With no item under the cursor, the shortcut opens this list.",
        "It is a simulation: nothing is done in the game. Where the rules, the chances or the results aren't known, it says so and stops instead of guessing.",
      ].map((step) => t(step)),
    },
    {
      icon: "search",
      title: "Advanced Trading",
      key: k?.advancedTrading,
      steps: [
        "Open it with the Advanced Trading button of a price check, or with its own shortcut: it has none until you choose one in Options → Shortcuts. With no item under the cursor, the shortcut opens an empty search.",
        "Fill the sections as on the trade site, or type in Find a filter or a modifier. The item's own value is beside a filter: click it to search at least that. Active filters are listed at the top: click one to remove it.",
        "Modifiers go in groups: And, Not, If, Count or a weighted sum. Untick a modifier, a group or a section to keep it without applying it.",
        "Press Search: 10 listings come, then 10 more on each click, up to the 100 the trade site gives. Bulk exchange searches currency and other items sold in quantity.",
        "Saved trades, at the top: Save keeps the whole form under a name. Open one to fill the form again; nothing is searched until you press Search. The league is the one of your options, unless you had chosen another one in the form.",
        "Trade site opens the same search in your browser. Live search and weighted sums only work there, with your login.",
      ].map((step) => t(step)),
    },
    {
      icon: "coins",
      title: "Price check",
      key: k?.tradeSearch,
      steps: [
        "Hover an item and press {key}: its modifiers show as rows, the best ones already ticked.",
        "Untick a row, move a slider or type a value, then search: the cheapest offers show in the overlay.",
        "Corrupted, Mirrored, Sanctified, Fractured: the search leaves none out at first, whatever the state of your item. To keep only these items, or leave them out, choose Yes or No in the lists.",
        "Enchantments and instilled passive skills have their own rows, unticked at first: tick one to search for it.",
        "The item's sockets have their own rows too, unticked at first. The copy doesn't say if one holds a Socket-Bound augment: the total counts those, Augmentable Sockets doesn't.",
        "Currency, runes, essences, fragments…: their poe.ninja price with the last 7 days, and the exchange's sellers.",
        "When a poe.ninja category doesn't answer, the others still show. Options → Prices names the missing ones, asked for again later: an item without a price isn't worth zero.",
      ].map((step) => t(step, { key: keyLabel(k?.tradeSearch) })),
    },
    {
      icon: "globe",
      title: "Trade site",
      key: k?.tradeSite,
      steps: [t("Hover an item and press {key}: the same search opens on the official trade site, in your browser.", { key: keyLabel(k?.tradeSite) })],
    },
    {
      icon: "house",
      title: "Travel to a seller's hideout",
      steps: [
        "Off by default, and at your own risk: read the warning and More information about this in Options → Price check. Tick the box, turn it on, then save your trade-site login.",
        "A house button then shows next to the Instant Buyout offers and the exchange's sellers. One click sends one travel request; none is sent without your click.",
        "When the trade site refuses or asks to wait, LazyPoe2 says so and doesn't try again by itself.",
        "Turn off, in the same place, removes the buttons and deletes your login from this PC.",
      ].map((step) => t(step)),
    },
    {
      icon: "map",
      title: "Map check",
      key: k?.modCheck,
      steps: [
        "Hover a waystone or a tablet and press {key}: it opens on its map check.",
        "Click a modifier to mark it ⛔ brick (your build can't run it), ⚠ dangerous or ★ wanted: the banner then tells you at a glance if the map is safe.",
      ].map((step) => t(step, { key: mod })),
    },
    {
      icon: "user",
      title: "Build profiles and backup",
      steps: [
        "Options → Build profiles: one profile per character, each with its own map marks and tier rules.",
        "Options → Backup: export your settings, or only your profiles to share them with a friend. Your account name and supporter code are left out unless you choose otherwise.",
        "Your saved crafts and trades are exported with the settings. Imported, they are added to the ones already there.",
      ].map((step) => t(step)),
    },
    !!s?.screenRead && {
      icon: "eye",
      title: "Screen read (experimental)",
      key: k?.screenRead,
      steps: [
        "Runeshape tome: open it and press {key}: each reward's price shows beside its line. The prices go as soon as you press a key, click or scroll, and after 10 seconds at most. Press {key} again to read the page again.",
        "Currency tab: open it and press {key}: the price of each stack shows in its cell, the tab's total above, for the tab's own slots (not the free ones at the bottom). “?” is an amount that can't be read for certain, “–” a currency without a price: neither is in the total.",
        "Well of Souls: hover the item so that its name shows, then press {key}: each option's tier shows. If the item isn't recognised, hover it and press {mod}, then press {key} again.",
        "It reads the screen with Windows OCR, only when you press the key: a line may now and then be missed or misread.",
      ].map((step) => t(step, { key: keyLabel(k?.screenRead), mod })),
    },
    !!s?.chatCommands && {
      icon: "house",
      title: "Go to hideout",
      key: k?.hideout,
      steps: [t("Press {key}: /hideout is typed in the game chat.", { key: keyLabel(k?.hideout) })],
    },
    {
      icon: "panels-top-left",
      title: "The overlay",
      steps: [
        "It closes when you click next to it, move the mouse away (hold {keep} to keep it), press {close} or leave the game.",
        "The pin keeps it open: then move it and resize it from its edges.",
        "The × at the top right closes it, pinned or not. Other pinned overlays stay open.",
        "Every shortcut can be changed in Options → Shortcuts, with a key or a mouse button.",
        "To have LazyPoe2 quit with the game, tick Quit LazyPoe2 when Path of Exile 2 closes in Options (off by default; it waits 10 seconds after the game closes).",
      ].map((step) => t(step, { keep: keyLabel(k?.keepOpen), close: keyLabel(k?.closeOverlay) })),
    },
  ];
  return list.filter((x): x is Section => !!x);
});
</script>

<template>
  <section class="help-page">
    <h1>{{ t("Help") }}</h1>
    <article class="pane" v-for="sec in sections" :key="sec.title">
      <h2>
        <AppIcon class="icon" :name="sec.icon" /> {{ t(sec.title) }}
        <kbd v-if="sec.key?.code">{{ sec.key.label }}</kbd>
      </h2>
      <ol>
        <li v-for="(step, i) in sec.steps" :key="i">{{ step }}</li>
      </ol>
    </article>
    <p class="more">
      <button class="link" @click="emit('openOptions')">{{ t("Open the options") }}</button>
    </p>
  </section>
</template>

<style scoped>
.help-page { color: var(--text2); }
h1 { margin: 0 0 0.5em; }
article.pane { margin-bottom: 0.25em; padding: 0.7em 1em; background: var(--pane-solid); }
h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45em; margin: 0 0 0.35em; }
.icon { width: 1.4em; text-align: center; color: var(--accent); }
ol { margin: 0; padding-left: 2.6em; }
li { margin: 0.2em 0; line-height: 1.4; }
.more { margin-top: 0.8em; }
</style>
