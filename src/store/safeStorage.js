// Keep the running session usable when browser storage is blocked or full.
// Property reads are supported because the legacy persistence plugin uses both
// storage.getItem("key") and storage.key.
function createSessionStorage(getStorage, onError = () => {}) {
  const memory = new Map();
  let native;
  const failed = () => {
    native = null;
    onError();
  };
  try {
    native = getStorage();
  } catch (error) {
    failed();
  }
  const methods = {
    getItem(key) {
      key = String(key);
      if (native) {
        try {
          const value = native.getItem(key);
          if (value !== null) memory.set(key, value);
          else memory.delete(key);
          return value;
        } catch (error) {
          failed();
        }
      }
      return memory.has(key) ? memory.get(key) : null;
    },
    setItem(key, value) {
      key = String(key);
      value = String(value);
      memory.set(key, value);
      if (native) {
        try {
          native.setItem(key, value);
        } catch (error) {
          failed();
        }
      }
    },
    removeItem(key) {
      key = String(key);
      memory.delete(key);
      if (native) {
        try {
          native.removeItem(key);
        } catch (error) {
          failed();
        }
      }
    },
  };
  return new Proxy(methods, {
    get(target, key) {
      if (key in target) return target[key];
      return methods.getItem(key) === null ? undefined : methods.getItem(key);
    },
    set(target, key, value) {
      methods.setItem(key, value);
      return true;
    },
  });
}
module.exports = { createSessionStorage, createScopedSessionStorage };

// ---- 四层分桶持久化适配器 -------------------------------------------------
// 该适配器对上暴露与 localStorage 相同的 getItem/setItem/removeItem（外加属性读写），
// 但底层按 scope 把键存进 4 个 JSON 对象桶：
//   user(用户/设备偏好) / room(房间/成员) / script(剧本/规则) / game(本局动态)
// 目的：结构与生命周期清晰、按 scope 局部写入、避免单一大 key 全量覆盖。
const SCOPE_STORAGE_PREFIX = "ts.scope.v1.";
const SCOPES = ["user", "room", "script", "game"];

// key -> scope 归属（未列出的键归 game；新增键请在这里显式归层）
const KEY_SCOPE = {
  // user：跨房间/跨局保留的偏好与身份展示
  lastVersion: "user",
  background: "user",
  muted: "user",
  static: "user",
  imageOptIn: "user",
  forceWikiIcon: "user",
  zoom: "user",
  audioThreshold: "user",
  isGrimoire: "user",
  selectedEditions: "user",
  playerName: "user",
  playerAvatar: "user",
  playerProfileImage: "user",
  // room：房间/座位/会话
  session: "room",
  isPublicRoom: "room",
  playerId: "room",
  stSecret: "room",
  stId: "room",
  claimedSeat: "room",
  chatHistory: "room",
  groupChats: "room",
  // script：剧本与规则配置
  edition: "script",
  roles: "script",
  states: "script",
  teamsNames: "script",
  firstNight: "script",
  otherNight: "script",
  useOldOrder: "script",
  useOldRole: "script",
  customBootlegger: "script",
  // game：本局动态状态
  players: "game",
  bluffs: "game",
  fabled: "game",
  stTokens: "game",
  isRole: "game",
  playerVotes: "game",
  votes: "game",
  votesSelected: "game",
  secretVote: "game",
  isReview: "game",
  night: "game",
  day: "game",
  isNight: "game",
};

function createScopedSessionStorage(getStorage, onError = () => {}) {
  const base = createSessionStorage(getStorage, onError);
  const cache = new Map();
  const dirtyScopes = new Set();
  let loaded = false;
  let flushTimer = null;

  const scopeOf = key => KEY_SCOPE[key] || "game";

  const flush = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    SCOPES.forEach(scope => {
      if (!dirtyScopes.has(scope)) return;
      const obj = {};
      cache.forEach((value, key) => {
        if (scopeOf(key) === scope) obj[key] = value;
      });
      const storageKey = SCOPE_STORAGE_PREFIX + scope;
      if (Object.keys(obj).length) {
        base.setItem(storageKey, JSON.stringify(obj));
      } else {
        base.removeItem(storageKey);
      }
      dirtyScopes.delete(scope);
    });
  };

  const scheduleFlush = () => {
    if (flushTimer) return;
    // 防抖：一阵连续 mutation 只写一次对应 scope，避免全量/频繁写
    flushTimer = setTimeout(flush, 100);
  };

  const load = () => {
    if (loaded) return;
    loaded = true;
    // 1) 读已有的四个 scope 桶
    SCOPES.forEach(scope => {
      const raw = base.getItem(SCOPE_STORAGE_PREFIX + scope);
      if (!raw) return;
      try {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === "object") {
          Object.keys(obj).forEach(key => cache.set(key, String(obj[key])));
        }
      } catch (e) {
        /* 损坏的桶忽略，走 legacy/默认 */
      }
    });
    // 2) 迁移旧版散 key：把本适配器管理的键搬到 cache，并删除旧 key
    Object.keys(KEY_SCOPE).forEach(key => {
      const legacy = base.getItem(key);
      if (legacy !== null) {
        if (!cache.has(key)) cache.set(key, legacy);
        base.removeItem(key);
        dirtyScopes.add(scopeOf(key));
      }
    });
    flush();
  };

  const methods = {
    getItem(key) {
      load();
      key = String(key);
      return cache.has(key) ? cache.get(key) : null;
    },
    setItem(key, value) {
      load();
      key = String(key);
      cache.set(key, String(value));
      dirtyScopes.add(scopeOf(key));
      scheduleFlush();
    },
    removeItem(key) {
      load();
      key = String(key);
      cache.delete(key);
      dirtyScopes.add(scopeOf(key));
      scheduleFlush();
    },
  };

  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("beforeunload", flush);
    window.addEventListener("visibilitychange", () => {
      if (document && document.visibilityState === "hidden") flush();
    });
  }

  return new Proxy(methods, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key === "string" && !key.startsWith("__")) {
        const value = methods.getItem(key);
        return value === null ? undefined : value;
      }
      return undefined;
    },
    set(target, key, value) {
      if (typeof key === "string") methods.setItem(key, value);
      return true;
    },
  });
}

