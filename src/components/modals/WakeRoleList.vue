<template>
  <div class="wake-role-list">
    <div class="tools">
      <input v-model="search" aria-label="搜索角色名或能力" placeholder="搜索角色名或能力" />
      <div class="tabs">
        <button v-for="tab in tabs" :key="tab.key" type="button"
          :aria-pressed="String(team === tab.key)" @click="team = tab.key">
          {{ tab.label }}
        </button>
        <button type="button" :aria-pressed="String(hideUsed)" @click="hideUsed = !hideUsed">
          只看不在场
        </button>
      </div>
    </div>
    <p>共 {{ list.length }} 张牌 · 在场角色标出座位号，仍可选</p>
    <div class="role-grid" v-if="list.length">
      <button v-for="role in list" :key="role.id" type="button"
        :class="[role.team, { used: usage.has(String(role.id)) }]"
        :aria-label="role.name" :aria-pressed="String(!!order(role))"
        :title="floatingAbility ? null : role.ability || ''"
        @pointerenter="floatingAbility && $event.pointerType !== 'touch' && $emit('preview', role.ability, $event.currentTarget)"
        @pointerleave="floatingAbility && $emit('preview', '')"
        @click="$emit('pick', role)">
        <Token :role="role" :tag="usage.get(String(role.id)) || ''" />
        <b v-if="ordered && order(role)" aria-hidden="true">{{ order(role) }}</b>
      </button>
    </div>
    <p v-else>没有匹配的角色，换个关键词或类型试试。</p>
  </div>
</template>

<script>
import Token from "../Token";

export default {
  name: "WakeRoleList",
  components: { Token },
  props: {
    roles: { type: Array, required: true },
    seats: { type: Array, required: true },
    selected: { type: Array, required: true },
    ordered: Boolean,
    onlyUnused: Boolean,
    floatingAbility: Boolean,
  },
  data() {
    return { search: "", team: "all", hideUsed: this.onlyUnused };
  },
  computed: {
    tabs() {
      const names = this.$store.state.teamsNames || {};
      const teams = ["townsfolk", "outsider", "minion", "demon"];
      if (this.roles.some(role => role.team === "traveler")) teams.push("traveler");
      return [
        { key: "all", label: "全部" },
        ...teams.map(key => ({ key, label: names[key] || key })),
      ];
    },
    usage() {
      const map = new Map();
      this.seats.forEach((seat, index) => {
        if (!seat || !seat.role || !seat.role.id) return;
        const id = String(seat.role.id);
        const numbers = map.get(id) || [];
        numbers.push(index + 1);
        map.set(id, numbers);
      });
      return new Map(Array.from(map, ([id, numbers]) => [id, numbers.join("、") + "号"]));
    },
    list() {
      const keyword = this.search.trim().toLowerCase();
      return this.roles.filter(role => {
        if (this.team !== "all" && role.team !== this.team) return false;
        if (this.hideUsed && this.usage.has(String(role.id))) return false;
        return !keyword || (role.name || "").toLowerCase().includes(keyword) ||
          (role.ability || "").toLowerCase().includes(keyword);
      });
    },
  },
  methods: {
    order(role) {
      return this.selected.findIndex(item => item && item.id === role.id) + 1;
    },
  },
};
</script>

<style scoped lang="scss">
@import "../../vars.scss";
.wake-role-scroll ::v-deep .token .ability { display: none; }
.wake-role-list {
  min-width: 0;
  text-align: center;
  .tools, .tabs, .role-grid {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }
  input {
    flex: 1 1 180px;
    min-width: 0;
    max-width: 260px;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid #ffffff40;
    background: #00000059;
    color: inherit;
  }
  button {
    cursor: pointer;
    background: transparent;
    color: inherit;
    &:focus-visible { outline: 2px solid white; outline-offset: 2px; }
  }
  .tabs button {
    padding: 5px 9px;
    border-radius: 14px;
    border: 1px solid #ffffff40;
    &[aria-pressed="true"] { background: #ffd75e; color: #000; }
  }
  p { margin: 6px 0; font-size: 85%; opacity: 0.75; }
  .role-grid {
    padding: 8px;
    gap: 10px;
    button {
      position: relative;
      border: 0;
      padding: 0;
      border-radius: 50%;
      width: clamp(52px, 7vw, 72px);
      opacity: 0.7;
      transition: transform 250ms;
      &.used { opacity: 0.95; }
      &.townsfolk { box-shadow: 0 0 10px $townsfolk, 0 0 10px #004cff; }
      &.outsider { box-shadow: 0 0 10px $outsider, 0 0 10px $outsider; }
      &.minion { box-shadow: 0 0 10px $minion, 0 0 10px $minion; }
      &.demon { box-shadow: 0 0 10px $demon, 0 0 10px $demon; }
      &[aria-pressed="true"] {
        opacity: 1;
        box-shadow: 0 0 0 3px #ffd75e, 0 0 14px #ffd75e99;
      }
      &:hover { transform: scale(1.1); z-index: 1; opacity: 1; }
    }
    b {
      position: absolute;
      top: 0;
      right: 0;
      border-radius: 9px;
      min-width: 18px;
      background: #ffd75e;
      color: #000;
      font: bold 12px/18px system-ui, sans-serif;
    }
  }
}
</style>
