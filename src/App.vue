<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { followSettingsTheme, followStoredTheme } from "./theme-sync";
import "./fonts.css";
import "./theme.css";
import "./glass.css";
import "./slate.css";
import AppTooltip from "./components/AppTooltip.vue";
import NoteView from "./views/NoteView.vue";
import MainView from "./views/MainView.vue";
import OverlayView from "./views/OverlayView.vue";
import LabelsView from "./views/LabelsView.vue";

// The overlay window loads index.html?view=overlay, the price labels index.html?view=labels.
const view = new URLSearchParams(window.location.search).get("view");
const isOverlay = view === "overlay";

// Screen notes may not read the settings nor listen to app events (capabilities/notes.json).
let releaseTheme: (() => void) | undefined;
let disposed = false;
onMounted(async () => {
  if (view === "note") { releaseTheme = followStoredTheme(); return; }
  releaseTheme = await followSettingsTheme(() => disposed);
});
onUnmounted(() => { disposed = true; releaseTheme?.(); });
</script>

<template>
  <NoteView v-if="view === 'note'" />
  <LabelsView v-else-if="view === 'labels'" />
  <OverlayView v-else-if="isOverlay" />
  <MainView v-else />
  <AppTooltip />
</template>
