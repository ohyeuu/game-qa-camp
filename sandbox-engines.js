(function (root) {
  "use strict";
  // combat.step 和 network 的请求原地更新 state，并返回同一引用。
  function spec() {
    return "在敌方靶体上测试伤害：基础攻击 100，暴击 1.5 倍向下取整。护盾抵挡下一次直接攻击的 40 点伤害后破盾。每次施加流血叠 1 层，每次 tick 每层造成 1 点真实伤害。按设计工作（WAD）：护盾不抵挡流血 DoT，也不会因此消耗。玩家每次治疗 50，治疗上限 300，血量下限 0。重置开启新一轮。";
  }
  function freshCombat(build = "stable") {
    return { build, turn: 0, enemyHp: 300, enemyMaxHp: 300, playerHp: 220, playerMaxHp: 300, shield: 0, dotStacks: 0, mode: "战斗中" };
  }
  function step(state, action, build = state.build) {
    let message;
    switch (action) {
      case "reset": {
        const previous = state.dotStacks;
        Object.assign(state, freshCombat(build));
        if (build === "c") state.dotStacks = previous;
        message = "重置战斗，流血层数 " + state.dotStacks;
        break;
      }
      case "attack":
      case "crit": {
        const damage = action === "crit" ? Math.floor(100 * 1.5) : 100;
        const absorbed = Math.min(damage, state.shield);
        state.shield = 0;
        state.enemyHp -= damage - absorbed;
        if (build !== "a" || action !== "attack") state.enemyHp = Math.max(0, state.enemyHp);
        message = (action === "crit" ? "暴击" : "普通攻击") + "造成 " + (damage - absorbed) + " 伤害" + (absorbed ? "，护盾抵挡 " + absorbed + " 后破盾" : "");
        break;
      }
      case "shield": state.shield = 40; message = "靶体获得 40 点护盾"; break;
      case "dot": state.dotStacks++; message = "靶体流血叠至 " + state.dotStacks + " 层"; break;
      case "tick": {
        let damage = state.dotStacks * (build === "c" ? 2 : 1);
        const absorbed = build === "b" ? Math.min(state.shield, damage) : 0;
        damage -= absorbed;
        state.shield -= absorbed;
        state.enemyHp = Math.max(0, state.enemyHp - damage);
        message = "流血结算 " + damage + " 点，护盾吸收 " + absorbed;
        break;
      }
      case "heal":
        state.playerHp += 50;
        if (build !== "a") state.playerHp = Math.min(state.playerMaxHp, state.playerHp);
        message = "治疗后玩家生命 " + state.playerHp;
        break;
      default: return { ok: false, message: "未知战斗动作", state, logs: ["未执行：" + String(action)] };
    }
    state.build = build;
    if (action !== "reset") state.turn++;
    state.mode = state.enemyHp <= 0 ? "战斗结束" : "战斗中";
    return { ok: true, message, state, logs: ["[" + build + " 回合 " + state.turn + "] " + message + "，靶体生命 " + state.enemyHp] };
  }

  const profiles = {
    normal: { label: "正常网络", latencyMs: 40, dropRate: 0 },
    weak: { label: "弱网抖动", latencyMs: 680, dropRate: 0.25 },
    timeout: { label: "请求超时", latencyMs: 3200, dropRate: 1 },
    offline: { label: "离线断网", latencyMs: 0, dropRate: 1 }
  };
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  function freshNetwork(balance = 30) {
    return { balance, items: 0, pendingOrders: {}, completedOrders: {}, seq: 0 };
  }
  function response(state, orderId, latencyMs, httpStatus, bizCode, note, balanceDelta = 0, itemsDelta = 0) {
    const message = "网页模拟：" + note;
    return { ok: httpStatus === 200, httpStatus, bizCode, message, state,
      packet: { reqId: "REQ-" + state.seq, orderId, httpStatus, bizCode, latencyMs, clientBalanceDelta: balanceDelta, serverItemsDelta: itemsDelta, note: message } };
  }
  function validId(id) { return typeof id === "string" && id.trim().length > 0; }
  // 使用自有属性存取，订单号 "__proto__" 等也可以正常对账。
  function writeOrder(map, id, record) {
    Object.defineProperty(map, id, { value: record, configurable: true, writable: true, enumerable: true });
  }
  function buy(state, { itemPrice = 10, orderId, build = "stable", profile = "normal", forceTimeout = false } = {}) {
    state.seq++;
    if (orderId === undefined) {
      orderId = "ORD-" + state.seq;
      while (own(state.completedOrders, orderId) || own(state.pendingOrders, orderId)) orderId += "-";
    }
    const latency = own(profiles, profile) ? profiles[profile].latencyMs : 0;
    const reply = (...args) => response(state, orderId, latency, ...args);
    if (!own(profiles, profile) || !validId(orderId) || !Number.isInteger(itemPrice) || itemPrice <= 0)
      return reply(400, "INVALID_REQUEST", "请检查网络配置、订单号和正整数价格");
    if (profile === "offline") return reply(0, "OFFLINE", "请求未发出");
    const done = own(state.completedOrders, orderId) ? state.completedOrders[orderId] : null;
    const pending = own(state.pendingOrders, orderId) ? state.pendingOrders[orderId] : null;
    const order = done || pending || { price: itemPrice, weakRetries: 0, provisionalDebit: 0 };
    // 原单重试沿用首次登记的价格。
    const price = order.price;
    if (profile === "weak" && (done || pending)) order.weakRetries++;
    // 弱网首发按请求序号每四个位置丢一个，重试可重复演示。丢包模拟请求未到服。
    const dropped = profile === "weak" && !done && !pending && state.seq % 4 === 1;
    if (forceTimeout || profile === "timeout" || dropped) {
      let debit = 0;
      if (!done) {
        if (build === "b" && state.balance >= price) {
          debit = price;
          order.provisionalDebit += debit;
          state.balance -= debit;
        }
        writeOrder(state.pendingOrders, orderId, order);
      }
      return reply(408, "TIMEOUT", "超时，本次未提交服务端交易", debit ? -debit : 0);
    }
    const chargeOnly = done && build === "c" && profile === "weak" && order.weakRetries === 2;
    if (done && build !== "a" && !chargeOnly) return reply(200, "IDEMPOTENT_HIT", "服务端已完成该订单，本次无资产变更");
    const delta = order.provisionalDebit - price;
    if (state.balance + delta < 0) return reply(409, "INSUFFICIENT_BALANCE", "余额不足");
    state.balance += delta;
    const delivered = chargeOnly ? 0 : 1;
    state.items += delivered;
    order.provisionalDebit = 0;
    writeOrder(state.completedOrders, orderId, order);
    delete state.pendingOrders[orderId];
    return reply(200, "SUCCESS", "订单扣款 " + price + "，本次发货 " + delivered, delta, delivered);
  }
  function syncOrder(state, orderId, build = "stable") {
    state.seq++;
    const reply = (...args) => response(state, orderId, profiles.normal.latencyMs, ...args);
    if (!validId(orderId)) return reply(400, "INVALID_REQUEST", "订单号无效");
    if (own(state.completedOrders, orderId)) return reply(200, "IDEMPOTENT_HIT", build + " 对账：订单已完成，无需补发");
    if (!own(state.pendingOrders, orderId)) return reply(404, "ORDER_NOT_FOUND", "未找到订单");
    const refund = state.pendingOrders[orderId].provisionalDebit;
    state.balance += refund;
    delete state.pendingOrders[orderId];
    return reply(200, "NOT_COMPLETED", "服务端未入账，可按原单号重试；已退回预扣 " + refund, refund);
  }

  const presets = [
    { id: "stable", label: "平稳路线", values: Array(20).fill(16.5) },
    { id: "a", label: "同均值的资源加载尖峰", values: [...Array(19).fill(15), 45] },
    { id: "b", label: "粒子密集场景", values: [20, 22, 24, 25, 23, 26, 24, 21] },
    { id: "c", label: "验收盲测路线", values: [11, 12, 11, 34, 12, 11, 46, 12] }
  ];
  function parseSamples(rawText) {
    const values = [], errors = [];
    for (const token of String(rawText ?? "").split(/[\s,，]+/).filter(Boolean)) {
      const ms = Number(token);
      if (/^[+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(token) && Number.isFinite(ms) && ms > 0) values.push(ms);
      else errors.push("无效帧耗时：" + token);
    }
    if (!values.length && !errors.length) errors.push("请输入帧耗时（ms）");
    return { valid: errors.length === 0, values, errors };
  }
  const round = n => Number(n.toFixed(2));
  function analyzeFrames(values, targetFps = 60) {
    if (!Number.isFinite(targetFps) || targetFps <= 0) targetFps = 60;
    const frames = values.filter(v => Number.isFinite(v) && v > 0);
    const count = frames.length, budget = 1000 / targetFps;
    const sorted = frames.slice().sort((a, b) => a - b);
    const overBudgetCount = frames.filter(v => v > budget).length;
    // P95 为最近秩，尖峰阈值为两倍帧预算，index 从 0 起。
    const spikes = [];
    frames.forEach((ms, index) => { if (ms >= 2 * budget) spikes.push({ index, ms: round(ms) }); });
    const avg = frames.reduce((mean, ms, i) => mean + (ms - mean) / (i + 1), 0);
    return { count, targetFps, budgetMs: round(budget), avgMs: round(avg), minMs: round(sorted[0] || 0),
      maxMs: round(sorted[count - 1] || 0), p95Ms: round(sorted[Math.ceil(count * 0.95) - 1] || 0),
      overBudgetCount, overBudgetPct: count ? round(100 * overBudgetCount / count) : 0, spikes,
      conclusionHint: "网页模拟样本：" + (!count ? "缺少帧数据" : spikes.length ? "存在尖峰，请结合最慢帧定位卡顿" : overBudgetCount ? "有帧超过预算" : "采样帧均在预算内") };
  }

  const logs = (rows) => rows.map(([ts, level, tag, pid, msg, isKey = false]) => ({ ts, level, tag, pid, msg, isKey }));
  const command = (cmd, purpose) => ({ cmd, purpose });
  const question = (prompt, options, answerIndex, explanation) => ({ prompt, options, answerIndex, explanation });
  const cases = [
    { id: "stable", title: "Android 切回背包时闪退", env: "网页模拟 · Android ADB", symptom: "从后台返回时应用退出。",
      adbCommands: [command("adb logcat -b crash -d", "读取最近的崩溃缓冲区")],
      lines: logs([["09:30:04.110", "I", "Inventory", 4321, "onResume"],
        ["09:30:04.115", "E", "AndroidRuntime", 4321, "FATAL EXCEPTION: main / NullPointerException at Inventory.onResume:84", true],
        ["09:30:04.145", "I", "ActivityManager", 702, "Process com.camp.game has died"]]),
      question: question("哪一行可用于定位首个异常？", ["内存耗尽", "主线程空指针及调用位置", "网络连接关闭"], 1, "应用进程的异常类型和首个业务栈帧可定位到背包恢复操作。") },
    { id: "a", title: "Unity 奖励弹窗空白", env: "网页模拟 · Unity Console", symptom: "结算出现面板，奖励数值没有显示。",
      adbCommands: [command("adb logcat -s Unity", "在 Android 构建上筛选 Unity 日志")],
      lines: logs([["11:20:00.010", "I", "Unity", 5120, "RewardPanel.OnEnable"],
        ["11:20:00.012", "E", "Unity", 5120, "NullReferenceException at RewardPanel.Bind (RewardPanel.cs:57)", true],
        ["11:20:00.015", "I", "Audio", 5120, "Play reward.wav"]]),
      question: question("下一步应核对什么？", ["Bind 第 57 行使用的对象与绑定时机", "音频文件大小", "重装系统"], 0, "调用栈指向绑定奖励数据时访问空引用，还需检查当时的对象。") },
    { id: "b", title: "客户端购买超时，服务端已入账", env: "网页模拟 · 客户端与服务端日志", symptom: "购买页提示重试，订单记录却已完成。",
      adbCommands: [command("adb logcat -s ShopClient", "取得客户端订单号，与服务端流水对时")],
      lines: logs([["14:00:00.000", "I", "ShopClient", 2302, "POST order=R88"],
        ["14:00:00.080", "I", "Ledger", 902, "order=R88 committed qty=1", true],
        ["14:00:03.200", "W", "ShopClient", 2302, "order=R88 response timeout", true]]),
      question: question("重试前怎样核对资产？", ["新建订单再支付", "直接补发道具", "按 R88 对账并复用原单号"], 2, "同一订单已提交，响应超时不能作为重复扣款或发货的依据。") },
    { id: "c", title: "登录态过期后未刷新", env: "网页模拟 · 登录与网关日志", symptom: "挂机后打开活动一直要求重新登录。",
      adbCommands: [command("adb logcat -s AuthClient", "检查鉴权失败后的刷新与重试顺序")],
      lines: logs([["18:00:01.010", "W", "Gateway", 803, "GET /event 401 token_expired", true],
        ["18:00:01.011", "W", "AuthClient", 2100, "refresh skipped; retry with original credential", true],
        ["18:00:01.045", "I", "UI", 2100, "login prompt visible"]]),
      question: question("日志支持哪一项判断？", ["密码错误", "凭据过期后重试沿用旧凭据", "网关进程退出"], 1, "401 与跳过刷新构成同一时间线，需继续验证刷新分支。") }
  ];
  function gradeCase(caseId, selectedLineIndices, answerIndex) {
    const c = cases.find(entry => entry.id === caseId);
    if (!c) return { ok: false, lineHit: false, questionOk: false, feedback: "未知案例", explanation: "" };
    const chosen = new Set(Array.isArray(selectedLineIndices) ? selectedLineIndices : []);
    const keys = c.lines.map((line, i) => line.isKey ? i : -1).filter(i => i >= 0);
    const lineHit = chosen.size === keys.length && keys.every(i => chosen.has(i));
    const questionOk = answerIndex === c.question.answerIndex;
    return { ok: lineHit && questionOk, lineHit, questionOk,
      feedback: [lineHit ? "关键行选择正确" : "请选齐直接支撑判断的关键行", questionOk ? "判断正确" : "请重新对照事件时间线"].join("。"),
      explanation: c.question.explanation };
  }

  const languages = ["zh-CN", "en-US", "de-DE", "ar-SA"];
  function renderPreview({ lang = "zh-CN", build = "stable", coinCount = 1, fontScale = 1, viewport = "desktop" } = {}) {
    if (!languages.includes(lang)) throw new RangeError("不支持的语言");
    const forms = {
      "zh-CN": [coinCount + " 枚金币", "领取奖励"],
      "en-US": [coinCount + (coinCount === 1 ? " coin" : " coins"), "Claim reward"],
      "de-DE": [coinCount + (coinCount === 1 ? " Münze" : " Münzen"), "Belohnung abholen"],
      "ar-SA": [coinCount.toLocaleString("ar-SA") + " " + ({ one: "عملة", two: "عملتان", few: "عملات" }[new Intl.PluralRules("ar-SA").select(coinCount)] || "عملة"), "استلام المكافأة"]
    };
    const [expected, button] = forms[lang];
    const buggy = build === "buggy";
    let rendered = expected;
    const issues = [], overflowRisks = [];
    if ((buggy || build === "a") && lang === "en-US" && coinCount === 1) { rendered = "1 coins"; issues.push("单数误用复数"); }
    if ((buggy || build === "b") && lang === "de-DE") { rendered = "{count} Münzen"; issues.push("数量占位符未替换"); }
    if ((buggy || build === "c") && viewport === "mobile-320" && (coinCount >= 99999 || fontScale > 1.2)) overflowRisks.push("领取按钮文字可能截断或溢出（320px 模拟布局）");
    return { texts: [{ key: "coins", label: "金币数量", rendered, expected, issues },
      { key: "claim", label: "领取按钮", rendered: button, expected: button, issues: overflowRisks.slice() }], overflowRisks };
  }
  const api = { combat: { spec, fresh: freshCombat, step }, network: { profiles, fresh: freshNetwork, buy, syncOrder },
    perf: { presets, parseSamples, analyzeFrames }, logcat: { cases, gradeCase }, l10n: { languages, renderPreview } };
  if (typeof module !== "undefined") module.exports = api; else root.QASandboxes = api;
})(globalThis);
