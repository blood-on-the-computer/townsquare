<template>
  <div class="story-quick-options">
    <button
      v-for="phrase in phrases"
      :key="phrase.text"
      type="button"
      :class="phrase.color"
      :data-phrase="phrase.id"
      @click="$emit('select', phrase)"
    >
      <svg :viewBox="phrase.viewBox" aria-hidden="true">
        <path fill="currentColor" :d="phrase.path" />
      </svg>
      <span>{{ phrase.text }}</span>
    </button>
  </div>
</template>

<script>
import icons from "./storyWakeIcons";

const PHRASES = [
  {
    text: "你要使用你的能力吗？",
    color: "brown",
    ...icons.question,
  },
  {
    text: "做出你的选择",
    color: "brown",
    ...icons.handPointRight,
  },
  {
    text: "这些角色不在场",
    id: "not-in-play",
    steps: [{ mode: "roles", after: "不在场" }],
    color: "blue",
    ...icons.userGroup,
  },
  {
    text: "他是恶魔",
    id: "demon",
    steps: [{ mode: "players", after: "是恶魔" }],
    color: "red",
    ...icons.cross,
  },
  {
    text: "他们是爪牙",
    id: "minions",
    steps: [{ mode: "players", after: "是爪牙" }],
    color: "crimson",
    ...icons.users,
  },
  {
    text: "你是",
    id: "you-are",
    steps: [{ mode: "roles", before: "你是" }],
    single: true,
    color: "purple",
    ...icons.user,
  },
  {
    text: "这名玩家是",
    id: "player-is",
    steps: [{ mode: "players", after: "是" }, { mode: "roles" }],
    single: true,
    color: "purple",
    ...icons.magnifyingGlassPlus,
  },
  {
    text: "该角色的能力对你生效",
    id: "ability-affects-you",
    steps: [{ mode: "roles", after: "的能力对你生效" }],
    color: "green",
    ...icons.bookOpen,
  },
];

export default {
  name: "StoryWakePhrases",
  data() {
    return { phrases: PHRASES };
  },
  methods: {
    focusPhrase(id) {
      const trigger = this.$el.querySelector(`[data-phrase="${id}"]`);
      if (trigger) trigger.focus();
    },
  },
};
</script>

<style scoped>
.story-quick-options {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 5px;
}

button {
  position: relative;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  min-height: 28px;
  gap: 5px;
  padding: 3px 8px;
  border: 1px solid #ffffff9c;
  border-radius: 3px;
  background: linear-gradient(160deg, var(--story-light), var(--story-dark));
  box-shadow: inset 0 -16px 18px #0005;
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 650;
  line-height: 16px;
  text-align: left;
  text-shadow: 0 1px 2px #000c;
  cursor: pointer;
  transition: filter 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

button::before {
  content: "";
  position: absolute;
  inset: 2px;
  border: 1px solid #ffffff30;
  pointer-events: none;
}

button:hover {
  filter: brightness(1.16);
}

button:active {
  transform: translateY(1px);
}

button:focus-visible {
  outline: 2px solid #adcaff;
  outline-offset: 2px;
}

svg {
  width: 14px;
  height: 12px;
  flex: none;
  color: #ffffffb8;
  filter: drop-shadow(0 1px 1px #000b);
}

span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.brown {
  --story-light: #6d351f;
  --story-dark: #32140e;
}
.blue {
  --story-light: #13709b;
  --story-dark: #10314f;
}
.red {
  --story-light: #a31539;
  --story-dark: #3d0614;
}
.crimson {
  --story-light: #801133;
  --story-dark: #230611;
}
.purple {
  --story-light: #7c3f91;
  --story-dark: #2d173b;
}
.green {
  --story-light: #29843e;
  --story-dark: #123416;
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
  button:active {
    transform: none;
  }
}
</style>
