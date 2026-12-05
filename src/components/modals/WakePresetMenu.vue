<template>
  <section class="wake-presets" aria-label="我的预设">
    <header>
      <strong>我的预设</strong
      ><button ref="add" type="button" @click="edit(null)">新增</button>
    </header>
    <p v-if="!presets.length" class="hint">
      暂无预设。新增后可在此浏览器跨房间使用。
    </p>
    <div class="list">
      <div v-for="(preset, index) in presets" :key="index" class="row">
        <button type="button" class="apply" @click="$emit('select', preset)">
          {{ preset }}
        </button>
        <button
          type="button"
          :aria-label="`编辑预设：${preset}`"
          @click="edit(index)"
        >
          编辑
        </button>
        <button
          type="button"
          :aria-label="`删除预设：${preset}`"
          @click="remove(index)"
        >
          删除
        </button>
      </div>
    </div>
    <form v-if="editing" @submit.prevent="save" @keydown.esc.stop="cancel">
      <input
        ref="input"
        v-model="draft"
        maxlength="500"
        aria-label="预设内容"
        placeholder="输入常用文本"
        @focus="typing(true)"
        @blur="typing(false)"
      />
      <button type="submit" :disabled="!value || duplicate">保存</button>
      <button type="button" @click="cancel">取消</button>
      <small v-if="duplicate">已有相同预设。</small>
    </form>
  </section>
</template>
<script>
import { normalizeText } from "../../logic/quickWake";

export default {
  data: () => ({ editing: false, index: null, draft: "", hasFocus: false }),
  computed: {
    presets() {
      return this.$store.state.quickWake.presets;
    },
    value() {
      return normalizeText(this.draft, 500);
    },
    duplicate() {
      return this.presets.some((p, i) => p === this.value && i !== this.index);
    },
  },
  beforeDestroy() {
    if (this.hasFocus) this.typing(false);
  },
  methods: {
    typing(value) {
      this.hasFocus = value;
      this.$store.commit("session/setTyping", value);
    },
    edit(index) {
      this.index = index;
      this.draft = index === null ? "" : this.presets[index];
      this.editing = true;
      this.$nextTick(() => this.$refs.input && this.$refs.input.focus());
    },
    cancel() {
      if (this.hasFocus) this.typing(false);
      this.editing = false;
      this.index = null;
      this.draft = "";
      this.$nextTick(() => this.$refs.add && this.$refs.add.focus());
    },
    save() {
      if (!this.value || this.duplicate) return;
      if (this.index === null)
        this.$store.commit("quickWake/addPreset", this.value);
      else
        this.$store.commit(
          "quickWake/setPresets",
          this.presets.map((p, i) => (i === this.index ? this.value : p)),
        );
      this.cancel();
    },
    remove(index) {
      if (this.editing && index === this.index) this.cancel();
      else if (this.index !== null && index < this.index) this.index--;
      this.$store.commit("quickWake/removePreset", index);
    },
  },
};
</script>
<style scoped>
.wake-presets {
  min-width: 0;
  text-align: left;
  color: #e4e7ee;
  font-size: 13px;
}
header,
.row,
form {
  display: flex;
  align-items: center;
  gap: 5px;
}
header {
  justify-content: space-between;
  margin-bottom: 5px;
}
.list {
  max-height: 155px;
  overflow: auto;
}
.row {
  border-top: 1px solid #363a42;
}
button,
input {
  font: inherit;
}
button {
  min-height: 28px;
  border: 1px solid transparent;
  background: transparent;
  color: #bec5d1;
  cursor: pointer;
  padding: 3px 6px;
}
button:hover:not(:disabled),
button:focus-visible {
  color: white;
  background: #2b3039;
}
button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.apply {
  flex: 1;
  min-width: 0;
  text-align: left;
  overflow-wrap: anywhere;
  color: white;
}
.hint,
small {
  color: #acb3bf;
}
form {
  flex-wrap: wrap;
  margin-top: 6px;
}
input {
  min-width: 0;
  flex: 1 1 120px;
  padding: 5px 7px;
  color: white;
  background: #13161b;
  border: 1px solid #525867;
  border-radius: 3px;
}
small {
  flex-basis: 100%;
}
</style>
