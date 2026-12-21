<script setup lang="ts">
import { ref } from "vue";

// Scrollable chart area with a tooltip; marks inside call `show` from the slot props.
const tip = ref<{ x: number; y: number; text: string } | null>(null);

function show(e: MouseEvent | FocusEvent, text: string) {
  const box = (e.currentTarget as Element).getBoundingClientRect();
  const frame = (e.currentTarget as Element).closest(".chart-frame")!.getBoundingClientRect();
  tip.value = { x: box.left - frame.left + box.width / 2, y: box.top - frame.top, text };
}

const hide = () => (tip.value = null);
</script>

<template>
  <div class="chart-frame" @mouseleave="hide">
    <div class="chart-scroll">
      <slot :show="show" :hide="hide" />
    </div>
    <div v-if="tip" class="chart-tip" :style="{ left: `${tip.x}px`, top: `${tip.y}px` }">
      {{ tip.text }}
    </div>
  </div>
</template>
