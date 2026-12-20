<template>
  <Modal
    v-if="modals.playerWake"
    class="pw-modal"
    :class="{ 'pw-picking': picking }"
    name="player-wake"
    draggable-window
    :dismissible="!pending.length"
    @close="close"
  >
    <div class="pw-panel wake-panel">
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
          <WakeDraft
            v-model="replyFragments"
            class="pw-reply-preview"
            :disabled="isSending"
            @remove="replyFragments.splice($event, 1)"
            @empty-focus="focusCommon"
          >
            <span class="pw-placeholder">点击常用回复，或从「添加」中选用内容。</span>
          </WakeDraft>

          <div class="pw-main-actions">
            <span>常用</span>
            <div ref="common">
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
                :data-picker="item.id"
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
            @select="addReply($event, 'preset')"
          />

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
      <WakeHistory :messages="history" collapsible />
    </div>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal";
import WakeDraft from "./WakeDraft";
import WakeHistory from "./WakeHistory";
import WakePresetMenu from "./WakePresetMenu";
import {
  composeText,
  createWakeReply,
  makeId,
  normalizeText,
  phaseSnapshot,
} from "../../logic/quickWake";

export default {
  name: "PlayerWakeModal",
  components: { Modal, WakeDraft, WakeHistory, WakePresetMenu },
  props: { picking: Boolean },
  data() {
    return {
      stage: "main",
      replyFragments: [],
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
    ...mapState(["modals", "session", "quickWake", "grimoire"]),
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
      if (id !== previous) {
        if (this.picking) this.$emit("cancel-pick");
        if (id) this.resetDraft();
      }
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
      if (this.picking || !this.modals.playerWake || !this.pending.length) return;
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
      this.customText = "";
      this.$store.commit("session/setTyping", false);
    },
    focusCommon() {
      const common = this.$refs.common;
      if (common) common.firstElementChild.focus();
    },
    addReply(word, kind = "quick") {
      if (!word || this.isSending) return;
      this.replyFragments.push({ id: makeId("reply-fragment"), text: word, kind });
    },
    openSelector(type) {
      if (type === "players" || type === "roles") {
        this.stage = "main";
        this.$emit("pick", { mode: type });
      } else {
        this.stage = this.stage === type ? "main" : type;
      }
    },
    finishPicker(mode, value) {
      if (mode === "players" && value) value.players.forEach(({ text }) => this.addReply(text, "player"));
      if (mode === "roles" && value) value.roles.forEach(({ name }) => this.addReply(name, "role"));
      const trigger = this.$el.querySelector(`[data-picker="${mode}"]`);
      if (trigger) trigger.focus();
    },
    confirmCustom() {
      const text = normalizeText(this.customText, 1000);
      if (!text) return;
      this.addReply(text, "custom");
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
@use "./wakeTheme" as wake;

.pw-modal.pw-picking {
  display: none;
}

.pw-modal ::v-deep .modal.player-wake {
  position: relative;
  width: min(580px, 95vw);
  padding: 0;
  background: wake.$surface;
  border: 1px solid wake.$frame;
  box-shadow: wake.$shadow;
  border-radius: 5px;

  @media (min-width: 521px) and (min-height: 380px) and (any-pointer: fine) {
    &:not(.maximized) {
      box-sizing: border-box;
      overflow: visible;
      > .slot {
        min-height: 0;
        overflow: auto;
        border-radius: inherit;
      }
      .pw-title {
        position: sticky;
        top: 0;
      }
      &[data-resized] {
        position: absolute;
        max-width: none;
        max-height: none;
        width: min(var(--width), 100% - 20px);
        height: min(max(var(--height), var(--wake-min, 0px)), 100% - 20px);
        left: clamp(10px, var(--left), 100% - var(--width) - 10px);
        top: clamp(10px, var(--top), 100% - max(var(--height), var(--wake-min, 0px)) - 10px);
      }
    }
  }
}
.pw-modal ::v-deep .modal.player-wake.maximized {
  width: 100%;
  max-width: 100%;
  justify-content: flex-start;
}
.pw-modal ::v-deep .modal.player-wake > .top-right-buttons {
  top: 9px;
  right: 8px;
  z-index: 1;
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
  color: wake.$text;
  text-align: left;
  font:
    14px/1.4 system-ui,
    sans-serif;
}
.pw-title {
  margin: 0;
  padding: 9px 58px;
  color: inherit;
  border-bottom: 1px solid wake.$header-border;
  background: wake.$header;
  font: 700 16px/1.35 inherit;
  font-family: inherit;
  font-size: 16px;
  text-align: center;
}
.pw-head,
.pw-toolbar,
.pw-main-actions,
.pw-picker-actions {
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
.pw-placeholder {
  font-size: 12px;
  color: wake.$muted;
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
  color: inherit;
  background: wake.$button;
  border: 1px solid wake.$button-border;
  border-radius: 3px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.pw-panel button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.pw-panel button:hover:not(:disabled) {
  border-color: wake.$hover-border;
  background: wake.$hover;
}
.pw-panel button[aria-expanded="true"] {
  border-color: wake.$selected-border;
  background: wake.$selected;
  color: wake.$selected-text;
}
.pw-panel button:focus-visible {
  outline: 2px solid wake.$focus;
  outline-offset: 1px;
}
.pw-panel button.pw-send {
  border-color: wake.$action-border;
  background: wake.$action;
  color: wake.$action-text;

  &:hover:not(:disabled) {
    background: wake.$action-hover;
  }
}
.pw-reply-preview {
  margin: 0 14px 9px;
  min-height: 42px;
  max-height: 130px;
}
.pw-main-actions > div,
.pw-picker-actions {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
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
