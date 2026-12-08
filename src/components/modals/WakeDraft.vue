<template>
  <div ref="list" class="wake-draft" role="group" :aria-label="label">
    <div
      v-for="(fragment, index) in fragments"
      :key="fragment.id"
      class="wake-draft-fragment"
      :class="{
        dragging: drag && drag.active && drag.id === fragment.id,
        'drop-target': drag && drag.targetId === fragment.id,
      }"
      :data-kind="fragment.kind"
      :data-fragment-id="fragment.id"
    >
      <button
        type="button"
        class="wake-draft-grip"
        :disabled="disabled || fragments.length < 2"
        :aria-label="`排序：${fragment.text}，方向键可移动`"
        aria-keyshortcuts="ArrowLeft ArrowUp ArrowRight ArrowDown"
        @pointerdown="startDrag($event, fragment.id)"
        @pointermove="updateDrag"
        @pointerup="finishDrag"
        @pointercancel="cancelDrag"
        @lostpointercapture="cancelDrag"
        @keydown="moveByKey($event, index)"
      >
        <span class="wake-draft-dots" aria-hidden="true">⠿</span>
        <span class="wake-draft-text">{{ fragment.text }}</span>
      </button>
      <button
        type="button"
        class="wake-draft-remove"
        :disabled="disabled"
        :aria-label="`移除：${fragment.text}`"
        @click="remove(index)"
      >
        ×
      </button>
    </div>
    <slot v-if="!fragments.length" />
    <span class="wake-draft-status" aria-live="polite">{{ announcement }}</span>
  </div>
</template>

<script>
export default {
  name: "WakeDraft",
  model: { prop: "fragments", event: "reorder" },
  props: {
    fragments: { type: Array, required: true },
    disabled: Boolean,
    label: { type: String, default: "草稿内容" },
  },
  data() {
    return { drag: null, announcement: "" };
  },
  watch: {
    "fragments.length"(length, previous) {
      if (length > previous) {
        this.$nextTick(() => {
          const list = this.$refs.list;
          if (list) list.scrollTop = list.scrollHeight;
        });
      }
    },
    disabled(value) {
      if (value) this.drag = null;
    },
  },
  methods: {
    startDrag(event, id) {
      if (this.disabled || this.drag || event.button !== 0 || this.fragments.length < 2) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      this.drag = {
        id,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        active: false,
        targetId: null,
      };
    },
    updateDrag(event) {
      const drag = this.drag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const { clientX: x, clientY: y } = event;
      if (!drag.active && Math.hypot(x - drag.x, y - drag.y) < 6) return;
      drag.active = true;
      const list = this.$refs.list;
      const bounds = list.getBoundingClientRect();
      if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
        drag.targetId = null;
        return;
      }
      if (y < bounds.top + 16) list.scrollTop -= 8;
      else if (y > bounds.bottom - 16) list.scrollTop += 8;
      const hit = document.elementFromPoint(x, y);
      let target = hit && hit.closest("[data-fragment-id]");
      if (!target || !list.contains(target)) {
        // Gaps between wrapped blocks are also valid drop locations.
        let distance = Infinity;
        for (const block of list.querySelectorAll("[data-fragment-id]")) {
          const rect = block.getBoundingClientRect();
          if (rect.bottom <= bounds.top || rect.top >= bounds.bottom) continue;
          const dx = Math.max(rect.left - x, 0, x - rect.right);
          const dy = Math.max(rect.top - y, 0, y - rect.bottom);
          const current = dx * dx + dy * dy;
          if (current < distance) {
            distance = current;
            target = block;
          }
        }
      }
      const targetId = target && list.contains(target) ? target.dataset.fragmentId : null;
      drag.targetId = targetId === drag.id ? null : targetId;
    },
    finishDrag(event) {
      const drag = this.drag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      this.drag = null;
      if (drag.active && drag.targetId) this.moveFragment(drag.id, drag.targetId);
    },
    cancelDrag(event) {
      if (this.drag && this.drag.pointerId === event.pointerId) this.drag = null;
    },
    moveByKey(event, index) {
      const delta = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
      if (!delta || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const target = this.fragments[index + delta];
      if (target) this.moveFragment(this.fragments[index].id, target.id);
    },
    moveFragment(id, targetId) {
      if (this.disabled || id === targetId) return;
      const from = this.fragments.findIndex((fragment) => fragment.id === id);
      const to = this.fragments.findIndex((fragment) => fragment.id === targetId);
      if (from < 0 || to < 0) return;
      const ordered = [...this.fragments];
      const [fragment] = ordered.splice(from, 1);
      ordered.splice(to, 0, fragment);
      this.$emit("reorder", ordered);
      this.announcement = `${fragment.text}已移至第 ${to + 1} 项`;
      this.$nextTick(() => this.focusBlock(to, ".wake-draft-grip"));
    },
    remove(index) {
      if (this.disabled) return;
      this.$emit("remove", index);
      this.$nextTick(() => {
        if (this.fragments.length) {
          this.focusBlock(Math.min(index, this.fragments.length - 1), ".wake-draft-remove");
        } else this.$emit("empty-focus");
      });
    },
    focusBlock(index, selector) {
      const list = this.$refs.list;
      const button = list && list.children[index] && list.children[index].querySelector(selector);
      if (button) button.focus();
    },
  },
};
</script>

<style scoped lang="scss">
@use "./wakeTheme" as wake;

.wake-draft {
  position: relative;
  display: flex;
  box-sizing: border-box;
  flex-wrap: wrap;
  align-content: flex-start;
  align-items: center;
  gap: 5px;
  min-height: 65px;
  max-height: 141px;
  overflow: auto;
  padding: 8px;
  border: 1px solid #383d47;
  border-radius: 3px;
  background: #090a0d;
  scrollbar-color: #515969 #14161a;
}

.wake-draft-fragment {
  display: inline-flex;
  align-items: stretch;
  max-width: 100%;
  min-width: 0;
  border: 1px solid #4a5467;
  border-radius: 3px;
  background: #232c3a;
  color: inherit;
  font-size: 12px;
  line-height: 1.3;

  &[data-kind="role"] {
    border-color: #564e63;
    background: #30283a;
  }
  &[data-kind="custom"],
  &[data-kind="preset"] {
    border-color: #494f5b;
    background: #272a32;
  }
  &:hover {
    border-color: #827783;
    background: #353342;
  }
  &.dragging {
    opacity: 0.55;
  }
  &.drop-target {
    outline: 2px solid wake.$focus;
  }
  button {
    padding: 4px 6px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    &:focus-visible {
      outline: 2px solid wake.$focus;
      outline-offset: -2px;
    }
  }
}
.wake-draft-grip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  text-align: left;
  touch-action: none;
  user-select: none;
  cursor: grab;
  &:active:not(:disabled) {
    cursor: grabbing;
  }
  &:disabled {
    cursor: default;
    .wake-draft-dots {
      opacity: 0.45;
    }
  }
}
.wake-draft-dots {
  flex: none;
  color: wake.$muted;
}
.wake-draft-text {
  min-width: 0;
  overflow-wrap: anywhere;
}
.wake-draft-remove {
  flex: none;
  min-width: 24px;
  cursor: pointer;
  &:hover:not(:disabled) {
    background: #ffffff15;
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
.wake-draft-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
