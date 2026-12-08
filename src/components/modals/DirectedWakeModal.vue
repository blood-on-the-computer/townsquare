<template>
  <Modal
    v-if="modals.directedWake"
    class="dw-modal"
    :class="{ 'dw-picking': picking }"
    name="directed-wake"
    @close="close"
  >
    <div class="dw-panel" v-if="target">
      <header class="dw-head">
        <h3 id="modalTitle">
          <font-awesome-icon :icon="icons.bell" /> 快捷唤醒
        </h3>
      </header>

      <div class="dw-body">
        <div class="dw-context" id="modalDescription">
          <div class="dw-recipient">
            <span class="dw-seat" aria-hidden="true">{{ target.seat }}</span>
            <div>
              <span class="dw-kicker">唤醒对象</span>
              <strong>{{ target.seat }}号・{{ target.name }}</strong>
            </div>
          </div>
          <div class="dw-context-badges">
            <span class="dw-phase">
              <font-awesome-icon
                :icon="grimoire.isNight ? icons.moon : icons.sun"
              />
              {{ currentPhase.label }}
            </span>
            <span
              class="dw-presence"
              :class="{ off: targetLeft || targetOffline }"
            >
              <span aria-hidden="true"></span>
              {{ targetLeft ? "已离座" : targetOffline ? "离线" : "在线" }}
            </span>
          </div>
        </div>

        <WakeHistory :messages="history" />

        <div class="dw-notices" role="status">
          <p class="dw-alert error" v-if="targetLeft">
            该玩家已离座，不能继续发送。已发出的消息仍保留在唤醒记录中。
          </p>
          <p class="dw-alert" v-if="session.isReconnecting">
            网络正在重连，发送任务会保留原消息 ID 并重试。
          </p>
          <p class="dw-alert error" v-if="!quickWake.connected">
            连接已断开，暂不能发送。重连后会重试未确认的消息。
          </p>
          <p class="dw-alert error" v-else-if="targetOffline && !targetLeft">
            目标玩家已离线，暂不能发送。
          </p>
          <p class="dw-alert" v-if="quickWake.storageError">
            {{ quickWake.storageError }}
          </p>
          <p class="dw-alert error" v-if="quickWake.notice">
            {{ quickWake.notice }}
          </p>
        </div>

        <div class="dw-grid">
          <section class="dw-compose" aria-labelledby="dw-draft-title">
            <div class="dw-section-title">
              <h4 id="dw-draft-title">
                <font-awesome-icon :icon="icons.text" /> 消息草稿
              </h4>
              <div class="dw-draft-actions">
                <button
                  type="button"
                  class="dw-link"
                  :disabled="!fragments.length"
                  @click="clearFragments"
                >
                  <font-awesome-icon :icon="icons.trash" /> 清空
                </button>
                <button
                  type="button"
                  class="dw-send"
                  :disabled="!canSend"
                  @click="sendMessage"
                >
                  <font-awesome-icon :icon="icons.send" /> 发送
                </button>
              </div>
            </div>
            <div
              class="dw-preview"
              ref="draft"
              role="group"
              aria-label="草稿内容"
            >
              <button
                type="button"
                class="dw-fragment"
                v-for="(fragment, index) in fragments"
                :key="fragment.id"
                :data-kind="fragment.kind"
                :aria-label="'移除：' + fragment.text"
                @click="removeFragment(index, true)"
              >
                <span>{{ fragment.text }}</span>
                <font-awesome-icon :icon="icons.x" />
              </button>
              <span class="dw-placeholder" v-if="!fragments.length">
                点击快捷消息，或从「添加」中选用预设。
              </span>
            </div>
            <p class="dw-draft-count" v-if="fragments.length">
              已添加 {{ fragments.length }} 项
            </p>

            <h4 class="dw-quick-title">
              <font-awesome-icon :icon="icons.bolt" /> 快捷消息
            </h4>
            <div class="dw-shortcuts">
              <div class="dw-quick-row">
                <span>常用</span>
                <div class="dw-options" ref="common">
                  <button
                    type="button"
                    class="dw-key"
                    v-for="word in quickWords"
                    :key="word.text"
                    @click="addFragment(word.text, 'quick')"
                  >
                    <font-awesome-icon
                      :class="word.icon"
                      :icon="icons[word.icon]"
                    />
                    {{ word.text }}
                  </button>
                </div>
              </div>
              <div class="dw-quick-row">
                <span>数字</span>
                <div class="dw-options">
                  <button
                    type="button"
                    class="dw-key number"
                    v-for="number in [0, 1, 2, 3, 4, 5]"
                    :key="number"
                    @click="addFragment(number, 'quick')"
                  >
                    {{ number }}
                  </button>
                </div>
              </div>
              <div class="dw-quick-row">
                <span>添加</span>
                <div class="dw-options" ref="pickerButtons">
                  <button
                    type="button"
                    class="dw-key"
                    v-for="item in pickers"
                    :key="item.id"
                    :data-picker="item.id"
                    :aria-expanded="selector === item.id ? 'true' : 'false'"
                    @click="openSelector(item.id)"
                  >
                    <font-awesome-icon :icon="icons[item.icon]" />
                    {{ item.label }}
                  </button>
                </div>
              </div>
            </div>

            <div
              class="dw-picker"
              v-if="selector"
              ref="picker"
              @keydown.esc.stop="closeSelector"
            >
              <form
                class="dw-custom"
                v-if="selector === 'custom'"
                @submit.prevent="addCustom"
              >
                <input
                  ref="customField"
                  v-model="customText"
                  aria-label="自定义消息"
                  maxlength="500"
                  placeholder="输入自定义消息"
                  autocomplete="off"
                  @focus="$store.commit('session/setTyping', true)"
                  @blur="$store.commit('session/setTyping', false)"
                />
                <button
                  type="submit"
                  class="dw-key"
                  :disabled="!customText.trim()"
                >
                  加入草稿
                </button>
              </form>
              <WakePresetMenu
                v-if="selector === 'preset'"
                @select="addFragment"
              />
            </div>
          </section>

          <section class="dw-story" aria-labelledby="dw-story-title">
            <h4 id="dw-story-title">
              <font-awesome-icon :icon="icons.bell" /> 说书人常用
            </h4>
            <StoryWakePhrases ref="storyPhrases" @select="selectStoryPhrase" />
          </section>
        </div>
      </div>
    </div>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal";
import WakeHistory from "./WakeHistory";
import WakePresetMenu from "./WakePresetMenu";
import StoryWakePhrases from "./StoryWakePhrases";
import {
  faBell,
  faBolt,
  faBookmark,
  faCheck,
  faCommentAlt,
  faMask,
  faMoon,
  faPaperPlane,
  faPen,
  faSun,
  faThumbsDown,
  faThumbsUp,
  faTimes,
  faTrashAlt,
  faUser,
} from "@fortawesome/free-solid-svg-icons";
import {
  composeText,
  createWakeMessage,
  makeId,
  normalizeText,
  phaseSnapshot,
} from "../../logic/quickWake";

const ICONS = {
  bell: faBell,
  bolt: faBolt,
  bookmark: faBookmark,
  check: faCheck,
  mask: faMask,
  moon: faMoon,
  pen: faPen,
  send: faPaperPlane,
  sun: faSun,
  text: faCommentAlt,
  thumbDown: faThumbsDown,
  thumbUp: faThumbsUp,
  trash: faTrashAlt,
  user: faUser,
  x: faTimes,
};
const QUICK_WORDS = [
  { text: "善良", icon: "thumbUp" },
  { text: "了解", icon: "text" },
  { text: "邪恶", icon: "thumbDown" },
  { text: "是", icon: "check" },
  { text: "否", icon: "x" },
  { text: "你得知", icon: "text" },
  { text: "重新选择目标", icon: "x" },
];
const PICKERS = [
  { id: "players", label: "玩家", icon: "user" },
  { id: "roles", label: "角色", icon: "mask" },
  { id: "custom", label: "自定义", icon: "pen" },
  { id: "preset", label: "预设", icon: "bookmark" },
];

export default {
  name: "DirectedWakeModal",
  components: { Modal, WakeHistory, WakePresetMenu, StoryWakePhrases },
  props: { picking: Boolean },
  data() {
    return {
      fragments: [],
      customText: "",
      selector: "",
      storySelection: null,
      icons: ICONS,
      quickWords: QUICK_WORDS,
      pickers: PICKERS,
    };
  },
  computed: {
    ...mapState(["modals", "session", "grimoire", "quickWake"]),
    ...mapState("players", ["players"]),
    target() {
      const chosen = this.quickWake.activeTarget;
      if (!chosen) return null;
      const live = this.players.find((player) => player.id === chosen.playerId);
      return {
        playerId: chosen.playerId,
        name: live ? live.name : chosen.name,
        seat: live ? this.players.indexOf(live) + 1 : chosen.seat,
        connected: !!live,
        returnTo: chosen.returnTo || null,
      };
    },
    targetOffline() {
      return (
        !!this.target &&
        !this.quickWake.onlinePlayerIds.includes(this.target.playerId)
      );
    },
    targetLeft() {
      return !!this.target && !this.target.connected;
    },
    history() {
      const targetId = this.target && this.target.playerId;
      if (!targetId) return [];
      return this.$store.getters["quickWake/sentForTarget"](targetId);
    },
    preview() {
      return composeText(this.fragments);
    },
    canSend() {
      return !!(
        this.preview &&
        this.target &&
        !this.targetLeft &&
        !this.targetOffline &&
        this.quickWake.connected
      );
    },
    currentPhase() {
      return phaseSnapshot(this.grimoire.isNight, this.grimoire.night);
    },
  },
  watch: {
    "modals.directedWake"(open) {
      if (open) {
        // 打开窗口即视为“看到”该玩家已有的回复 → 黄铃转绿
        this.$nextTick(this.markVisibleRepliesSeen);
        return;
      }
      this.$store.commit("session/setTyping", false);
      this.fragments = [];
      this.customText = "";
      this.selector = "";
      this.storySelection = null;
    },
    history: {
      handler() {
        this.$nextTick(() => {
          // 窗口开着时收到回复，也算“看到” → 直接绿
          this.markVisibleRepliesSeen();
        });
      },
      deep: true,
    },
    picking(active) {
      if (!active) this.$nextTick(this.markVisibleRepliesSeen);
    },
  },
  mounted() {
    this.$nextTick(() => {
      this.markVisibleRepliesSeen();
    });
  },
  methods: {
    close() {
      const returnTo = this.target && this.target.returnTo;
      this.$store.commit("toggleModal", "directedWake");
      this.$store.commit("quickWake/closeTarget");
      // 特殊窗口能力：DirectedWake 自带“关掉后回哪”；若以后多个窗口都要“返回来源”，
      // 可把这套 returnTo 抽象成通用 modalMeta / 窗口属性。
      if (returnTo) this.$store.commit("toggleModal", returnTo);
    },
    // 说书人正在看该玩家的快捷唤醒窗口时，把该玩家已回复的消息标记为“已查看”
    markVisibleRepliesSeen() {
      if (!this.modals.directedWake || this.picking || !this.target) return;
      const list =
        this.$store.getters["quickWake/sentForTarget"](this.target.playerId) ||
        [];
      if (!list.some((message) => message.reply && !message.replySeenAt))
        return;
      this.$store.commit(
        "quickWake/markRepliesSeenForTarget",
        this.target.playerId,
      );
    },
    addFragment(text, kind = "preset", sourceId = null) {
      const value = normalizeText(String(text), 1000);
      if (!value) return;
      this.fragments.push({
        id: makeId("fragment"),
        text: value,
        kind,
        sourceId,
      });
      this.$nextTick(() => {
        const draft = this.$refs.draft;
        if (draft) draft.scrollTop = draft.scrollHeight;
      });
    },
    removeFragment(index, restoreFocus = false) {
      this.fragments.splice(index, 1);
      if (restoreFocus) {
        this.$nextTick(() => {
          const draft = this.$refs.draft;
          const token =
            draft && draft.children[Math.min(index, this.fragments.length - 1)];
          if (token) token.focus();
          else this.focusCommon();
        });
      }
    },
    focusCommon() {
      const common = this.$refs.common;
      if (common) common.firstElementChild.focus();
    },
    clearFragments() {
      this.fragments = [];
      this.focusCommon();
    },
    openSelector(type) {
      if (this.selector === type) {
        this.closeSelector();
        return;
      }
      if (this.selector === "custom")
        this.$store.commit("session/setTyping", false);
      if (type === "players" || type === "roles") {
        this.selector = "";
        const roleIds = type === "roles"
          ? this.fragments
              .filter(({ kind, sourceId }) => kind === "role" && sourceId != null)
              .map(({ sourceId }) => sourceId)
          : [];
        this.$emit("pick", { mode: type, roleIds });
        return;
      }
      this.selector = type;
      this.$nextTick(() => {
        const picker = this.$refs.picker;
        const first =
          this.$refs.customField ||
          (picker && picker.querySelector("button:not(:disabled)"));
        if (first) first.focus();
      });
    },
    selectStoryPhrase(phrase) {
      if (!phrase.steps) {
        this.addFragment(phrase.text, "quick");
        return;
      }
      if (this.selector === "custom") {
        this.$store.commit("session/setTyping", false);
      }
      this.selector = "";
      this.storySelection = { phrase, parts: [] };
      this.openStoryPicker();
    },
    openStoryPicker() {
      const { phrase, parts } = this.storySelection;
      this.$emit("pick", {
        mode: phrase.steps[parts.length].mode,
        single: !!phrase.single,
        confirmLabel: parts.length + 1 < phrase.steps.length ? "下一步" : "完成",
      });
    },
    finishStoryPicker(mode, value) {
      const { phrase, parts } = this.storySelection;
      if (value) {
        const labels = mode === "players"
          ? value.players.map(({ text }) => text)
          : value.roles.map(({ name }) => name);
        if (labels.length && (!phrase.single || labels.length === 1)) {
          parts.push(labels);
          if (parts.length < phrase.steps.length) {
            this.openStoryPicker();
            return;
          }
          phrase.steps.forEach(({ mode: stepMode, before, after }, index) => {
            if (before) this.addFragment(before, "quick");
            const kind = stepMode === "players" ? "player" : "role";
            parts[index].forEach((label) => this.addFragment(label, kind));
            if (after) this.addFragment(after, "quick");
          });
        }
      }
      this.storySelection = null;
      const phrases = this.$refs.storyPhrases;
      if (phrases) phrases.focusPhrase(phrase.id);
    },
    finishPicker(mode, value) {
      if (this.storySelection) {
        this.finishStoryPicker(mode, value);
        return;
      }
      if (mode === "players" && value) {
        value.players.forEach(({ text, id }) => this.addFragment(text, "player", id));
      }
      if (mode === "roles" && value) {
        const deselectedIds = new Set(value.deselectedIds);
        this.fragments = this.fragments.filter(
          ({ kind, sourceId }) => kind !== "role" || !deselectedIds.has(sourceId),
        );
        const existingIds = new Set(this.fragments.filter(({ kind }) => kind === "role").map(({ sourceId }) => sourceId));
        value.roles.forEach(({ id, name }) => {
          if (!existingIds.has(id)) this.addFragment(name, "role", id);
        });
      }
      const buttons = this.$refs.pickerButtons;
      if (buttons) buttons.querySelector(`[data-picker="${mode}"]`).focus();
    },
    closeSelector() {
      const current = this.selector;
      if (current === "custom") this.$store.commit("session/setTyping", false);
      this.selector = "";
      const buttons = this.$refs.pickerButtons;
      const trigger =
        buttons && buttons.querySelector(`[data-picker="${current}"]`);
      if (trigger) trigger.focus();
    },
    addCustom() {
      const text = normalizeText(this.customText, 500);
      if (!text) return;
      this.addFragment(text, "custom");
      this.customText = "";
      if (this.$refs.customField) this.$refs.customField.focus();
    },
    sendMessage() {
      if (!this.canSend) return;
      try {
        const message = createWakeMessage({
          id: makeId("wake"),
          roomId: this.session.sessionId,
          senderPlayerId: this.session.playerId,
          senderName: this.session.playerName || "说书人",
          targetPlayerId: this.target.playerId,
          targetSeat: this.target.seat,
          targetName: this.target.name,
          phase: this.currentPhase,
          content: this.preview,
        });
        this.$store.commit("quickWake/setNotice", "");
        this.$store.commit("quickWake/enqueueMessage", message);
        this.fragments = [];
        // 该窗口若带 returnTo（从夜间助手打开），发送完自动关闭并回到来源
        if (this.target && this.target.returnTo) {
          this.$nextTick(() => this.close());
        } else {
          this.focusCommon();
        }
      } catch (error) {
        this.$store.commit("quickWake/setNotice", error.message);
      }
    },
  },
};
</script>

<style scoped lang="scss">
@use "./wakeTheme" as wake;

.dw-modal.dw-picking {
  display: none;
}

.dw-modal ::v-deep .modal.directed-wake {
  position: relative;
  box-sizing: border-box;
  width: min(766px, calc(100vw - 20px));
  max-width: none;
  max-height: 94vh;
  max-height: 94dvh;
  padding: 0;
  overflow: hidden;
  border: 1px solid wake.$frame;
  border-radius: 5px;
  background: wake.$surface;
  box-shadow: wake.$shadow;
  color: wake.$text;

  > .slot {
    min-height: 0;
    display: flex;
  }

  > .top-right-buttons {
    display: flex;
    align-items: center;
    gap: 2px;
    top: 7px;
    right: 7px;

    > .top-right-button {
      box-sizing: border-box;
      width: 28px;
      height: 28px;
      padding: 7px;
      border: 1px solid transparent;
      border-radius: 3px;
      color: #fff;

      &:hover {
        border-color: #ffffff23;
        background: #ffffff17;
      }
    }
  }

  &.maximized {
    width: 100%;
    max-height: 100%;
    justify-content: flex-start;
    border: 0;
    border-radius: 0;

    > .slot {
      flex: 1;
    }
  }
}

.dw-panel {
  --dw-muted: #{wake.$muted};
  --dw-line: #{wake.$separator};
  --dw-inset: 16px;
  --dw-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  container: dw-panel / inline-size;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
  font-family: "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC",
    system-ui, sans-serif;
  font-size: 14px;
  line-height: 1.4;
  text-align: left;

  h3,
  h4,
  p {
    margin: 0;
  }

  h3,
  h4 {
    color: inherit;
    font-family: inherit;
  }

  h4 {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    font-weight: 650;
    letter-spacing: 0.04em;

    svg {
      color: #b1b8c6;
    }
  }

  button,
  input {
    box-sizing: border-box;
    font-family: inherit;
    transition:
      background-color 160ms var(--dw-ease),
      border-color 160ms var(--dw-ease),
      color 160ms var(--dw-ease);
  }

  button {
    cursor: pointer;

    &:disabled {
      cursor: not-allowed;
    }

    &:not(:disabled):active {
      transform: translateY(1px);
    }
  }

  button,
  input {
    &:focus-visible {
      outline: 2px solid wake.$focus;
      outline-offset: 2px;
    }
  }
}

.dw-head {
  display: grid;
  flex: none;
  min-height: 42px;
  place-items: center;
  padding-inline: 68px;
  border-bottom: 1px solid wake.$header-border;
  background: wake.$header;

  h3 {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.13em;
    white-space: nowrap;
  }
}

.dw-body {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-color: #515969 #14161a;
}

.dw-context,
.dw-recipient,
.dw-context-badges,
.dw-phase,
.dw-presence {
  display: flex;
  align-items: center;
}

.dw-context {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 11px var(--dw-inset);
  border-bottom: 1px solid var(--dw-line);
  background: #ffffff05;
}

.dw-recipient {
  min-width: 0;
  gap: 9px;

  strong {
    letter-spacing: 0.035em;
    overflow-wrap: anywhere;
  }
}

.dw-seat {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  flex: none;
  width: 31px;
  height: 31px;
  border: 1px solid #4d5669;
  border-radius: 50%;
  background: #252b35;
  color: #e4edff;
  font:
    700 15px Georgia,
    serif;
}

.dw-kicker {
  display: block;
  margin-bottom: 2px;
  color: var(--dw-muted);
  font-size: 10px;
  line-height: 1.2;
  letter-spacing: 0.12em;
}

.dw-context-badges {
  flex-wrap: wrap;
  gap: 12px;
  color: #c7cbd4;
  font-size: 12px;
}

.dw-phase,
.dw-presence {
  gap: 6px;
  white-space: nowrap;
}

.dw-phase {
  padding-right: 12px;
  border-right: 1px solid #3d414a;
}

.dw-presence {
  color: #c2d1c9;

  > span {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #85bb9a;
  }

  &.off {
    color: #c1bac0;
    > span {
      background: #9a8990;
    }
  }
}

.dw-panel .dw-alert {
  margin: 6px var(--dw-inset) 0;
  padding: 5px 8px;
  border-radius: 3px;
  background: #262423;
  color: #e7d3b4;
  font-size: 12px;

  &.error {
    background: #2d1b20;
    color: #ecc0bc;
  }
}

.dw-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
}

.dw-compose,
.dw-story {
  min-width: 0;
  padding: 13px var(--dw-inset) 12px;
}

.dw-story {
  border-left: 1px solid var(--dw-line);
  background: #ffffff03;

  h4 {
    min-height: 28px;
    margin-bottom: 7px;
  }
}

.dw-section-title,
.dw-draft-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.dw-section-title {
  justify-content: space-between;
  min-height: 28px;
  margin-bottom: 7px;
}

.dw-link,
.dw-send,
.dw-key,
.dw-fragment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 1px solid transparent;
  border-radius: 3px;
  font-size: 12px;
  line-height: 1.3;
}

.dw-link {
  padding: 4px 7px;
  background: transparent;
  color: #c3c9d5;
  font-size: 11px;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: #262a33;
    color: #fff;
  }
  &:disabled {
    color: #7e8593;
  }
}

.dw-send,
.dw-key {
  min-height: 28px;
  padding: 3px 8px;
}

.dw-send {
  border-color: wake.$action-border;
  background: wake.$action;
  color: wake.$action-text;
  font-weight: 650;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: wake.$action-hover;
  }
  &:disabled {
    border-color: #3c424e;
    background: #24272f;
    color: #969da9;
  }
}

.dw-preview {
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

.dw-placeholder {
  padding: 3px 2px;
  color: #a0a6b0;
  font-size: 12px;
}

.dw-fragment {
  max-width: 100%;
  min-width: 0;
  gap: 7px;
  padding: 4px 7px;
  border-color: #4a5467;
  background: #232c3a;
  color: inherit;
  text-align: left;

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
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  svg {
    flex: none;
    width: 9px;
    color: #c1c9d7;
  }
}

.dw-panel .dw-draft-count {
  margin-top: 4px;
  color: var(--dw-muted);
  font-size: 11px;
  text-align: right;
}

.dw-panel .dw-quick-title {
  margin: 12px 0 7px;
}

.dw-shortcuts {
  display: grid;
  gap: 5px;
}

.dw-quick-row {
  display: grid;
  grid-template-columns: 35px minmax(0, 1fr);
  gap: 7px;

  > span {
    color: var(--dw-muted);
    font-size: 11px;
    line-height: 28px;
  }
}

.dw-options,
.dw-custom {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 5px;
}

.dw-key {
  max-width: 100%;
  border-color: wake.$button-border;
  background: wake.$button;
  color: inherit;
  overflow-wrap: anywhere;

  &:hover:not(:disabled) {
    border-color: wake.$hover-border;
    background: wake.$hover;
  }
  &[aria-expanded="true"] {
    border-color: wake.$selected-border;
    background: wake.$selected;
    color: wake.$selected-text;
  }
  &:disabled {
    opacity: 0.48;
  }
  &.number {
    min-width: 31px;
    font-variant-numeric: tabular-nums;
  }
  svg {
    flex: none;
    font-size: 11px;
    color: #bec6d4;
  }
  .thumbUp {
    color: #70a8ff;
  }
  .thumbDown {
    color: #f48087;
  }
}

.dw-picker {
  margin: 7px 0 0 42px;
  padding: 8px;
  border: 1px solid #373c47;
  border-radius: 3px;
  background: #15181e;
}

.dw-custom input {
  flex: 1 1 110px;
  width: 100%;
  min-width: 0;
  min-height: 29px;
  padding: 5px 7px;
  border: 1px solid #505868;
  border-radius: 3px;
  background: #0e1014;
  color: #f1f2f6;
  font-size: 12px;

  &::placeholder {
    color: #a1a7b3;
  }
}

@container dw-panel (max-width: 550px) {
  .dw-compose,
  .dw-story,
  .dw-context {
    --dw-inset: 12px;
  }
  .dw-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .dw-story {
    border-left: 0;
    border-top: 1px solid var(--dw-line);
  }
  .dw-picker {
    margin-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dw-panel button,
  .dw-panel input {
    transition: none;
  }
  .dw-panel button:not(:disabled):active {
    transform: none;
  }
}
</style>
