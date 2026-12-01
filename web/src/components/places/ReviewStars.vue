<script setup lang="ts">
const STAR =
  'M12 2.6 14.7 8.3 20.9 9.1 16.3 13.5 17.5 19.6 12 16.6 6.5 19.6 7.7 13.5 3.1 9.1 9.3 8.3 12 2.6Z';

const value = defineModel<number>({ default: 0 });

const props = withDefaults(
  defineProps<{
    interactive?: boolean;
    decorative?: boolean;
    label?: string;
    pointLabel?: (star: number) => string;
    size?: 'sm' | 'md' | 'lg';
  }>(),
  { interactive: false, decorative: false, label: '', size: 'sm' },
);

const clipId = `review-star-${Math.random().toString(36).slice(2, 8)}`;

function clipWidth(star: number): number {
  const filled = value.value - (star - 1);
  if (filled >= 1) return 24;
  if (filled <= 0) return 0;
  return filled * 24;
}

function boxClass(): string {
  if (props.size === 'lg') return 'h-8 w-8';
  if (props.size === 'md') return 'h-6 w-6';
  return 'h-5 w-5';
}
</script>

<template>
  <div
    class="inline-flex items-center"
    :class="interactive ? 'gap-1' : 'gap-0.5'"
    :role="interactive ? 'radiogroup' : decorative ? undefined : 'img'"
    :aria-hidden="decorative ? true : undefined"
    :aria-label="decorative ? undefined : label"
  >
    <component
      :is="interactive ? 'button' : 'span'"
      v-for="n in 5"
      :key="n"
      :type="interactive ? 'button' : undefined"
      class="inline-flex items-center justify-center"
      :class="interactive ? 'h-11 w-11' : ''"
      :aria-pressed="interactive ? value === n : undefined"
      :aria-label="interactive ? props.pointLabel?.(n) : undefined"
      @click="interactive ? (value = n) : undefined"
    >
      <svg viewBox="0 0 24 24" :class="boxClass()" aria-hidden="true">
        <path
          :d="STAR"
          fill="#fffdf8"
          stroke="#1c1917"
          stroke-width="1.4"
          stroke-linejoin="round"
        />
        <path :d="STAR" fill="#b08950" :clip-path="`url(#${clipId}-${n})`" />
        <clipPath :id="`${clipId}-${n}`">
          <rect x="0" y="0" :width="clipWidth(n)" height="24" />
        </clipPath>
      </svg>
    </component>
  </div>
</template>
