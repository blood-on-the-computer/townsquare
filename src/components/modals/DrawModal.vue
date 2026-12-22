<template>
  <Modal v-if="modals.draw" @close="close" name="draw" class="roles">
    <h3>
      请抽取角色
    </h3>
    <button
      v-if="!session.isSpectator"
      type="button"
      class="draw-peek-btn"
      :class="{ active: showAllRoles }"
      :aria-pressed="String(showAllRoles)"
      @click="showAllRoles = !showAllRoles"
    >
      说书人查看角色
    </button>
    <!-- 牌数决定排几列（见 cols），整个牌子块居中，窗口本身也随内容收紧 -->
    <ul class="tokens" :style="gridStyle">
      <li
        v-for="role in session.drawRoles"
        v-show="Object.keys(displayRole).length === 0"
        :key="role.id"
        @click="storeRole(role)"
        :style="cardStyle"
      >
        <!-- 盲抽是给玩家看的：牌背与亮出的牌都不能带认知覆盖角标 -->
        <Token
          :role="role"
          :show-corner="false"
          :style="{ visibility: showAllRoles ? 'visible' : 'hidden' }"
        />
        <div class="life" v-if="!showAllRoles"></div>
      </li>
    </ul>
    <ul class="reveal" v-if="Object.keys(displayRole).length !== 0">
      <Token
        :role="isTeamReveal ? teamPlaceholderRole : displayRole"
        :show-corner="false"
        :style="revealStyle"
      />
    </ul>
    <div class="multiple">
      <span v-if="Object.keys(displayRole).length === 0">
        <span v-if="drawnRoles.length !== nonTravelerLength">
          <template v-if="currentSeatNumber">请为{{ currentSeatNumber }}号抽取身份</template>
          <template v-else>抽牌完成，请点下方分配</template>
        </span>
      </span>
      <span v-else>请点击确认后交给
        <span v-if="drawnRoles.length === nonTravelerLength">说书人</span>
        <span v-else>下一名玩家</span>
      </span>
    </div>
    <div
      class="button-group"
      v-if="otherTravelers.size && !session.isSpectator"
    >
      <span 
        class="button"
        v-if="Object.keys(displayRole).length === 0"
        @click="finishDraw()"
      >
        <span v-if="drawnRoles.length === nonTravelerLength">分配已抽取角色至魔典</span>
        <span v-else>随机分配剩余角色</span>
      </span>
      <span 
        class="button"
        v-else
        @click="nextRole()"
      >
        确定
      </span>
    </div>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";
import Token from "../Token";

export default {
  components: { Token, Modal },
  props: ["playerIndex"],
  computed: {
    /** 这一轮还没被抽走的牌数（= 要摆出来的牌数） */
    drawCount() {
      return (this.session.drawRoles || []).length;
    },
    /**
     * 按数量决定排几列：先取平方根让行列接近，末行只剩 1 张时多给一列
     * （7 张 → 4+3，不是 6+1 那种孤零零的一行）。
     */
    cols() {
      const n = this.drawCount;
      if (n <= 3) return Math.max(1, n);
      let cols = Math.ceil(Math.sqrt(n));
      if (n % cols === 1) cols += 1;
      return Math.min(6, cols);
    },
    rows() {
      return Math.ceil(this.drawCount / this.cols) || 1;
    },
    /** 牌的大小：宽高都要塞得下，牌少就大一点，牌多就小一点 */
    cardSize() {
      const gap = 12;
      const byWidth = (this.windowWidth * 0.86 - gap * (this.cols - 1)) / this.cols;
      const byHeight = (this.windowHeight * 0.62 - gap * (this.rows - 1)) / this.rows;
      return Math.max(58, Math.min(126, Math.floor(Math.min(byWidth, byHeight))));
    },
    /**
     * 牌背容器：宽度正好装下 cols 列。
     * 保持全局的 flex 换行 + justify-content:center —— 这样每一行
     * （包括末行剩下的牌）都会自动居中，不会出现 6+1 那种靠左的孤行。
     */
    gridStyle() {
      return {
        maxWidth: `${this.cols * this.cardSize + 12 * (this.cols - 1)}px`
      };
    },
    cardStyle() {
      return { width: `${this.cardSize}px` };
    },
    /** 亮出来的一张牌：跟着视口走，电脑端别大到出屏，手机端也别顶满整屏 */
    revealSize() {
      return Math.max(
        150,
        Math.floor(Math.min(this.windowWidth * 0.8, this.windowHeight * 0.6, 430))
      );
    },
    revealStyle() {
      return { width: `${this.revealSize}px` };
    },
    nonTravelerLength() {
      return this.players.filter(player => player.role.team !== "traveler").length;
    },
    drawConfig() {
      return this.session.drawConfig || {};
    },
    isTeamReveal() {
      return this.drawConfig.reveal === "team";
    },
    // 按配置的起始座位/方向，得到设备传递的座位下标顺序（跳过旅行者）
    seatOrder() {
      const players = this.players || [];
      const n = players.length;
      if (!n) return [];
      const cfg = this.drawConfig;
      const start = Math.min(Math.max((Number(cfg.firstSeat) || 1) - 1, 0), n - 1);
      const dir = cfg.direction === "desc" ? -1 : 1;
      const list = [];
      for (let k = 0; k < n; k++) {
        const idx = dir === 1 ? (start + k) % n : ((start - k) % n + n) % n;
        const player = players[idx];
        if (player && player.role && player.role.team === "traveler") continue;
        list.push(idx);
      }
      return list;
    },
    currentSeatNumber() {
      const idx = this.seatOrder[this.orderPos];
      return idx === undefined ? null : idx + 1;
    },
    // 「只给阵营」亮牌用：把阵营映射到 roles.json 里已有的占位角色（镇民/外来者/爪牙/恶魔/旅行者）
    teamPlaceholderRole() {
      const map = {
        townsfolk: "townsfolks",
        outsider: "outsiders",
        minion: "minions",
        demon: "demons",
        traveler: "travelers",
      };
      const team = this.displayRole && this.displayRole.team;
      const id = map[team] || map.townsfolk;
      const fallback = {
        id,
        name: this.teamLabel(team),
        team,
        ability: "",
      };
      const rolesGetter = this.$store.getters.rolesJSONbyId;
      const role = rolesGetter && rolesGetter.get ? rolesGetter.get(id) : null;
      return role || fallback;
    },
    ...mapState(["modals", "session"]),
    ...mapState("players", ["players"]),
    ...mapState(["otherTravelers"])
  },
  data() {
    return {
      displayRole: {},
      orderPos: 0,
      seatRoleMap: {},
      lockedSeatRoles: {},
      drawnRoles: [],
      showAllRoles: false,
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight
    };
  },
  mounted(){
    window.addEventListener("resize", this.handleResize);
    this.resetDrawSession();
  },
  beforeDestroy(){
    window.removeEventListener("resize", this.handleResize);
  },
  watch: {
    // 本组件在页面加载时即挂载，那时座位上可能还没有玩家或角色；
    // 打开抽取窗口时重新定位起始座位并清空临时状态。
    "modals.draw"(isOpen) {
      if (!isOpen) return;
      this.resetDrawSession();
    }
  },
  methods: {
    handleResize(){
      this.windowWidth = window.innerWidth;
      this.windowHeight = window.innerHeight;
    },
    resetDrawSession() {
      this.displayRole = {};
      this.orderPos = 0;
      this.seatRoleMap = {};
      this.drawnRoles = [];
      this.showAllRoles = false;
      // 按魔典锁定：优先用各座位现有角色；若还没配好角色，则用角色池按非旅行者座位顺序锁定
      const players = this.players || [];
      const nonTrav = players
        .map((player, index) => index)
        .filter(index => players[index].role && players[index].role.team !== "traveler");
      const allAssigned = nonTrav.length > 0 && nonTrav.every(index => players[index].role.id);
      const pool = (this.session.drawRoles || []).slice();
      this.lockedSeatRoles = {};
      if (!allAssigned) {
        nonTrav.forEach((seat, rank) => {
          if (pool[rank]) this.lockedSeatRoles[seat] = pool[rank];
        });
      }
    },
    teamLabel(team) {
      const names = this.$store.state.teamsNames || {};
      return names[team] || {
        townsfolk: "镇民",
        outsider: "外来者",
        minion: "爪牙",
        demon: "恶魔",
        traveler: "旅行者",
      }[team] || team;
    },
    storeRole(role) {
      if (Object.keys(this.displayRole).length > 0) return;
      const seat = this.seatOrder[this.orderPos];
      if (seat === undefined) return;
      const index = this.session.drawRoles.indexOf(role);
      if (index < 0) return;
      const card = this.session.drawRoles.splice(index, 1)[0];
      // 按魔典锁定：无论抽到哪张牌，该座位显示/获得的是魔典里原本配好的角色
      let revealRole = card;
      if (this.drawConfig.mode === "locked") {
        let preset = this.players[seat] && this.players[seat].role;
        if ((!preset || !preset.id) && this.lockedSeatRoles[seat]) {
          preset = this.lockedSeatRoles[seat];
        }
        if (preset && preset.id) revealRole = preset;
      }
      this.displayRole = revealRole;
      this.drawnRoles.push(revealRole);
      this.seatRoleMap = { ...this.seatRoleMap, [seat]: revealRole };
    },
    nextRole() {
      this.displayRole = {};
      this.orderPos += 1;
    },
    finishDraw() {
      if (this.drawConfig.mode === "locked") {
        // 按魔典锁定：优先保持座位现有角色；若用角色池锁定，则按锁定映射发牌
        const hasLockedMap = Object.keys(this.lockedSeatRoles).length > 0;
        this.$store.dispatch(
          "dealGrimoireRoles",
          hasLockedMap
            ? { pickRole: (player, idx) => this.lockedSeatRoles[idx] || player.role }
            : {}
        );
      } else {
        // 随机抽牌：已抽到的按座位记录；没抽完的按传递顺序补齐剩余角色
        const remaining = [...this.session.drawRoles];
        const seatRole = { ...this.seatRoleMap };
        let ri = 0;
        this.seatOrder.forEach(idx => {
          if (!seatRole[idx] && ri < remaining.length) {
            seatRole[idx] = remaining[ri++];
          }
        });
        this.$store.dispatch("dealGrimoireRoles", {
          pickRole: (player, idx) => seatRole[idx] || player.role
        });
      }
      this.close();
    },
    close() {
      this.resetDrawSession();
      this.$store.commit("session/setDrawRoles", []);
      this.toggleModal("draw");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style scoped lang="scss">
@import "../../vars.scss";

ul.tokens {
  /* 布局沿用全局 .modal ul 的 flex 换行 + 居中（每行都居中），
     宽度由脚本按牌数算好锁住（max-width 内联），7 张就是 4+3 居中两行 */
  align-content: center;
  gap: 12px;
  max-width: none;
  margin: 0 auto;
  li {
    border-radius: 50%;
    margin: 0;
    transition: all 250ms;
    .buttons {
      display: none;
      position: absolute;
      top: 95%;
      text-align: center;
      width: 100%;
      z-index: 30;
      filter: drop-shadow(0 0 5px rgba(0, 0, 0, 1));
    }
  }
  .life {
    border-radius: 50%;
    width: 100%;
    background: url("../../assets/life.png") center center;
    background-size: 100%;
    border: 3px solid black;
    box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
    cursor: pointer;
    position: absolute;
    left: 0;
    top: 0;

    &:before {
      content: " ";
      display: block;
      padding-top: 100%;
    }

    &:hover {
      transform: scale(1.2);
    }
  }
}
.draw-peek-btn {
  display: block;
  margin: 0 auto 10px;
  padding: 5px 14px;
  border: 1px solid #888;
  border-radius: 6px;
  background: #333;
  color: #eee;
  cursor: pointer;

  &.active {
    background: #2f5d9a;
    border-color: #5b93d6;
  }
}
.roles .modal {
  .multiple {
    display: block;
    text-align: center;
  }
}
</style>
