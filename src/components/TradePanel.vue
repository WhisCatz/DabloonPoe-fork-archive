<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
import { roleOf, tierClass } from "../glass";
import { readable } from "../readable-color";
// Price check in the overlay: the item as rows to tick (defences or DPS, totals, implicits,
// prefixes, suffixes), each with its lowest value, pre-ticked by tier. The cheapest listings are
// searched on the trade site (addresses GGG doesn't document), without a login unless Travel to hideout is on; one click opens the same search in
// the browser.
import { latestSearch } from "../item/latest-search";
import { instantBuyoutFromSearch } from "../item/listing-sale-type";
import { withPriceCurrency, filterListingCurrencies, SEARCH_PRICE_CURRENCIES, fetchBoundedBatches, hasListingPrice } from "../item/listing-currency-filter";
import { isOwnAccount, toListing, type Listing } from "../item/trade-listing";
import TradeListings from "./TradeListings.vue";
import { gradeColourOf, itemGrades, itemVerdict, type ItemRules } from "../item/item-rules";
import { tiersTooltip } from "../item/tiers-tooltip";
import { currentModTiers } from "../item/possible-mods";
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { modData } from "../mod-data";
import { t } from "../i18n";
import { LEAGUE_UNKNOWN } from "../league";
import type { ParsedItem } from "../item/parser";
import {
  DEFAULT_TRADE_OPTIONS,
  GEM_STATES,
  ITEM_STATES,
  presetPicks,
  SALE_TYPES,
  UNKNOWN_BASE,
  tradeQuery,
  tradeRows,
  tradeUrl,
  type Picks,
  type Preset,
  type RowGroup,
  type TradeOptions,
  type TradeRow,
  startRarity,
  startStates,
  type ItemStates,
  type SearchRarity,
} from "../item/trade";
import { startFromPriceCheck, type ItemStart } from "../item/advanced-trade";
import { debugLog } from "../debug";
import { currencyName, errorText } from "../item/listing";

const props = defineProps<{
  item: ParsedItem;
  options?: Partial<TradeOptions>;
  league: string;
  /** Item check rules with points: each listing gets its gear score. */
  rules?: ItemRules;
  /** The item check's rules (its tier marks), for the title bar or border colour. */
  gradeRules?: ItemRules;
  /** The gear score verdicts, for this item's own score (undefined: the score is off). */
  ownLevels?: { min: number | null; max?: number | null; label: string; color?: string; listing?: string }[];
  /** Verdicts the listings are coloured by (undefined: not coloured). */
  scoreLevels?: { min: number | null; max?: number | null; label: string; color?: string; listing?: string }[];
}>();
const emit = defineEmits<{ back: [];
  /** Advanced Trading, from this search as it is ticked now. */
  advanced: [start: ItemStart]; layout: []; frame: [colours: { grade?: string; score?: string } | null] }>();

// This item's own gear score and verdict, and its colours for the title bar or border, as in the
// item view.
const ownScore = computed(() => (props.ownLevels && props.gradeRules ? itemVerdict(props.item, modData, props.gradeRules, props.ownLevels) : undefined));
const ownGrade = computed(() => (props.gradeRules ? gradeColourOf(itemGrades(props.item, modData, props.gradeRules)) : undefined));
watch(
  () => ({ grade: ownGrade.value, score: ownScore.value?.verdict?.color }),
  (colours) => emit("frame", colours),
  { immediate: true, deep: true },
);
onUnmounted(() => emit("frame", null));

const opts = computed<TradeOptions>(() => ({ ...DEFAULT_TRADE_OPTIONS, ...props.options }));
const found = computed(() => tradeRows(props.item, modData));
const sameBase = ref(opts.value.sameBase);
/** Only items needing at most this item's character level (levelling gear). */
const maxRequiredLevel = ref(false);
const useItemLevel = ref(false);
const itemLevelInput = ref(String(props.item.itemLevel ?? ""));
const minimumItemLevel = computed(() => {
  const n = Number(itemLevelInput.value);
  return useItemLevel.value && Number.isInteger(n) && n >= 1 && n <= 100 ? n : undefined;
});
/** The level searched: the item's at first, changed by the user. */
const levelLimit = ref(props.item.requiredLevel ?? 1);
function setLevelLimit(text: string) {
  const n = Math.round(Number(text));
  if (Number.isFinite(n) && n >= 1) levelLimit.value = Math.min(n, 100);
  maxRequiredLevel.value = true;
}
/** The rarity searched: as the options say at first ("any": every rarity but unique). */
const rarity = ref<SearchRarity>(startRarity(props.item, opts.value.rarityFilter));
/** Corrupted, Mirrored, Sanctified, Fractured: with or without at first, changed by the user. */
const states = ref<ItemStates>(startStates());
const preset = ref<Preset>("similar");
const picks = ref<Picks>({});

function apply(p: Preset) {
  preset.value = p;
  picks.value = presetPicks(found.value, p, { ...opts.value, sameBase: sameBase.value });
}
// A new item: back to the options' defaults.
watch(
  found,
  () => {
    sameBase.value = opts.value.sameBase;
    maxRequiredLevel.value = false;
    useItemLevel.value = false;
    itemLevelInput.value = String(props.item.itemLevel ?? "");
    rarity.value = startRarity(props.item, opts.value.rarityFilter);
    states.value = startStates();
    levelLimit.value = props.item.requiredLevel ?? 1;
    apply("similar");
  },
  { immediate: true },
);
// Height changes only when a row is ticked or unticked (its slider shows): not on each value typed or slid.
watch(
  () => Object.entries(picks.value).filter(([, p]) => p.checked).map(([k]) => k).join(),
  () => nextTick(() => emit("layout")),
);

const GROUPS: { id: RowGroup; title: string }[] = [
  { id: "weapon", title: "Weapon" },
  { id: "defence", title: "Defences" },
  { id: "total", title: "Totals" },
  { id: "socket", title: "Sockets" },
  { id: "implicit", title: "Implicit" },
  { id: "prefix", title: "Prefixes" },
  { id: "suffix", title: "Suffixes" },
  { id: "unique", title: "Modifiers" },
  { id: "enchant", title: "Enchantments" },
  { id: "skill", title: "Granted skills" },
  { id: "rune", title: "Runes" },
];
const groups = computed(() =>
  GROUPS.map((g) => ({ ...g, rows: found.value.rows.filter((r) => r.group === g.id) })).filter((g) => g.rows.length),
);

/** A modifier's tier; for a total, a defence or a DPS, the tiers of the modifiers in it (best first). */
function tiersOf(r: TradeRow): number[] {
  if (r.tier) return [r.tier];
  const tiers = (r.parts ?? []).map((k) => found.value.rows.find((x) => x.key === k)?.tier).filter((t): t is number => !!t);
  return [...new Set(tiers)].sort((a, b) => a - b);
}

const labelOf = (r: TradeRow) => found.value.rows.find((x) => x.key === r.key)?.label ?? r.key;
/** "counted in Evasion Rating", for a modifier searched through a total or a defence. */
const countedIn = (r: TradeRow) =>
  r.partOf?.length ? t("Counted in {totals}", { totals: r.partOf.map((k) => t(labelOf({ key: k } as TradeRow))).join(", ") }) : "";
/** Every tier of each of the item's modifiers (as in the item view), for the rows' hover text. */
const modTiers = computed(() => currentModTiers(props.item, modData));
/** A modifier row's hover text: what it's counted in, then every tier of its family. */
function rowTitle(r: TradeRow): string {
  const m = /^m(\d+)l/.exec(r.key);
  const index = m ? Number(m[1]) : -1;
  const tiers = index >= 0 ? tiersTooltip(props.item, modTiers.value[index], props.item.mods[index]?.tier) : "";
  return [countedIn(r), tiers].filter(Boolean).join("\n\n");
}

/** A total or a defence shows its value; a modifier line already has it. */
const isComputed = (r: TradeRow) => r.group === "weapon" || r.group === "defence" || r.group === "total" || r.group === "socket";
const shownValue = (r: TradeRow) => (Number.isInteger(r.value) ? r.value : r.value.toFixed(1));

/** Slider bounds: the tier's roll range, or half the value up to the value. */
function bounds(r: TradeRow): [number, number] | null {
  // A negative roll with its range ("-13(-15--10)%"): a slider too; a "reduced" line: none.
  if (r.flag || (r.value <= 0 && !(r.negative && r.range))) return null;
  const min = picks.value[r.key]?.min ?? r.value;
  if (r.range) return [Math.min(r.range[0], r.value, min), Math.max(r.range[1], r.value)];
  return [Math.min(Math.floor(r.value / 2), min), Math.ceil(r.value)];
}
const step = (r: TradeRow) => (r.group === "socket" ? 1 : Math.abs(r.value) < 10 ? 0.1 : 1);

function toggle(r: TradeRow) {
  const p = picks.value[r.key];
  picks.value[r.key] = { ...p, checked: !p.checked };
}
/** The lowest or highest value searched (empty: no bound). Typing one ticks the row. */
function setBound(r: TradeRow, bound: "min" | "max", raw: string) {
  const n = raw.trim() === "" ? undefined : Number(raw.replace(",", "."));
  picks.value[r.key] = { ...picks.value[r.key], [bound]: Number.isFinite(n) ? n : undefined, checked: true };
}

/** How far the slider's handle is, for the coloured part of its bar ("40%"). */
function fill(r: TradeRow): string {
  const b = bounds(r);
  if (!b || b[1] === b[0]) return "100%";
  const v = picks.value[r.key]?.min ?? r.value;
  return `${Math.min(100, Math.max(0, ((v - b[0]) / (b[1] - b[0])) * 100))}%`;
}

/** Ticks or unticks every row at once, values kept. */
function tickAll(on: boolean) {
  const next: Picks = {};
  for (const r of found.value.rows) next[r.key] = { ...picks.value[r.key], checked: on };
  picks.value = next;
}

const checkedCount = computed(() => found.value.rows.filter((r) => picks.value[r.key]?.checked).length);
const saleLabel = computed(() => t(SALE_TYPES.find((s) => s.id === opts.value.saleType)?.label ?? ""));
const priceCurrency=ref("");
const excludedCurrencies=ref<string[]>([]);
/** The list of currencies to hide, unfolded. */
const excluding = ref(false);
function toggleExclusions() {
  excluding.value = !excluding.value;
  nextTick(() => emit("layout"));
}
const exclusionChoices=["chance","regal","alch","aug","transmute","vaal","chaos","exalted","divine"];

const currentQuery = () =>
  withPriceCurrency(tradeQuery(found.value, picks.value, { ...opts.value, sameBase: sameBase.value, rarity: rarity.value, states: states.value, minItemLevel: minimumItemLevel.value, maxRequiredLevel: maxRequiredLevel.value ? levelLimit.value : undefined }, props.item),priceCurrency.value);

defineExpose({ search });
/** An item whose base and kind are unknown, or no league yet: says so, and no search is sent. */
function refused(): boolean {
  if (found.value.searchable && props.league) return false;
  priceError.value = t(found.value.searchable ? LEAGUE_UNKNOWN : UNKNOWN_BASE);
  nextTick(() => emit("layout"));
  return true;
}
/** Opens the search on the trade site, in the browser. */
async function search() {
  if (refused()) return;
  const query = currentQuery();
  debugLog(`price check search in ${props.league}: ${JSON.stringify(query)}`);
  await openUrl(tradeUrl(query, props.league));
}

// Prices: the same search, sent from the app to the trade site, cheapest first.
type SearchResults = { id: string; total: number; ids: string[]; fetched: number; listings: Listing[]; query: string; currency: string; exclusions:string[]; currencyHidden:number; unpriced:number };
const results = ref<SearchResults | null>(null);
const loading = ref(false);
const priceError = ref("");
/** The ticks changed since the prices were searched. */
const stale = computed(() => !!results.value && (results.value.query !== JSON.stringify(currentQuery()) || JSON.stringify(results.value.exclusions)!==JSON.stringify(excludedCurrencies.value)));

/** The currency choices changed since then: the line under them says what to press. */
const currencyStale = computed(() => !!results.value && (results.value.currency !== priceCurrency.value || results.value.exclusions.join() !== excludedCurrencies.value.join()));

async function fetchMore() {
  const r = results.value;
  if (!r) return;
  const next = r.ids.slice(r.fetched, r.fetched + 10);
  if (!next.length) return;
  loading.value = true;
  try {
    const raw = await invoke<any[]>("trade_fetch", { searchId: r.id, ids: next });
    // Another item's search started meanwhile: this reply is no longer wanted.
    if (results.value !== r) return;
    r.fetched += next.length;
    const candidates=raw.filter(x=>x && !isOwnAccount(x.listing?.account?.name??"", opts.value.account));
    r.unpriced+=candidates.filter(x=>!hasListingPrice(x)).length;
    const filtered=filterListingCurrencies(candidates.filter(hasListingPrice),r.exclusions,x=>x.listing.price.currency);
    r.currencyHidden+=filtered.hidden;
    r.listings.push(
      // The immutable context of this result set, not message presence or live settings.
      ...filtered.kept.map((x) => toListing(x, instantBuyoutFromSearch(r.query))),
    );
  } catch (e) {
    if (results.value === r) priceError.value = errorText(e);
  } finally {
    if (results.value === r) loading.value = false;
    nextTick(() => emit("layout"));
  }
}

/** Counts the searches: a newer one (another item) makes the replies of older ones obsolete. */
const runSearch = latestSearch();
async function searchPrices() {
  if (refused()) return;
  const query = currentQuery();
  const currency = priceCurrency.value;
  const exclusions=[...excludedCurrencies.value];
  await runSearch(
    () => invoke<{ id: string; total: number; result: string[] }>("trade_search", { league: props.league, query }),
    async (r) => {
    results.value = { id: r.id, total: r.total, ids: r.result ?? [], fetched: 0, listings: [], query: JSON.stringify(query),currency,exclusions,currencyHidden:0,unpriced:0 };
    // The reactive copy, the one results.value gives back: compared below.
    const res = results.value;
    // The listings chosen in the options: 10 a request.
    const wanted = opts.value.listings === 20 ? 20 : 10;
    // Own/excluded listings may take room; reuse the existing three-batch ceiling.
    await fetchBoundedBatches(()=>results.value===res && res.listings.length<wanted && res.fetched<res.ids.length && !priceError.value,fetchMore);
    if (results.value === res) res.listings.splice(wanted);
    },
    { loading: (value) => { loading.value = value; }, error: (error) => { priceError.value = error ? errorText(error) : ""; } },
  );
  nextTick(() => emit("layout"));
}
// Each new item: its prices searched once, right away (two requests).
onUnmounted(() => { runSearch.invalidate(); results.value = null; });
watch([found, () => props.league], () => {
  runSearch.invalidate();
  loading.value = false;
  results.value = null;
  searchPrices();
}, { immediate: true });

</script>

<template>
  <section class="trade">
    <header class="head item-head">
      <h2>{{ item.name ?? item.baseLabel ?? item.baseType }}</h2>
      <p class="meta">{{ t("Price check") }} · <template v-if="league">{{ league }} · </template>{{ saleLabel }}</p>
    </header>
    <p v-if="ownScore" class="pane own-score" :style="{ color: readable(ownScore.verdict?.color ?? 'var(--muted)') }">
      <b>{{ t("Gear score") }} {{ ownScore.total }}</b><template v-if="ownScore.verdict"> · {{ t(ownScore.verdict.label) }}</template>
    </p>

    <div class="tools">
    <p class="pane craft-row">
      <button type="button" class="craft-open trading-open" @click="emit('advanced', startFromPriceCheck(item, found, picks, currentQuery()))"><AppIcon name="search" /> {{ t("Advanced Trading") }}</button>
      <span>{{ t("Every filter of the trade site, from this search.") }}</span>
    </p>
    </div>
    <div class="pane presets">
      <button :class="{ active: preset === 'similar' }" :title="t('The good tiers, values a bit lowered (Options → Price check)')" @click="apply('similar')">
        {{ t("Similar") }}
      </button>
      <button :class="{ active: preset === 'exact' }" :title="t('Every modifier, at its exact value')" @click="apply('exact')">{{ t("Exact") }}</button>
      <button :class="{ active: preset === 'base' }" :title="t('Nothing ticked: the base alone')" @click="apply('base')">{{ t("Base only") }}</button>
      <button class="all" @click="tickAll(true)">{{ t("Tick all") }}</button>
      <button @click="tickAll(false)">{{ t("Untick all") }}</button>
    </div>
    <div class="pane filters">
    <label v-if="!found.unique && found.category && found.resolved" class="check base">
      <input v-model="sameBase" type="checkbox" />
      {{ t("Only {base}", { base: found.base }) }}
    </label>
    <label v-if="!found.unique" class="check base" :title="t('Only items of this rarity, as on the trade site')">
      {{ t("Rarity") }}
      <select v-model="rarity" class="rarity">
        <option value="any">{{ t("Any rarity (no filter)") }}</option>
        <option value="normal">{{ t("Normal") }}</option>
        <option value="magic">{{ t("Magic") }}</option>
        <option value="rare">{{ t("Rare") }}</option>
      </select>
    </label>
    <div class="states" role="group" :aria-label="t('State of the items searched')" :title="t('The search starts with every item, whatever its state. Corrupted, Mirrored, Sanctified and Fractured items may sell at other prices: choose Yes or No to filter them.')">
      <label v-for="s in item.gem ? GEM_STATES : ITEM_STATES" :key="s.id" class="check">
        {{ t(s.label) }}
        <select v-model="states[s.id]" class="rarity">
          <option value="any">{{ t("With or without") }}</option>
          <option value="true">{{ t("Yes") }}</option>
          <option value="false">{{ t("No") }}</option>
        </select>
      </label>
    </div>
    <label v-if="!item.gem" class="check base">
      <input v-model="useItemLevel" type="checkbox" />
      {{ t("Item level minimum") }}
      <input v-model="itemLevelInput" class="level" type="number" min="1" max="100" step="1" :aria-label="t('Item level minimum')" @click.stop />
    </label>
    <p v-if="!item.gem && preset === 'base'" class="base">{{ t("For crafting bases, enable Item level minimum to exclude lower-level items.") }}</p>
    <p v-if="useItemLevel && minimumItemLevel === undefined" class="base">{{ t("Enter a whole item level from 1 to 100; no item level filter is applied.") }}</p>
    <label v-if="item.requiredLevel" class="check base" :title="t('Only items your character can use at the same level: for levelling gear.')">
      <input v-model="maxRequiredLevel" type="checkbox" />
      {{ t("Requires level") }}
      <input
        class="level"
        type="number"
        min="1"
        max="100"
        :value="levelLimit"
        @change="setLevelLimit(($event.target as HTMLInputElement).value)"
        @click.stop
      />
      {{ t("or less") }}
    </label>

    </div>

    <div v-for="g in groups" :key="g.id" class="group" :data-role="roleOf(g.id)">
      <h3 class="tab-label">{{ t(g.title) }}</h3>
      <div
        v-for="r in g.rows"
        :key="r.key"
        class="row glass-row"
        :class="{ on: picks[r.key]?.checked, lit: picks[r.key]?.checked, covered: r.partOf?.length && !picks[r.key]?.checked }"
        :title="rowTitle(r)"
      >
        <label class="line">
          <input type="checkbox" :checked="picks[r.key]?.checked" @change="toggle(r)" />
          <span class="text">
            <template v-if="isComputed(r)">{{ t(r.label) }}: <strong>{{ shownValue(r) }}</strong></template>
            <template v-else>{{ r.label }}</template>
            <span
              v-if="r.note === 'Q20'"
              class="note q20"
              :title="t('Searched at 20% quality, as the trade site counts it. The item has less quality: {now} now.', { now: Math.round((r.now ?? 0) * 10) / 10 })"
            >{{ t("at 20% quality") }}</span>
            <span v-if="r.note === 'Q20' && r.now !== undefined" class="now">{{ t("now {value}", { value: Math.round(r.now * 10) / 10 }) }}</span>
          </span>
          <span v-for="tier in tiersOf(r)" :key="tier" class="tier" :class="tierClass(tier)">T{{ tier }}</span>
          <template v-if="!r.flag">
            <input
              class="min"
              type="number"
              :step="step(r)"
              :value="picks[r.key]?.min"
              :title="t('Lowest value searched')"
              @change="setBound(r, 'min', ($event.target as HTMLInputElement).value)"
              @click.stop
            />
            <input
              class="min"
              type="number"
              :step="step(r)"
              :value="picks[r.key]?.max"
              :placeholder="t('max')"
              :title="t('Highest value searched')"
              @change="setBound(r, 'max', ($event.target as HTMLInputElement).value)"
              @click.stop
            />
          </template>
        </label>
        <input
          v-if="picks[r.key]?.checked && bounds(r)"
          class="slider"
          type="range"
          :min="bounds(r)![0]"
          :max="bounds(r)![1]"
          :step="step(r)"
          :value="picks[r.key]?.min"
          :style="{ '--fill': fill(r) }"
          @input="setBound(r, 'min', ($event.target as HTMLInputElement).value)"
        />
        <p v-if="r.target.id === 'total_augment_sockets'" class="counted">{{ t("Includes sockets with Socket-Bound Augments") }}</p>
        <p v-if="r.partOf?.length && !picks[r.key]?.checked" class="counted">{{ countedIn(r) }}</p>
      </div>
    </div>

    <p v-if="found.unknown.length" class="note-warn unknown">{{ t("Not on the trade site:") }} {{ found.unknown.join(" · ") }}</p>

    <!-- Always in sight: the currency asked for; the less used exclusions behind their button. -->
    <section class="pane payment">
      <div class="payment-row">
      <label class="check">
        {{ t("Payment currency") }}
        <select v-model="priceCurrency" class="rarity">
          <option value="">{{ t("Any currency") }}</option>
          <option v-for="id in SEARCH_PRICE_CURRENCIES" :key="id" :value="id">{{ id === "exalted_divine" ? t("Exalted or Divine") : currencyName(id) }}</option>
        </select>
      </label>
      <button type="button" :class="{ active: excludedCurrencies.length }" :aria-expanded="excluding" aria-controls="payment-exclusions" @click="toggleExclusions">
        <AppIcon :name="excluding ? 'chevron-down' : 'chevron-right'" /> {{ t("Hide currencies") }}<template v-if="excludedCurrencies.length"> ({{ excludedCurrencies.length }})</template>
      </button>
      </div>
      <p class="payment-help" :class="{ pending: currencyStale }">{{ t("Show only listings sold for the currency you choose. Press Search prices to apply a change.") }}</p>
      <div v-if="excluding" id="payment-exclusions" class="exclusions">
        <p class="payment-help choose">{{ t("Tick the currencies to hide from the prices shown here:") }}</p>
        <div class="choices">
          <label v-for="id in exclusionChoices" :key="id" class="check"><input v-model="excludedCurrencies" type="checkbox" :value="id" />{{ currencyName(id) }}</label>
        </div>
        <p class="payment-help">{{ t("Hidden currencies are left out of the first 30 listings at most, so fewer prices may show. The Trade site button only applies the payment currency.") }}</p>
      </div>
    </section>
    <footer class="actions">
      <button class="primary" :disabled="loading" @click="searchPrices">
        {{ loading ? t("Searching…") : t("Search prices") }} ({{ checkedCount }})
      </button>
      <button :title="t('Search on the trade site (opens your browser)')" @click="search">{{ t("Trade site") }} <AppIcon name="external-link" /></button>
      <button @click="emit('back')">{{ t("Back to the mods") }}</button>
    </footer>

    <section v-if="results || priceError" class="prices">
      <p v-if="priceError" class="error note-bad">{{ priceError }}</p>
      <template v-if="results">
        <p class="total">
          {{ t("{n} results", { n: results.total.toLocaleString() }) }}
          <span v-if="results.unpriced"> · {{ t("{n} fetched listings had no usable price and were omitted.", { n: results.unpriced }) }}</span>
          <span v-if="results.exclusions.length"> · {{ t("{shown} shown · {hidden} currency-excluded · {fetched} IDs fetched. Filtered market total unavailable; bounded results may be partial.", { shown: results.listings.length, hidden: results.currencyHidden, fetched: results.fetched }) }}</span>
          <span v-if="stale" class="stale">· {{ t("ticks changed: search again") }}</span>
        </p>
        <TradeListings
          v-if="results.listings.length"
          :listings="results.listings"
          :league="league"
          :query="currentQuery"
          :rules="rules"
          :item-class="item.itemClass"
          :score-levels="scoreLevels"
          @layout="emit('layout')"
          @error="(text) => (priceError = text)"
        />
      </template>
    </section>
  </section>
</template>

<style scoped>
.trade { display: flex; flex-direction: column; gap: 0.25em; }
.item-head { margin: 0; }
h2 { font-size: calc(var(--u) * 1.3); line-height: 1.12; }
p { margin: 0; }
.meta { margin-top: 0.15em; font-size: calc(var(--u) * 0.87); line-height: 1.2; }
.own-score { padding-block: 0.2em; }
.tools { display: grid; grid-template-columns: 1fr 1fr; gap: 0.25em; }
.craft-row { padding: 0.35em 0.45em; color: var(--text2); font-size: calc(var(--u) * 0.84); line-height: 1.2; }
.craft-row > span { display: block; padding: 0.25em 0.35em 0; }
.craft-open { display: block; width: 100%; text-align: left; padding-block: 0.22em; }
.presets { display: flex; flex-wrap: wrap; gap: 0.25em; padding: 0.25em 0.45em; }
.presets button.all { margin-left: auto; }
/* Two columns of filters: a tick or a list, and its box. */
.filters { display: grid; grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr); gap: 0.18em 0.9em; align-items: center; padding: 0.35em 0.65em; }
.filters .states { display: contents; }
.filters p { grid-column: 1 / -1; color: var(--warn); font-size: calc(var(--u) * 0.87); }
.check { min-width: 0; font-size: calc(var(--u) * 0.9); line-height: 1.2; }
.filters select { flex: 0 1 auto; min-width: 0; margin-left: auto; padding-block: 0.1em; font-size: calc(var(--u) * 0.87); }
.check .level { width: 3em; padding: 0.1em 0.3em; text-align: center; }
.group { display: flex; flex-direction: column; gap: 0.15em; }
.group .tab-label + .row { margin-top: -0.15em; }
.row { padding: 0.12em 0.45em 0.12em 0.55em; }
.line { display: flex; align-items: center; gap: 0.4em; cursor: pointer; }
.text { flex: 1; min-width: 0; color: var(--text2); font-size: calc(var(--u) * 0.94); line-height: 1.18; }
.row.on .text { color: var(--current-mods-lit); font-weight: 600; }
.text strong { color: var(--text); }
/* Already counted in a total: hatched, and said under it. */
.row.covered { background: repeating-linear-gradient(135deg, transparent 0 8px, color-mix(in srgb, var(--lead-solid) 36%, transparent) 8px 10px), color-mix(in srgb, var(--role) var(--glass), transparent); }
.note { margin-left: 0.3em; }
.note.q20 { padding: 0.05em 0.45em; border-radius: 0.4em; background: var(--field); color: var(--accent); font-size: calc(var(--u) * 0.82); cursor: help; white-space: nowrap; }
.now { margin-left: 0.3em; font-size: calc(var(--u) * 0.84); white-space: nowrap; }
.row .tier { height: 1.85em; min-width: 1.85em; }
.row .tier.t1 { height: 1.55em; min-width: 1.55em; }
.tier + .tier { margin-left: -0.15em; }
.min { flex: none; width: 4em; padding: 0.08em 0.4em; text-align: right; }
.slider { --bar: var(--price-bars); display: block; width: calc(100% - 1.75em); height: calc(var(--u) * 0.85); margin: 0 0 0.1em 1.75em; }
.counted { margin: -0.1em 0 0.1em 1.95em; font-size: calc(var(--u) * 0.82); line-height: 1.15; color: var(--text2); }
.payment { padding: 0.4em 0.75em; }
.payment-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3em 0.6em; }
.payment-help { margin-top: 0.25em; color: var(--text2); font-size: calc(var(--u) * 0.84); line-height: 1.22; }
.payment-help.pending { color: var(--warn); font-weight: 600; }
.choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5em, 1fr)); gap: 0.2em 0.6em; margin: 0.3em 0; }
.unknown { font-size: calc(var(--u) * 0.84); }
.actions { display: flex; gap: 0.25em; }
.actions button { padding-block: 0.5em; }
.actions .primary { flex: 1; font-size: calc(var(--u) * 1.03); padding-block: 0.4em; }
.prices { display: flex; flex-direction: column; gap: 0.2em; }
.prices .total { padding: 0.15em 0.9em 0; font-weight: 700; }
.prices .stale { color: var(--warn); }
</style>
