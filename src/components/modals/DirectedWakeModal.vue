<template>
  <Modal
    v-if="modals.directedWake"
    class="dw-modal"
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

        <div class="dw-notices" role="status">
          <p class="dw-alert error" v-if="targetLeft">
            该玩家已离座，不能继续发送。已发出的消息仍保留在下方历史中。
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
              <div
                class="dw-choice-list"
                role="group"
                aria-label="按顺序选择玩家"
                v-if="selector === 'players'"
              >
                <button
                  type="button"
                  class="dw-key"
                  v-for="player in selectablePlayers"
                  :key="player.id"
                  :aria-pressed="
                    selectionOrder('player', player.id) ? 'true' : 'false'
                  "
                  @click="
                    toggleSelection(
                      'player',
                      player.id,
                      `${player.seat}号玩家 ${player.name}`,
                    )
                  "
                >
                  {{ player.seat }}号・{{ player.name }}
                  <span v-if="selectionOrder('player', player.id)"
                    >#{{ selectionOrder("player", player.id) }}</span
                  >
                </button>
              </div>
              <div
                class="dw-choice-list"
                role="group"
                aria-label="按顺序选择角色"
                v-else-if="selector === 'roles'"
              >
                <button
                  type="button"
                  class="dw-key"
                  v-for="role in selectableRoles"
                  :key="role.id"
                  :aria-pressed="
                    selectionOrder('role', role.id) ? 'true' : 'false'
                  "
                  @click="toggleSelection('role', role.id, role.name)"
                >
                  {{ role.name }}
                  <span v-if="selectionOrder('role', role.id)"
                    >#{{ selectionOrder("role", role.id) }}</span
                  >
                </button>
              </div>
              <form
                class="dw-custom"
                v-else-if="selector === 'custom'"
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
            <StoryWakePhrases @select="addFragment($event, 'quick')" />
          </section>
        </div>

        <WakeHistory class="dw-history" :messages="history" />

        <details class="dw-phrases-section">
          <summary>完整句式</summary>
          <div class="dw-phrase-content">
            <div class="dw-section-title" v-if="phrase">
              <button type="button" class="dw-link" @click="phrase = null">
                返回句式列表
              </button>
            </div>

            <div class="dw-phrase-list" v-if="!phrase">
              <button
                type="button"
                class="dw-key"
                v-for="item in phrases"
                :key="item.key"
                @click="openPhrase(item)"
              >
                {{ phrasePreview(item) }}
              </button>
            </div>

            <div class="dw-phrase-editor" v-else>
              <div class="dw-phrase-line">
                <template v-for="(seg, index) in phrase.seg">
                  <span :key="'text-' + index" v-if="!isSlot(seg)">{{
                    seg
                  }}</span>
                  <button
                    type="button"
                    class="dw-key"
                    v-else
                    :key="'slot-' + index"
                    :class="{
                      filled: hasPhraseValue(picked[slotKey(seg)]),
                      active: activeSlot === slotKey(seg),
                      optional: isOptional(seg),
                    }"
                    @click="activeSlot = slotKey(seg)"
                  >
                    {{ slotChoice(seg) }}
                  </button>
                </template>
              </div>

              <div class="dw-phrase-options" v-if="activeDef">
                <template v-if="activeType === 'role'">
                  <button
                    type="button"
                    class="dw-key"
                    v-for="role in selectableRoles"
                    :key="role.id"
                    :class="{
                      selected:
                        picked[activeSlot] && picked[activeSlot].id === role.id,
                    }"
                    @click="pickPhraseRole(role)"
                  >
                    {{ role.name }}
                  </button>
                </template>
                <template v-else-if="activeType === 'align'">
                  <button
                    type="button"
                    class="dw-key"
                    v-for="align in ['good', 'evil']"
                    :key="align"
                    :class="{ selected: picked[activeSlot] === align }"
                    @click="pickPhraseValue(align)"
                  >
                    {{ ALIGN_LABEL[align] }}
                  </button>
                </template>
                <template v-else-if="activeType === 'num'">
                  <button
                    type="button"
                    class="dw-key"
                    v-for="number in phraseNumbers"
                    :key="number"
                    :class="{ selected: picked[activeSlot] === number }"
                    @click="pickPhraseValue(number)"
                  >
                    {{ number }}
                  </button>
                </template>
                <template v-else-if="activeType === 'seat'">
                  <button
                    type="button"
                    class="dw-key"
                    v-for="number in players.length"
                    :key="number"
                    :class="{ selected: picked[activeSlot] === number }"
                    @click="pickPhraseValue(number)"
                  >
                    {{ number }}号
                  </button>
                </template>
                <button
                  type="button"
                  class="dw-link"
                  v-if="
                    isOptional(
                      phrase.slots.find((slot) => slot.key === activeSlot),
                    )
                  "
                  @click="$delete(picked, activeSlot)"
                >
                  留空
                </button>
              </div>

              <div class="dw-phrase-actions">
                <span>{{ phraseText || "请填空" }}</span>
                <button
                  type="button"
                  class="dw-key"
                  :disabled="!phraseReady"
                  @click="addPhrase"
                >
                  加入消息
                </button>
              </div>
            </div>
          </div>
        </details>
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
  ALIGN_LABEL,
  QUICK_PHRASES,
  isSlot,
  slotDef,
  slotKey,
  slotLabel,
  slotType,
} from "../../logic/phrases";
import {
  composeText,
  createWakeMessage,
  makeId,
  normalizeText,
  phaseSnapshot,
} from "../../logic/quickWake";

const ROLE_TEAMS = ["townsfolk", "outsider", "minion", "demon", "traveler"];
const PHRASE_NUMBERS = Array.from({ length: 13 }, (_, index) => index);
const hasPhraseValue = (value) =>
  value !== undefined && value !== null && value !== "";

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
  { text: "你的能力未生效", icon: "x" },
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
  data() {
    return {
      fragments: [],
      customText: "",
      selector: "",
      icons: ICONS,
      quickWords: QUICK_WORDS,
      pickers: PICKERS,
      phrases: QUICK_PHRASES,
      phrase: null,
      picked: {},
      activeSlot: "",
      phraseNumbers: PHRASE_NUMBERS,
      ALIGN_LABEL,
    };
  },
  computed: {
    ...mapState(["modals", "session", "grimoire", "roles", "quickWake"]),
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
    currentPhase() {
      return phaseSnapshot(this.grimoire.isNight, this.grimoire.night);
    },
    activeDef() {
      return this.phrase && slotDef(this.phrase, this.activeSlot);
    },
    activeType() {
      return this.activeDef ? this.activeDef.type : "";
    },
    phraseText() {
      if (!this.phrase) return "";
      return this.phrase.seg
        .map((seg) => {
          if (!isSlot(seg)) return seg;
          const value = this.picked[slotKey(seg)];
          const type = slotType(seg);
          if (value === undefined || value === null || value === "") return "";
          if (type === "role") return value.name || "";
          if (type === "align")
            return `${ALIGN_LABEL[value] || value}${seg.suffix || ""}`;
          if (type === "seat") return `${value}号玩家`;
          return String(value);
        })
        .join("");
    },
    phraseReady() {
      if (!this.phrase || !this.phraseText) return false;
      const slots = this.phrase.slots || [];
      const requiredFilled = slots
        .filter((slot) => !slot.optional)
        .every((slot) => hasPhraseValue(this.picked[slot.key]));
      const minFilled = this.phrase.minFilled || 0;
      const filled = slots.filter((slot) =>
        hasPhraseValue(this.picked[slot.key]),
      ).length;
      return requiredFilled && filled >= minFilled;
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
      this.phrase = null;
      this.picked = {};
      this.activeSlot = "";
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
  },
  mounted() {
    this.$nextTick(() => {
      this.markVisibleRepliesSeen();
    });
  },
  methods: {
    hasPhraseValue,
    isSlot,
    slotKey,
    slotType,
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
      if (!this.modals.directedWake || !this.target) return;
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
      this.selector = type;
      this.$nextTick(() => {
        const picker = this.$refs.picker;
        const first =
          this.$refs.customField ||
          (picker && picker.querySelector("button:not(:disabled)"));
        if (first) first.focus();
      });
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
    selectionOrder(kind, id) {
      return (
        this.fragments
          .filter((fragment) => fragment.kind === kind)
          .findIndex((fragment) => fragment.sourceId === id) + 1
      );
    },
    toggleSelection(kind, id, text) {
      const index = this.fragments.findIndex(
        (fragment) => fragment.kind === kind && fragment.sourceId === id,
      );
      if (index >= 0) this.removeFragment(index);
      else this.addFragment(text, kind, id);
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
    phrasePreview(item) {
      return item.seg
        .map((seg) => (isSlot(seg) ? `[${slotLabel(slotType(seg))}]` : seg))
        .join("");
    },
    openPhrase(item) {
      this.phrase = item;
      this.picked = {};
      (item.slots || []).forEach((slot) => {
        if (slot.default !== undefined) this.picked[slot.key] = slot.default;
      });
      this.activeSlot = item.firstSlot || this.firstEmptySlot();
    },
    firstEmptySlot() {
      const empty = (this.phrase.slots || []).find(
        (slot) => !hasPhraseValue(this.picked[slot.key]),
      );
      return (empty || (this.phrase.slots || [])[0] || {}).key || "";
    },
    isOptional(seg) {
      const def =
        seg && seg.key ? seg : slotDef(this.phrase, slotKey(seg || {}));
      return !!(def && def.optional);
    },
    slotChoice(seg) {
      const value = this.picked[slotKey(seg)];
      const type = slotType(seg);
      if (value === undefined || value === null || value === "")
        return slotLabel(type);
      if (type === "role") return value.name;
      if (type === "align") return ALIGN_LABEL[value];
      if (type === "seat") return `${value}号`;
      return String(value);
    },
    pickPhraseRole(role) {
      if (this.activeType !== "role") return;
      this.$set(this.picked, this.activeSlot, role);
      this.activeSlot = this.firstEmptySlot();
    },
    pickPhraseValue(value) {
      if (!this.activeDef || this.activeType === "role") return;
      this.$set(this.picked, this.activeSlot, value);
      this.activeSlot = this.firstEmptySlot();
    },
    addPhrase() {
      if (!this.phraseReady) return;
      this.addFragment(this.phraseText, "phrase");
      this.phrase = null;
      this.picked = {};
    },
  },
};
</script>

<style scoped lang="scss">
/* The native Modal owns visibility, dismissal and maximization. */
.dw-modal ::v-deep .modal.directed-wake {
  position: relative;
  box-sizing: border-box;
  width: min(766px, calc(100vw - 20px));
  max-width: none;
  max-height: 94vh;
  max-height: 94dvh;
  padding: 0;
  overflow: hidden;
  border: 1px solid #545964;
  border-radius: 5px;
  background: #0c0d10;
  box-shadow:
    0 16px 55px #05070ba8,
    0 2px 7px #0009;
  color: #f0f1f4;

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
  --dw-muted: #a2a8b3;
  --dw-line: #35383f;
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
  input,
  summary {
    &:focus-visible {
      outline: 2px solid #adcaff;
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
  border-bottom: 1px solid #45464e;
  background: linear-gradient(
    90deg,
    #184499 0%,
    #121621 22%,
    #101115 50%,
    #221316 78%,
    #8c0608 100%
  );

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
  border-color: #7498d0;
  background: #324f80;
  color: #f6f9ff;
  font-weight: 650;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: #42639b;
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
.dw-choice-list,
.dw-custom {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 5px;
}

.dw-key {
  max-width: 100%;
  border-color: #393e49;
  background: #1a1d23;
  color: inherit;
  overflow-wrap: anywhere;

  &:hover:not(:disabled) {
    border-color: #646e80;
    background: #2a303c;
  }
  &[aria-expanded="true"],
  &[aria-pressed="true"],
  &.selected {
    border-color: #61779a;
    background: #29384d;
    color: #eaf1ff;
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

.dw-choice-list,
.dw-phrase-options {
  max-height: 160px;
  overflow: auto;
  padding: 3px;
  margin: -3px;
  scrollbar-color: #515969 #14161a;
}

.dw-choice-list span {
  color: #bdd2f6;
  font-size: 10px;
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

.dw-phrases-section {
  padding: 0 var(--dw-inset) 8px;
  font-size: 12px;

  summary {
    width: fit-content;
    padding: 3px 0;
    color: var(--dw-muted);
    cursor: pointer;

    &:hover {
      color: #f0f1f4;
    }
  }
}

.dw-phrase-content {
  padding: 8px 0 4px;
}

.dw-phrase-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;

  button {
    justify-content: flex-start;
    text-align: left;
  }
}

.dw-phrase-line,
.dw-phrase-options,
.dw-phrase-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.dw-phrase-line {
  padding: 8px;
  border: 1px solid var(--dw-line);
  border-radius: 3px;
  background: #121419;

  .filled {
    background: #272e3c;
  }
  .active {
    border-color: #97b5e3;
  }
  .optional {
    border-style: dashed;
  }
}

.dw-phrase-options {
  margin-top: 5px;
}
.dw-phrase-actions {
  justify-content: space-between;
  margin-top: 8px;

  span {
    color: #c3c9d5;
    overflow-wrap: anywhere;
  }
}

@container dw-panel (max-width: 550px) {
  .dw-compose,
  .dw-story,
  .dw-context,
  .dw-phrases-section {
    --dw-inset: 12px;
  }
  .dw-grid,
  .dw-phrase-list {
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
