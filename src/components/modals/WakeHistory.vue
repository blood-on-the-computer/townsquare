<template>
  <section class="wake-history-section">
    <header>
      <h4>
        <button
          v-if="collapsible && !desktop"
          type="button"
          class="wake-history-toggle"
          :aria-expanded="expanded ? 'true' : 'false'"
          @click="toggleHistory"
        >
          <span aria-hidden="true">{{ expanded ? "▾" : "▸" }}</span>
          唤醒记录
        </button>
        <template v-else>唤醒记录</template>
      </h4>
      <small>{{ entries.length }} 条</small>
    </header>
    <div
      v-show="desktop || !collapsible || expanded"
      class="wake-history"
      ref="history"
      aria-live="polite"
      tabindex="0"
      role="region"
      aria-label="唤醒记录"
    >
      <p v-if="!entries.length" class="empty">还没有消息记录。</p>
      <article
        v-for="entry in entries"
        :key="entry.key"
        :class="{ reply: entry.isReply }"
      >
        <div class="meta">
          <span>{{ entry.phase && entry.phase.label }}</span>
          <span>{{ formatTime(entry.createdAt) }}</span>
          <b>{{ entry.sender }}</b>
          <span v-if="entry.status">{{ statusLabel(entry.status) }}</span>
        </div>
        <p>{{ entry.content }}</p>
        <small v-if="entry.error">{{ entry.error }}</small>
      </article>
    </div>
  </section>
</template>
<script>
export default {
  props: {
    messages: { type: Array, default: () => [] },
    collapsible: Boolean,
  },
  data() {
    return { expanded: false, desktop: false };
  },
  computed: {
    entries() {
      const entries = [];
      this.messages.forEach((message) => {
        entries.push({
          key: message.id,
          phase: message.phase,
          createdAt: message.createdAt,
          sender: `说书人 · ${message.senderName || "说书人"}`,
          content: message.content,
          status: message.status,
          error: message.error,
        });
        if (message.reply)
          entries.push({
            key: `${message.id}:reply:${message.reply.id}`,
            isReply: true,
            phase: message.reply.phase || message.phase,
            createdAt: message.reply.createdAt,
            sender: `玩家 · ${
              message.reply.senderName || message.targetName || "玩家"
            }`,
            content: message.reply.content,
            status: message.replyStatus || "replied",
          });
      });
      return entries.sort(
        (a, b) =>
          (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) ||
          Number(!!a.isReply) - Number(!!b.isReply),
      );
    },
  },
  watch: {
    entries() {
      const box = this.$refs.history;
      // 在重绘前判断是否还在看最新记录，避免打断向上翻阅。
      if (
        box &&
        box.clientHeight &&
        box.scrollHeight - box.clientHeight - box.scrollTop <= 12
      ) {
        this.$nextTick(this.scrollToLatest);
      }
    },
  },
  mounted() {
    this.desktopQuery = window.matchMedia(
      "(min-width: 521px) and (min-height: 380px) and (any-pointer: fine)",
    );
    this.desktopQuery.addListener(this.syncDesktop);
    this.syncDesktop();
  },
  beforeDestroy() {
    this.desktopQuery.removeListener(this.syncDesktop);
    if (this.sizeObserver) this.sizeObserver.disconnect();
  },
  methods: {
    syncDesktop() {
      this.desktop = this.desktopQuery.matches;
      const panel = this.$el.closest(".wake-panel");
      const modal = this.$el.closest(".modal");
      if (this.sizeObserver) this.sizeObserver.disconnect();
      if (panel && modal && this.desktop && window.ResizeObserver) {
        const list = this.$refs.history;
        this.sizeObserver = new window.ResizeObserver(() => {
          if (!panel.offsetHeight) return;
          // 只允许列表缩至零；标题、操作区、提示和窗口边框均计入下限。
          const fixed = panel.getBoundingClientRect().height - list.getBoundingClientRect().height;
          const frame = modal.offsetHeight - modal.clientHeight;
          modal.style.setProperty("--wake-min", `${fixed + frame}px`);
        });
        this.sizeObserver.observe(panel);
        this.sizeObserver.observe(list);
      } else if (modal) {
        modal.style.removeProperty("--wake-min");
      }
      this.$nextTick(this.scrollToLatest);
    },
    toggleHistory() {
      this.expanded = !this.expanded;
      if (this.expanded) this.$nextTick(this.scrollToLatest);
    },
    scrollToLatest() {
      const box = this.$refs.history;
      if (box && box.clientHeight) box.scrollTop = box.scrollHeight;
    },
    formatTime(value) {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? ""
        : date.toLocaleTimeString("zh-CN", {
            hour: "2-digit",
            minute: "2-digit",
          });
    },
    statusLabel(status) {
      return (
        {
          sending: "发送中",
          accepted: "服务端已接受，待玩家确认",
          delivered: "已送达",
          replied: "已回复",
          failed: "发送失败",
        }[status] || ""
      );
    },
  },
};
</script>
<style scoped lang="scss">
.wake-history-section {
  margin: 0;
  min-width: 0;
  padding: 10px 14px;
  border-top: 1px solid #383b44;
  text-align: left;
  color: #fff;
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  h4 {
    margin: 0;
    font-family: inherit;
    font-weight: 650;
    font-size: 14px;
    line-height: 1.5;
    color: inherit;
  }
  h4 button.wake-history-toggle {
    padding-inline: 5px;
    border-color: transparent;
    background: transparent;
    color: inherit;
    font: inherit;

    span {
      margin-right: 3px;
    }
  }
  header small {
    font-size: 11px;
    color: #a8afba;
  }
}
.wake-history {
  max-height: min(26vh, 185px);
  margin-top: 5px;
  overflow-y: auto;
  overscroll-behavior: contain;
  article {
    padding: 6px 2px;
    border-top: 1px solid #35383f;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    color: #adb6c4;
    font-size: 11px;
    line-height: 1.4;
  }
  .meta b {
    order: -1;
    color: #dce2ed;
  }
  .reply .meta b {
    color: #b8d2c2;
  }
  p {
    margin: 2px 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 14px;
    line-height: 1.4;
  }
  small {
    color: #ffb2a8;
  }
  .empty {
    color: #aab1bc;
    font-size: 12px;
  }
}
</style>

<style lang="scss">
// 跨越 Modal 的 slot 与两端面板，只在桌面窗口有明确高度时分配剩余空间。
@media (min-width: 521px) and (min-height: 380px) and (any-pointer: fine) {
  .modal:is(.directed-wake, .player-wake):is([data-resized], .maximized) {
    > .slot {
      display: flex;
      flex-direction: column;
      flex: 1 1 0;
      min-height: 0;
      overflow: auto;
    }
    .wake-panel, .dw-body, .wake-history-section {
      display: flex;
      flex-direction: column;
      flex: 1 0 auto;
      > * { flex-shrink: 0; }
    }
    .dw-body { overflow: visible; }
    .wake-history {
      flex: 1 0 0px;
      height: 0;
      min-height: 0;
      max-height: none;
    }
  }
}
</style>
