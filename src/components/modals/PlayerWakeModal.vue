<template>
  <Modal
    v-if="modals.playerWake"
    class="pw-modal"
    name="player-wake"
    :dismissible="!pending.length"
    @close="close"
  >
    <div class="pw-panel">
      <h3 id="modalTitle" class="pw-title">
        {{ currentMessage ? "快捷回复" : "快捷唤醒记录" }}
      </h3>
      <p class="pw-error" v-if="!quickWake.connected">
        连接已断开；未确认的回复会在重连后沿用原 ID 重试。
      </p>
      <p class="pw-error" v-else-if="!quickWake.hostOnline">
        说书人已离线。回复由房间保存，等待说书人重连查看。
      </p>
      <p class="pw-error" v-if="quickWake.storageError">
        {{ quickWake.storageError }}
      </p>
      <template v-if="currentMessage">
        <header class="pw-head">
          <div>
            <span class="pw-kicker"
              >{{ currentMessage.phase.label }} · 说书人找你</span
            >
            <h3>{{ currentMessage.senderName || "说书人" }}发来消息</h3>
          </div>
          <span class="pw-queue" v-if="pending.length > 1"
            >还有 {{ pending.length - 1 }} 条</span
          >
        </header>

        <div class="pw-message">
          <p>{{ currentMessage.content }}</p>
        </div>

        <div class="pw-toolbar">
          <b>回复草稿</b
          ><button
            type="button"
            :disabled="!replyFragments.length || isSending"
            @click="resetDraft"
          >
            清空</button
          ><button
            type="button"
            class="pw-send"
            :disabled="!replyPreview || isSending"
            @click="submitReply"
          >
            {{ isSending ? "发送中" : "发送" }}
          </button>
        </div>
        <fieldset class="pw-editor" :disabled="isSending" aria-label="回复选项">
          <div class="pw-reply-preview">
            <div v-if="replyFragments.length">
              <button
                v-for="(fragment, index) in replyFragments"
                :key="fragment.id"
                @click="replyFragments.splice(index, 1)"
              >
                {{ fragment.text }} <b>×</b>
              </button>
            </div>
            <em v-else>点击常用回复，或从「添加」中选用内容。</em>
          </div>

          <div class="pw-main-actions">
            <span>常用</span>
            <div>
              <button
                type="button"
                v-for="word in quickReplies"
                :key="word"
                @click="addReply(word)"
              >
                {{ word }}
              </button>
            </div>
          </div>
          <div class="pw-main-actions">
            <span>添加</span>
            <div>
              <button
                type="button"
                v-for="item in pickers"
                :key="item.id"
                :aria-expanded="stage === item.id"
                @click="openSelector(item.id)"
              >
                {{ item.label }}
              </button>
            </div>
          </div>
          <WakePresetMenu
            v-if="stage === 'preset'"
            class="pw-picker"
            @select="addReply"
          />

          <div class="pw-picker" v-if="stage === 'players'">
            <div class="pw-picker-head">
              <b>按顺序选择玩家</b>
              <span>已选 {{ selectedPlayerIds.length }} 项</span>
            </div>
            <div class="pw-choice-list">
              <button
                v-for="player in selectablePlayers"
                :key="player.id"
                :class="{ selected: selectedPlayerIds.includes(player.id) }"
                @click="toggleSelection(selectedPlayerIds, player.id)"
              >
                {{ player.seat }}. {{ player.name }}
                <span v-if="selectedPlayerIds.includes(player.id)">
                  {{ selectedPlayerIds.indexOf(player.id) + 1 }}
                </span>
              </button>
            </div>
            <div class="pw-picker-actions">
              <button class="ghost" @click="stage = 'main'">返回</button>
              <button @click="confirmMulti('players')">完成</button>
            </div>
          </div>

          <div class="pw-picker" v-if="stage === 'roles'">
            <div class="pw-picker-head">
              <b>按顺序选择角色</b>
              <span>只显示当前剧本角色</span>
            </div>
            <div class="pw-choice-list roles">
              <button
                v-for="role in selectableRoles"
                :key="role.id"
                :class="{ selected: selectedRoleIds.includes(role.id) }"
                @click="toggleSelection(selectedRoleIds, role.id)"
              >
                {{ role.name }}
                <span v-if="selectedRoleIds.includes(role.id)">
                  {{ selectedRoleIds.indexOf(role.id) + 1 }}
                </span>
              </button>
            </div>
            <div class="pw-picker-actions">
              <button class="ghost" @click="stage = 'main'">返回</button>
              <button @click="confirmMulti('roles')">完成</button>
            </div>
          </div>

          <form
            class="pw-custom"
            v-if="stage === 'custom'"
            @submit.prevent="confirmCustom"
          >
            <textarea
              v-model="customText"
              maxlength="1000"
              rows="3"
              placeholder="输入回复内容"
              ref="customInput"
              @focus="$store.commit('session/setTyping', true)"
              @blur="$store.commit('session/setTyping', false)"
            ></textarea>
            <div class="pw-picker-actions">
              <button type="button" class="ghost" @click="stage = 'main'">
                返回
              </button>
              <button type="submit" :disabled="!customText.trim()">完成</button>
            </div>
          </form>
        </fieldset>
        <p class="pw-error" v-if="quickWake.notice">{{ quickWake.notice }}</p>
        <p class="pw-error" v-if="session.isReconnecting">
          网络正在重连，回复会在恢复连接后使用原消息 ID 重试。
        </p>
        <p class="pw-note">
          {{
            isSending
              ? "正在向说书人发送回复…"
              : "回复发送成功前不能关闭这条消息。"
          }}
        </p>
      </template>
      <WakeHistory :messages="history" />
    </div>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal";
import WakeHistory from "./WakeHistory";
import WakePresetMenu from "./WakePresetMenu";
import {
  composeText,
  createWakeReply,
  makeId,
  normalizeText,
  phaseSnapshot,
} from "../../logic/quickWake";

const ROLE_TEAMS = ["townsfolk", "outsider", "minion", "demon", "traveler"];

export default {
  name: "PlayerWakeModal",
  components: { Modal, WakeHistory, WakePresetMenu },
  data() {
    return {
      stage: "main",
      replyFragments: [],
      selectedPlayerIds: [],
      selectedRoleIds: [],
      customText: "",
      quickReplies: ["了解", "是", "否"],
      pickers: [
        { id: "players", label: "玩家" },
        { id: "roles", label: "角色" },
        { id: "custom", label: "自定义" },
        { id: "preset", label: "预设" },
      ],
    };
  },
  computed: {
    ...mapState(["modals", "session", "roles", "quickWake", "grimoire"]),
    ...mapState("players", ["players"]),
    history() {
      return this.$store.getters["quickWake/currentMessages"].filter(
        (message) => message.targetPlayerId === this.session.playerId,
      );
    },
    pending() {
      return this.$store.getters["quickWake/pendingForMe"];
    },
    currentMessage() {
      return this.pending[0] || null;
    },
    replyPreview() {
      return composeText(this.replyFragments);
    },
    isSending() {
      return !!(
        this.currentMessage && this.currentMessage.replyStatus === "sending"
      );
    },
    selectablePlayers() {
      return this.players
        .map((player, index) => ({ ...player, seat: index + 1 }))
        .filter((player) => !!player.id);
    },
    selectableRoles() {
      const values =
        this.roles instanceof Map
          ? Array.from(this.roles.values())
          : Array.isArray(this.roles)
          ? this.roles
          : [];
      return values
        .filter((role) => ROLE_TEAMS.includes(role.team))
        .sort((a, b) => String(a.name).localeCompare(String(b.name), "zh-CN"));
    },
  },
  watch: {
    pending: {
      handler(list) {
        if (list.length) {
          this.$store.commit("quickWake/setForceReply", true);
          if (!this.modals.playerWake) {
            this.$store.commit("toggleModal", "playerWake");
          }
        } else {
          this.$store.commit("quickWake/setForceReply", false);
          if (this.modals.playerWake) {
            this.$store.commit("toggleModal", "playerWake");
          }
          this.resetDraft();
        }
      },
      immediate: true,
      deep: true,
    },
    "modals.playerWake"(open) {
      if (!open) this.resetDraft();
    },
    "currentMessage.id"(id, previous) {
      if (id && id !== previous) this.resetDraft();
    },
    stage(stage) {
      if (stage === "custom") {
        this.$nextTick(
          () => this.$refs.customInput && this.$refs.customInput.focus(),
        );
      }
    },
  },
  mounted() {
    window.addEventListener("keydown", this.handleKeydown, true);
  },
  beforeDestroy() {
    window.removeEventListener("keydown", this.handleKeydown, true);
    this.$store.commit("session/setTyping", false);
  },
  methods: {
    handleKeydown(event) {
      if (!this.modals.playerWake || !this.pending.length) return;
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (this.stage !== "main" && !this.isSending) this.stage = "main";
    },
    close() {
      if (this.pending.length) return;
      this.$store.commit("toggleModal", "playerWake");
    },
    resetDraft() {
      this.stage = "main";
      this.replyFragments = [];
      this.selectedPlayerIds = [];
      this.selectedRoleIds = [];
      this.customText = "";
      this.$store.commit("session/setTyping", false);
    },
    addReply(word) {
      if (!word || this.isSending) return;
      this.replyFragments.push({ id: makeId("reply-fragment"), text: word });
    },
    openSelector(type) {
      this.stage = this.stage === type ? "main" : type;
      this.selectedPlayerIds = [];
      this.selectedRoleIds = [];
    },
    toggleSelection(list, id) {
      const index = list.indexOf(id);
      if (index >= 0) list.splice(index, 1);
      else list.push(id);
    },
    confirmMulti(type) {
      const fragments = [];
      if (type === "players") {
        this.selectedPlayerIds.forEach((id) => {
          const player = this.selectablePlayers.find((item) => item.id === id);
          if (player)
            fragments.push({
              id: makeId("reply-fragment"),
              text: `${player.seat}号玩家 ${player.name}`,
            });
        });
      } else {
        this.selectedRoleIds.forEach((id) => {
          const role = this.selectableRoles.find((item) => item.id === id);
          if (role)
            fragments.push({ id: makeId("reply-fragment"), text: role.name });
        });
      }
      this.replyFragments.push(...fragments);
      this.stage = "main";
    },
    confirmCustom() {
      const text = normalizeText(this.customText, 1000);
      if (!text) return;
      this.addReply(text);
      this.customText = "";
      this.stage = "main";
      this.$store.commit("session/setTyping", false);
    },
    submitReply() {
      if (!this.currentMessage || !this.replyPreview || this.isSending) return;
      this.$store.commit("quickWake/setNotice", "");
      try {
        const reply = createWakeReply({
          id: makeId("reply"),
          wakeId: this.currentMessage.id,
          roomId: this.session.sessionId,
          playerId: this.session.playerId,
          senderName: this.session.playerName,
          phase: phaseSnapshot(this.grimoire.isNight, this.grimoire.night),
          content: this.replyPreview,
        });
        this.$store.commit("quickWake/enqueueReply", reply);
      } catch (error) {
        this.$store.commit("quickWake/setNotice", error.message);
      }
    },
  },
};
</script>

<style scoped lang="scss">
.pw-modal ::v-deep .modal.player-wake {
  position: relative;
  width: min(580px, 95vw);
  padding: 0;
  background: #101115;
  border: 1px solid #484d58;
  border-radius: 5px;
}
.pw-modal ::v-deep .modal.player-wake.maximized {
  width: 100%;
  max-width: 100%;
  justify-content: flex-start;
}
.pw-modal ::v-deep .modal.player-wake > .top-right-buttons {
  top: 9px;
  right: 8px;
  display: flex;
  gap: 6px;
}
.pw-modal ::v-deep .modal.player-wake > .top-right-buttons svg {
  width: 18px;
  height: 18px;
}
.pw-panel {
  min-width: 0;
  padding: 0;
  color: #e8ebf0;
  text-align: left;
  font:
    14px/1.4 system-ui,
    sans-serif;
}
.pw-title {
  margin: 0;
  padding: 9px 58px;
  color: #fff;
  background: linear-gradient(
    90deg,
    #173979,
    #121622 22%,
    #101115 50%,
    #221316 78%,
    #751410
  );
  font: 700 16px/1.35 inherit;
  font-family: inherit;
  font-size: 16px;
  text-align: center;
}
.pw-head,
.pw-toolbar,
.pw-main-actions,
.pw-picker-actions,
.pw-picker-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.pw-head,
.pw-toolbar,
.pw-main-actions,
.pw-picker,
.pw-custom,
.pw-message,
.pw-note,
.pw-error {
  margin: 8px 14px;
}
.pw-head {
  justify-content: space-between;
}
.pw-head h3 {
  margin: 2px 0;
  font-size: 15px;
  color: #fff;
}
.pw-kicker,
.pw-queue,
.pw-main-actions > span,
.pw-note,
.pw-reply-preview em,
.pw-picker-head span {
  font-size: 12px;
  color: #aab2c0;
}
.pw-message {
  padding: 7px 10px;
  border-left: 2px solid #6b8ab8;
  background: #191c22;
}
.pw-message p {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.pw-toolbar b {
  margin-right: auto;
}
.pw-editor {
  padding: 0;
  margin: 0;
  min-width: 0;
  border: 0;
}
.pw-panel button {
  min-height: 28px;
  padding: 3px 8px;
  color: #e6e9ee;
  background: #1b1e24;
  border: 1px solid #393e49;
  border-radius: 3px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.pw-panel button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.pw-panel button:hover:not(:disabled),
.pw-panel button.selected,
.pw-panel button[aria-expanded="true"] {
  background: #2b384d;
}
.pw-panel button:focus-visible {
  outline: 2px solid #9bbef5;
  outline-offset: 1px;
}
.pw-panel button.pw-send {
  background: #324f80;
}
.pw-reply-preview {
  margin: 0 14px 9px;
  border: 1px solid #393e48;
  background: #0b0c10;
  padding: 7px;
  min-height: 42px;
  max-height: 130px;
  overflow: auto;
}
.pw-reply-preview div,
.pw-main-actions > div,
.pw-choice-list,
.pw-picker-actions {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}
.pw-reply-preview button {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.pw-main-actions > span {
  width: 32px;
}
.pw-main-actions > div {
  min-width: 0;
  flex: 1;
}
.pw-picker,
.pw-custom {
  padding: 8px;
  border: 1px solid #383d47;
  border-radius: 3px;
  background: #15181d;
}
.pw-choice-list {
  max-height: 140px;
  overflow: auto;
  margin-top: 6px;
}
.pw-picker-actions {
  justify-content: flex-end;
  margin-top: 6px;
}
.pw-custom textarea {
  box-sizing: border-box;
  width: 100%;
  color: #fff;
  background: #101217;
  border: 1px solid #4c5360;
  padding: 6px;
  resize: vertical;
}
.pw-error {
  color: #ffb2a8;
  font-size: 12px;
}
.pw-note {
  margin-bottom: 12px;
}
</style>
