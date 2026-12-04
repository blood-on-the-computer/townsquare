"use strict";

/**
 * 阶段切换（白天/黑夜）副作用中枢。
 *
 * 设计目标（开闭原则 / 可扩展）：
 * - 唯一监听 `toggleNight`，检测真正的 night→day / day→night 切换；
 * - 由插件统一推进「夜晚 / 白天」计数；
 * - 其它“进入白天/夜晚要做的事”通过 onDayStart / onNightStart 注册，
 *   新增功能只注册处理器，不改本插件、不改调用点（Menu / socket 等）。
 *
 * 只在说书人端执行（玩家端的 isNight 由网络同步，不应推进本地计数）。
 */

export const dayStartHandlers = [];
export const nightStartHandlers = [];

export function onDayStart(fn) {
  if (typeof fn === "function") dayStartHandlers.push(fn);
}

export function onNightStart(fn) {
  if (typeof fn === "function") nightStartHandlers.push(fn);
}

// —— 内置处理器 ——
// 切到白天：归档快捷唤醒铃铛（历史保留、铃铛消失）
onDayStart(store => store.commit("quickWake/clearBells"));
// 进入夜晚：清掉「被标记玩家」（原先写在 Menu.toggleNight 里）
onNightStart(store => store.commit("session/setMarkedPlayer", -1));

function runHandlers(list, store) {
  list.forEach(fn => {
    try {
      fn(store);
    } catch (e) {
      /* 单个处理器出错不影响后续 */
    }
  });
}

export default function phaseEffects(store) {
  let wasNight = !!store.state.grimoire.isNight;
  store.subscribe((mutation, state) => {
    if (mutation.type !== "toggleNight") return;
    const isNight = !!state.grimoire.isNight;
    // 程序化“设为某个值”（payload 是布尔，来自 gamestate/网络同步）不推进计数，
    // 只有用户在菜单/快捷键的纯 toggle（payload 为 undefined）才算一次阶段切换。
    if (mutation.payload === true || mutation.payload === false) {
      wasNight = isNight;
      return;
    }
    if (isNight === wasNight) return;
    const startedDay = wasNight && !isNight;
    const startedNight = !wasNight && isNight;
    wasNight = isNight;
    // 只有说书人端推进计数与副作用；玩家端仅同步 isNight
    if (state.session.isSpectator) return;
    if (startedDay) {
      store.commit("incrementDay");
      runHandlers(dayStartHandlers, store);
    } else if (startedNight) {
      store.commit("incrementNight");
      runHandlers(nightStartHandlers, store);
    }
  });
}
