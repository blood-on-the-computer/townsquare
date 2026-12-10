<template>
  <Modal v-if="modals.fabled" @close="toggleModal('fabled')">
    <h3>选择一个传奇角色</h3>
    <div class="category-bar">
      <button
        class="cat-pill"
        :class="{ active: activeCategory === 'all' }"
        @click="activeCategory = 'all'"
      >
        全部<span class="cat-count">{{ availableFabled.length }}</span>
      </button>
      <button
        v-for="cat in categoryTabs"
        :key="cat.id"
        class="cat-pill"
        :class="{ active: activeCategory === cat.id }"
        :style="
          activeCategory === cat.id
            ? { borderColor: cat.color, color: cat.color }
            : {}
        "
        @click="activeCategory = cat.id"
      >
        {{ cat.name }}<span class="cat-count">{{ cat.count }}</span>
      </button>
      <button
        v-if="uncategorizedCount"
        class="cat-pill"
        :class="{ active: activeCategory === 'uncategorized' }"
        @click="activeCategory = 'uncategorized'"
      >
        未分类<span class="cat-count">{{ uncategorizedCount }}</span>
      </button>
    </div>
    <ul class="tokens">
      <li
        v-for="role in filteredFabled"
        :key="role.id"
        @click="setFabled(role)"
        :style="tokenWidth"
      >
        <Token :role="role" />
      </li>
    </ul>
    <p v-if="!filteredFabled.length" class="empty-tip">该分类下暂无可用角色</p>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";
import Token from "../Token";
import fabledCategories from "../../fabledCategories.json";

export default {
  components: { Token, Modal },
  computed: {
    ...mapState(["modals"]),
    // 当前剧本里可用、且尚未上场的传奇角色
    availableFabled() {
      const fabled = [];
      this.$store.state.fabled.forEach((role) => {
        // don't show fabled that are already in play
        if (
          !this.$store.state.players.fabled.some(
            (fable) => fable.id === role.id,
          ) ||
          role.id === "deusexfiascoold2" // 失败的上帝（非官方）可以循环使用
        ) {
          fabled.push(role);
        }
      });
      return fabled;
    },
    // 角色名 → 分类定义（分类槽的数据源：src/fabledCategories.json）
    categoryByName() {
      const map = {};
      (fabledCategories.categories || []).forEach((cat) => {
        (cat.roles || []).forEach((name) => {
          map[name] = cat;
        });
      });
      return map;
    },
    // 只展示「当前可用角色里确实存在」的分类，并统计各自数量
    categoryTabs() {
      return (fabledCategories.categories || [])
        .map((cat) => ({
          ...cat,
          count: this.availableFabled.filter(
            (role) =>
              this.categoryByName[role.name] &&
              this.categoryByName[role.name].id === cat.id,
          ).length,
        }))
        .filter((cat) => cat.count > 0);
    },
    uncategorizedCount() {
      return this.availableFabled.filter(
        (role) => !this.categoryByName[role.name],
      ).length;
    },
    filteredFabled() {
      if (this.activeCategory === "all") return this.availableFabled;
      if (this.activeCategory === "uncategorized") {
        return this.availableFabled.filter(
          (role) => !this.categoryByName[role.name],
        );
      }
      return this.availableFabled.filter(
        (role) =>
          this.categoryByName[role.name] &&
          this.categoryByName[role.name].id === this.activeCategory,
      );
    },
    tokenWidth() {
      const percentage = 0.06;
      const width = percentage * this.windowWidth;
      return width >= 80 ? "width: 6vw" : "width: 80px";
    },
  },
  watch: {
    // 添加后角色会从“可用列表”移除；若当前分类因此变空就切回「全部」，避免空视图
    categoryTabs(tabs) {
      if (
        this.activeCategory === "all" ||
        this.activeCategory === "uncategorized"
      ) {
        return;
      }
      if (!tabs.some((t) => t.id === this.activeCategory)) {
        this.activeCategory = "all";
      }
    },
    uncategorizedCount(count) {
      if (count === 0 && this.activeCategory === "uncategorized") {
        this.activeCategory = "all";
      }
    },
  },
  data() {
    return {
      activeCategory: "all",
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight,
    };
  },
  mounted() {
    window.addEventListener("resize", this.handleResize);
  },
  beforeDestroy() {
    window.removeEventListener("resize", this.handleResize);
  },
  methods: {
    setFabled(role) {
      // 添加后不关闭窗口，方便连续添加多个传奇角色
      this.$store.commit("players/setFabled", {
        fabled: role,
      });
    },
    handleResize() {
      this.windowWidth = window.innerWidth;
      this.windowHeight = window.innerHeight;
    },
    ...mapMutations(["toggleModal"]),
  },
};
</script>

<style scoped lang="scss">
@import "../../vars.scss";

// 传奇角色网格是 .modal（overflow-y:auto）里滚动的内容。
// token 悬停会 scale(1.2)、能力浮层又是绝对定位，会瞬间把可滚动高度撑大，
// 滚动条出现/消失导致内容左右跳。这里固定预留滚动条槽位，避免抖动。
:deep(.modal) {
  scrollbar-gutter: stable;
}

// 分类槽：一排可换行的分类胶囊，点击切换筛选
.category-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 4px 12px 10px;
  max-width: 95%;

  .cat-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 12px;
    border-radius: 999px;
    border: 1.5px solid rgba(255, 255, 255, 0.35);
    background: rgba(255, 255, 255, 0.06);
    color: rgba(255, 255, 255, 0.85);
    font-size: 13px;
    line-height: 1.4;
    cursor: pointer;
    white-space: nowrap;
    transition: all 150ms ease;

    &:hover {
      background: rgba(255, 255, 255, 0.16);
    }

    &.active {
      background: rgba(255, 255, 255, 0.18);
      color: $fabled;
      border-color: $fabled;
      font-weight: bold;
    }

    .cat-count {
      font-size: 11px;
      opacity: 0.75;
      background: rgba(0, 0, 0, 0.35);
      border-radius: 999px;
      padding: 0 6px;
      min-width: 14px;
      text-align: center;
    }
  }
}

.empty-tip {
  color: rgba(255, 255, 255, 0.6);
  text-align: center;
  margin: 16px 0;
}

ul.tokens {
  // 给 hover 缩放留出空间，减少触碰到滚动边界
  padding: 14px 16px;
  box-sizing: border-box;

  li {
    border-radius: 50%;
    // width: 120px;
    margin: 0.5%;
    transition: transform 500ms ease;

    &:hover {
      transform: scale(1.2);
      z-index: 10;
    }
  }
}
</style>
