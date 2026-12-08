<template>
  <div class="wake-seat-backdrop" @mousedown="keepFocus">
    <section
      class="wake-seat-picker"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wake-seat-title"
      @keydown.tab="trapTab"
    >
      <header class="wake-seat-header">
        <h3 id="wake-seat-title">选择玩家</h3>
        <button ref="cancel" type="button" @click="$emit('cancel')">
          取消
        </button>
      </header>
      <ul
        v-if="players.length"
        class="wake-seat-board"
        :style="{ '--seat-size': seatSize + '%' }"
      >
        <li
          v-for="(player, index) in players"
          :key="index"
          class="wake-seat-position"
          :style="position(index)"
        >
          <button
            ref="seats"
            type="button"
            class="wake-seat"
            :aria-label="`${index + 1}号座位`"
            @click="choose(player, index)"
          >
            <img v-if="visibleIcons[index]" :src="visibleIcons[index]" alt="" />
            <span>{{ index + 1 }}</span>
          </button>
        </li>
      </ul>
      <p v-else class="wake-seat-empty">暂无座位</p>
    </section>
  </div>
</template>

<script>
import { mapState } from "vuex";
import iconMixin from "../../logic/iconMixin";
import { roleIconUrl } from "../../logic/roleIcon";

export default {
  name: "WakeSeatPicker",
  mixins: [iconMixin],
  computed: {
    ...mapState(["grimoire", "session"]),
    ...mapState("players", ["players"]),
    visibleIcons() {
      return this.players.map(({ role, isDead }, index) => {
        // 隐藏模式下的单座翻开只存于主魔典，缩略图不自行揭示。
        if (!role || !role.id || this.grimoire.isPublic) return "";
        if (
          this.session.isReview &&
          !(this.session.reviewRevealed || []).includes(index) &&
          !(role.team === "traveler" && !isDead)
        ) {
          return "";
        }
        return roleIconUrl(role, this.grimoire, this.iconStatusRev);
      });
    },
    seatSize() {
      return Math.min(18, 164 / Math.max(this.players.length, 1));
    },
  },
  mounted() {
    this.$refs.cancel.focus();
  },
  methods: {
    keepFocus(event) {
      if (!event.target.closest("button")) event.preventDefault();
    },
    position(index) {
      const angle = (2 * Math.PI * index) / this.players.length;
      const radius = 39;
      return {
        left: `${50 + radius * Math.sin(angle)}%`,
        top: `${50 - radius * Math.cos(angle)}%`,
      };
    },
    choose(player, index) {
      const seat = index + 1;
      this.$emit("choose", {
        id: player.id || null,
        text: player.id ? `${seat}号玩家 ${player.name}` : `${seat}号座位`,
      });
    },
    trapTab(event) {
      if (event.ctrlKey || event.metaKey) return;
      const controls = [this.$refs.cancel, ...(this.$refs.seats || [])];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    },
  },
};
</script>

<style scoped lang="scss">
.wake-seat-backdrop {
  position: fixed;
  inset: 0;
  z-index: 110;
  display: grid;
  place-items: center;
  padding: 10px;
  background: rgba(0, 0, 0, 0.5);
}
.wake-seat-picker {
  width: min(480px, 100%);
  max-height: 100%;
  overflow: auto;
  border: 1px solid #484d58;
  border-radius: 6px;
  background: #101115;
  box-shadow: 0 16px 55px #05070bd9;
  color: #f0f1f4;
  font: 14px/1.4 system-ui, sans-serif;
}
.wake-seat-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid #383d49;
  background: linear-gradient(100deg, #24395d, #171a22 48%, #2f1c25);

  h3 {
    margin: 0;
    font: 700 15px/1.4 system-ui, sans-serif;
  }
  button {
    padding: 5px 12px;
    border: 1px solid #586171;
    border-radius: 4px;
    background: #1c2029;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
}
.wake-seat-header button:focus-visible,
.wake-seat:focus-visible {
  outline: 2px solid #9bbef5;
  outline-offset: 2px;
}
.wake-seat-board {
  position: relative;
  width: min(calc(100% - 16px), 440px, max(236px, calc(100vh - 76px)));
  width: min(calc(100% - 16px), 440px, max(236px, calc(100dvh - 76px)));
  aspect-ratio: 1;
  margin: 5px auto;
  background: radial-gradient(circle, #1b2434 0%, #101115 68%);

  &::before {
    position: absolute;
    inset: 11%;
    border: 1px solid #333c4d;
    border-radius: 50%;
    pointer-events: none;
    content: "";
  }
}
.wake-seat-position {
  position: absolute;
  width: clamp(24px, var(--seat-size), 68px);
  transform: translate(-50%, -50%);
}
.wake-seat {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1;
  padding: 2px;
  border: 1px solid #465061;
  border-radius: 5px;
  background: #181d26;
  color: inherit;
  font: 650 13px/1 system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  cursor: pointer;

  img {
    position: absolute;
    top: 2px;
    width: 70%;
    height: calc(100% - 15px);
    object-fit: contain;
    pointer-events: none;
  }
  img + span {
    position: absolute;
    bottom: 2px;
    font-size: 11px;
  }
}
.wake-seat-empty {
  margin: 0;
  padding: 30px;
  color: #aab2c0;
  text-align: center;
}
</style>
