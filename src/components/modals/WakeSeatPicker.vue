<template>
  <div class="wake-seat-backdrop" @mousedown="keepFocus" @scroll.capture="hideAbility">
    <section
      class="wake-seat-picker"
      :style="windowStyle"
      :class="{ 'has-roles': pickingRoles, 'wide-roles': wideRoles }"
      :data-resized="windowStyle ? '' : null"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wake-seat-title"
      @keydown.tab="trapTab"
    >
      <header class="wake-seat-header">
        <h3 id="wake-seat-title">{{ pickingRoles ? "选择角色" : "选择玩家" }}</h3>
        <button ref="cancel" type="button" @click="$emit('cancel')">
          取消
        </button>
      </header>
      <div class="wake-picker-body">
        <div class="wake-board-pane">
          <ul
            v-if="seats.length"
            class="wake-seat-board"
            aria-label="缩略魔典"
            :style="{ '--seat-size': seatSize + '%' }"
          >
            <li
              v-for="(seat, index) in seats"
              :key="index"
              class="wake-seat-position"
              :style="position(index)"
            >
              <button
                type="button"
                class="wake-seat"
                :disabled="!seat.selectable"
                :aria-label="`${index + 1}号座位${seat.role ? '：' + seat.role.name : ''}`"
                :aria-pressed="seat.selectable ? String(!!seatOrder(index)) : null"
                @click="chooseSeat(index)"
              >
                <img v-if="seat.icon" :src="seat.icon" alt="" />
                <span>{{ index + 1 }}</span>
                <b v-if="seatOrder(index)" class="wake-seat-order" aria-hidden="true">
                  {{ seatOrder(index) }}
                </b>
              </button>
            </li>
          </ul>
          <p v-else class="wake-seat-empty">暂无座位</p>
        </div>
        <section v-if="pickingRoles" class="wake-role-pane" aria-labelledby="wake-role-title">
          <header class="wake-role-header">
            <h4 id="wake-role-title">剧本角色</h4>
            <p>{{ single ? "按剧本顺序排列，仅可单选" : "按剧本顺序排列，可多选" }}</p>
          </header>
          <WakeRoleList
            v-if="scriptRoles.length"
            class="wake-role-scroll"
            floating-ability
            @preview="previewAbility"
            :roles="scriptRoles"
            :seats="seats"
            :selected="selectedRoles"
            ordered
            @pick="toggleRole($event.id)"
          />
          <p v-else class="wake-seat-empty">当前剧本暂无可选角色</p>
        </section>
      </div>
      <footer class="wake-role-footer">
        <span aria-live="polite">
          已选 {{ selectionCount }}{{ single ? " / 1" : "" }} 个{{ pickingRoles ? "角色" : "座位" }}
        </span>
        <button type="button" class="wake-complete" :disabled="!canConfirm" @click="confirmSelection">
          {{ confirmLabel }}
        </button>
      </footer>
      <WindowHandles
        movable
        :layout-key="`wake-picker-${mode}`"
        :min-width="pickingRoles ? 500 : 300"
        @change="windowStyle = $event"
      />
    </section>
    <div v-if="ability" ref="tooltip" class="wake-ability" role="tooltip">{{ ability }}</div>
  </div>
</template>

<script>
import { mapState } from "vuex";
import iconMixin from "../../logic/iconMixin";
import { roleIconUrl } from "../../logic/roleIcon";
import fallbackIcon from "../../assets/icons/custom.png";
import WakeRoleList from "./WakeRoleList.vue";
import WindowHandles from "./WindowHandles.vue";

const ROLE_TEAMS = ["townsfolk", "outsider", "minion", "demon", "traveler"];
const isPickableRole = (role) =>
  ROLE_TEAMS.includes(role.team) && role.id !== `${role.team}s` && !!role.name;

export default {
  name: "WakeSeatPicker",
  components: { WakeRoleList, WindowHandles },
  mixins: [iconMixin],
  props: {
    mode: { type: String, default: "players" },
    initialRoleIds: { type: Array, default: () => [] },
    single: Boolean,
    wideRoles: Boolean,
    confirmLabel: { type: String, default: "完成" },
  },
  data() {
    return {
      selectedRoleIds: [...this.initialRoleIds],
      selectedSeatPlayers: [],
      windowStyle: null,
      ability: "",
    };
  },
  computed: {
    ...mapState(["grimoire", "session", "roles"]),
    ...mapState("players", ["players"]),
    pickingRoles() {
      return this.mode === "roles";
    },
    scriptRoles() {
      const roles = Array.from(this.roles.values()).filter(isPickableRole);
      return [
        ...roles.filter((role) => role.team !== "traveler"),
        ...roles.filter((role) => role.team === "traveler"),
      ];
    },
    scriptRolesById() {
      return new Map(this.scriptRoles.map((role) => [role.id, role]));
    },
    seats() {
      return this.players.map((player, index) => {
        const { role, isDead } = player;
        const isHidden =
          this.session.isReview &&
          !(this.session.reviewRevealed || []).includes(index) &&
          !(role && role.team === "traveler" && !isDead);
        // 选人可引用任何座位；选角色才要求座位显示可选角色。
        const canPickPlayer = !this.pickingRoles;
        if (!role || !role.id || isHidden) {
          return { icon: "", role: null, selectable: canPickPlayer };
        }
        // The script list is not the full set of roles on the board (e.g. travelers).
        const availableRole = this.pickingRoles
          ? this.scriptRolesById.get(role.id) || (isPickableRole(role) ? role : null)
          : null;
        return {
          icon: this.iconFor(role),
          role: availableRole,
          selectable: canPickPlayer || !!availableRole,
        };
      });
    },
    selectedRoles() {
      const roleById = new Map(this.scriptRolesById);
      this.seats.forEach(({ role }) => {
        if (role) roleById.set(role.id, role);
      });
      return this.selectedRoleIds.map((id) => roleById.get(id)).filter(Boolean);
    },
    selectedPlayers() {
      return this.selectedSeatPlayers.flatMap((player) => {
        const index = this.players.indexOf(player);
        if (index < 0) return [];
        const number = index + 1;
        return [{
          id: player.id || null,
          index,
          text: player.id ? `${number}号玩家 ${player.name}` : `${number}号座位`,
        }];
      });
    },
    selectionCount() {
      return this.pickingRoles ? this.selectedRoles.length : this.selectedPlayers.length;
    },
    canConfirm() {
      return !!(this.selectionCount || (this.pickingRoles && this.initialRoleIds.length));
    },
    seatSize() {
      return Math.min(18, 164 / Math.max(this.players.length, 1));
    },
  },
  mounted() {
    this.$refs.cancel.focus();
  },
  beforeDestroy() {
    window.removeEventListener("resize", this.hideAbility);
  },
  methods: {
    hideAbility() {
      this.ability = "";
      window.removeEventListener("resize", this.hideAbility);
    },
    previewAbility(text, button) {
      if (!text) return this.hideAbility();
      this.ability = text;
      window.addEventListener("resize", this.hideAbility);
      this.$nextTick(() => {
        const tip = this.$refs.tooltip;
        if (!tip || !button.isConnected) return;
        const rect = button.getBoundingClientRect();
        const gap = 14;
        const margin = 8;
        const maxX = window.innerWidth - margin - tip.offsetWidth;
        const maxY = window.innerHeight - margin - tip.offsetHeight;
        const leftSide = rect.right + gap > maxX && rect.left > window.innerWidth - rect.right;
        const x = leftSide ? rect.left - gap - tip.offsetWidth : rect.right + gap;
        const center = rect.top + rect.height / 2;
        const y = Math.max(margin, Math.min(maxY, center - tip.offsetHeight / 2));
        tip.classList.toggle("on-left", leftSide);
        tip.style.left = `${Math.max(margin, Math.min(maxX, x))}px`;
        tip.style.top = `${y}px`;
        tip.style.setProperty("--arrow-y", `${center - y}px`);
      });
    },
    iconFor(role) {
      return roleIconUrl(role, this.grimoire, this.iconStatusRev) || fallbackIcon;
    },
    keepFocus(event) {
      if (!event.target.closest("button, input, .wake-role-scroll")) event.preventDefault();
    },
    position(index) {
      const angle = (2 * Math.PI * index) / this.players.length;
      const radius = 39;
      return {
        left: `${50 + radius * Math.sin(angle)}%`,
        top: `${50 - radius * Math.cos(angle)}%`,
      };
    },
    chooseSeat(index) {
      const seat = this.seats[index];
      if (!seat || !seat.selectable) return;
      if (this.pickingRoles) this.toggleRole(seat.role.id);
      else this.toggleSelection(this.selectedSeatPlayers, this.players[index]);
    },
    order(id) {
      return this.selectedRoles.findIndex((role) => role.id === id) + 1;
    },
    seatOrder(index) {
      if (!this.pickingRoles) return this.selectedSeatPlayers.indexOf(this.players[index]) + 1;
      const role = this.seats[index].role;
      return role ? this.order(role.id) : 0;
    },
    toggleRole(id) {
      this.toggleSelection(this.selectedRoleIds, id);
    },
    toggleSelection(list, item) {
      const index = list.indexOf(item);
      if (index >= 0) list.splice(index, 1);
      else if (this.single) list.splice(0, list.length, item);
      else list.push(item);
    },
    confirmSelection() {
      if (!this.canConfirm) return;
      if (!this.pickingRoles) {
        this.$emit("choose", { players: this.selectedPlayers });
        return;
      }
      this.$emit("choose", {
        roles: this.selectedRoles.map(({ id, name }) => ({ id, name })),
        deselectedIds: this.initialRoleIds.filter((id) => !this.selectedRoleIds.includes(id)),
      });
    },
    trapTab(event) {
      if (event.ctrlKey || event.metaKey) return;
      const controls = event.currentTarget.querySelectorAll("button:not(:disabled), input:not(:disabled)");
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
@use "./wakeTheme" as wake;

.wake-seat-backdrop {
  position: fixed;
  inset: 0;
  z-index: 110;
  display: grid;
  place-items: center;
  padding: 10px;
  background: rgba(0, 0, 0, 0.3);
}
.wake-ability {
  position: fixed;
  z-index: 25;
  pointer-events: none;
  box-sizing: border-box;
  width: min(250px, 100vw - 16px);
  max-height: calc(100vh - 16px);
  padding: 5px 10px;
  border: 3px solid black;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.85);
  color: white;
  font: 14px/1.4 system-ui, sans-serif;
  text-align: left;
  overflow-wrap: anywhere;
  filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
  &::before {
    content: "";
    position: absolute;
    top: clamp(10px, var(--arrow-y), 100% - 10px);
    right: 100%;
    transform: translateY(-50%);
    border: 10px solid transparent;
    border-right-color: black;
  }
  &.on-left::before {
    right: auto;
    left: 100%;
    border-color: transparent transparent transparent black;
  }
}
.wake-seat-picker {
  box-sizing: border-box;
  width: min(480px, 100%);
  max-height: 100%;
  overflow: auto;
  border: 1px solid wake.$frame;
  border-radius: 5px;
  background: wake.$surface;
  box-shadow: wake.$shadow;
  color: wake.$text;
  font: 14px/1.4 system-ui, sans-serif;
  scrollbar-color: #515969 #14161a;

  &.has-roles {
    width: min(716px, 100%);
  }
  &.has-roles.wide-roles {
    width: min(1100px, 100%);
  }
  button {
    box-sizing: border-box;
    min-height: 28px;
    padding: 3px 8px;
    border: 1px solid wake.$button-border;
    border-radius: 3px;
    background: wake.$button;
    color: inherit;
    font: inherit;
    cursor: pointer;

    &:hover:not(:disabled) {
      border-color: wake.$hover-border;
      background: wake.$hover;
    }
    &[aria-pressed="true"] {
      border-color: wake.$selected-border;
      background: wake.$selected;
      color: wake.$selected-text;
    }
    &:focus-visible {
      outline: 2px solid wake.$focus;
      outline-offset: 1px;
    }
    &:disabled {
      cursor: default;
    }
  }
}
.wake-seat-header {
  position: relative;
  display: grid;
  min-height: 42px;
  place-items: center;
  padding-inline: 70px;
  border-bottom: 1px solid wake.$header-border;
  background: wake.$header;

  h3 {
    margin: 0;
    font: 700 15px/1.4 system-ui, sans-serif;
    letter-spacing: 0.13em;
  }
  button {
    position: absolute;
    right: 8px;
    font-size: 12px;
  }
}
.wake-picker-body {
  display: grid;
}
.has-roles .wake-picker-body {
  grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
  min-height: min(300px, 52vh);
}
.has-roles.wide-roles .wake-picker-body {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.8fr);
  min-height: min(520px, 72vh);
}
.has-roles.wide-roles .wake-seat-board {
  width: min(100%, 340px, max(200px, calc(100dvh - 140px)));
}
.has-roles.wide-roles .wake-role-scroll ::v-deep .role-grid button {
  width: clamp(72px, 8vw, 96px);
}
.wake-board-pane {
  display: grid;
  place-items: center;
  min-width: 0;
  padding: 5px 8px;
}
.wake-seat-board {
  position: relative;
  width: min(100%, 440px, max(236px, calc(100vh - 115px)));
  width: min(100%, 440px, max(236px, calc(100dvh - 115px)));
  aspect-ratio: 1;
  margin: 0;
  padding: 0;
  list-style: none;
  background: wake.$surface;

  &::before {
    position: absolute;
    inset: 11%;
    border: 1px solid wake.$separator;
    border-radius: 50%;
    pointer-events: none;
    content: "";
  }
}
.wake-seat-position {
  position: absolute;
  width: clamp(21px, var(--seat-size), 68px);
  transform: translate(-50%, -50%);
}
.wake-seat-picker .wake-seat {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  min-height: 0;
  aspect-ratio: 1;
  padding: 1px;
  border-radius: 5px;
  font: 650 13px/1 system-ui, sans-serif;
  font-variant-numeric: tabular-nums;

  &:disabled {
    color: wake.$muted;
  }
  img {
    position: absolute;
    top: 1px;
    width: 70%;
    height: calc(100% - 13px);
    object-fit: contain;
    pointer-events: none;
  }
  img + span {
    position: absolute;
    bottom: 2px;
    font-size: 11px;
  }
}
.wake-seat-order {
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding-inline: 3px;
  box-sizing: border-box;
  border-radius: 9px;
  background: wake.$action;
  color: wake.$action-text;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  position: absolute;
  top: -5px;
  right: -5px;
}
.wake-role-pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  contain: size;
  border-left: 1px solid wake.$separator;
  background: #ffffff03;
}
.wake-role-header {
  flex: none;
  padding: 10px 12px 7px;

  h4, p {
    margin: 0;
  }
  h4 {
    color: inherit;
    font: 650 13px/1.4 system-ui, sans-serif;
  }
  p {
    margin-top: 2px;
    color: wake.$muted;
    font-size: 11px;
  }
}
.wake-role-scroll {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-color: #515969 #14161a;
  padding: 3px 8px 10px;
}
.wake-role-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid wake.$separator;
  color: wake.$muted;
  font-size: 12px;

  .wake-complete {
    min-width: 64px;
    border-color: wake.$action-border;
    background: wake.$action;
    color: wake.$action-text;
    font-weight: 650;

    &:hover:not(:disabled) {
      background: wake.$action-hover;
    }
    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
}
.wake-seat-empty {
  margin: 0;
  padding: 24px;
  color: wake.$muted;
  text-align: center;
}

@media (min-width: 521px) and (min-height: 380px) and (any-pointer: fine) {
  .wake-seat-picker {
    position: relative;
    overflow: visible;

    &[data-resized] {
      position: absolute;
      display: grid;
      grid-template-rows: auto minmax(0, 1fr) auto;
      width: min(var(--width), 100% - 20px);
      height: min(var(--height), 100% - 20px);
      left: clamp(10px, var(--left), 100% - var(--width) - 10px);
      top: clamp(10px, var(--top), 100% - var(--height) - 10px);

      .wake-picker-body { min-height: 0; }
      .wake-board-pane { container-type: size; }
      .wake-seat-board { width: min(100cqw, 100cqh); }
      .wake-seat-position { width: max(21px, var(--seat-size)); }
    }
  }
}

@media (max-width: 520px) {
  .has-roles .wake-picker-body {
    grid-template-columns: minmax(0, 1fr);
  }
  .has-roles .wake-seat-board {
    // Leave space for the scrollable list, title and confirmation controls.
    width: min(100%, 320px, max(180px, calc(70dvh - 184px)));
  }
  .wake-role-pane {
    contain: none;
    border-top: 1px solid wake.$separator;
    border-left: 0;
  }
  .wake-role-scroll {
    max-height: clamp(100px, 30vh, 240px);
  }
}
</style>
