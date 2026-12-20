<template>
  <div class="window-handles" aria-hidden="true"
    @pointerdown.left="start" @pointermove="update" @lostpointercapture="finish">
    <span v-if="movable" class="move-bar" data-edge="move" />
    <span v-for="edge in ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']"
      :key="edge" :data-edge="edge" :style="{ cursor: edge + '-resize' }" />
  </div>
</template>

<script>
const LAYOUT_TTL = 7 * 24 * 60 * 60 * 1000;

export default {
  name: "WindowHandles",
  props: {
    layoutKey: { type: String, required: true },
    minWidth: { type: Number, required: true },
    movable: Boolean,
  },
  data() {
    return { drag: null };
  },
  computed: {
    storageKey() {
      return `townsquare:window:${this.layoutKey}`;
    },
  },
  watch: {
    storageKey: {
      immediate: true,
      handler(key) {
        this.drag = null;
        let layout = null;
        try {
          const raw = localStorage.getItem(key);
          if (raw) {
            const saved = JSON.parse(raw);
            const { left, top, width, height, expires } = saved;
            if ([left, top, width, height, expires].every(Number.isFinite) &&
                width > 0 && height > 0 && expires > Date.now()) {
              layout = saved;
            } else {
              localStorage.removeItem(key);
            }
          }
        } catch {
          // Storage may be disabled or contain invalid JSON.
        }
        this.applyLayout(layout);
      },
    },
  },
  methods: {
    applyLayout(layout) {
      this.$emit("change", layout && {
        "--left": `${layout.left}px`, "--top": `${layout.top}px`,
        "--width": `${layout.width}px`, "--height": `${layout.height}px`,
      });
    },
    finish(event) {
      if (!this.drag || this.drag.id !== event.pointerId) return;
      const { layout } = this.drag;
      this.drag = null;
      if (!layout) return;
      try {
        localStorage.setItem(this.storageKey, JSON.stringify({
          ...layout, expires: Date.now() + LAYOUT_TTL,
        }));
      } catch {
        // Keep the current layout even when storage is unavailable.
      }
    },
    start(event) {
      if (event.pointerType !== "mouse") return;
      event.preventDefault();
      event.target.setPointerCapture(event.pointerId);
      this.drag = {
        id: event.pointerId, edge: event.target.dataset.edge,
        x: event.clientX, y: event.clientY,
        rect: this.$el.parentElement.getBoundingClientRect(),
      };
    },
    update(event) {
      if (!this.drag || event.pointerId !== this.drag.id) return;
      const { edge, rect, x, y } = this.drag;
      const dx = event.clientX - x;
      const dy = event.clientY - y;
      const maxX = window.innerWidth - 10;
      const maxY = window.innerHeight - 10;
      const minWidth = Math.min(rect.width, this.minWidth);
      const wakeMin = parseFloat(this.$el.parentElement.style.getPropertyValue("--wake-min"));
      const minHeight = Number.isFinite(wakeMin)
        ? Math.min(wakeMin, maxY - 10)
        : Math.min(rect.height, 320);
      let { left, right, top, bottom } = rect;
      if (edge === "move") {
        left = Math.max(10, Math.min(left + dx, maxX - rect.width));
        top = Math.max(10, Math.min(top + dy, maxY - rect.height));
        right = left + rect.width;
        bottom = top + rect.height;
      } else {
        if (edge.includes("w")) left = Math.max(10, Math.min(left + dx, right - minWidth));
        if (edge.includes("e")) right = Math.min(maxX, Math.max(right + dx, left + minWidth));
        if (edge.includes("n")) top = Math.max(10, Math.min(top + dy, bottom - minHeight));
        if (edge.includes("s")) bottom = Math.min(maxY, Math.max(bottom + dy, top + minHeight));
      }
      this.drag.layout = { left, top, width: right - left, height: bottom - top };
      this.applyLayout(this.drag.layout);
    },
  },
};
</script>

<style scoped lang="scss">
.window-handles { display: none; }
@media (min-width: 521px) and (min-height: 380px) and (any-pointer: fine) {
  .window-handles {
    display: block;
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
    user-select: none;
    span { position: absolute; pointer-events: auto; }
    .move-bar { inset: 0 68px auto 0; height: 42px; cursor: move; }
    [data-edge="n"], [data-edge="s"] { inset-inline: 6px; height: 8px; }
    [data-edge="e"], [data-edge="w"] { inset-block: 6px; width: 8px; }
    [data-edge^="n"] { top: -5px; }
    [data-edge^="s"] { bottom: -5px; }
    [data-edge$="w"] { left: -5px; }
    [data-edge$="e"]:not(.move-bar) { right: -5px; }
    [data-edge="ne"], [data-edge="nw"], [data-edge="se"], [data-edge="sw"] {
      width: 14px;
      height: 14px;
    }
  }
}
</style>
