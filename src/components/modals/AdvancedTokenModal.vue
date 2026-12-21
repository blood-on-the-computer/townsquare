<template>
  <Modal class="advanced-token" @close="toggleModal('advancedToken')" v-if="modals.advancedToken">
    <h3>高级放置提醒标记</h3>

    <section class="at-section">
      <h4>标记文字</h4>
      <input
        ref="text"
        class="at-text"
        v-model="text"
        maxlength="30"
        placeholder="输入提示标记的文字"
        @keyup.enter="submit"
      />
      <div class="at-tags">
        <span class="at-label">常用标签</span>
        <button
          type="button"
          v-for="tag in textTags"
          :key="tag"
          class="at-chip"
          :class="{ on: text === tag }"
          @click="applyTag(tag)"
        >{{ tag }}</button>
        <button
          type="button"
          class="at-chip"
          :class="{ on: !!iconRole && text === isRoleTagText }"
          :disabled="!iconRole"
          :title="iconRole ? '' : '先选择角色图标'"
          @click="applyIsRoleTag"
        >{{ isRoleTagLabel }}</button>
      </div>
    </section>

    <section class="at-section">
      <h4>角色图标</h4>
      <div class="at-icon-row">
        <div class="at-icon-preview" v-if="iconRole">
          <Token :role="iconRole" :show-corner="false" />
        </div>
        <div class="at-icon-preview at-icon-empty" v-else>?</div>
        <div class="at-icon-info">
          <div class="at-icon-name">{{ iconRole ? iconRole.name : "默认图标（不指定角色）" }}</div>
          <div class="at-icon-actions">
            <button type="button" class="at-btn" @click="openRolePicker">
              {{ iconRole ? "更换角色图标" : "选择角色图标" }}
            </button>
            <button type="button" class="at-btn ghost" v-if="iconRole" @click="iconRoleId = null">清除图标</button>
          </div>
        </div>
      </div>
    </section>

    <section class="at-section">
      <h4>放给谁</h4>
      <div class="at-group-row">
        <span class="at-label">阵营</span>
        <button
          type="button"
          v-for="group in alignmentOptions"
          :key="group.key"
          class="at-chip"
          :class="{ on: isGroupActive(group) }"
          @click="toggleGroup(group)"
        >{{ group.label }}（{{ groupCount(group) }}）</button>
      </div>
      <div class="at-group-row">
        <span class="at-label">角色类型</span>
        <button
          type="button"
          v-for="group in teamOptions"
          :key="group.key"
          class="at-chip"
          :class="{ on: isGroupActive(group) }"
          @click="toggleGroup(group)"
        >{{ group.label }}（{{ groupCount(group) }}）</button>
      </div>
      <div class="at-target-row">
        <button type="button" class="at-btn" @click="openPlayerPicker">自选玩家</button>
        <button type="button" class="at-btn ghost" v-if="selectedIndexes.length" @click="selectedIndexes = []">清空选择</button>
        <span class="at-count">已选 {{ selectedIndexes.length }} 人</span>
      </div>
      <p class="at-selected" v-if="selectedSummary">{{ selectedSummary }}</p>
    </section>

    <section class="at-section">
      <div class="at-existing-head">
        <h4>从场上已有 token 读取</h4>
        <button type="button" class="at-btn" @click="showExisting = !showExisting">
          {{ showExisting ? "收起" : "选择已有 token" }}
        </button>
      </div>
      <div v-if="showExisting" class="at-existing-list">
        <button
          type="button"
          v-for="token in existingTokens"
          :key="token.key"
          class="at-existing-item"
          @click="pickExistingToken(token)"
        >
          <span class="at-existing-name">{{ token.name || "（无文字）" }}</span>
          <small>{{ token.owner }}</small>
        </button>
        <p v-if="!existingTokens.length" class="at-existing-empty">场上还没有提示标记</p>
      </div>
    </section>

    <footer class="at-footer">
      <button type="button" class="at-btn ghost" @click="toggleModal('advancedToken')">取消</button>
      <button type="button" class="at-btn primary" :disabled="!canSubmit" @click="submit">
        确认放置（{{ selectedIndexes.length }}）
      </button>
    </footer>

    <WakeSeatPicker
      v-if="picker === 'players'"
      mode="players"
      confirm-label="选定玩家"
      @choose="onPlayersChosen"
      @cancel="picker = null"
    />
    <WakeSeatPicker
      v-if="picker === 'roles'"
      mode="roles"
      :single="true"
      :wide-roles="true"
      :initial-role-ids="iconRoleId ? [iconRoleId] : []"
      confirm-label="选定图标"
      @choose="onRoleChosen"
      @cancel="picker = null"
    />
  </Modal>
</template>

<script>
import Modal from "./Modal";
import Token from "./../Token";
import WakeSeatPicker from "./WakeSeatPicker.vue";
import { mapMutations, mapState } from "vuex";

const TEXT_TAGS = ["醉酒", "中毒", "死亡", "错误信息", "失去能力"];
const ALIGNMENT_OPTIONS = [
  { key: "good", label: "善良玩家", kind: "alignment", value: "good" },
  { key: "evil", label: "邪恶玩家", kind: "alignment", value: "evil" }
];
const TEAM_OPTIONS = [
  { key: "townsfolk", label: "镇民玩家", kind: "team", team: "townsfolk" },
  { key: "outsider", label: "外来者玩家", kind: "team", team: "outsider" },
  { key: "minion", label: "爪牙玩家", kind: "team", team: "minion" },
  { key: "demon", label: "恶魔玩家", kind: "team", team: "demon" }
];

export default {
  name: "AdvancedTokenModal",
  components: { Modal, Token, WakeSeatPicker },
  props: {
    initialPlayerIndex: { type: Number, default: null }
  },
  data() {
    return {
      text: "",
      textTags: TEXT_TAGS,
      alignmentOptions: ALIGNMENT_OPTIONS,
      teamOptions: TEAM_OPTIONS,
      iconRoleId: null,
      selectedIndexes: [],
      picker: null,
      showExisting: false
    };
  },
  computed: {
    ...mapState(["modals", "session", "roles", "grimoire"]),
    ...mapState("players", ["players", "stTokens"]),
    iconRole() {
      return this.iconRoleId ? this.roles.get(this.iconRoleId) || null : null;
    },
    isRoleTagText() {
      return this.iconRole ? `是${this.iconRole.name}` : "";
    },
    isRoleTagLabel() {
      return this.iconRole ? `是${this.iconRole.name}` : "是(角色名)";
    },
    existingTokens() {
      const list = [];
      this.players.forEach((player, playerIndex) => {
        const reminders = Array.isArray(player.reminders) ? player.reminders : [];
        reminders.forEach((item, tokenIndex) => {
          if (!item) return;
          list.push({
            key: `p-${playerIndex}-${tokenIndex}`,
            name: item.name || "",
            role: item.role || "",
            playerIndex,
            owner: `${playerIndex + 1}号 ${player.name || "空座位"}`
          });
        });
      });
      (this.stTokens || []).forEach((item, tokenIndex) => {
        if (!item) return;
        list.push({
          key: `st-${tokenIndex}`,
          name: item.name || "",
          role: item.role || "",
          playerIndex: null,
          owner: "说书人标记"
        });
      });
      return list;
    },
    canSubmit() {
      return !!this.text.trim() && this.selectedIndexes.length > 0;
    },
    selectedSummary() {
      return this.selectedIndexes
        .map(index => {
          const player = this.players[index];
          if (!player) return "";
          return `${index + 1}号 ${player.name || "空座位"}`;
        })
        .filter(Boolean)
        .join("、");
    }
  },
  watch: {
    "modals.advancedToken"(open) {
      if (!open) return;
      this.resetForm();
      this.$nextTick(() => {
        if (this.$refs.text) this.$refs.text.focus();
      });
    }
  },
  methods: {
    ...mapMutations(["toggleModal"]),
    resetForm() {
      this.text = "";
      this.iconRoleId = null;
      this.picker = null;
      this.showExisting = false;
      this.selectedIndexes = [];
      if (
        Number.isInteger(this.initialPlayerIndex) &&
        this.players[this.initialPlayerIndex]
      ) {
        this.selectedIndexes = [this.initialPlayerIndex];
      }
    },
    applyTag(tag) {
      this.text = tag;
    },
    applyIsRoleTag() {
      if (this.iconRole) this.text = this.isRoleTagText;
    },
    pickExistingToken(token) {
      if (!token) return;
      this.text = token.name || "";
      this.iconRoleId = token.role && this.roles.get(token.role) ? token.role : null;
      if (Number.isInteger(token.playerIndex)) {
        this.selectedIndexes = [token.playerIndex];
      }
      this.showExisting = false;
    },
    /**
     * 玩家的真实阵营：默认按角色 team（镇民/外来者=善良，爪牙/恶魔=邪恶）；
     * 但若身上有「善良」/「邪恶」token，则以 token 为准（可跨阵营改变）。
     */
    alignmentOf(player) {
      const reminders = Array.isArray(player.reminders) ? player.reminders : [];
      for (let i = reminders.length - 1; i >= 0; i--) {
        const item = reminders[i];
        if (!item) continue;
        const name = String(item.name || "").trim();
        if (name === "善良" || item.role === "good") return "good";
        if (name === "邪恶" || item.role === "evil") return "evil";
      }
      const team = player.role && player.role.team;
      if (team === "townsfolk" || team === "outsider") return "good";
      if (team === "minion" || team === "demon") return "evil";
      return null;
    },
    groupIndexes(group) {
      return this.players
        .map((player, index) => ({ player, index }))
        .filter(({ player }) => {
          if (group.kind === "alignment") return this.alignmentOf(player) === group.value;
          return !!(player.role && player.role.team === group.team);
        })
        .map(({ index }) => index);
    },
    groupCount(group) {
      return this.groupIndexes(group).length;
    },
    isGroupActive(group) {
      const indexes = this.groupIndexes(group);
      return indexes.length > 0 && indexes.every(index => this.selectedIndexes.includes(index));
    },
    toggleGroup(group) {
      const indexes = this.groupIndexes(group);
      if (!indexes.length) return;
      const selected = new Set(this.selectedIndexes);
      const allSelected = indexes.every(index => selected.has(index));
      indexes.forEach(index => {
        if (allSelected) selected.delete(index);
        else selected.add(index);
      });
      this.selectedIndexes = Array.from(selected).sort((a, b) => a - b);
    },
    openPlayerPicker() {
      this.picker = "players";
    },
    openRolePicker() {
      this.picker = "roles";
    },
    onPlayersChosen(value) {
      this.picker = null;
      if (!value || !Array.isArray(value.players)) return;
      this.selectedIndexes = Array.from(
        new Set(value.players.map(item => item.index).filter(Number.isInteger))
      ).sort((a, b) => a - b);
    },
    onRoleChosen(value) {
      this.picker = null;
      const role = value && Array.isArray(value.roles) ? value.roles[0] : null;
      if (role) this.iconRoleId = role.id;
    },
    submit() {
      if (!this.canSubmit) return;
      const text = this.text.trim();
      const icon = this.iconRole || { id: "custom", name: "", image: "", imageAlt: "", team: "" };
      const reminder = {
        role: icon.id || "custom",
        roleName: icon.name || "",
        name: text,
        image: icon.image || "",
        imageAlt: icon.imageAlt || "",
        team: icon.team || ""
      };
      let count = 0;
      this.selectedIndexes.forEach(index => {
        const player = this.players[index];
        if (!player) return;
        const reminders = Array.isArray(player.reminders) ? player.reminders : [];
        const value = [...reminders, reminder];
        this.$store.commit("players/update", { player, property: "reminders", value });
        if (!this.session.isSpectator && reminder.role !== "custom") {
          this.$store.commit("players/update", {
            player,
            property: "stReminders",
            value: value.filter(item => item.role !== "custom")
          });
        }
        count++;
      });
      this.$root.$emit("notify", `已向 ${count} 名玩家放置提示标记「${text}」。`, "ok");
      this.toggleModal("advancedToken");
    }
  }
};
</script>

<style lang="scss" scoped>
.advanced-token {
  min-width: 420px;
  max-width: 560px;
}

.at-section {
  margin: 12px 0;
}

h4 {
  margin: 0 0 6px;
  color: #ddd;
}

.at-text {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  font-size: 16px;
}

.at-tags,
.at-group-row {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.at-label {
  color: #bbb;
  font-size: 13px;
}

.at-chip {
  padding: 4px 10px;
  border: 1px solid #888;
  border-radius: 12px;
  background: transparent;
  color: #eee;
  cursor: pointer;

  &.on {
    background: #2f7d4f;
    border-color: #5ec48a;
  }
}

.at-icon-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.at-icon-preview {
  width: 64px;
  height: 64px;
  flex: 0 0 64px;
}

.at-icon-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px dashed #777;
  border-radius: 50%;
  color: #999;
  font-size: 24px;
}

.at-icon-name {
  margin-bottom: 6px;
}

.at-icon-actions,
.at-target-row,
.at-footer {
  display: flex;
  align-items: center;
  gap: 8px;
}

.at-target-row {
  margin-top: 8px;
}

.at-count {
  margin-left: auto;
  color: #bbb;
}

.at-selected {
  margin: 6px 0 0;
  color: #eee;
  font-size: 13px;
  word-break: break-all;
}

.at-existing-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  h4 {
    margin: 0;
  }
}

.at-existing-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  max-height: 150px;
  overflow: auto;
}

.at-existing-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 4px 8px;
  border: 1px solid #888;
  border-radius: 6px;
  background: #222;
  color: #eee;
  cursor: pointer;

  small {
    color: #aaa;
  }
}

.at-existing-empty {
  margin: 0;
  color: #999;
}

.at-btn {
  padding: 5px 12px;
  border: 1px solid #888;
  border-radius: 6px;
  background: #333;
  color: #eee;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  &.ghost {
    background: transparent;
  }
  &.primary {
    background: #2f5d9a;
    border-color: #5b93d6;
  }
}

.at-footer {
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
