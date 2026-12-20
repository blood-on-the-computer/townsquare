"use strict";
// Exercises the real Vuex module/persistence and component logic without a browser.
// This deliberately does not replace the manual browser/layout acceptance pass.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const Vue = require("vue");
const Vuex = require("vuex");
const logic = require("../src/logic/quickWake");
Vue.use(Vuex);
function load(relative, bindings = {}) {
  let source = fs.readFileSync(path.join(__dirname, "..", relative), "utf8");
  if (relative.endsWith(".vue"))
    source = source.split("<script>")[1].split("</script>")[0];
  const icons = {};
  source = source.replace(
    /import\s*\{([^{}]+)\}\s*from\s*["']@fortawesome\/free-solid-svg-icons["'];?/g,
    (_, names) => {
      const library = require("@fortawesome/free-solid-svg-icons");
      for (const key of names
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean))
        icons[key] = library[key];
      return "";
    },
  );
  source = source.replace(/import\s+[\s\S]*?\s+from\s+["'][^"']+["'];?/g, "");
  source = source.replace("export default", "return");
  const values = { ...logic, ...icons, ...bindings };
  return Function(...Object.keys(values), source)(...Object.values(values));
}
const wakeModule = load("src/store/modules/quickWake.js");
function storeFor(storage) {
  const plugin = load("src/store/quickWakePersistence.js", {
    window: { localStorage: storage },
  });
  return new Vuex.Store({
    state: { modals: { directedWake: false, playerWake: false } },
    mutations: {
      toggleModal(state, name) {
        state.modals[name] = !state.modals[name];
      },
    },
    modules: {
      quickWake: wakeModule,
      session: {
        namespaced: true,
        state: () => ({ sessionId: "", playerId: "" }),
        mutations: {
          setSessionId(state, value) {
            state.sessionId = value;
          },
          setPlayerId(state, value) {
            state.playerId = value;
          },
        },
      },
    },
    plugins: [plugin],
  });
}
function storageFor() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) || null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}
function enter(store, room = "123", player = "p1") {
  store.commit("session/setPlayerId", player);
  store.commit("session/setSessionId", room);
}
function message(id, createdAt = "2026-01-01T00:00:00Z") {
  return logic.createWakeMessage({
    id,
    roomId: "123",
    targetPlayerId: "p1",
    content: id,
    createdAt,
  });
}
let count = 0;
function test(name, run) {
  try {
    run();
    count++;
    console.log("PASS", name);
  } catch (error) {
    console.error("FAIL", name, error.stack);
    process.exitCode = 1;
  }
}
test("实际持久化插件恢复未回复队列，房间和身份隔离", () => {
  const storage = storageFor();
  const a = storeFor(storage);
  enter(a);
  a.commit("quickWake/receiveIncoming", message("first"));
  a.commit("quickWake/receiveIncoming", message("second"));
  a.commit("quickWake/addPreset", "跨房间预设");
  const b = storeFor(storage);
  enter(b);
  assert.deepStrictEqual(
    b.getters["quickWake/pendingForMe"].map((m) => m.id),
    ["first", "second"],
  );
  b.commit("session/setSessionId", "456");
  assert.strictEqual(b.getters["quickWake/pendingCount"], 0);
  assert.deepStrictEqual(Array.from(b.state.quickWake.presets), ["跨房间预设"]);
  b.commit("session/setSessionId", "123");
  b.commit("session/setPlayerId", "p2");
  assert.strictEqual(b.getters["quickWake/pendingCount"], 0);
});
test("待回复队列使用首次接收顺序而非发送时间", () => {
  const store = storeFor(storageFor());
  enter(store);
  store.commit(
    "quickWake/receiveIncoming",
    message("z-first", "2026-01-02T00:00:00Z"),
  );
  store.commit(
    "quickWake/receiveIncoming",
    message("a-second", "2026-01-01T00:00:00Z"),
  );
  store.commit(
    "quickWake/receiveIncoming",
    message("z-first", "2026-01-02T00:00:00Z"),
  );
  assert.deepStrictEqual(
    store.getters["quickWake/pendingForMe"].map((m) => m.id),
    ["z-first", "a-second"],
  );
});
test("被拒回复不能绕过强制回复，重复接收不能清掉已确认回复", () => {
  const store = storeFor(storageFor());
  enter(store);
  const incoming = message("reply-test");
  store.commit("quickWake/receiveIncoming", incoming);
  const reply = logic.createWakeReply({
    id: "reply-id",
    wakeId: incoming.id,
    roomId: "123",
    playerId: "p1",
    content: "了解",
  });
  store.commit("quickWake/enqueueReply", reply);
  store.commit("quickWake/failOutbox", { id: reply.id, message: "暂时失败" });
  assert.strictEqual(store.getters["quickWake/pendingCount"], 1);
  store.commit("quickWake/applyReplyAck", reply);
  store.commit("quickWake/receiveIncoming", incoming);
  assert.strictEqual(store.getters["quickWake/pendingCount"], 0);
  assert.strictEqual(
    store.getters["quickWake/currentMessages"][0].reply.id,
    reply.id,
  );
});
test("存储不可用仍能切换上下文和收发本次会话消息", () => {
  const broken = {
    getItem() {
      throw Error("disabled");
    },
    setItem() {
      throw Error("disabled");
    },
    removeItem() {
      throw Error("disabled");
    },
  };
  const store = storeFor(broken);
  enter(store);
  assert.strictEqual(store.state.quickWake.context.roomId, "123");
  assert.ok(store.state.quickWake.storageError);
  store.commit("quickWake/receiveIncoming", message("memory-only"));
  assert.strictEqual(store.getters["quickWake/pendingCount"], 1);
  store.commit("session/setSessionId", "456");
  assert.strictEqual(store.getters["quickWake/pendingCount"], 0);
});
test("预设删除不影响消息快照，切换房间清空发送任务和目标", () => {
  const store = storeFor(storageFor());
  enter(store);
  store.commit("quickWake/addPreset", "预设内容");
  store.commit("quickWake/enqueueMessage", message("预设内容"));
  store.commit("quickWake/removePreset", 0);
  assert.strictEqual(
    store.getters["quickWake/currentMessages"][0].content,
    "预设内容",
  );
  store.commit("quickWake/openTarget", { playerId: "p1" });
  store.commit("session/setSessionId", "456");
  assert.strictEqual(store.state.quickWake.outbox.length, 0);
  assert.strictEqual(store.state.quickWake.activeTarget, null);
});
test("说书人常用短语“重新选择目标”只加入草稿", () => {
  const component = load("src/components/modals/DirectedWakeModal.vue", {
    mapState: () => ({}),
    Modal: {},
    WakeDraft: {},
    WakeHistory: {},
    WakePresetMenu: {},
    StoryWakePhrases: {},
  });
  const ctx = { ...component.data(), $nextTick() {} };
  const word = ctx.quickWords.find(({ text }) => text === "重新选择目标");
  assert.ok(word);
  component.methods.addFragment.call(ctx, word.text, "quick");
  assert.strictEqual(component.computed.preview.call(ctx), "重新选择目标");
});
test("既有持久化适配器写满或被禁用时回退内存", () => {
  const { createSessionStorage } = require("../src/store/safeStorage");
  let errors = 0;
  const storage = createSessionStorage(
    () => ({
      getItem: () => "已保存",
      setItem() {
        throw Error("quota");
      },
    }),
    () => errors++,
  );
  assert.strictEqual(storage.getItem("old"), "已保存");
  storage.setItem("new", 0);
  assert.strictEqual(storage.getItem("new"), "0");
  assert.strictEqual(storage.old, "已保存");
  storage.removeItem("old");
  assert.strictEqual(storage.old, undefined);
  assert.strictEqual(errors, 1);
  const unavailable = createSessionStorage(() => {
    throw Error("disabled");
  });
  unavailable.name = "本次会话";
  assert.strictEqual(unavailable.name, "本次会话");
});
test("存储禁用时跨房间往返仍保留本会话历史", () => {
  const broken = {
    getItem() {
      throw Error("disabled");
    },
    setItem() {
      throw Error("disabled");
    },
    removeItem() {
      throw Error("disabled");
    },
  };
  const store = storeFor(broken);
  enter(store);
  store.commit("quickWake/receiveIncoming", message("kept-in-memory"));
  store.commit("session/setSessionId", "456");
  store.commit("session/setSessionId", "123");
  assert.strictEqual(store.getters["quickWake/pendingCount"], 1);
});
test("强制回复的全局同名关闭、背景关闭、其他弹窗均被阻止", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/store/index.js"),
    "utf8",
  );
  const body = source.match(
    /toggleModal\(\{ modals \}, name\) \{([\s\S]*?)\n    \},/,
  )[1];
  const toggle = Function("modals", "name", body);
  const context = {
    getters: { "quickWake/pendingCount": 1 },
    state: { session: {} },
  };
  const modals = { playerWake: true, input: false };
  toggle.call(context, modals, "playerWake");
  toggle.call(context, modals, undefined);
  toggle.call(context, modals, "input");
  assert.strictEqual(modals.playerWake, true);
  assert.strictEqual(modals.input, false);
  context.getters["quickWake/pendingCount"] = 0;
  toggle.call(context, modals, "playerWake");
  assert.strictEqual(modals.playerWake, false);
  const component = load("src/components/modals/Modal.vue", { WindowHandles: {} });
  let emits = 0;
  const modal = {
    dismissible: false,
    $emit() {
      emits++;
    },
  };
  modal.close = () => component.methods.close.call(modal);
  component.methods.closeCheck.call(modal);
  modal.close();
  assert.strictEqual(emits, 0);
});
test("双方历史按发送时间正序显示，同一时间消息在回复之前，并保留阶段", () => {
  const component = load("src/components/modals/WakeHistory.vue");
  const entries = component.computed.entries.call({
    messages: [
      {
        id: "first",
        content: "第一条",
        createdAt: "2026-01-01T01:00:00Z",
        phase: { label: "第1夜" },
        reply: {
          id: "r",
          content: "回复",
          createdAt: "2026-01-01T03:00:00Z",
          phase: { label: "第1个白天" },
        },
      },
      { id: "second", content: "第二条", createdAt: "2026-01-01T02:00:00Z" },
      { id: "third", content: "第三条", createdAt: "2026-01-01T03:00:00Z" },
    ],
  });
  assert.deepStrictEqual(
    entries.map((e) => e.content),
    ["第一条", "第二条", "第三条", "回复"],
  );
  assert.strictEqual(entries[0].phase.label, "第1夜");
  assert.strictEqual(entries[3].phase.label, "第1个白天");
});
test("预设编辑复用原有存储，去除首尾空白且不覆盖同名项", () => {
  const storage = storageFor();
  const store = storeFor(storage);
  const Menu = Vue.extend(load("src/components/modals/WakePresetMenu.vue"));
  const menu = new Menu({ store });
  store.commit("quickWake/addPreset", "旧短语");
  store.commit("quickWake/addPreset", "保留");
  menu.edit(0);
  menu.draft = " 保留 ";
  menu.save();
  assert.deepStrictEqual(Array.from(menu.presets), ["旧短语", "保留"]);
  menu.draft = " 新短语 ";
  menu.save();
  assert.deepStrictEqual(
    Array.from(storeFor(storage).state.quickWake.presets),
    ["新短语", "保留"],
  );
  menu.$destroy();
});
test("共享角色列表按阵营和能力筛选，只标记可见座位，保留选中顺序", () => {
  const List = Vue.extend(load("src/components/modals/WakeRoleList.vue", { Token: {} }));
  const a = { id: "a", name: "甲", team: "townsfolk", ability: "ABC" };
  const b = { id: "b", name: "乙", team: "traveler" };
  const list = new List({
    store: new Vuex.Store({}),
    propsData: {
      roles: [a, b], seats: [{ role: a }, { role: null }, { role: a }],
      selected: [b, a], onlyUnused: true,
    },
  });
  assert.strictEqual(list.usage.get("a"), "1、3号");
  assert.deepStrictEqual(list.list, [b]);
  assert(list.tabs.some(tab => tab.key === "traveler"));
  list.hideUsed = false;
  list.search = " abc ";
  assert.deepStrictEqual(list.list, [a]);
  assert.strictEqual(list.order(a), 2);
  list.team = "traveler";
  assert.deepStrictEqual(list.list, []);
  list.search = "乙";
  assert.deepStrictEqual(list.list, [b]);
  list.$destroy();
});
test("缩略魔典可选已翻开和剧本外的角色，保留隐藏座位和剧本顺序", () => {
  const Picker = Vue.extend(load("src/components/modals/WakeSeatPicker.vue", {
    mapState: Vuex.mapState,
    WakeRoleList: {},
    WindowHandles: {},
    iconMixin: {},
    roleIconUrl: (role) => role.id === "first" ? "" : `icon:${role.id}`,
    fallbackIcon: "fallback",
  }));
  const first = { id: "first", name: "Z", team: "townsfolk" };
  const second = { id: "second", name: "A", team: "townsfolk" };
  const traveler = { id: "traveler", name: "旅行者", team: "traveler" };
  const otherTraveler = { id: "traveler-two", name: "另一名旅行者", team: "traveler" };
  const players = [
    { role: second, id: "p1", name: "一号" },
    { role: first },
    { role: traveler },
    { role: {}, id: "" },
    { role: { id: "off-script", name: "剧本外旅行者", team: "traveler" } },
    { role: {}, id: "p6", name: "尚无角色" },
    { role: { id: "demons", name: "恶魔", team: "demon" } },
  ];
  const store = new Vuex.Store({
    state: {
      grimoire: { isPublic: true },
      session: { isReview: false, reviewRevealed: [] },
      roles: new Map([
        ...[traveler, first, otherTraveler, second].map((role) => [role.id, role]),
        ["jinx", { id: "jinx", team: "jinx" }],
      ]),
    },
    modules: { players: { namespaced: true, state: { players } } },
  });
  const initialRoleIds = [];
  const picker = new Picker({ store, propsData: { mode: "roles", initialRoleIds } });
  const events = [];
  picker.$on("choose", (value) => events.push(value));
  assert.deepStrictEqual(picker.scriptRoles.map(({ id }) => id), ["first", "second", "traveler", "traveler-two"]);
  assert(picker.seats.every(({ icon, role }) => !icon && !role));
  picker.chooseSeat(0);
  assert.deepStrictEqual(picker.selectedRoleIds, []);
  store.state.grimoire.isPublic = false;
  assert.deepStrictEqual(picker.seats.map(({ icon }) => icon), ["icon:second", "fallback", "icon:traveler", "", "icon:off-script", "", "icon:demons"]);
  assert.deepStrictEqual(picker.seats.map(({ selectable }) => selectable), [true, true, true, false, true, false, false]);
  picker.chooseSeat(3);
  picker.chooseSeat(5);
  picker.chooseSeat(6);
  assert.deepStrictEqual(picker.selectedRoleIds, []);
  picker.chooseSeat(4);
  assert.strictEqual(picker.seats[4].role.name, "剧本外旅行者");
  store.state.session.isReview = true;
  store.state.session.reviewRevealed = [1];
  assert.deepStrictEqual(picker.seats.map(({ role }) => role && role.id), [null, "first", "traveler", null, "off-script", null, null]);
  picker.toggleRole("second");
  picker.chooseSeat(1);
  assert.strictEqual(picker.order("first"), 3);
  assert.deepStrictEqual(initialRoleIds, []);
  assert.deepStrictEqual(events, []);
  picker.confirmSelection();
  assert.deepStrictEqual(events[0].roles, [{ id: "off-script", name: "剧本外旅行者" }, { id: "second", name: "A" }, { id: "first", name: "Z" }]);
  const flippedPicker = new Picker({ store, propsData: { mode: "roles", locallyRevealed: [players[0]] } });
  store.state.grimoire.isPublic = true;
  assert.deepStrictEqual(flippedPicker.seats.map(({ selectable }) => selectable), [true, false, false, false, false, false, false]);
  flippedPicker.chooseSeat(0);
  assert.strictEqual(flippedPicker.selectedRoles[0].name, "A");
  flippedPicker.$destroy();
  const seatPicker = new Picker({ store });
  seatPicker.$on("choose", (value) => events.push(value));
  assert(seatPicker.seats.every(({ selectable }) => selectable));
  store.state.grimoire.isPublic = true;
  assert.deepStrictEqual(seatPicker.seats[0], { icon: "", role: null, selectable: true });
  assert.strictEqual(seatPicker.canConfirm, false);
  seatPicker.chooseSeat(5);
  seatPicker.chooseSeat(0);
  seatPicker.chooseSeat(1);
  seatPicker.chooseSeat(0);
  seatPicker.chooseSeat(3);
  assert.strictEqual(seatPicker.seatOrder(5), 1);
  assert.strictEqual(seatPicker.seatOrder(0), 0);
  assert.strictEqual(seatPicker.seatOrder(3), 3);
  assert.strictEqual(events.length, 1);
  seatPicker.confirmSelection();
  assert.deepStrictEqual(events[1].players, [
    { id: "p6", text: "6号玩家 尚无角色" },
    { id: null, text: "2号座位" },
    { id: null, text: "4号座位" },
  ]);
  const singleSeat = new Picker({ store, propsData: { single: true } });
  singleSeat.chooseSeat(0);
  singleSeat.chooseSeat(3);
  assert.deepStrictEqual(singleSeat.selectedPlayers, [{ id: null, text: "4号座位" }]);
  singleSeat.chooseSeat(3);
  assert.strictEqual(singleSeat.canConfirm, false);
  singleSeat.$destroy();
  const singleRole = new Picker({ store, propsData: { mode: "roles", single: true } });
  singleRole.toggleRole("first");
  singleRole.toggleRole("second");
  assert.deepStrictEqual(singleRole.selectedRoleIds, ["second"]);
  singleRole.$destroy();
  picker.$destroy();
  seatPicker.$destroy();
});

test("新增Vue模板可编译（不替代浏览器视觉验收）", () => {
  const compiler = require("vue-template-compiler");
  for (const name of [
    "PlayerWakeModal",
    "DirectedWakeModal",
    "WakeSeatPicker",
    "WakeDraft",
    "WakeHistory",
    "WakePresetMenu",
    "StoryWakePhrases",
    "Modal",
  ]) {
    const source = fs.readFileSync(
      path.join(__dirname, `../src/components/modals/${name}.vue`),
      "utf8",
    );
    const parsed = compiler.parseComponent(source);
    assert.deepStrictEqual(
      compiler.compile(parsed.template.content).errors,
      [],
      name,
    );
  }
});
test("实际socket发送任务不能跨房间/身份或改投后来入座者", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/store/socket.js"),
    "utf8",
  );
  const LiveSession = Function(
    source.split("export default")[0] + "; return LiveSession;",
  )();
  const live = Object.create(LiveSession.prototype);
  const sent = [],
    commits = [];
  live._socket = { readyState: 1 };
  live._socketContext = { roomId: "123", playerId: "st", isSpectator: false };
  live._isSpectator = false;
  const payload = {
    ...message("queued"),
    senderPlayerId: "st",
    targetPlayerId: "original",
  };
  live._store = {
    state: {
      session: { sessionId: "123", playerId: "st", isSpectator: false },
      players: { players: [{ id: "original" }] },
      quickWake: { outbox: [{ kind: "message", id: payload.id, payload }] },
    },
    commit(type, value) {
      commits.push([type, value]);
    },
  };
  live._send = (cmd, value) => sent.push([cmd, value]);
  live._sendQuickWakeOutbox();
  assert.strictEqual(sent[1][1].id, "queued");
  sent.length = 0;
  live._store.state.session.sessionId = "456";
  live._sendQuickWakeOutbox();
  assert.strictEqual(sent.length, 0);
  live._store.state.session.sessionId = "123";
  live._store.state.players.players = [{ id: "replacement" }];
  live._sendQuickWakeOutbox();
  assert.strictEqual(sent.length, 0);
  assert.strictEqual(commits[0][0], "quickWake/failOutbox");
});
test("玩家角色选择提交才加入草稿，Esc 只返回子选择器", () => {
  const component = load("src/components/modals/PlayerWakeModal.vue", {
    mapState: () => ({}),
    Modal: {},
    WakeDraft: {},
    WakeHistory: {},
    WakePresetMenu: {},
  });
  const options = component.data();
  assert.deepStrictEqual(options.quickReplies, ["了解", "是", "否"]);
  assert.deepStrictEqual(options.pickers.map((item) => item.label), ["玩家", "角色", "自定义", "预设"]);
  const selected = [];
  const draft = {
    addReply: (text, kind) => selected.push([text, kind]),
    $el: { querySelector: () => null },
  };
  component.methods.finishPicker.call(draft, "roles", null);
  assert.deepStrictEqual(selected, []);
  component.methods.finishPicker.call(draft, "roles", {
    roles: [{ name: "角色乙" }, { name: "角色甲" }],
    deselectedIds: [],
  });
  assert.deepStrictEqual(selected, [["角色乙", "role"], ["角色甲", "role"]]);
  component.methods.finishPicker.call(draft, "players", { players: [{ text: "2号玩家" }] });
  assert.deepStrictEqual(selected.at(-1), ["2号玩家", "player"]);
  let prevented = false;
  const ctx = {
    modals: { playerWake: true },
    pending: [message("required")],
    stage: "custom",
    isSending: false,
  };
  component.methods.handleKeydown.call(ctx, {
    key: "Escape",
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {},
  });
  assert.strictEqual(ctx.stage, "main");
  assert.strictEqual(ctx.modals.playerWake, true);
  assert.strictEqual(prevented, true);
});
test("说书人角色选择保留现有草稿顺序，可取消原有角色并追加新角色", () => {
  const component = load("src/components/modals/DirectedWakeModal.vue", {
    mapState: () => ({}),
    Modal: {},
    WakeDraft: {},
    WakeHistory: {},
    WakePresetMenu: {},
    StoryWakePhrases: {},
  });
  const a = { kind: "role", sourceId: "a", text: "角色甲" };
  const b = { kind: "role", sourceId: "b", text: "角色乙" };
  const unavailable = { kind: "role", sourceId: "off-script", text: "已离座的旅行者" };
  const quick = { kind: "quick", text: "你得知" };
  const ctx = {
    fragments: [a, quick, b, unavailable],
    $refs: {},
    addFragment(text, kind, sourceId) {
      this.fragments.push({ kind, sourceId, text });
    },
  };
  component.methods.finishPicker.call(ctx, "roles", null);
  assert.deepStrictEqual(ctx.fragments, [a, quick, b, unavailable]);
  component.methods.finishPicker.call(ctx, "roles", {
    roles: [{ id: "b", name: "角色乙" }, { id: "c", name: "角色丙" }],
    deselectedIds: ["a"],
  });
  assert.deepStrictEqual(ctx.fragments, [quick, b, unavailable, { kind: "role", sourceId: "c", text: "角色丙" }]);
});
test("说书人六条短语确认后拆成独立草稿块，取消不回填", () => {
  const phrases = load("src/components/modals/StoryWakePhrases.vue", {
    icons: load("src/components/modals/storyWakeIcons.js"),
  }).data().phrases;
  const component = load("src/components/modals/DirectedWakeModal.vue", {
    mapState: () => ({}), Modal: {}, WakeHistory: {}, WakePresetMenu: {}, StoryWakePhrases: {},
    WakeDraft: {},
  });
  const cases = [
    ["not-in-play", ["roles"], false, [["role", "乙"], ["role", "甲"], ["quick", "不在场"]]],
    ["demon", ["players"], false, [["player", "2号玩家 乙"], ["player", "1号座位"], ["quick", "是恶魔"]]],
    ["minions", ["players"], false, [["player", "2号玩家 乙"], ["player", "1号座位"], ["quick", "是爪牙"]]],
    ["you-are", ["roles"], true, [["quick", "你是"], ["role", "乙"]]],
    ["player-is", ["players", "roles"], true, [["player", "2号玩家 乙"], ["quick", "是"], ["role", "乙"]]],
    ["ability-affects-you", ["roles"], false, [["role", "乙"], ["role", "甲"], ["quick", "的能力对你生效"]]],
  ];
  const makeContext = () => ({
    ...component.data(),
    ...component.methods,
    $refs: {},
    picks: [],
    $nextTick() {},
    $emit(event, value) {
      assert.strictEqual(event, "pick");
      this.picks.push(value);
    },
  });
  const choiceFor = (mode, single) => mode === "players"
    ? { players: [{ text: "2号玩家 乙" }, { text: "1号座位" }].slice(0, single ? 1 : 2) }
    : { roles: [{ name: "乙" }, { name: "甲" }].slice(0, single ? 1 : 2) };
  cases.forEach(([id, steps, single, expected]) => {
    const ctx = makeContext();
    ctx.selectStoryPhrase(phrases.find((phrase) => phrase.id === id));
    steps.forEach((mode, index) => {
      assert.deepStrictEqual(ctx.picks[index], {
        mode, single, confirmLabel: index + 1 < steps.length ? "下一步" : "完成",
      });
      assert.deepStrictEqual(ctx.fragments, []);
      ctx.finishPicker(mode, choiceFor(mode, single));
    });
    const blockContents = () => ctx.fragments.map(({ kind, text }) => [kind, text]);
    assert.deepStrictEqual(blockContents(), expected);
    ctx.removeFragment(1);
    assert.deepStrictEqual(blockContents(), expected.filter((_, index) => index !== 1));
    ctx.openSelector("roles");
    assert.deepStrictEqual(ctx.picks.at(-1), { mode: "roles", roleIds: [] });
    assert.strictEqual(ctx.storySelection, null);
  });
  const ctx = makeContext();
  const plainPhrases = phrases.filter((phrase) => !phrase.steps);
  assert.strictEqual(plainPhrases.length, 2);
  plainPhrases.forEach((phrase) => ctx.selectStoryPhrase(phrase));
  assert.deepStrictEqual(ctx.picks, []);
  ctx.selectStoryPhrase(phrases.find((phrase) => phrase.id === "player-is"));
  ctx.finishPicker("players", choiceFor("players", true));
  ctx.finishPicker("roles", null);
  assert.deepStrictEqual(ctx.fragments.map(({ text }) => text), plainPhrases.map(({ text }) => text));
  assert.strictEqual(ctx.storySelection, null);
});
test("草稿块按 ID 排序，保留内容、类别和发送顺序", () => {
  const { computed, methods } = load("src/components/modals/WakeDraft.vue", {
    window: { removeEventListener() {} },
  });
  const original = [
    { id: "a", text: "你是", kind: "quick" },
    { id: "b", text: "洗衣妇", kind: "role" },
    { id: "c", text: "你是", kind: "custom" },
  ];
  const events = [];
  const ctx = {
    ...methods,
    fragments: original,
    $refs: {},
    $emit(event, fragments) { events.push([event, fragments]); this.fragments = fragments; },
    $nextTick() {},
  };
  ctx.moveFragment("a", "c");
  assert.deepStrictEqual(events[0], ["reorder", [original[1], original[2], original[0]]]);
  assert.strictEqual(logic.composeText(ctx.fragments), "洗衣妇 你是 你是");
  ctx.moveByKey({ key: "ArrowLeft", preventDefault() {} }, 2);
  assert.deepStrictEqual(ctx.fragments, [original[1], original[0], original[2]]);
  ctx.moveFragment("missing", "b");
  ctx.disabled = true;
  ctx.moveFragment("a", "b");
  ctx.remove(0);
  assert.strictEqual(events.length, 2);
  ctx.disabled = false;
  ctx.drag = { active: true, pointerId: 1, id: "a", targetId: "b" };
  ctx.cancelDrag({ pointerId: 1 });
  ctx.finishDrag({ pointerId: 1 });
  assert.strictEqual(events.length, 2);
  ctx.drag = { active: true, pointerId: 1, id: "c", targetId: "b" };
  const preview = computed.previewFragments.call(ctx);
  assert.deepStrictEqual(preview, [original[2], original[1], original[0]]);
  assert.deepStrictEqual(ctx.fragments, [original[1], original[0], original[2]]);
  ctx.$refs.list = {
    getBoundingClientRect: () => ({ top: 0, bottom: 100, left: 0, right: 100 }),
    hasPointerCapture: () => false,
  };
  ctx.finishDrag({ pointerId: 1, clientX: 20, clientY: 20 });
  assert.deepStrictEqual(ctx.fragments, preview);
  ctx.drag = { active: true, pointerId: 1, id: "b", targetId: "a" };
  ctx.finishDrag({ pointerId: 1, clientX: -1, clientY: 20 });
  assert.deepStrictEqual(ctx.fragments, preview);
  assert.strictEqual(events.length, 3);
});
console.log(`\n${count} state/component checks passed`);
