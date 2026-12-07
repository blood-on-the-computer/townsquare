<template>
  <Modal v-if="modals.drawConfig" @close="close" name="draw-config">
    <div class="dc-panel">
      <header class="dc-head">
        <h3>线下抽取角色</h3>
        <p>
          把设备在玩家之间按座位号依次传递，每人抽一张牌并自己查看，再传给下一位，全部抽完之后交还说书人。
        </p>
      </header>

      <section class="dc-section">
        <h4>抽到的人看到什么</h4>
        <div class="dc-options two">
          <button
            type="button"
            class="dc-option"
            :class="{ active: reveal === 'full' }"
            @click="reveal = 'full'"
          >
            <font-awesome-icon class="dc-ico" icon="eye" />
            <span class="dc-main">
              <span class="dc-title"><b>完整角色</b><em>默认对局</em></span>
              <small>玩家能看到角色名称、图案和能力</small>
            </span>
          </button>
          <button
            type="button"
            class="dc-option"
            :class="{ active: reveal === 'team' }"
            @click="reveal = 'team'"
          >
            <font-awesome-icon class="dc-ico" icon="question" />
            <span class="dc-main">
              <span class="dc-title"><b>只给阵营</b><em>全员追忆</em></span>
              <small>玩家只能看到自己的角色类型</small>
            </span>
          </button>
        </div>
      </section>

      <section class="dc-section">
        <h4>这一轮怎么发</h4>
        <div class="dc-options two">
          <button
            type="button"
            class="dc-option"
            :class="{ active: mode === 'shuffle' }"
            @click="mode = 'shuffle'"
          >
            <font-awesome-icon class="dc-ico" icon="random" />
            <span class="dc-main">
              <span class="dc-title"><b>随机洗牌</b></span>
              <small>玩家随机抽取角色，魔典原本的座位安排会被抽取结果覆盖</small>
            </span>
          </button>
          <button
            type="button"
            class="dc-option"
            :class="{ active: mode === 'locked' }"
            @click="mode = 'locked'"
          >
            <font-awesome-icon class="dc-ico" icon="lock" />
            <span class="dc-main">
              <span class="dc-title"><b>按魔典锁定</b></span>
              <small>玩家无论如何抽取，k 号座抽到的就是 k 号角色，保持配好的魔典</small>
            </span>
          </button>
        </div>
      </section>

      <section class="dc-section">
        <h4>设备从谁开始传</h4>
        <div class="dc-options two">
          <button
            type="button"
            class="dc-option"
            :class="{ active: direction === 'asc' }"
            @click="direction = 'asc'"
          >
            <font-awesome-icon class="dc-ico" icon="arrow-up" />
            <span class="dc-main">
              <span class="dc-title"><b>正序</b></span>
              <small>座位号从小到大传</small>
            </span>
          </button>
          <button
            type="button"
            class="dc-option"
            :class="{ active: direction === 'desc' }"
            @click="direction = 'desc'"
          >
            <font-awesome-icon class="dc-ico" icon="arrow-down" />
            <span class="dc-main">
              <span class="dc-title"><b>倒序</b></span>
              <small>座位号从大到小传</small>
            </span>
          </button>
        </div>
      </section>

      <section class="dc-section">
        <h4>第一个抽的是</h4>
        <div class="dc-seats">
          <button
            v-for="seat in seatOptions"
            :key="seat"
            type="button"
            class="dc-seat"
            :class="{ active: firstSeat === seat }"
            @click="firstSeat = seat"
          >
            {{ seat }}号
          </button>
        </div>
      </section>

      <p class="dc-summary">
        共 {{ roleCount }} 个角色，按 {{ sequenceText }} 号的顺序传递设备。
      </p>

      <button
        type="button"
        class="dc-start"
        :disabled="!roleCount"
        @click="start"
      >
        开始抽取
      </button>
    </div>
  </Modal>
</template>

<script>
import Modal from "./Modal";
import { mapMutations, mapState } from "vuex";

export default {
  components: { Modal },
  computed: {
    ...mapState(["modals", "session"]),
    ...mapState("players", ["players"]),
    roleCount() {
      return (this.session.drawRoles || []).length;
    },
    seatOptions() {
      return this.players.map((player, index) => index + 1);
    },
    // 从 firstSeat 开始、按方向循环，跳过旅行者座位，得到设备传递顺序（1-based 座位号）
    seatOrder() {
      const players = this.players || [];
      const n = players.length;
      if (!n) return [];
      const start = Math.min(Math.max((Number(this.firstSeat) || 1) - 1, 0), n - 1);
      const dir = this.direction === "desc" ? -1 : 1;
      const list = [];
      for (let k = 0; k < n; k++) {
        const idx = dir === 1 ? (start + k) % n : ((start - k) % n + n) % n;
        const player = players[idx];
        if (player && player.role && player.role.team === "traveler") continue;
        list.push(idx + 1);
      }
      return list;
    },
    sequenceText() {
      return this.seatOrder.join("→");
    },
  },
  data() {
    return {
      reveal: "full",
      mode: "shuffle",
      direction: "asc",
      firstSeat: 1,
    };
  },
  watch: {
    "modals.drawConfig"(open) {
      if (!open) return;
      // 每次打开都从默认选项开始（避免上次的选择残留）
      this.reveal = "full";
      this.mode = "shuffle";
      this.direction = "asc";
      this.firstSeat = 1;
    },
  },
  methods: {
    close() {
      this.$store.commit("toggleModal", "drawConfig");
    },
    start() {
      if (!this.roleCount) return;
      const roles = (this.session.drawRoles || []).slice();
      if (this.mode === "shuffle") {
        for (let i = roles.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [roles[i], roles[j]] = [roles[j], roles[i]];
        }
      }
      this.$store.commit("session/setDrawRoles", roles);
      this.$store.commit("session/setDrawConfig", {
        reveal: this.reveal,
        mode: this.mode,
        direction: this.direction,
        firstSeat: this.firstSeat,
      });
      // 打开抽取窗口（toggleModal 互斥，会自动关掉本配置窗）
      this.$store.commit("toggleModal", "draw");
    },
    ...mapMutations(["toggleModal"]),
  },
};
</script>

<style scoped lang="scss">
@import "../../vars.scss";

.dc-panel {
  width: 720px;
  max-width: 92vw;
  max-height: 88vh;
  overflow-y: auto;
  padding: 4px 6px 10px;
  color: #eee9dd;
  text-align: left;
  font-size: 16px;
  line-height: 1.45;
}

.dc-head {
  h3 {
    margin: 0 0 8px;
    font-size: 1.5em;
    font-family: inherit;
    letter-spacing: normal;
  }
  p {
    margin: 0 0 14px;
    color: #b9b9b9;
    font-size: 0.9em;
    line-height: 1.6;
  }
}

.dc-section {
  margin-bottom: 14px;
  h4 {
    margin: 0 0 8px;
    color: #e1c17b;
    font-size: 1em;
    font-family: inherit;
    font-weight: bold;
    letter-spacing: normal;
    text-align: left;
  }
}

.dc-options {
  display: flex;
  gap: 12px;
  &.two > * {
    flex: 1;
  }
}

.dc-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(0, 0, 0, 0.28);
  color: #d9d3c4;
  text-align: left;
  cursor: pointer;
  font-family: inherit;
  font-size: 1em;
  transition: border-color 150ms, background 150ms, box-shadow 150ms;

  &:hover {
    border-color: rgba(225, 193, 123, 0.6);
  }
  &.active {
    border-color: #e8c88f;
    background: rgba(120, 96, 45, 0.28);
    box-shadow: inset 0 0 0 1px rgba(232, 200, 143, 0.4);
  }

  .dc-ico {
    flex: none;
    margin-top: 2px;
    width: 18px;
    color: #e1c17b;
  }
  .dc-main {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    .dc-title {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px;
    }
    b {
      color: #fff;
      font-size: 1em;
    }
    em {
      margin-left: 0;
      font-style: normal; /* 不要浏览器默认的斜体 */
      font-size: 0.88em;
      color: #cfcfcf;
    }
    small {
      font-size: 0.85em;
      line-height: 1.55;
      color: #b9b9b9;
    }
  }
}

.dc-seats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dc-seat {
  min-width: 38px;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.28);
  color: #d9d3c4;
  font-size: 1em;
  font-family: inherit;
  cursor: pointer;
  &:hover {
    border-color: rgba(225, 193, 123, 0.6);
  }
  &.active {
    border-color: #e8c88f;
    background: rgba(120, 96, 45, 0.28);
    color: #fff;
  }
}

.dc-summary {
  margin: 4px 0 14px;
  color: #9a9a9a;
  font-size: 0.85em;
  line-height: 1.6;
}

.dc-start {
  width: 100%;
  padding: 13px 0;
  border: none;
  border-radius: 12px;
  background: #d61f1f;
  color: #fff;
  font-size: 1.05em;
  font-family: inherit;
  font-weight: bold;
  cursor: pointer;
  &:hover {
    background: #e62a2a;
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

@media (max-width: 700px) {
  .dc-panel {
    width: 92vw;
    max-height: none;
    overflow-y: visible;
    font-size: 15px;
  }
  .dc-head h3 {
    font-size: 1.25em;
    margin-bottom: 4px;
  }
  .dc-head p {
    display: none;
  }
  .dc-section {
    margin-bottom: 8px;
  }
  .dc-section h4 {
    font-size: 0.9em;
    margin-bottom: 4px;
  }
  .dc-options.two {
    flex-direction: column;
    gap: 6px;
  }
  .dc-option {
    padding: 7px 10px;
    align-items: center;
  }
  .dc-option .dc-ico {
    width: 16px;
    margin-top: 0;
  }
  .dc-option .dc-main {
    gap: 2px;
  }
  .dc-option .dc-main .dc-title b {
    font-size: 0.95em;
  }
  .dc-option .dc-main small {
    display: none;
  }
  .dc-summary {
    margin: 2px 0 8px;
    font-size: 0.8em;
  }
  .dc-start {
    padding: 10px 0;
    font-size: 1em;
  }
  .dc-seat {
    padding: 3px 8px;
    font-size: 0.9em;
  }
}
</style>
