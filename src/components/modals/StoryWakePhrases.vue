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
// Icons: Font Awesome Free by Fonticons, Inc. (https://fontawesome.com/),
// CC BY 4.0: https://creativecommons.org/licenses/by/4.0/.
const PHRASES = [
  {
    text: "你要使用你的能力吗？",
    color: "brown",
    viewBox: "0 0 320 512",
    path: "M64 160c0-53 43-96 96-96s96 43 96 96c0 42.7-27.9 78.9-66.5 91.4-28.4 9.2-61.5 35.3-61.5 76.6l0 24c0 17.7 14.3 32 32 32s32-14.3 32-32l0-24c0-1.7 .6-4.1 3.5-7.3 3-3.3 7.9-6.5 13.7-8.4 64.3-20.7 110.8-81 110.8-152.3 0-88.4-71.6-160-160-160S0 71.6 0 160c0 17.7 14.3 32 32 32s32-14.3 32-32zm96 352c22.1 0 40-17.9 40-40s-17.9-40-40-40-40 17.9-40 40 17.9 40 40 40z",
  },
  {
    text: "做出你的选择",
    color: "brown",
    viewBox: "0 0 512 512",
    path: "M480 96c17.7 0 32 14.3 32 32s-14.3 32-32 32l-208 0 0-64 208 0zM320 288c17.7 0 32 14.3 32 32s-14.3 32-32 32l-64 0c-17.7 0-32-14.3-32-32s14.3-32 32-32l64 0zm64-64c0 17.7-14.3 32-32 32l-48 0c-17.7 0-32-14.3-32-32s14.3-32 32-32l48 0c17.7 0 32 14.3 32 32zM288 384c17.7 0 32 14.3 32 32s-14.3 32-32 32l-64 0c-17.7 0-32-14.3-32-32s14.3-32 32-32l64 0zm-88-96l.6 0c-5.4 9.4-8.6 20.3-8.6 32 0 13.2 4 25.4 10.8 35.6-24.9 8.7-42.8 32.5-42.8 60.4 0 11.7 3.1 22.6 8.6 32l-8.6 0C71.6 448 0 376.4 0 288l0-61.7c0-42.4 16.9-83.1 46.9-113.1l11.6-11.6C82.5 77.5 115.1 64 149 64l27 0c35.3 0 64 28.7 64 64l0 88c0 22.1-17.9 40-40 40s-40-17.9-40-40l0-56c0-8.8-7.2-16-16-16s-16 7.2-16 16l0 56c0 39.8 32.2 72 72 72z",
  },
  {
    text: "这些角色不在场",
    id: "not-in-play",
    steps: ["roles"],
    format: ([roles]) => `${roles}不在场。`,
    color: "blue",
    viewBox: "0 0 576 512",
    path: "M64 128a112 112 0 1 1 224 0 112 112 0 1 1 -224 0zM0 464c0-97.2 78.8-176 176-176s176 78.8 176 176l0 6c0 23.2-18.8 42-42 42L42 512c-23.2 0-42-18.8-42-42l0-6zM432 64a96 96 0 1 1 0 192 96 96 0 1 1 0-192zm0 240c79.5 0 144 64.5 144 144l0 22.4c0 23-18.6 41.6-41.6 41.6l-144.8 0c6.6-12.5 10.4-26.8 10.4-42l0-6c0-51.5-17.4-98.9-46.5-136.7 22.6-14.7 49.6-23.3 78.5-23.3z",
  },
  {
    text: "他是恶魔",
    id: "demon",
    steps: ["players"],
    format: ([players]) => `${players}是恶魔。`,
    color: "red",
    viewBox: "0 0 384 512",
    path: "M55.1 73.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3L147.2 256 9.9 393.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192.5 301.3 329.9 438.6c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L237.8 256 375.1 118.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192.5 210.7 55.1 73.4z",
  },
  {
    text: "他们是爪牙",
    id: "minions",
    steps: ["players"],
    format: ([players]) => `${players}是爪牙。`,
    color: "crimson",
    viewBox: "0 0 640 512",
    path: "M320 16a104 104 0 1 1 0 208 104 104 0 1 1 0-208zM96 88a72 72 0 1 1 0 144 72 72 0 1 1 0-144zM0 416c0-70.7 57.3-128 128-128 12.8 0 25.2 1.9 36.9 5.4-32.9 36.8-52.9 85.4-52.9 138.6l0 16c0 11.4 2.4 22.2 6.7 32L32 480c-17.7 0-32-14.3-32-32l0-32zm521.3 64c4.3-9.8 6.7-20.6 6.7-32l0-16c0-53.2-20-101.8-52.9-138.6 11.7-3.5 24.1-5.4 36.9-5.4 70.7 0 128 57.3 128 128l0 32c0 17.7-14.3 32-32 32l-86.7 0zM472 160a72 72 0 1 1 144 0 72 72 0 1 1 -144 0zM160 432c0-88.4 71.6-160 160-160s160 71.6 160 160l0 16c0 17.7-14.3 32-32 32l-256 0c-17.7 0-32-14.3-32-32l0-16z",
  },
  {
    text: "你是",
    id: "you-are",
    steps: ["roles"],
    single: true,
    format: ([role]) => `你是${role}。`,
    color: "purple",
    viewBox: "0 0 448 512",
    path: "M224 248a120 120 0 1 0 0-240 120 120 0 1 0 0 240zm-29.7 56C95.8 304 16 383.8 16 482.3 16 498.7 29.3 512 45.7 512l356.6 0c16.4 0 29.7-13.3 29.7-29.7 0-98.5-79.8-178.3-178.3-178.3l-59.4 0z",
  },
  {
    text: "这名玩家是",
    id: "player-is",
    steps: ["players", "roles"],
    single: true,
    format: ([player, role]) => `${player}是${role}`,
    color: "purple",
    viewBox: "0 0 512 512",
    path: "M416 208c0 45.9-14.9 88.3-40 122.7L502.6 457.4c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376C296.3 401.1 253.9 416 208 416 93.1 416 0 322.9 0 208S93.1 0 208 0 416 93.1 416 208zM208 112c-13.3 0-24 10.7-24 24l0 48-48 0c-13.3 0-24 10.7-24 24s10.7 24 24 24l48 0 0 48c0 13.3 10.7 24 24 24s24-10.7 24-24l0-48 48 0c13.3 0 24-10.7 24-24s-10.7-24-24-24l-48 0 0-48c0-13.3-10.7-24-24-24z",
  },
  {
    text: "该角色的能力对你生效",
    id: "ability-affects-you",
    steps: ["roles"],
    format: ([roles]) => `${roles}的能力对你生效。`,
    color: "green",
    viewBox: "0 0 512 512",
    path: "M256 141.3l0 309.3 .5-.2C311.1 427.7 369.7 416 428.8 416l19.2 0 0-320-19.2 0c-42.2 0-84.1 8.4-123.1 24.6-16.8 7-33.4 13.9-49.7 20.7zM230.9 61.5L256 72 281.1 61.5C327.9 42 378.1 32 428.8 32L464 32c26.5 0 48 21.5 48 48l0 352c0 26.5-21.5 48-48 48l-35.2 0c-50.7 0-100.9 10-147.7 29.5l-12.8 5.3c-7.9 3.3-16.7 3.3-24.6 0l-12.8-5.3C184.1 490 133.9 480 83.2 480L48 480c-26.5 0-48-21.5-48-48L0 80C0 53.5 21.5 32 48 32l35.2 0c50.7 0 100.9 10 147.7 29.5z",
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
