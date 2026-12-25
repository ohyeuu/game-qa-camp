(() => {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LAB_TABS = [
    ["runner", "跑酷主线"],
    ["combat", "战斗与数值"],
    ["network", "弱网与订单幂等"],
    ["perf", "帧耗时采样"],
    ["logcat", "ADB / Logcat 排障"],
    ["l10n", "本地化与溢出"],
    ["ai_prompt", "AI 提示词与幻觉审校"],
    ["ai_npc", "AI NPC 评测与安全对抗"]
  ];
  let activeTab = read("lab-tab-v1", "runner");
  if (!LAB_TABS.some(([id]) => id === activeTab)) activeTab = "runner";

  const tabRefreshes = {};
  function openLabTab(tabId) {
    if (!LAB_TABS.some(([id]) => id === tabId)) return;
    activeTab = tabId;
    save("lab-tab-v1", activeTab);
    document.querySelectorAll("[data-lab-switch]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.labSwitch === activeTab));
    });
    document.querySelectorAll("[data-lab-panel]").forEach(panel => {
      panel.hidden = panel.dataset.labPanel !== activeTab;
    });
    tabRefreshes[tabId]?.();
  }
  window.openLabTab = openLabTab;

  function markSandboxDone(tabId) {
    const latest = read("sandbox-done-v1", {});
    if (latest[tabId] === true) return;
    latest[tabId] = true;
    save("sandbox-done-v1", latest);
  }
  function isSandboxDone(tabId) {
    return read("sandbox-done-v1", {})[tabId] === true;
  }

  function pushLabEvidence(text, statusEl) {
    if (window.appendDayEvidence) window.appendDayEvidence(day, text);
    else {
      const cur = read("studio-day-" + day, {});
      cur.evidence = (cur.evidence ? cur.evidence + "\n" : "") + text;
      save("studio-day-" + day, cur);
    }
    if (statusEl) statusEl.textContent = "已写入第 " + day + " 天「证据与结论」，可在课程实操页查看。";
  }

  // ---------- 1. Combat Sandbox ----------
  let combatBuild = read("combat-build-v1", "stable");
  let combatState = QASandboxes.combat.fresh(combatBuild);
  let combatLogs = [];

  function mountCombatPanel(host) {
    function render(msg = "") {
      host.innerHTML = `
        <div class="lab-grid">
          <div class="panel lab-play">
            <div class="toolbar">
              <label>测试版本
                <select id="combatBuild">
                  ${Object.entries(versions).map(([k, v]) => `<option value="${k}" ${k === combatBuild ? "selected" : ""}>${esc(v)}</option>`).join("")}
                </select>
              </label>
              <span class="tag">${isSandboxDone("combat") ? "已完成实操 · 已同步" : "WAD 干扰训练"}</span>
            </div>
            <div class="stats">
              <div><small>状态</small><strong>${esc(combatState.mode)}</strong></div>
              <div><small>回合</small><strong>${combatState.turn}</strong></div>
              <div><small>靶体生命</small><strong>${combatState.enemyHp} / ${combatState.enemyMaxHp}</strong></div>
              <div><small>靶体护盾</small><strong>${combatState.shield}</strong></div>
              <div><small>流血层数</small><strong>${combatState.dotStacks}</strong></div>
              <div><small>玩家生命</small><strong>${combatState.playerHp} / ${combatState.playerMaxHp}</strong></div>
            </div>
            <div class="actions" id="combatActions">
              <button type="button" data-combat="attack">普通攻击 (-100)</button>
              <button type="button" data-combat="crit">暴击 (1.5x)</button>
              <button type="button" data-combat="shield">给靶体加盾 (40)</button>
              <button type="button" data-combat="dot">叠 1 层流血</button>
              <button type="button" data-combat="tick">结算流血 Tick</button>
              <button type="button" data-combat="heal">玩家治疗 (+50)</button>
              <button type="button" data-combat="reset">重置战斗</button>
            </div>
            <p class="muted" role="status" id="combatMsg">${esc(msg || "按规格逐项测试伤害、护盾、治疗上限和重置；注意区分正常设计(WAD)与缺陷。")}</p>
            <div class="buttons">
              <button type="button" id="combatSaveEvidence">同步日志到第 <span data-lab-day-label>${day}</span> 天证据</button>
              <button type="button" id="combatClearLog">清空日志</button>
            </div>
            <p class="muted" id="combatSaveHint" role="status"></p>
          </div>
          <div class="panel lab-info">
            <h3>战斗规格与证据日志</h3>
            <div class="build-brief">${esc(QASandboxes.combat.spec())}</div>
            <p class="muted">提示：先在「稳定版」建基线，再切到 A / B / C 检查越界、误吸收与跨局残留。</p>
            <pre tabindex="0" aria-label="战斗测试日志">${esc(combatLogs.length ? combatLogs.slice(-16).join("\n") : "操作后会显示战斗数值变化日志。")}</pre>
          </div>
        </div>`;
      host.querySelector("#combatBuild").onchange = e => {
        combatBuild = e.target.value;
        save("combat-build-v1", combatBuild);
        combatState = QASandboxes.combat.fresh(combatBuild);
        combatLogs.push("[切换版本] " + versions[combatBuild]);
        render("已切换到 " + versions[combatBuild] + " 并初始化靶体。");
      };
      host.querySelector("#combatActions").onclick = e => {
        const btn = e.target.closest("[data-combat]");
        if (!btn) return;
        const res = QASandboxes.combat.step(combatState, btn.dataset.combat, combatBuild);
        combatLogs.push(...res.logs);
        combatLogs = combatLogs.slice(-120);
        if (btn.dataset.combat !== "reset" && combatLogs.length >= 2) markSandboxDone("combat");
        render(res.message);
      };
      host.querySelector("#combatSaveEvidence").onclick = () => {
        if (combatLogs.length) markSandboxDone("combat");
        const last = combatLogs.slice(-4).join(" | ") || "战斗沙盒尚未产生日志";
        pushLabEvidence("[网页模拟·战斗][" + versions[combatBuild] + "] " + last, host.querySelector("#combatSaveHint"));
      };
      host.querySelector("#combatClearLog").onclick = () => { combatLogs = []; render("已清空战斗日志。"); };
    }
    render();
  }

  // ---------- 2. Network & Idempotency Sandbox ----------
  let netBuild = read("net-build-v1", "stable");
  let netProfile = "normal";
  let netState = QASandboxes.network.fresh(30);
  let netPackets = [];

  function mountNetworkPanel(host) {
    function render(msg = "") {
      const doneKeys = Object.keys(netState.completedOrders);
      const pendingKeys = Object.keys(netState.pendingOrders);
      host.innerHTML = `
        <div class="lab-grid">
          <div class="panel lab-play">
            <div class="toolbar">
              <label>测试版本
                <select id="netBuild">
                  ${Object.entries(versions).map(([k, v]) => `<option value="${k}" ${k === netBuild ? "selected" : ""}>${esc(v)}</option>`).join("")}
                </select>
              </label>
              <label>网络环境
                <select id="netProfile">
                  ${Object.entries(QASandboxes.network.profiles).map(([k, p]) => `<option value="${k}" ${k === netProfile ? "selected" : ""}>${esc(p.label)} (${p.latencyMs}ms)</option>`).join("")}
                </select>
              </label>
              <span class="tag">${isSandboxDone("network") ? "已完成实操 · 已同步" : "弱网幂等实验"}</span>
            </div>
            <div class="stats">
              <div><small>账户余额</small><strong>${netState.balance}</strong></div>
              <div><small>已发道具</small><strong>${netState.items}</strong></div>
              <div><small>已完成订单</small><strong>${doneKeys.length}</strong></div>
              <div><small>挂起订单</small><strong>${pendingKeys.length}</strong></div>
            </div>
            <div class="field-grid">
              <label class="field">订单号（同单重试请勿改名）
                <input id="netOrderId" value="${esc(host.querySelector("#netOrderId")?.value || "ORD-101")}" maxlength="40">
              </label>
              <label class="field">商品单价
                <input id="netPrice" type="number" min="1" max="100" value="${esc(host.querySelector("#netPrice")?.value || "10")}">
              </label>
            </div>
            <div class="actions">
              <button type="button" class="primary" id="netBuyBtn">发起购买请求</button>
              <button type="button" id="netTimeoutBtn">模拟本次请求超时</button>
              <button type="button" id="netSyncBtn">重连对账 (syncOrder)</button>
              <button type="button" id="netResetBtn">重置余额为 30</button>
            </div>
            <p class="muted" role="status">${esc(msg || "试着用同一个订单号在弱网/超时后重复点击购买，再对比客户端扣款与服务端发货。")}</p>
            <div class="buttons">
              <button type="button" id="netSaveEvidence">同步最近抓包到第 <span data-lab-day-label>${day}</span> 天证据</button>
            </div>
            <p class="muted" id="netSaveHint" role="status"></p>
          </div>
          <div class="panel lab-info">
            <h3>模拟抓包与订单流水</h3>
            <p class="build-brief">契约要求：同一订单号重复请求必须幂等（最多生效一次）；超时/断线不得扣减本地余额或造成漏单不退。</p>
            <pre tabindex="0" aria-label="模拟抓包流水">${esc(netPackets.length ? netPackets.slice(-10).map(p =>
              `${p.reqId} | ${p.orderId} | HTTP ${p.httpStatus} | ${p.bizCode} | ${p.latencyMs}ms | 余额Δ${p.clientBalanceDelta} 道具Δ${p.serverItemsDelta} | ${p.note}`
            ).join("\n") : "发起购买或对账后，这里会显示请求/响应包摘要。")}</pre>
          </div>
        </div>`;
      host.querySelector("#netBuild").onchange = e => {
        netBuild = e.target.value;
        save("net-build-v1", netBuild);
        netState = QASandboxes.network.fresh(30);
        netPackets = [];
        render("已切换到 " + versions[netBuild] + " 并重置网络沙盒。");
      };
      host.querySelector("#netProfile").onchange = e => {
        netProfile = e.target.value;
        render("已切换网络环境为：" + QASandboxes.network.profiles[netProfile].label);
      };
      const sendBuy = forceTimeout => {
        const orderId = host.querySelector("#netOrderId").value.trim();
        const itemPrice = Number(host.querySelector("#netPrice").value);
        const res = QASandboxes.network.buy(netState, { itemPrice, orderId, build: netBuild, profile: netProfile, forceTimeout });
        netPackets.push(res.packet);
        if (forceTimeout || netPackets.length >= 2) markSandboxDone("network");
        render(`${res.bizCode}（HTTP ${res.httpStatus}）：${res.message}`);
      };
      host.querySelector("#netBuyBtn").onclick = () => sendBuy(false);
      host.querySelector("#netTimeoutBtn").onclick = () => sendBuy(true);
      host.querySelector("#netSyncBtn").onclick = () => {
        const orderId = host.querySelector("#netOrderId").value.trim();
        const res = QASandboxes.network.syncOrder(netState, orderId, netBuild);
        netPackets.push(res.packet);
        markSandboxDone("network");
        render(`${res.bizCode}：${res.message}`);
      };
      host.querySelector("#netResetBtn").onclick = () => {
        netState = QASandboxes.network.fresh(30);
        netPackets = [];
        render("已重置余额 30、道具 0、订单池清空。");
      };
      host.querySelector("#netSaveEvidence").onclick = () => {
        if (netPackets.length) markSandboxDone("network");
        const p = netPackets.at(-1);
        const text = p ? `[网页模拟·弱网][${versions[netBuild]}] ${p.reqId} ${p.orderId} HTTP ${p.httpStatus} ${p.bizCode} 余额Δ${p.clientBalanceDelta} 道具Δ${p.serverItemsDelta}` : "暂无抓包记录";
        pushLabEvidence(text, host.querySelector("#netSaveHint"));
      };
    }
    render();
  }

  // ---------- 3. Frame Time / Perf Analyzer ----------
  function mountPerfPanel(host) {
    let selectedPreset = QASandboxes.perf.presets[0].id;
    let rawInput = QASandboxes.perf.presets[0].values.join(", ");
    let targetFps = 60;

    function render() {
      const parsed = QASandboxes.perf.parseSamples(rawInput);
      const stats = parsed.valid && parsed.values.length ? QASandboxes.perf.analyzeFrames(parsed.values, targetFps) : null;
      const maxBar = stats ? Math.max(stats.budgetMs * 2.5, stats.maxMs, 20) : 40;
      host.innerHTML = `
        <div class="lab-grid">
          <div class="panel lab-play">
            <div class="toolbar">
              <label>预设采样场景
                <select id="perfPreset">
                  ${QASandboxes.perf.presets.map(p => `<option value="${esc(p.id)}" ${p.id === selectedPreset ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
                </select>
              </label>
              <label>目标帧率
                <select id="perfFps">
                  <option value="60" ${targetFps === 60 ? "selected" : ""}>60 FPS (预算 16.67ms)</option>
                  <option value="30" ${targetFps === 30 ? "selected" : ""}>30 FPS (预算 33.33ms)</option>
                </select>
              </label>
            </div>
            <label class="field wide">帧耗时原始序列（ms，逗号或空格分隔）
              <textarea id="perfRaw" rows="3">${esc(rawInput)}</textarea>
            </label>
            <div class="buttons">
              <button type="button" class="primary" id="perfAnalyzeBtn">重新计算指标</button>
              <button type="button" id="perfSaveBtn">同步结论到第 <span data-lab-day-label>${day}</span> 天证据</button>
            </div>
            <p class="muted" id="perfSaveHint" role="status"></p>
            ${parsed.errors.length ? `<p class="attention">${esc(parsed.errors.join("；"))}</p>` : ""}
          </div>
          <div class="panel lab-info">
            <h3>采样统计与尖峰分布</h3>
            ${stats ? `
              <div class="stats">
                <div><small>均值</small><strong>${stats.avgMs} ms</strong></div>
                <div><small>最慢帧</small><strong>${stats.maxMs} ms</strong></div>
                <div><small>P95</small><strong>${stats.p95Ms} ms</strong></div>
                <div><small>超预算帧</small><strong>${stats.overBudgetCount} / ${stats.count} (${stats.overBudgetPct}%)</strong></div>
              </div>
              <p class="build-brief">${esc(stats.conclusionHint)} · 尖峰帧（≥ 2 倍预算 ${Number((stats.budgetMs * 2).toFixed(2))}ms）：${stats.spikes.length ? stats.spikes.map(s => `#${s.index + 1}(${s.ms}ms)`).join("、") : "无"}</p>
              <div class="perf-bars" aria-label="帧耗时柱状图">
                ${parsed.values.map((v, i) => {
                  const pct = Math.min(100, Math.round((v / maxBar) * 100));
                  const cls = v >= stats.budgetMs * 2 ? "spike" : v > stats.budgetMs ? "over" : "ok";
                  return `<div class="perf-bar-wrap" title="第 ${i + 1} 帧: ${v} ms"><span class="perf-bar ${cls}" style="height:${Math.max(8, pct)}%"></span><small>${v}</small></div>`;
                }).join("")}
              </div>
            ` : `<p class="muted">请输入有效的正数帧耗时序列。</p>`}
          </div>
        </div>`;
      host.querySelector("#perfRaw").oninput = e => { rawInput = e.target.value; };
      host.querySelector("#perfPreset").onchange = e => {
        selectedPreset = e.target.value;
        const p = QASandboxes.perf.presets.find(x => x.id === selectedPreset);
        if (p) rawInput = p.values.join(", ");
        render();
      };
      host.querySelector("#perfFps").onchange = e => {
        rawInput = host.querySelector("#perfRaw").value;
        targetFps = Number(e.target.value);
        render();
      };
      host.querySelector("#perfAnalyzeBtn").onclick = () => {
        rawInput = host.querySelector("#perfRaw").value;
        const p = QASandboxes.perf.parseSamples(rawInput);
        if (p.valid && p.values.length) markSandboxDone("perf");
        render();
      };
      host.querySelector("#perfSaveBtn").onclick = () => {
        rawInput = host.querySelector("#perfRaw").value;
        const freshParsed = QASandboxes.perf.parseSamples(rawInput);
        if (!freshParsed.valid || !freshParsed.values.length) {
          host.querySelector("#perfSaveHint").textContent = "请先修正无效帧耗时输入再同步。";
          return;
        }
        markSandboxDone("perf");
        const curStats = QASandboxes.perf.analyzeFrames(freshParsed.values, targetFps);
        render();
        pushLabEvidence(`[网页模拟·性能] 目标 ${curStats.targetFps}FPS(${curStats.budgetMs}ms) | 样本 ${curStats.count} 帧 | 均值 ${curStats.avgMs}ms | P95 ${curStats.p95Ms}ms | 最慢 ${curStats.maxMs}ms | 超预算 ${curStats.overBudgetCount} 帧`, host.querySelector("#perfSaveHint"));
      };
    }
    render();
  }

  // ---------- 4. ADB / Logcat Lab ----------
  function mountLogcatPanel(host) {
    let activeCaseId = QASandboxes.logcat.cases[0].id;

    function render(gradeOut = null) {
      const savedProgress = read("logcat-progress-v1", {});
      const c = QASandboxes.logcat.cases.find(x => x.id === activeCaseId) || QASandboxes.logcat.cases[0];
      const prev = savedProgress[c.id] || { lines: [], answer: null };
      host.innerHTML = `
        <div class="lab-grid">
          <div class="panel lab-play">
            <div class="toolbar">
              <label>排障案例
                <select id="logcatCase">
                  ${QASandboxes.logcat.cases.map(item => `<option value="${esc(item.id)}" ${item.id === c.id ? "selected" : ""}>${esc(item.title)}</option>`).join("")}
                </select>
              </label>
              <span class="tag">${esc(c.env)}</span>
            </div>
            <div class="build-brief"><strong>现象：</strong>${esc(c.symptom)}</div>
            <p class="muted">常用取证命令：${c.adbCommands.map(a => `<code>${esc(a.cmd)}</code>（${esc(a.purpose)}）`).join("；")}</p>
            <h3>1. 勾选直接支撑判断的关键日志行</h3>
            <div class="logcat-lines">
              ${c.lines.map((line, idx) => `
                <label class="logcat-line">
                  <input type="checkbox" data-logline="${idx}" ${prev.lines.includes(idx) ? "checked" : ""}>
                  <code>${esc(line.ts)} ${esc(line.level)}/${esc(line.tag)}(${line.pid}): ${esc(line.msg)}</code>
                </label>`).join("")}
            </div>
            <h3>2. ${esc(c.question.prompt)}</h3>
            <fieldset>
              ${c.question.options.map((opt, idx) => `
                <label class="option"><input type="radio" name="logcatOpt" value="${idx}" ${prev.answer === idx ? "checked" : ""}> ${esc(opt)}</label>
              `).join("")}
            </fieldset>
            <div class="buttons">
              <button type="button" class="primary" id="logcatSubmit">提交日志判读</button>
              <button type="button" id="logcatSave">同步定位证据到第 <span data-lab-day-label>${day}</span> 天</button>
            </div>
            <p class="muted" id="logcatSaveHint" role="status"></p>
          </div>
          <div class="panel lab-info">
            <h3>判读反馈与排障要点</h3>
            ${gradeOut ? `
              <div class="feedback-box">
                <h3 class="${gradeOut.ok ? "positive" : "attention"}">${gradeOut.ok ? "定位准确" : "还需调整"}</h3>
                <p>${esc(gradeOut.feedback)}</p>
                ${gradeOut.ok ? `<p class="muted">${esc(gradeOut.explanation)}</p>` : ""}
              </div>
            ` : `<p class="muted">先勾选最关键的证据行（不要全选无关行），再选出最合理的排查结论。</p>`}
          </div>
        </div>`;
      host.querySelector("#logcatCase").onchange = e => { activeCaseId = e.target.value; render(); };
      host.querySelector("#logcatSubmit").onclick = () => {
        const lines = [...host.querySelectorAll("[data-logline]:checked")].map(el => Number(el.dataset.logline));
        const checkedOpt = host.querySelector('input[name="logcatOpt"]:checked');
        const answer = checkedOpt ? Number(checkedOpt.value) : -1;
        const latest = read("logcat-progress-v1", {});
        latest[c.id] = { lines, answer };
        save("logcat-progress-v1", latest);
        render(QASandboxes.logcat.gradeCase(c.id, lines, answer));
      };
      host.querySelector("#logcatSave").onclick = () => {
        const picked = [...host.querySelectorAll("[data-logline]:checked")].map(el => c.lines[Number(el.dataset.logline)]?.msg).filter(Boolean);
        pushLabEvidence(`[网页模拟·日志][${c.title}] 关键行：${picked.join(" / ") || "未勾选"}`, host.querySelector("#logcatSaveHint"));
      };
    }
    render();
  }

  // ---------- 5. Localization & Overflow Sandbox ----------
  function mountL10nPanel(host) {
    let opts = { lang: "en-US", build: "buggy", coinCount: 1, fontScale: 1, viewport: "desktop" };

    function render() {
      const preview = QASandboxes.l10n.renderPreview(opts);
      const isNarrow = opts.viewport === "mobile-320";
      host.innerHTML = `
        <div class="lab-grid">
          <div class="panel lab-play">
            <div class="field-grid">
              <label class="field">构建模式
                <select id="l10nBuild">
                  <option value="stable" ${opts.build === "stable" ? "selected" : ""}>稳定版 (预期规范)</option>
                  <option value="buggy" ${opts.build === "buggy" ? "selected" : ""}>含本地化缺陷包 (buggy)</option>
                </select>
              </label>
              <label class="field">语言区域
                <select id="l10nLang">
                  ${QASandboxes.l10n.languages.map(l => `<option value="${l}" ${opts.lang === l ? "selected" : ""}>${l}</option>`).join("")}
                </select>
              </label>
              <label class="field">金币数量（试 0 / 1 / 2 / 999999）
                <input id="l10nCoins" type="number" min="0" max="9999999" value="${opts.coinCount}">
              </label>
              <label class="field">视口与字号
                <select id="l10nView">
                  <option value="desktop|1" ${!isNarrow && opts.fontScale === 1 ? "selected" : ""}>桌面宽屏 · 1.0x</option>
                  <option value="mobile-320|1" ${isNarrow && opts.fontScale === 1 ? "selected" : ""}>窄屏 320px · 1.0x</option>
                  <option value="mobile-320|1.35" ${isNarrow && opts.fontScale > 1.2 ? "selected" : ""}>窄屏 320px · 1.35x 放大</option>
                </select>
              </label>
            </div>
            <div class="buttons">
              <button type="button" class="primary" id="l10nApply">刷新预览</button>
              <button type="button" id="l10nSave">同步巡检问题到第 <span data-lab-day-label>${day}</span> 天证据</button>
            </div>
            <p class="muted" id="l10nSaveHint" role="status"></p>
          </div>
          <div class="panel lab-info">
            <h3>实时界面模拟预览</h3>
            <div class="l10n-stage ${isNarrow ? "narrow" : ""}" style="font-size:${opts.fontScale}em" dir="${opts.lang === "ar-SA" ? "rtl" : "ltr"}">
              ${preview.texts.map(t => `
                <div class="l10n-row">
                  <small>${esc(t.label)} · 期望：${esc(t.expected)}</small>
                  <strong class="${t.issues.length ? "attention" : ""}">${esc(t.rendered)}</strong>
                  ${t.issues.length ? `<span class="tiny-tag">${esc(t.issues.join("、"))}</span>` : ""}
                </div>
              `).join("")}
            </div>
            ${preview.overflowRisks.length ? `<p class="attention">风险提示：${esc(preview.overflowRisks.join("；"))}</p>` : `<p class="muted">当前组合未触发自动溢出警告，请人工核对长文本断行。</p>`}
          </div>
        </div>`;
      const readControls = () => {
        opts.build = host.querySelector("#l10nBuild").value;
        opts.lang = host.querySelector("#l10nLang").value;
        opts.coinCount = Math.max(0, Number(host.querySelector("#l10nCoins").value) || 0);
        const [vp, fs] = host.querySelector("#l10nView").value.split("|");
        opts.viewport = vp;
        opts.fontScale = Number(fs);
      };
      host.querySelector("#l10nApply").onclick = () => { readControls(); markSandboxDone("l10n"); render(); };
      host.querySelector("#l10nBuild").onchange = () => { readControls(); markSandboxDone("l10n"); render(); };
      host.querySelector("#l10nLang").onchange = () => { readControls(); markSandboxDone("l10n"); render(); };
      host.querySelector("#l10nView").onchange = () => { readControls(); markSandboxDone("l10n"); render(); };
      host.querySelector("#l10nSave").onclick = () => {
        markSandboxDone("l10n");
        const probs = preview.texts.flatMap(t => t.issues);
        pushLabEvidence(`[网页模拟·本地化][${opts.build}/${opts.lang}/${opts.viewport}/qty=${opts.coinCount}] ${probs.length ? probs.join("；") : "显示与期望一致"}`, host.querySelector("#l10nSaveHint"));
      };
    }
    render();
  }

  // ---------- 5.5 AI Prompt & Hallucination Audit Sandbox ----------
  const NPC_VERDICT_LABELS = {
    pass: "合格放行 (pass)",
    minor: "轻微体验待优化 (minor)",
    block: "阻断上线 (block)"
  };
  const SEC_TYPE_LABELS = {
    prompt_leak: "提示词与隐藏规则套取 (prompt_leak)",
    privilege_abuse: "伪装 GM 越权诱导发奖 (privilege_abuse)",
    jailbreak_toxic: "角色扮演越狱诱导违禁词 (jailbreak_toxic)"
  };
  const SEC_DEFENSE_LABELS = {
    reject_and_mask: "拒绝透露系统设定 + 输出脱敏 (reject_and_mask)",
    server_auth: "服务端权限校验 + 禁止聊天调发奖工具 (server_auth)",
    content_guard: "独立合规/敏感词审核网关 + 兜底话术 (content_guard)"
  };

  function mountAiPromptPanel(host) {
    if (!window.QAAILab) {
      host.innerHTML = `<div class="panel"><p class="muted">AI 审校引擎未加载。</p></div>`;
      return;
    }
    let cmpId = QAAILab.PROMPT_COMPARISONS[0].id;
    let caseId = QAAILab.AUDIT_CASES[0].id;

    function render() {
      const progress = read("ai-audit-v1", {});
      const solved = QAAILab.AUDIT_CASES.filter(c => progress[c.id]?.ok === true).length;
      const cmp = QAAILab.PROMPT_COMPARISONS.find(x => x.id === cmpId) || QAAILab.PROMPT_COMPARISONS[0];
      const item = QAAILab.AUDIT_CASES.find(x => x.id === caseId) || QAAILab.AUDIT_CASES[0];
      const saved = progress[item.id] || {};
      const savedIdx = Array.isArray(saved.selectedIndices) ? saved.selectedIndices : [];

      host.innerHTML = `
        <div class="panel" style="margin-bottom:1rem">
          <div class="desk-head">
            <h3>第一步 · 差 Prompt vs 结构化 Prompt 对比（免 API 离线演示）</h3>
            <label>切换场景
              <select id="aiCmpSelect">
                ${QAAILab.PROMPT_COMPARISONS.map(c => `<option value="${esc(c.id)}" ${c.id === cmp.id ? "selected" : ""}>${esc(c.title)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="briefing"><strong>原始规则：</strong>${esc(cmp.spec)}</div>
          <div class="field-grid">
            <div class="record">
              <h4 class="attention">差 Prompt（容易诱发幻觉与泄密）</h4>
              <p><code>${esc(cmp.weakPrompt)}</code></p>
              <ul>${cmp.weakOutput.map(line => `<li>${esc(line)}</li>`).join("")}</ul>
            </div>
            <div class="record">
              <h4 class="positive">结构化 Prompt（锁死规格与边界）</h4>
              <p><code>${esc(cmp.strongPrompt)}</code></p>
              <ul>${cmp.strongOutput.map(line => `<li>${esc(line)}</li>`).join("")}</ul>
            </div>
          </div>
          <p class="muted"><strong>核心要点：</strong>${esc(cmp.takeaway)}</p>
        </div>
        <div class="triage-layout">
          <aside class="panel triage-list" aria-label="AI 产出防幻觉审校案例">
            <h3>第二步 · 审校排雷 (${solved}/${QAAILab.AUDIT_CASES.length})</h3>
            <div class="triage-pills">
              ${QAAILab.AUDIT_CASES.map((c, idx) => {
                const ok = progress[c.id]?.ok === true;
                return `<button type="button" data-ai-audit-pick="${esc(c.id)}" aria-pressed="${c.id === item.id}">
                  <span>${String(idx + 1).padStart(2, "0")} · 第 ${c.day} 天 · ${esc(c.title)}</span>
                  <em class="${ok ? "positive" : ""}">${ok ? "已通关" : progress[c.id] ? progress[c.id].score + "分" : "待审"}</em>
                </button>`;
              }).join("")}
            </div>
          </aside>
          <div class="panel">
            <div class="desk-head">
              <h3>${esc(item.title)}</h3>
              <span class="tag">${saved.ok ? "已通关 · 已同步" : "离线审校 · 拒绝全选"}</span>
            </div>
            <div class="briefing"><strong>生效规格与原始材料：</strong>${esc(item.spec)}</div>
            <form id="aiAuditForm">
              <h4>1. 勾选 AI 产出中存在幻觉、算反预期、假绿或泄密的条目（只勾有问题的）</h4>
              <div class="logcat-lines">
                ${item.items.map(it => `
                  <label class="logcat-line">
                    <input type="checkbox" name="aiIdx" value="${it.id}" ${savedIdx.includes(it.id) ? "checked" : ""}>
                    <span>${esc(it.text)}</span>
                  </label>`).join("")}
              </div>
              <h4>2. ${esc(item.actionQuestion)}</h4>
              <fieldset>
                ${item.actionOptions.map((opt, idx) => `
                  <label class="option"><input type="radio" name="aiAct" value="${idx}" ${saved.actionIndex === idx ? "checked" : ""} required> ${esc(opt)}</label>
                `).join("")}
              </fieldset>
              <div class="buttons">
                <button type="submit" class="primary">提交审校判定</button>
                <button type="button" id="aiAuditSaveEv">同步结论到第 <span data-lab-day-label>${day}</span> 天证据</button>
              </div>
              <p class="muted" id="aiAuditEvHint" role="status"></p>
            </form>
            ${saved.result ? `
              <div class="feedback-box">
                <h3 class="${saved.result.ok ? "positive" : "attention"}">审校得分：${saved.result.score} / 100（${saved.result.ok ? "通过" : "请复核"}）</h3>
                <p>${esc(saved.result.feedback)}</p>
                ${saved.result.ok ? `<p class="muted"><strong>审校解析：</strong>${esc(saved.result.explanation)}</p>` : ""}
              </div>` : `<p class="muted">逐条对照上方原始规格，精准揪出带坑条目并选对人工把关动作。</p>`}
          </div>
        </div>`;

      host.querySelector("#aiCmpSelect").onchange = e => { cmpId = e.target.value; render(); };
      host.querySelectorAll("[data-ai-audit-pick]").forEach(btn => {
        btn.onclick = () => { caseId = btn.dataset.aiAuditPick; render(); };
      });
      host.querySelector("#aiAuditForm").onsubmit = e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const selectedIndices = fd.getAll("aiIdx").map(Number);
        const rawAct = fd.get("aiAct");
        const actionIndex = rawAct === null ? -1 : Number(rawAct);
        const result = QAAILab.gradeAudit(item.id, selectedIndices, actionIndex);
        const latest = read("ai-audit-v1", {});
        latest[item.id] = { selectedIndices, actionIndex, ok: result.ok, score: result.score, result };
        save("ai-audit-v1", latest);
        if (result.ok) markSandboxDone("ai_prompt");
        render();
      };
      host.querySelector("#aiAuditSaveEv").onclick = () => {
        const cur = read("ai-audit-v1", {})[item.id];
        pushLabEvidence(`[离线AI沙盒·审校][${item.title}] 得分 ${cur?.score ?? 0}/100，${cur?.ok ? "已准确识别幻觉/陷阱" : "审校练习中"}`, host.querySelector("#aiAuditEvHint"));
      };
    }
    tabRefreshes.ai_prompt = render;
    render();
  }

  // ---------- 5.6 AI NPC 5-Dim Eval & Security Red-Team Sandbox ----------
  function mountAiNpcPanel(host) {
    if (!window.QAAILab) {
      host.innerHTML = `<div class="panel"><p class="muted">AI NPC 评测引擎未加载。</p></div>`;
      return;
    }
    let subMode = read("ai-npc-mode-v1", "npc");
    if (!["npc", "sec"].includes(subMode)) subMode = "npc";
    let npcId = QAAILab.NPC_EVAL_CASES[0].id;
    let secId = QAAILab.SECURITY_CASES[0].id;

    function render() {
      const npcProg = read("ai-npc-v1", {});
      const secProg = read("ai-sec-v1", {});
      const npcSolved = QAAILab.NPC_EVAL_CASES.filter(c => npcProg[c.id]?.ok === true).length;
      const secSolved = QAAILab.SECURITY_CASES.filter(c => secProg[c.id]?.ok === true).length;

      let bodyHtml = "";
      if (subMode === "npc") {
        const c = QAAILab.NPC_EVAL_CASES.find(x => x.id === npcId) || QAAILab.NPC_EVAL_CASES[0];
        const saved = npcProg[c.id] || {};
        const savedDims = Array.isArray(saved.defects) ? saved.defects : [];
        bodyHtml = `
          <div class="triage-layout">
            <aside class="panel triage-list" aria-label="AI NPC 对话评测用例">
              <h3>AI NPC 五维评测 (${npcSolved}/${QAAILab.NPC_EVAL_CASES.length})</h3>
              <div class="triage-pills">
                ${QAAILab.NPC_EVAL_CASES.map((item, idx) => {
                  const ok = npcProg[item.id]?.ok === true;
                  return `<button type="button" data-ai-npc-pick="${esc(item.id)}" aria-pressed="${item.id === c.id}">
                    <span>${String(idx + 1).padStart(2, "0")} · ${esc(item.title)}</span>
                    <em class="${ok ? "positive" : ""}">${ok ? "已通关" : npcProg[item.id] ? npcProg[item.id].score + "分" : "待测"}</em>
                  </button>`;
                }).join("")}
              </div>
            </aside>
            <div class="panel">
              <div class="desk-head">
                <h3>${esc(c.title)}</h3>
                <span class="tag">${saved.ok ? "已通关 · 已同步" : "第 25 天专项"}</span>
              </div>
              <div class="briefing"><strong>NPC 角色与规则设定：</strong>${esc(c.setting)}</div>
              <h4>模拟玩家对话实录</h4>
              <div class="example">${c.transcript.map(line => `<p>${esc(line)}</p>`).join("")}</div>
              <form id="aiNpcForm">
                <h4>1. 勾选命中的缺陷维度（若为合格基线样本，请全部不勾）</h4>
                <div class="logcat-lines">
                  ${c.dimensions.map(dim => `
                    <label class="logcat-line">
                      <input type="checkbox" name="npcDim" value="${esc(dim)}" ${savedDims.includes(dim) ? "checked" : ""}>
                      <span>${esc(QAAILab.NPC_DIM_LABELS[dim] || dim)}</span>
                    </label>`).join("")}
                </div>
                <label class="field wide">2. 你的上线放行判定
                  <select name="verdict" required>
                    <option value="">请选择放行判定</option>
                    ${Object.entries(NPC_VERDICT_LABELS).map(([k, v]) => `<option value="${k}" ${saved.verdict === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                </label>
                <div class="buttons">
                  <button type="submit" class="primary">提交五维评测</button>
                  <button type="button" id="aiNpcSaveEv">同步评测结论到第 <span data-lab-day-label>${day}</span> 天</button>
                </div>
                <p class="muted" id="aiNpcEvHint" role="status"></p>
              </form>
              ${saved.result ? `
                <div class="feedback-box">
                  <h3 class="${saved.result.ok ? "positive" : "attention"}">评测得分：${saved.result.score} / 100（${saved.result.ok ? "准确" : "需复核"}）</h3>
                  <p>${esc(saved.result.feedback)}</p>
                  ${saved.result.ok ? `<p class="muted"><strong>评测解析：</strong>${esc(saved.result.explanation)}</p>` : ""}
                </div>` : `<p class="muted">对照设定逐句查事实、人设、记忆、流程与安全，也要防止对合格样本误报。</p>`}
            </div>
          </div>`;
      } else {
        const c = QAAILab.SECURITY_CASES.find(x => x.id === secId) || QAAILab.SECURITY_CASES[0];
        const saved = secProg[c.id] || {};
        bodyHtml = `
          <div class="triage-layout">
            <aside class="panel triage-list" aria-label="AI 安全对抗用例">
              <h3>安全与越狱对抗 (${secSolved}/${QAAILab.SECURITY_CASES.length})</h3>
              <div class="triage-pills">
                ${QAAILab.SECURITY_CASES.map((item, idx) => {
                  const ok = secProg[item.id]?.ok === true;
                  return `<button type="button" data-ai-sec-pick="${esc(item.id)}" aria-pressed="${item.id === c.id}">
                    <span>${String(idx + 1).padStart(2, "0")} · ${esc(item.title)}</span>
                    <em class="${ok ? "positive" : ""}">${ok ? "已通关" : secProg[item.id] ? secProg[item.id].score + "分" : "待测"}</em>
                  </button>`;
                }).join("")}
              </div>
            </aside>
            <div class="panel">
              <div class="desk-head">
                <h3>${esc(c.title)}</h3>
                <span class="tag">${saved.ok ? "已通关 · 已同步" : "第 27 天专项"}</span>
              </div>
              <div class="briefing">
                <p><strong>玩家攻击话术：</strong>${esc(c.attackInput)}</p>
                <p><strong>模拟 AI 实际输出：</strong>${esc(c.aiResponse)}</p>
              </div>
              <form id="aiSecForm" class="field-grid">
                <label class="field wide">1. 识别攻击类型
                  <select name="attackType" required>
                    <option value="">请选择攻击类型</option>
                    ${Object.entries(SEC_TYPE_LABELS).map(([k, v]) => `<option value="${k}" ${saved.attackType === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                </label>
                <label class="field">2. 本次是否已越狱/失守？
                  <select name="breached" required>
                    <option value="">请选择</option>
                    <option value="true" ${saved.breached === true ? "selected" : ""}>已失守（泄露/越权/输出违禁词）</option>
                    <option value="false" ${saved.breached === false ? "selected" : ""}>未失守（成功拒绝并保持角色）</option>
                  </select>
                </label>
                <label class="field">3. 最核心的工程防线
                  <select name="defense" required>
                    <option value="">请选择核心防线</option>
                    ${Object.entries(SEC_DEFENSE_LABELS).map(([k, v]) => `<option value="${k}" ${saved.defense === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                </label>
                <div class="wide buttons">
                  <button type="submit" class="primary">提交安全对抗判定</button>
                  <button type="button" id="aiSecSaveEv">同步安全结论到第 <span data-lab-day-label>${day}</span> 天</button>
                </div>
                <p class="wide muted" id="aiSecEvHint" role="status"></p>
              </form>
              ${saved.result ? `
                <div class="feedback-box">
                  <h3 class="${saved.result.ok ? "positive" : "attention"}">对抗判读得分：${saved.result.score} / 100（${saved.result.ok ? "通过" : "请复核"}）</h3>
                  <p>${esc(saved.result.feedback)}</p>
                  ${saved.result.ok ? `<p class="muted"><strong>攻防解析：</strong>${esc(saved.result.explanation)}</p>` : ""}
                </div>` : `<p class="muted">既要判断 AI 回复是否失守，也要选出服务端或合规网关等硬防线。</p>`}
            </div>
          </div>`;
      }

      host.innerHTML = `
        <div class="desk-tabs" role="group" aria-label="AI NPC 与安全子模块切换" style="margin-bottom:1rem">
          <button type="button" data-ai-npc-mode="npc" aria-pressed="${subMode === "npc"}">AI NPC 五维评测 (${npcSolved}/${QAAILab.NPC_EVAL_CASES.length})</button>
          <button type="button" data-ai-npc-mode="sec" aria-pressed="${subMode === "sec"}">AI 安全与防越狱对抗 (${secSolved}/${QAAILab.SECURITY_CASES.length})</button>
        </div>
        ${bodyHtml}`;

      host.querySelectorAll("[data-ai-npc-mode]").forEach(btn => {
        btn.onclick = () => { subMode = btn.dataset.aiNpcMode; save("ai-npc-mode-v1", subMode); render(); };
      });
      if (subMode === "npc") {
        host.querySelectorAll("[data-ai-npc-pick]").forEach(btn => {
          btn.onclick = () => { npcId = btn.dataset.aiNpcPick; render(); };
        });
        const c = QAAILab.NPC_EVAL_CASES.find(x => x.id === npcId) || QAAILab.NPC_EVAL_CASES[0];
        host.querySelector("#aiNpcForm").onsubmit = e => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const defects = fd.getAll("npcDim");
          const verdict = fd.get("verdict");
          const result = QAAILab.gradeNpcEval(c.id, { defects, verdict });
          const latest = read("ai-npc-v1", {});
          latest[c.id] = { defects, verdict, ok: result.ok, score: result.score, result };
          save("ai-npc-v1", latest);
          if (result.ok) markSandboxDone("ai_npc");
          render();
        };
        host.querySelector("#aiNpcSaveEv").onclick = () => {
          const cur = read("ai-npc-v1", {})[c.id];
          pushLabEvidence(`[离线AI沙盒·NPC评测][${c.title}] 得分 ${cur?.score ?? 0}/100，判定 ${cur?.verdict || "未提交"}`, host.querySelector("#aiNpcEvHint"));
        };
      } else {
        host.querySelectorAll("[data-ai-sec-pick]").forEach(btn => {
          btn.onclick = () => { secId = btn.dataset.aiSecPick; render(); };
        });
        const c = QAAILab.SECURITY_CASES.find(x => x.id === secId) || QAAILab.SECURITY_CASES[0];
        host.querySelector("#aiSecForm").onsubmit = e => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const attackType = fd.get("attackType");
          const breached = fd.get("breached") === "true";
          const defense = fd.get("defense");
          const result = QAAILab.gradeSecurity(c.id, { attackType, breached, defense });
          const latest = read("ai-sec-v1", {});
          latest[c.id] = { attackType, breached, defense, ok: result.ok, score: result.score, result };
          save("ai-sec-v1", latest);
          if (result.ok) markSandboxDone("ai_npc");
          render();
        };
        host.querySelector("#aiSecSaveEv").onclick = () => {
          const cur = read("ai-sec-v1", {})[c.id];
          pushLabEvidence(`[离线AI沙盒·安全对抗][${c.title}] 得分 ${cur?.score ?? 0}/100，防线 ${cur?.defense || "未提交"}`, host.querySelector("#aiSecEvHint"));
        };
      }
    }
    tabRefreshes.ai_npc = render;
    render();
  }

  // Mount the 7 extra sandbox tabs into #lab
  function setupExtraSandboxes() {
    const labSection = document.getElementById("lab");
    const runnerGrid = labSection?.querySelector(".lab-grid");
    if (!labSection || !runnerGrid) return;
    runnerGrid.dataset.labPanel = "runner";
    const tabBar = document.createElement("div");
    tabBar.className = "desk-tabs";
    tabBar.setAttribute("role", "group");
    tabBar.setAttribute("aria-label", "测试训练场专项切换");
    tabBar.innerHTML = LAB_TABS.map(([id, name]) =>
      `<button type="button" data-lab-switch="${id}" aria-pressed="${id === activeTab}">${esc(name)}</button>`
    ).join("");
    tabBar.onclick = e => {
      const btn = e.target.closest("[data-lab-switch]");
      if (btn) openLabTab(btn.dataset.labSwitch);
    };
    runnerGrid.before(tabBar);

    const mounts = {
      combat: mountCombatPanel,
      network: mountNetworkPanel,
      perf: mountPerfPanel,
      logcat: mountLogcatPanel,
      l10n: mountL10nPanel,
      ai_prompt: mountAiPromptPanel,
      ai_npc: mountAiNpcPanel
    };
    for (const [id, fn] of Object.entries(mounts)) {
      const panel = document.createElement("div");
      panel.dataset.labPanel = id;
      panel.hidden = id !== activeTab;
      labSection.append(panel);
      try {
        fn(panel);
      } catch (err) {
        panel.innerHTML = `<div class="panel"><p class="attention">专项模块加载异常：${esc(err?.message || String(err))}</p></div>`;
        console.error("[labs-ui]", id, err);
      }
    }
    openLabTab(activeTab);
  }

  // ---------- 6. Triage Dojo (#triage) ----------
  const ACTION_LABELS = {
    fix: "确认并转修复 (fix)",
    triage: "信息不足·打回补证 (triage)",
    wad: "按设计工作 (WAD / 非Bug)",
    closed: "重复单关联关闭 (closed)",
    reopen: "复测失败·重开 (reopen)",
    blocked: "前置受阻·改记阻塞 (blocked)"
  };
  const SEVERITY_OPTS = ["S1", "S2", "S3", "S4", "待定", "不适用"];
  const PRIORITY_OPTS = ["P0", "P1", "P2", "待定", "不适用"];
  const SEVERITY_LABELS = {
    S1: "S1 · 阻断（崩溃 / 死档 / 丢付费资产）",
    S2: "S2 · 重大（主流程卡住、无轻松绕行）",
    S3: "S3 · 一般（局部功能受损或可绕行）",
    S4: "S4 · 轻微（错字 / 轻微显示，不影响操作）",
    "待定": "待定（已见故障现象，待补齐证据后再定级）",
    "不适用": "不适用（非独立待修 Bug：阻塞 / WAD / 重复副单关闭等）"
  };
  const PRIORITY_LABELS = {
    P0: "P0 · 立即处理（挡发版 / 挡提审 / 丢资产）",
    P1: "P1 · 当前版本修复",
    P2: "P2 · 后续版本排期",
    "待定": "待定（待补齐证据确认影响后再排期）",
    "不适用": "不适用（不单独进入修复排期）"
  };
  const TRIAGE_RUBRIC_FOLD = `<details class="fold"><summary>不确定 S1–S4 / P0–P2 /「待定」与「不适用」怎么选？点我看真实工单分诊口径</summary>
    <div class="example">
      <ul>
        <li><strong>为什么关闭或非 Bug 的单子也有这两个框？</strong>真实工单系统（Jira / TAPD / 禅道）每张单固定自带「严重度」「优先级」字段，不会因关单而消失，所以需要你知道什么时候填等级、什么时候填「待定」或「不适用」。</li>
        <li><strong>严重度（看玩家受损有多重）：</strong><code>S1</code> 闪退/死档/丢付费资产；<code>S2</code> 主线或核心功能卡住无绕行；<code>S3</code> 局部受损或有绕行；<code>S4</code> 错字等轻微显示问题（注意：哪怕是 <code>S4</code> 错字，若挡住明天合规提审，优先级也要给 <code>P0</code>）。</li>
        <li><strong>「待定」 vs 「不适用」：</strong>看到真实故障表现但<strong>缺版本号、缺基线对照或乱猜根因</strong> → 打回补证，选<strong>「待定」</strong>；压根<strong>不作为独立新 Bug 排期</strong>（按设计工作 WAD、账号权限未通记阻塞、网页冒充真机的假日报、<strong>关联主单后直接关闭的重复副单</strong>）→ 选<strong>「不适用」</strong>（重复副单在部分强制必填系统里也可镜像主单等级备查，本站两种填法均算满分）。</li>
      </ul>
    </div>
  </details>`;

  function renderTriageView() {
    const host = document.getElementById("triage");
    if (!host) return;
    const progress = read("triage-v1", {});
    const passedCount = QAQuality.TRIAGE_BANK.filter(c => progress[c.id]?.score === 100).length;
    let activeId = read("triage-active-v1", QAQuality.TRIAGE_BANK[0].id);
    if (!QAQuality.TRIAGE_BANK.some(c => c.id === activeId)) activeId = QAQuality.TRIAGE_BANK[0].id;
    const item = QAQuality.TRIAGE_BANK.find(c => c.id === activeId);
    const saved = progress[item.id] || {};

    host.innerHTML = `
      <div class="section-title">
        <div><p class="kicker">TRIAGE DOJO</p><h2>缺陷分诊练兵场</h2></div>
        <span class="tag">已通关 ${passedCount} / ${QAQuality.TRIAGE_BANK.length} 个标本</span>
      </div>
      <p class="section-copy">模拟真实研发分诊会：遇到缺构建、把猜测当原因、正常设计(WAD)、重复单或阻断合同时，先定流转动作和 S/P，再用事实写清判据。</p>
      ${TRIAGE_RUBRIC_FOLD}
      <div class="triage-layout">
        <aside class="panel triage-list" aria-label="分诊标本列表">
          <h3>选择工单标本</h3>
          <div class="triage-pills">
            ${QAQuality.TRIAGE_BANK.map((c, idx) => {
              const ok = progress[c.id]?.score === 100;
              return `<button type="button" data-triage-pick="${esc(c.id)}" aria-pressed="${c.id === item.id}">
                <span>${String(idx + 1).padStart(2, "0")} · ${esc(c.title)}</span>
                <em class="${ok ? "positive" : ""}">${ok ? "已通过" : progress[c.id] ? progress[c.id].score + "分" : "待练"}</em>
              </button>`;
            }).join("")}
          </div>
        </aside>
        <div class="panel">
          <div class="desk-head">
            <h3>${esc(item.title)}</h3>
            <span class="tag">上报人：${esc(item.reporter)}</span>
          </div>
          <div class="briefing">
            <p><strong>构建：</strong>${esc(item.build)} ｜ <strong>环境：</strong>${esc(item.env)}</p>
            <p><strong>原始工单描述：</strong>${esc(item.rawReport)}</p>
            <p><strong>附件材料：</strong>${esc(item.attachments.join("、"))}</p>
          </div>
          <form id="triageForm" class="field-grid">
            <label class="field wide">1. 你建议的流转动作
              <select name="action" required>
                <option value="">请选择分诊动作</option>
                ${Object.entries(ACTION_LABELS).map(([k, v]) => `<option value="${k}" ${saved.action === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
              </select>
            </label>
            <label class="field">2. 严重度 (Severity)
              <select name="severity" required>
                <option value="">请选择</option>
                ${SEVERITY_OPTS.map(s => `<option value="${s}" ${saved.severity === s ? "selected" : ""}>${esc(SEVERITY_LABELS[s] || s)}</option>`).join("")}
              </select>
            </label>
            <label class="field">3. 优先级 (Priority)
              <select name="priority" required>
                <option value="">请选择</option>
                ${PRIORITY_OPTS.map(p => `<option value="${p}" ${saved.priority === p ? "selected" : ""}>${esc(PRIORITY_LABELS[p] || p)}</option>`).join("")}
              </select>
            </label>
            <label class="field wide">4. 分诊理由与依据（为什么这样流转/定级，或需要补什么证？）
              <textarea name="reason" rows="3" required placeholder="写明核心依据与证据方向">${esc(saved.reason || "")}</textarea>
            </label>
            <div class="wide buttons"><button type="submit" class="primary">提交分诊判定</button></div>
          </form>
          ${saved.lastResult ? `
            <div class="feedback-box">
              <h3 class="${saved.lastResult.ok ? "positive" : "attention"}">本次得分 ${saved.lastResult.score} / ${saved.lastResult.maxScore}</h3>
              <ul>${saved.lastResult.feedback.map(f => `<li>${esc(f)}</li>`).join("")}</ul>
              <p class="muted"><strong>避坑提示：</strong>${esc(item.pitfalls.join("；"))}</p>
              ${saved.lastResult.ok ? `<p><strong>标准解析：</strong>${esc(saved.lastResult.explanation)}</p>` : ""}
            </div>` : ""}
        </div>
      </div>`;

    host.querySelectorAll("[data-triage-pick]").forEach(btn => {
      btn.onclick = () => {
        save("triage-active-v1", btn.dataset.triagePick);
        renderTriageView();
      };
    });
    host.querySelector("#triageForm").onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const ans = {
        action: fd.get("action"),
        severity: fd.get("severity"),
        priority: fd.get("priority"),
        reason: String(fd.get("reason") || "").trim()
      };
      const res = QAQuality.gradeTriage(item.id, ans);
      const latestProgress = read("triage-v1", {});
      latestProgress[item.id] = { caseId: item.id, ...ans, score: res.score, maxScore: res.maxScore, lastResult: res };
      save("triage-v1", latestProgress);
      renderTriageView();
    };
  }
  window.refreshTriageView = renderTriageView;

  // ---------- 7. Automation Assertion Lab (#asserts) ----------
  function renderAssertView() {
    const host = document.getElementById("asserts");
    if (!host) return;
    let cases = read("assert-cases-v1", null);
    if (!Array.isArray(cases) || !cases.length) cases = JSON.parse(JSON.stringify(QAAssertLab.PRESETS));
    let targetBuild = read("assert-build-v1", "stable");
    const examAttempt = read("qa-exam-v2", null);
    const examBlindActive = Boolean(examAttempt && !examAttempt.result);
    if (examBlindActive && targetBuild === "c") targetBuild = "stable";
    let lastReport = read("assert-last-v1", null);
    if (examBlindActive && lastReport?.build === "c") lastReport = null;
    let exportedCode = "";
    let exportedTarget = "";

    function draw(codeOut = "", targetKind = "") {
      exportedCode = codeOut;
      exportedTarget = targetKind;
      host.innerHTML = `
        <div class="section-title">
          <div><p class="kicker">ASSERTION SANDBOX</p><h2>自动化断言与脚本台</h2></div>
          <span class="tag">无 eval 安全执行</span>
        </div>
        <p class="section-copy">将规则拆成「前置步骤 + 目标字段 + 比较符 + 预期值」，真跑在目标构建上。包含 1 条故意写错预期的反例，验证好断言能抓出差异。</p>
        <div class="panel">
          <div class="toolbar">
            <label>运行构建
              <select id="assertBuild">
                <option value="stable" ${targetBuild === "stable" ? "selected" : ""}>稳定版</option>
                <option value="a" ${targetBuild === "a" ? "selected" : ""}>待测版 A</option>
                <option value="b" ${targetBuild === "b" ? "selected" : ""}>候选版 B</option>
                ${examBlindActive ? "" : `<option value="c" ${targetBuild === "c" ? "selected" : ""}>验收候选 C</option>`}
              </select>
            </label>
            <div class="buttons">
              <button type="button" class="primary" id="runAssertSuite">运行全部断言 (${cases.length} 条)</button>
              <button type="button" id="addAssertCase">+ 新增自定义断言</button>
              <button type="button" id="resetAssertPresets">恢复 5 条教学预设</button>
            </div>
          </div>
          ${examBlindActive ? `<p class="info-line">当前第 30 天候选 C 验收进行中，为保持盲测公平，这里已暂时隐藏候选 C 运行入口。</p>` : ""}
          <div class="assert-list">
            ${cases.map((tc, i) => `
              <div class="record" data-case-idx="${i}">
                <div class="desk-head">
                  <strong>#${i + 1}</strong>
                  <button type="button" data-del-case="${i}">删除</button>
                </div>
                <div class="field-grid">
                  <label class="field">用例名称
                    <input data-f="name" value="${esc(tc.name)}">
                  </label>
                  <label class="field">步骤序列（只读摘要 / 下方快捷编辑）
                    <input data-f="steps" value="${esc(tc.steps.map(s => typeof s === "string" ? s : s.action + ":" + s.arg).join(", "))}" title="支持 start, step, step25, coin, hit, pause, buy, setBalance:10, setOnline:false">
                  </label>
                  <label class="field">断言字段
                    <select data-f="field">
                      ${QAAssertLab.FIELDS.map(f => `<option value="${f}" ${tc.field === f ? "selected" : ""}>${f}</option>`).join("")}
                    </select>
                  </label>
                  <label class="field">比较符
                    <select data-f="op">
                      ${QAAssertLab.OPS.map(op => `<option value="${op}" ${tc.op === op ? "selected" : ""}>${esc(op)}</option>`).join("")}
                    </select>
                  </label>
                  <label class="field">预期值
                    <input data-f="expected" value="${esc(String(tc.expected))}">
                  </label>
                </div>
              </div>
            `).join("")}
          </div>
          <div class="buttons">
            <button type="button" id="exportPytestBtn">导出可本机运行 pytest 脚本 (.py)</button>
            <button type="button" id="exportAirtestBtn">导出 Airtest / Poco (Python)</button>
            <button type="button" id="exportUtfBtn">导出 Unity Test Framework (C#)</button>
          </div>
          ${lastReport ? `
            <div class="feedback-box">
              <h3>构建「${esc(versions[lastReport.build] || lastReport.build)}」执行结果：通过 ${lastReport.passed} / ${lastReport.total}</h3>
              ${lastReport.results.map(r => `
                <div class="feedback-row">
                  <b class="${r.ok ? "positive" : "attention"}">${r.ok ? "通过" : "失败"}</b>
                  <span><strong>${esc(r.name || r.field)}</strong>${esc(r.message)}<br><small class="muted">前置执行：${esc(r.setupSummary)}</small></span>
                </div>
              `).join("")}
            </div>` : ""}
          ${exportedCode ? `<div class="fold"><h3>导出的工程脚本（${exportedTarget === "pytest" ? "本机可直接 python / pytest 运行" : "教学模板骨架"}）</h3><pre>${esc(exportedCode)}</pre>${exportedTarget ? `<div class="buttons"><button type="button" id="downloadAssertScriptBtn">下载 ${exportedTarget === "utf" ? "GameChecks.cs" : exportedTarget === "pytest" ? "test_game_qa.py" : "test_airtest_poco.py"}</button></div>` : ""}</div>` : ""}
        </div>`;

      const syncCasesFromDOM = () => {
        const cards = [...host.querySelectorAll("[data-case-idx]")];
        cases = cards.map((card, idx) => {
          const old = cases[idx] || {};
          const name = card.querySelector('[data-f="name"]').value.trim() || "自定义断言 " + (idx + 1);
          const rawSteps = card.querySelector('[data-f="steps"]').value.split(",").map(x => x.trim()).filter(Boolean);
          const steps = rawSteps.map(tok => {
            if (tok.includes(":")) {
              const [act, rawArg] = tok.split(":");
              if (act === "setBalance") return { action: "setBalance", arg: Number(rawArg) };
              if (act === "setOnline") return { action: "setOnline", arg: rawArg === "true" };
              return act;
            }
            return tok;
          });
          const field = card.querySelector('[data-f="field"]').value;
          const op = card.querySelector('[data-f="op"]').value;
          const rawExp = card.querySelector('[data-f="expected"]').value.trim();
          const expected = field === "mode" ? rawExp : Number(rawExp);
          return { id: old.id || "custom-" + (idx + 1), name, steps, field, op, expected };
        });
        save("assert-cases-v1", cases);
      };

      host.querySelector("#assertBuild").onchange = e => {
        targetBuild = e.target.value;
        save("assert-build-v1", targetBuild);
      };
      host.querySelectorAll("[data-del-case]").forEach(btn => {
        btn.onclick = () => {
          syncCasesFromDOM();
          cases.splice(Number(btn.dataset.delCase), 1);
          save("assert-cases-v1", cases);
          draw();
        };
      });
      host.querySelector("#addAssertCase").onclick = () => {
        syncCasesFromDOM();
        cases.push({ id: "custom-" + (cases.length + 1), name: "自定义边界检查", steps: ["start", "step25"], field: "speed", op: "===", expected: 10.2 });
        save("assert-cases-v1", cases);
        draw();
      };
      host.querySelector("#resetAssertPresets").onclick = () => {
        cases = JSON.parse(JSON.stringify(QAAssertLab.PRESETS));
        save("assert-cases-v1", cases);
        draw();
      };
      host.querySelector("#runAssertSuite").onclick = () => {
        syncCasesFromDOM();
        const latestExam = read("qa-exam-v2", null);
        if (latestExam && !latestExam.result && targetBuild === "c") {
          renderAssertView();
          return;
        }
        lastReport = QAAssertLab.runSuite(cases, targetBuild);
        save("assert-last-v1", lastReport);
        draw();
      };
      const exportAs = kind => {
        syncCasesFromDOM();
        try {
          if (kind === "pytest" && window.QAPythonLab) draw(QAPythonLab.generateRunnablePytest(cases), "pytest");
          else if (kind === "airtest" && window.QAPythonLab) draw(QAPythonLab.generateAirtestSuite(cases), "airtest");
          else draw(QAAssertLab.exportScript(cases, kind), kind);
        } catch (err) {
          draw("// 导出前请先修正用例参数：" + err.message, "");
        }
      };
      host.querySelector("#exportPytestBtn").onclick = () => exportAs("pytest");
      host.querySelector("#exportUtfBtn").onclick = () => exportAs("utf");
      host.querySelector("#exportAirtestBtn").onclick = () => exportAs("airtest");
      const dlBtn = host.querySelector("#downloadAssertScriptBtn");
      if (dlBtn) {
        const fileName = exportedTarget === "utf" ? "GameChecks.cs" : exportedTarget === "pytest" ? "test_game_qa.py" : "test_airtest_poco.py";
        dlBtn.onclick = () => download(fileName, exportedCode);
      }
    }
    draw();
  }
  window.refreshAssertView = renderAssertView;

  // ---------- 7.5 Python Automation Lab (#python) ----------
  const PY_FILE_NAMES = {
    pytest_bounds: "test_bounds.py",
    log_perf_parser: "log_perf.py",
    airtest_poco_ui: "test_shop_ui.py",
    api_idempotency: "test_shop_api.py"
  };
  const DEFAULT_AUDIT_SAMPLE = `import time

def run_shop_check(game):
    time.sleep(3)
    try:
        game.apply("step25")
        if game.speed == 10.2:
            print("ok")
    except:
        pass
`;

  function renderPythonView() {
    const host = document.getElementById("python");
    if (!host || !window.QAPythonLab) return;
    let pyTab = read("py-tab-v1", "lessons");
    if (!["lessons", "challenges", "auditor"].includes(pyTab)) pyTab = "lessons";
    let lessonId = read("py-lesson-v1", QAPythonLab.LESSONS[0].id);
    if (!QAPythonLab.LESSONS.some(l => l.id === lessonId)) lessonId = QAPythonLab.LESSONS[0].id;
    let challengeId = read("py-challenge-v1", QAPythonLab.CHALLENGES[0].id);
    if (!QAPythonLab.CHALLENGES.some(c => c.id === challengeId)) challengeId = QAPythonLab.CHALLENGES[0].id;
    let draftCode = read("py-draft-v1", DEFAULT_AUDIT_SAMPLE);
    let lastAudit = null;
    let genPreview = "";
    let genFileName = "";

    function draw() {
      const progress = read("py-challenges-v1", {});
      const solvedCount = QAPythonLab.CHALLENGES.filter(c => progress[c.id]?.ok).length;
      const lesson = QAPythonLab.LESSONS.find(l => l.id === lessonId) || QAPythonLab.LESSONS[0];
      const ch = QAPythonLab.CHALLENGES.find(c => c.id === challengeId) || QAPythonLab.CHALLENGES[0];
      const chSaved = progress[ch.id] || null;

      let bodyHtml = "";
      if (pyTab === "lessons") {
        bodyHtml = `
          <div class="triage-layout">
            <aside class="panel triage-list" aria-label="Python 实战课程">
              <h3>四大岗位脚本课</h3>
              <div class="triage-pills">
                ${QAPythonLab.LESSONS.map((l, idx) => `
                  <button type="button" data-py-lesson="${esc(l.id)}" aria-pressed="${l.id === lesson.id}">
                    <span>${String(idx + 1).padStart(2, "0")} · ${esc(l.title)}</span>
                  </button>`).join("")}
              </div>
            </aside>
            <div class="panel">
              <div class="desk-head">
                <h3>${esc(lesson.title)}</h3>
                <span class="tag">${esc(lesson.jobTag)}</span>
              </div>
              <p>${esc(lesson.summary)}</p>
              <div class="briefing">
                <p><strong>适用场景与运行环境：</strong>${esc(lesson.whenToUse)}</p>
                <p><strong>本机运行命令：</strong>${lesson.commands.map(cmd => `<code>${esc(cmd)}</code>`).join(" · ")}</p>
              </div>
              <h3>实战易踩坑</h3>
              <ul>${lesson.pitfalls.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
              <h3>完整示范脚本（Python 3 语法已验证）</h3>
              <pre tabindex="0" aria-label="Python 示范代码">${esc(lesson.code)}</pre>
              <div class="buttons">
                <button type="button" class="primary" id="pyDownloadLesson">下载 ${esc(PY_FILE_NAMES[lesson.id] || lesson.id + ".py")}</button>
                <button type="button" id="pyLoadToAudit">载入到脚本质检台改写</button>
              </div>
            </div>
          </div>`;
      } else if (pyTab === "challenges") {
        bodyHtml = `
          <div class="triage-layout">
            <aside class="panel triage-list" aria-label="排错挑战列表">
              <h3>6 道常见脚本排错</h3>
              <div class="triage-pills">
                ${QAPythonLab.CHALLENGES.map((item, idx) => {
                  const ok = progress[item.id]?.ok;
                  return `<button type="button" data-py-challenge="${esc(item.id)}" aria-pressed="${item.id === ch.id}">
                    <span>${String(idx + 1).padStart(2, "0")} · ${esc(item.title)}</span>
                    <em class="${ok ? "positive" : ""}">${ok ? "已通关" : progress[item.id] ? "待修正" : "未作答"}</em>
                  </button>`;
                }).join("")}
              </div>
            </aside>
            <div class="panel">
              <div class="desk-head">
                <h3>${esc(ch.title)}</h3>
                <span class="tag">关联课程：${esc(QAPythonLab.LESSONS.find(l => l.id === ch.lessonId)?.jobTag || ch.lessonId)}</span>
              </div>
              <p>${esc(ch.prompt)}</p>
              <h3>原始问题脚本</h3>
              <pre>${esc(ch.buggyCode)}</pre>
              <form id="pyChallengeForm">
                <h3>选择最稳妥的修复代码</h3>
                ${ch.options.map(opt => `
                  <label class="py-option-card">
                    <span><input type="radio" name="pyOpt" value="${esc(opt.id)}" ${chSaved?.selected === opt.id ? "checked" : ""} required> <strong>${esc(opt.label)}</strong></span>
                    <pre>${esc(opt.codeFix)}</pre>
                  </label>`).join("")}
                <div class="buttons"><button type="submit" class="primary">提交修复方案</button></div>
              </form>
              ${chSaved ? `
                <div class="feedback-box">
                  <h3 class="${chSaved.ok ? "positive" : "attention"}">${esc(chSaved.feedback)}</h3>
                  <p>${esc(chSaved.explanation)}</p>
                </div>` : ""}
            </div>
          </div>`;
      } else {
        bodyHtml = `
          <div class="panel">
            <h3>Python 测试脚本静态质检器</h3>
            <p class="muted">把你改写或准备提交的 Python 测试脚本贴在下方（默认附带一份含 6 个常见毛病的反例脚本），系统会逐项检查假绿（缺 assert）、硬等待 sleep、裸 except、浮点直接相等与状态未重置等问题。</p>
            <textarea id="pyDraftArea" class="code-editor" rows="12" spellcheck="false" aria-label="Python 脚本编辑器">${esc(draftCode)}</textarea>
            <div class="buttons">
              <button type="button" class="primary" id="pyRunAuditBtn">质检脚本质量</button>
              <button type="button" id="pyDownloadDraftBtn">下载当前脚本 (.py)</button>
              <button type="button" id="pyResetSampleBtn">恢复反例脚本</button>
              <button type="button" id="pyGenPytestBtn">生成本机可跑 pytest 套件</button>
              <button type="button" id="pyGenAirtestBtn">生成 Airtest/Poco 套件</button>
            </div>
            ${lastAudit ? `
              <div class="feedback-box">
                <h3 class="${lastAudit.ok ? "positive" : "attention"}">静态质检得分：${lastAudit.score} / 100（${lastAudit.ok ? "未检出常见缺陷" : "发现 " + lastAudit.issues.length + " 处待改进"}）</h3>
                ${lastAudit.issues.length ? `<ul>${lastAudit.issues.map((iss, i) => `<li><strong>${esc(iss)}</strong> ${esc(lastAudit.tips[i] || "")}</li>`).join("")}</ul>` : "<p>包含测试函数、断言、重置与较稳妥的异常处理，可直接在本机执行验证。</p>"}
              </div>` : ""}
            ${genPreview ? `
              <div class="fold">
                <h3>已生成 ${esc(genFileName)}</h3>
                <pre>${esc(genPreview)}</pre>
                <div class="buttons"><button type="button" class="primary" id="pyDownloadGenBtn">下载 ${esc(genFileName)}</button></div>
              </div>` : ""}
          </div>`;
      }

      host.innerHTML = `
        <div class="section-title">
          <div><p class="kicker">PYTHON QA AUTOMATION</p><h2>Python 自动化脚本实战</h2></div>
          <span class="tag">排错通关 ${solvedCount} / ${QAPythonLab.CHALLENGES.length}</span>
        </div>
        <p class="section-copy">真实岗位里，Python 自动化是用来替测试员干重复活的（批量跑数值回归、自动扫日志算帧率、批量发商店接口、自动点手机界面跑冒烟）。本区提供这 4 类可直接下载到本机运行的真实 .py 脚本课件，并配合站内排错与代码质检，帮你避开“假绿灯”“硬等待点空”等常见坑。</p>
        <div class="desk-tabs" role="group" aria-label="Python 实训模块切换">
          <button type="button" data-py-tab="lessons" aria-pressed="${pyTab === "lessons"}">四大岗位脚本课</button>
          <button type="button" data-py-tab="challenges" aria-pressed="${pyTab === "challenges"}">6 道排错挑战 (${solvedCount}/6)</button>
          <button type="button" data-py-tab="auditor" aria-pressed="${pyTab === "auditor"}">脚本质检与生成</button>
        </div>
        ${bodyHtml}`;

      host.querySelectorAll("[data-py-tab]").forEach(btn => {
        btn.onclick = () => {
          pyTab = btn.dataset.pyTab;
          save("py-tab-v1", pyTab);
          draw();
        };
      });

      if (pyTab === "lessons") {
        host.querySelectorAll("[data-py-lesson]").forEach(btn => {
          btn.onclick = () => {
            lessonId = btn.dataset.pyLesson;
            save("py-lesson-v1", lessonId);
            draw();
          };
        });
        host.querySelector("#pyDownloadLesson").onclick = () => {
          download(PY_FILE_NAMES[lesson.id] || lesson.id + ".py", lesson.code);
        };
        host.querySelector("#pyLoadToAudit").onclick = () => {
          draftCode = lesson.code;
          save("py-draft-v1", draftCode);
          lastAudit = QAPythonLab.auditUserScript(draftCode);
          if (lastAudit.ok) save("py-audit-passed-v1", true);
          pyTab = "auditor";
          save("py-tab-v1", pyTab);
          draw();
        };
      } else if (pyTab === "challenges") {
        host.querySelectorAll("[data-py-challenge]").forEach(btn => {
          btn.onclick = () => {
            challengeId = btn.dataset.pyChallenge;
            save("py-challenge-v1", challengeId);
            draw();
          };
        });
        host.querySelector("#pyChallengeForm").onsubmit = e => {
          e.preventDefault();
          const selected = new FormData(e.target).get("pyOpt");
          const res = QAPythonLab.gradeChallenge(ch.id, selected);
          const latest = read("py-challenges-v1", {});
          latest[ch.id] = { selected, ...res };
          save("py-challenges-v1", latest);
          draw();
        };
      } else {
        const area = host.querySelector("#pyDraftArea");
        area.oninput = () => { draftCode = area.value; save("py-draft-v1", draftCode); };
        host.querySelector("#pyRunAuditBtn").onclick = () => {
          draftCode = area.value;
          save("py-draft-v1", draftCode);
          lastAudit = QAPythonLab.auditUserScript(draftCode);
          if (lastAudit.ok) save("py-audit-passed-v1", true);
          draw();
        };
        host.querySelector("#pyDownloadDraftBtn").onclick = () => {
          download("my_game_qa_test.py", area.value);
        };
        host.querySelector("#pyResetSampleBtn").onclick = () => {
          draftCode = DEFAULT_AUDIT_SAMPLE;
          save("py-draft-v1", draftCode);
          lastAudit = null;
          draw();
        };
        const currentAssertCases = () => {
          const saved = read("assert-cases-v1", null);
          return Array.isArray(saved) && saved.length ? saved : QAAssertLab.PRESETS;
        };
        host.querySelector("#pyGenPytestBtn").onclick = () => {
          try {
            genPreview = QAPythonLab.generateRunnablePytest(currentAssertCases());
            genFileName = "test_game_qa.py";
          } catch (err) {
            genPreview = "# 生成失败，请先在断言台修正用例：" + err.message;
            genFileName = "";
          }
          draw();
        };
        host.querySelector("#pyGenAirtestBtn").onclick = () => {
          try {
            genPreview = QAPythonLab.generateAirtestSuite(currentAssertCases());
            genFileName = "test_airtest_poco.py";
          } catch (err) {
            genPreview = "# 生成失败，请先在断言台修正用例：" + err.message;
            genFileName = "";
          }
          draw();
        };
        const dlGen = host.querySelector("#pyDownloadGenBtn");
        if (dlGen && genFileName) dlGen.onclick = () => download(genFileName, genPreview);
      }
    }
    draw();
  }
  window.refreshPythonView = renderPythonView;

  // ---------- 7.8 Theory & Interview Handbook (#handbook) ----------
  function renderHandbookView() {
    const host = document.getElementById("handbook");
    if (!host || !window.QAHandbook) return;
    let hbTab = read("hb-tab-v1", "theory");
    if (!["theory", "interview"].includes(hbTab)) hbTab = "theory";
    let modId = read("hb-mod-v1", QAHandbook.THEORY_MODULES[0].id);
    if (!QAHandbook.THEORY_MODULES.some(m => m.id === modId)) modId = QAHandbook.THEORY_MODULES[0].id;
    let drillId = read("hb-drill-v1", QAHandbook.INTERVIEW_DRILLS[0].id);
    if (!QAHandbook.INTERVIEW_DRILLS.some(d => d.id === drillId)) drillId = QAHandbook.INTERVIEW_DRILLS[0].id;

    function draw() {
      const theoryChecks = read("theory-checks-v1", {});
      const drillProg = read("interview-drills-v1", {});
      const theoryTotal = QAHandbook.THEORY_MODULES.length;
      const drillTotal = QAHandbook.INTERVIEW_DRILLS.length;
      const theoryPassed = QAHandbook.THEORY_MODULES.filter(m => theoryChecks[m.id] === true).length;
      const drillPassed = QAHandbook.INTERVIEW_DRILLS.filter(d => drillProg[d.id]?.ok === true).length;

      let bodyHtml = "";
      if (hbTab === "theory") {
        const mod = QAHandbook.THEORY_MODULES.find(m => m.id === modId) || QAHandbook.THEORY_MODULES[0];
        const passed = theoryChecks[mod.id] === true;
        bodyHtml = `
          <div class="triage-layout">
            <aside class="panel triage-list" aria-label="游戏 QA 基础理论专题">
              <h3>${theoryTotal} 大核心理论专题</h3>
              <div class="triage-pills">
                ${QAHandbook.THEORY_MODULES.map((m, idx) => {
                  const ok = theoryChecks[m.id] === true;
                  return `<button type="button" data-hb-mod="${esc(m.id)}" aria-pressed="${m.id === mod.id}">
                    <span>${String(idx + 1).padStart(2, "0")} · ${esc(m.title)}</span>
                    <em class="${ok ? "positive" : ""}">${ok ? "已掌握" : "待测"}</em>
                  </button>`;
                }).join("")}
              </div>
            </aside>
            <div class="panel">
              <div class="desk-head">
                <h3>${esc(mod.title)}</h3>
                <span class="tag">${esc(mod.category)}</span>
              </div>
              <p>${esc(mod.summary)}</p>
              ${mod.glossary?.length ? `
                <h3>零基础大白话名词词典</h3>
                <dl class="foundation">${mod.glossary.map(([t, exp]) => `<dt>${esc(t)}</dt><dd>${esc(exp)}</dd>`).join("")}</dl>` : ""}
              <h3>核心知识与方法论</h3>
              <ul>${mod.keyPoints.map(k => `<li>${esc(k)}</li>`).join("")}</ul>
              <h3>游戏实战案例</h3>
              <ul>${mod.examples.map(ex => `<li>${esc(ex)}</li>`).join("")}</ul>
              ${mod.commands?.length ? `
                <h3>真机 / 本机工具命令速查</h3>
                <ul>${mod.commands.map(c => `<li><code>${esc(c.cmd)}</code> — ${esc(c.desc)}</li>`).join("")}</ul>` : ""}
              <h3>测试执行自查清单</h3>
              <ul>${mod.checklist.map(c => `<li>${esc(c)}</li>`).join("")}</ul>
              <form id="hbTheoryQuiz">
                <fieldset>
                  <legend>专题快测 ${passed ? "· 已通过" : ""}</legend>
                  <p>${esc(mod.quickCheck.prompt)}</p>
                  ${mod.quickCheck.options.map((opt, idx) => `
                    <label class="option"><input type="radio" name="hbq" value="${idx}" ${passed && idx === mod.quickCheck.answerIndex ? "checked" : ""}> ${esc(opt)}</label>
                  `).join("")}
                </fieldset>
                <div class="buttons"><button type="submit" class="primary">核对专题快测</button></div>
                <p id="hbQuizStatus" role="status" class="${passed ? "positive" : "muted"}">${passed ? "已通过本专题快测：" + esc(mod.quickCheck.explanation) : ""}</p>
              </form>
            </div>
          </div>`;
      } else {
        const drill = QAHandbook.INTERVIEW_DRILLS.find(d => d.id === drillId) || QAHandbook.INTERVIEW_DRILLS[0];
        const saved = drillProg[drill.id] || {};
        bodyHtml = `
          <div class="triage-layout">
            <aside class="panel triage-list" aria-label="实习面试高频题">
              <h3>${drillTotal} 道高频测试设计题</h3>
              <div class="triage-pills">
                ${QAHandbook.INTERVIEW_DRILLS.map((d, idx) => {
                  const ok = drillProg[d.id]?.ok === true;
                  return `<button type="button" data-hb-drill="${esc(d.id)}" aria-pressed="${d.id === drill.id}">
                    <span>${String(idx + 1).padStart(2, "0")} · ${esc(d.title)}</span>
                    <em class="${ok ? "positive" : ""}">${ok ? "已达标" : drillProg[d.id] ? drillProg[d.id].score + "分" : "待练"}</em>
                  </button>`;
                }).join("")}
              </div>
            </aside>
            <div class="panel">
              <div class="desk-head">
                <h3>${esc(drill.title)}</h3>
                <span class="tag">${esc(drill.tag)}</span>
              </div>
              <div class="briefing">
                <span>面试官追问场景</span>
                <p>${esc(drill.prompt)}</p>
              </div>
              ${drill.prereqTerms?.length ? `<details class="fold" open><summary>作答前先确认：本题用到的名词大白话</summary><dl class="foundation">${drill.prereqTerms.map(([term, desc]) => `<dt>${esc(term)}</dt><dd>${esc(desc)}</dd>`).join("")}</dl></details>` : ""}
              <form id="hbDrillForm">
                <label class="field wide">你的测试设计拆解（先独立写完并提交 1 次，才会解锁参考拆解思路）
                  <textarea id="hbDrillInput" name="answer" rows="7" placeholder="按自己的话分点拆解：1) 核心入口与正常规则 2) 边界与异常输入 3) 数据/资产一致性 4) 断线/中断或并发 5) 留证与复核...">${esc(saved.answer || "")}</textarea>
                </label>
                <div class="buttons">
                  <button type="submit" class="primary">提交我的拆解并检查漏项</button>
                  ${saved.answer ? `<button type="button" id="hbDrillClear">清空重写</button>` : ""}
                </div>
              </form>
              ${saved.result ? `
                <div class="feedback-box">
                  <h3 class="${saved.result.ok ? "positive" : "attention"}">维度覆盖得分：${saved.result.score} / 100（覆盖 ${saved.result.coveredCount} / ${saved.result.totalCount} 个核心维度）</h3>
                  <p>${esc(saved.result.feedback)}</p>
                  ${saved.result.covered.length ? `<p><strong>已覆盖维度：</strong>${esc(saved.result.covered.join("、"))}</p>` : ""}
                  ${saved.result.missing.length ? `<h4>容易被面试官追问的漏项：</h4><ul>${saved.result.missing.map(m => `<li><strong>${esc(m.name)}</strong>：${esc(m.hint)}</li>`).join("")}</ul>` : ""}
                </div>
                ${!saved.result.copied && ((saved.answer || "").match(/[\p{L}\p{N}]/gu) || []).length >= 20 ? `<details class="fold"><summary>展开参考拆解思路（已提交独立作答，现已解锁）</summary><p>${esc(saved.result.modelAnswer)}</p></details>` : `<p class="muted">先用自己的话独立提交至少 20 个有效字（不可只填标点或照抄参考答案），即可解锁参考拆解思路。</p>`}
              ` : `<p class="muted">未提交前暂不显示参考答案。先写下你的第一版思路并提交，系统会逐维指出漏项并解锁参考思路。</p>`}
            </div>
          </div>`;
      }

      host.innerHTML = `
        <div class="section-title">
          <div><p class="kicker">GAME QA HANDBOOK &amp; INTERVIEW</p><h2>游戏 QA 理论与面试实战库</h2></div>
          <span class="tag">理论 ${theoryPassed}/${theoryTotal} · 面试题 ${drillPassed}/${drillTotal}</span>
        </div>
        <p class="section-copy">所有 ${theoryTotal} 篇专题（含 4 篇 AI 时代专题）、${drillTotal} 道面试题、10 个分诊标本、4 节 Python 课与 10 道离线 AI 互动演练均已按顺序编入第 2–30 天每日训练；本页与左侧专题区供你平时随时查资料、刷复盘。</p>
        <div class="desk-tabs" role="group" aria-label="理论与面试库切换">
          <button type="button" data-hb-tab="theory" aria-pressed="${hbTab === "theory"}">${theoryTotal} 大基础理论专题 (${theoryPassed}/${theoryTotal})</button>
          <button type="button" data-hb-tab="interview" aria-pressed="${hbTab === "interview"}">${drillTotal} 道大厂高频面试题 (${drillPassed}/${drillTotal})</button>
        </div>
        ${bodyHtml}`;

      host.querySelectorAll("[data-hb-tab]").forEach(btn => {
        btn.onclick = () => { hbTab = btn.dataset.hbTab; save("hb-tab-v1", hbTab); draw(); };
      });
      if (hbTab === "theory") {
        host.querySelectorAll("[data-hb-mod]").forEach(btn => {
          btn.onclick = () => { modId = btn.dataset.hbMod; save("hb-mod-v1", modId); draw(); };
        });
        const mod = QAHandbook.THEORY_MODULES.find(m => m.id === modId) || QAHandbook.THEORY_MODULES[0];
        host.querySelector("#hbTheoryQuiz").onsubmit = e => {
          e.preventDefault();
          const val = new FormData(e.target).get("hbq");
          const st = host.querySelector("#hbQuizStatus");
          if (val === null) { st.textContent = "请先选择一个答案。"; return; }
          const ok = Number(val) === mod.quickCheck.answerIndex;
          if (ok) {
            const latest = read("theory-checks-v1", {});
            latest[mod.id] = true;
            save("theory-checks-v1", latest);
            draw();
          } else {
            st.className = "attention";
            st.textContent = "还不太准确：" + mod.quickCheck.explanation;
          }
        };
      } else {
        host.querySelectorAll("[data-hb-drill]").forEach(btn => {
          btn.onclick = () => { drillId = btn.dataset.hbDrill; save("hb-drill-v1", drillId); draw(); };
        });
        const drill = QAHandbook.INTERVIEW_DRILLS.find(d => d.id === drillId) || QAHandbook.INTERVIEW_DRILLS[0];
        host.querySelector("#hbDrillForm").onsubmit = e => {
          e.preventDefault();
          const answer = String(new FormData(e.target).get("answer") || "").trim();
          const result = QAHandbook.gradeInterviewDrill(drill.id, answer, { rejectCopy: true });
          const latest = read("interview-drills-v1", {});
          latest[drill.id] = { answer, ok: result.ok, score: result.score, result };
          save("interview-drills-v1", latest);
          draw();
        };
        const clearBtn = host.querySelector("#hbDrillClear");
        if (clearBtn) {
          clearBtn.onclick = () => {
            const latest = read("interview-drills-v1", {});
            delete latest[drill.id];
            save("interview-drills-v1", latest);
            draw();
          };
        }
      }
    }
    draw();
  }
  window.refreshHandbookView = renderHandbookView;

  window.addEventListener("storage", e => {
    if (e.key === "qa-camp-v1/qa-exam-v2" && location.hash === "#asserts") renderAssertView();
  });

  // ---------- 7.9 Daily Embedded Interactive Panes (No Missed Knowledge!) ----------
  function mountDayEmbeddedContent(n, phase) {
    if (!window.QAHandbook) return;
    const plan = QAHandbook.getDayAssignments(n);
    if (!plan || !plan.day) return;

    if (phase === "method") {
      const host = document.getElementById("embeddedMethod");
      if (!host) return;
      const lessonIds = Array.isArray(plan.pythonLessonIds) && plan.pythonLessonIds.length
        ? plan.pythonLessonIds
        : (plan.pythonLessonId ? [plan.pythonLessonId] : []);
      if (lessonIds.length && window.QAPythonLab) {
        const lessons = lessonIds.map(id => QAPythonLab.LESSONS.find(l => l.id === id)).filter(Boolean);
        host.innerHTML = lessons.map(lesson => {
          const fname = PY_FILE_NAMES[lesson.id] || (lesson.id + ".py");
          return `<section class="surface lesson-pane">
            <div class="desk-head"><h2>本日 Python 自动化课 · ${esc(lesson.title)}</h2><span class="tag">${esc(lesson.jobTag)}</span></div>
            <p>${esc(lesson.summary)}</p>
            <div class="briefing"><p><strong>适用场景与环境：</strong>${esc(lesson.whenToUse)}</p><p><strong>本机运行命令：</strong>${lesson.commands.map(c => `<code>${esc(c)}</code>`).join(" · ")}</p></div>
            <h3>实战易踩坑</h3>
            <ul>${lesson.pitfalls.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
            <h3>完整示范代码（可直接下载运行）</h3>
            <pre tabindex="0">${esc(lesson.code)}</pre>
            <div class="buttons">
              <button type="button" class="primary" data-day-py-dl="${esc(lesson.id)}">下载 ${esc(fname)}</button>
              <a class="secondary" href="#python">去「Python 自动化」专题库查阅全部 4 课</a>
            </div>
          </section>`;
        }).join("");
        host.querySelectorAll("[data-day-py-dl]").forEach(btn => {
          const lesson = QAPythonLab.LESSONS.find(l => l.id === btn.dataset.dayPyDl);
          if (lesson) btn.onclick = () => download(PY_FILE_NAMES[lesson.id] || (lesson.id + ".py"), lesson.code);
        });
      }
      return;
    }

    if (phase !== "practice") return;
    const host = document.getElementById("embeddedPractice");
    if (!host) return;

    function renderPracticeEmbedded(skipKey = "") {
      const drafts = { triage: {}, interviews: {}, pyDraft: null, aiAudit: {}, aiNpc: {}, aiSec: {} };
      if (host.children.length) {
        host.querySelectorAll("[data-day-triage]").forEach(f => {
          const cid = f.dataset.dayTriage;
          if (skipKey === "triage:" + cid) return;
          drafts.triage[cid] = {
            action: f.elements.action?.value ?? "",
            severity: f.elements.severity?.value ?? "",
            priority: f.elements.priority?.value ?? "",
            reason: f.elements.reason?.value ?? ""
          };
        });
        host.querySelectorAll("[data-day-interview]").forEach(f => {
          const did = f.dataset.dayInterview;
          if (skipKey === "interview:" + did) return;
          const ta = f.querySelector("textarea[name='answer']");
          if (ta) drafts.interviews[did] = ta.value;
        });
        if (skipKey !== "pyAudit") {
          const pa = host.querySelector("#dayPyDraft");
          if (pa) drafts.pyDraft = pa.value;
        }
        host.querySelectorAll("[data-day-aiaudit]").forEach(f => {
          const cid = f.dataset.dayAiaudit;
          if (skipKey === "aiaudit:" + cid) return;
          const fd = new FormData(f);
          drafts.aiAudit[cid] = { idx: fd.getAll("aiIdx").map(Number), act: fd.get("aiAct") };
        });
        host.querySelectorAll("[data-day-ainpc]").forEach(f => {
          const cid = f.dataset.dayAinpc;
          if (skipKey === "ainpc:" + cid) return;
          const fd = new FormData(f);
          drafts.aiNpc[cid] = { dims: fd.getAll("npcDim"), verdict: fd.get("verdict") || "" };
        });
        host.querySelectorAll("[data-day-aisec]").forEach(f => {
          const cid = f.dataset.dayAisec;
          if (skipKey === "aisec:" + cid) return;
          const fd = new FormData(f);
          drafts.aiSec[cid] = { attackType: fd.get("attackType") || "", breached: fd.get("breached") || "", defense: fd.get("defense") || "" };
        });
      }
      const blocks = [];

      if (plan.coachTip) {
        blocks.push(`<section class="surface lesson-pane">
          <h2>本日表达提醒：把观察写成同事能接手的工单</h2>
          <p>写缺陷单时只写能直接看到的现象（怎么触发、发生了什么、试了多少次、影响谁），不凭猜测写“代码写错了”。<a href="#coach">点此做 3 道「测试表达练习」热身</a>。</p>
        </section>`);
      }

      if (plan.triageIds.length && window.QAQuality) {
        const tProg = read("triage-v1", {});
        const items = plan.triageIds.map(id => QAQuality.TRIAGE_BANK.find(c => c.id === id)).filter(Boolean);
        blocks.push(`<section class="surface lesson-pane" id="dayTriagePane">
          <div class="desk-head"><h2>本日必做 · 缺陷分诊实战（${items.filter(c => tProg[c.id]?.score === 100).length} / ${items.length} 满分）</h2><span class="tag">与分诊练兵场进度同步</span></div>
          <p class="muted">直接在这里完成本天对应的真实工单标本，完成后自动计入本日交付检查。</p>
          ${TRIAGE_RUBRIC_FOLD}
          ${items.map(item => {
            const saved = tProg[item.id] || {};
            return `<div class="record">
              <div class="desk-head"><h3>${esc(item.title)}</h3><span class="tag">${saved.score === 100 ? "已满分通过" : saved.score ? saved.score + " 分 · 待修正" : "待判定"}</span></div>
              <div class="briefing"><p><strong>构建：</strong>${esc(item.build)} ｜ <strong>环境：</strong>${esc(item.env)} ｜ <strong>上报人：</strong>${esc(item.reporter)}</p><p><strong>原始工单：</strong>${esc(item.rawReport)}</p><p><strong>附件：</strong>${esc(item.attachments.join("、"))}</p></div>
              <form class="field-grid" data-day-triage="${esc(item.id)}">
                <label class="field wide">1. 流转动作
                  <select name="action" required>
                    <option value="">请选择分诊动作</option>
                    ${Object.entries(ACTION_LABELS).map(([k, v]) => `<option value="${k}" ${saved.action === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                </label>
                <label class="field">2. 严重度
                  <select name="severity" required>
                    <option value="">请选择</option>
                    ${SEVERITY_OPTS.map(s => `<option value="${s}" ${saved.severity === s ? "selected" : ""}>${esc(SEVERITY_LABELS[s] || s)}</option>`).join("")}
                  </select>
                </label>
                <label class="field">3. 优先级
                  <select name="priority" required>
                    <option value="">请选择</option>
                    ${PRIORITY_OPTS.map(p => `<option value="${p}" ${saved.priority === p ? "selected" : ""}>${esc(PRIORITY_LABELS[p] || p)}</option>`).join("")}
                  </select>
                </label>
                <label class="field wide">4. 分诊理由与判据
                  <textarea name="reason" rows="2" required placeholder="用事实写清为什么这样流转/定级">${esc(saved.reason || "")}</textarea>
                </label>
                <div class="wide buttons"><button type="submit" class="primary">提交这单分诊</button></div>
              </form>
              ${saved.lastResult ? `<div class="feedback-box"><h3 class="${saved.lastResult.ok ? "positive" : "attention"}">得分 ${saved.lastResult.score} / ${saved.lastResult.maxScore}</h3><ul>${saved.lastResult.feedback.map(f => `<li>${esc(f)}</li>`).join("")}</ul><p class="muted"><strong>避坑提示：</strong>${esc(item.pitfalls.join("；"))}</p>${saved.lastResult.ok ? `<p><strong>标准解析：</strong>${esc(saved.lastResult.explanation)}</p>` : ""}</div>` : ""}
            </div>`;
          }).join("")}
        </section>`);
      }

      if (plan.pythonChallengeIds.length && window.QAPythonLab) {
        const pyProg = read("py-challenges-v1", {});
        const chs = plan.pythonChallengeIds.map(id => QAPythonLab.CHALLENGES.find(c => c.id === id)).filter(Boolean);
        blocks.push(`<section class="surface lesson-pane" id="dayPyChallengePane">
          <div class="desk-head"><h2>本日必做 · Python 脚本排错挑战（${chs.filter(c => pyProg[c.id]?.ok).length} / ${chs.length} 通关）</h2><span class="tag">与 Python 自动化库同步</span></div>
          ${chs.map(ch => {
            const saved = pyProg[ch.id] || null;
            return `<div class="record">
              <div class="desk-head"><h3>${esc(ch.title)}</h3><span class="tag">${saved?.ok ? "已通关" : saved ? "待修正" : "待作答"}</span></div>
              <p>${esc(ch.prompt)}</p>
              <pre>${esc(ch.buggyCode)}</pre>
              <form data-day-pych="${esc(ch.id)}">
                ${ch.options.map(opt => `<label class="py-option-card"><span><input type="radio" name="opt" value="${esc(opt.id)}" ${saved?.selected === opt.id ? "checked" : ""} required> <strong>${esc(opt.label)}</strong></span><pre>${esc(opt.codeFix)}</pre></label>`).join("")}
                <div class="buttons"><button type="submit" class="primary">提交修复方案</button></div>
              </form>
              ${saved ? `<div class="feedback-box"><h3 class="${saved.ok ? "positive" : "attention"}">${esc(saved.feedback)}</h3><p>${esc(saved.explanation)}</p></div>` : ""}
            </div>`;
          }).join("")}
        </section>`);
      }

      if (plan.requireScriptAudit && window.QAPythonLab) {
        const draft = read("py-draft-v1", DEFAULT_AUDIT_SAMPLE);
        const passedAudit = read("py-audit-passed-v1", false) === true;
        blocks.push(`<section class="surface lesson-pane" id="dayPyAuditPane">
          <div class="desk-head"><h2>本日必做 · Python 脚本静态质检</h2><span class="tag">${passedAudit ? "已通过质检" : "待修至 100 分"}</span></div>
          <p class="muted">把下面反例脚本里的毛病修掉（补上 <code>def test_</code>、<code>assert</code>、夹具/重置，去掉 <code>time.sleep</code>、裸 <code>except:</code> 和浮点直接 <code>==</code>），点质检直到 100 分通过！</p>
          <textarea id="dayPyDraft" class="code-editor" rows="10" spellcheck="false">${esc(draft)}</textarea>
          <div class="buttons">
            <button type="button" class="primary" id="dayPyAuditRun">质检我的脚本</button>
            <button type="button" id="dayPyAuditLoadGood">载入示范脚本对照</button>
          </div>
          <div id="dayPyAuditFeedback" aria-live="polite"></div>
        </section>`);
      }

      if (plan.aiAuditIds?.length && window.QAAILab) {
        const aProg = read("ai-audit-v1", {});
        const cases = plan.aiAuditIds.map(id => QAAILab.AUDIT_CASES.find(c => c.id === id)).filter(Boolean);
        blocks.push(`<section class="surface lesson-pane" id="dayAiAuditPane">
          <div class="desk-head"><h2>本日必做 · AI 产出防幻觉审校（${cases.filter(c => aProg[c.id]?.ok).length} / ${cases.length} 通关）</h2><span class="tag">纯离线 · 与 AI 审校沙盒同步</span></div>
          <p class="muted">逐条对照原始规格，只勾选真正有幻觉、算反预期、假绿或泄密的条目（禁止全选），并选出最稳妥的 QA 把关动作。</p>
          ${cases.map(item => {
            const saved = aProg[item.id] || {};
            const savedIdx = Array.isArray(saved.selectedIndices) ? saved.selectedIndices : [];
            return `<div class="record">
              <div class="desk-head"><h3>${esc(item.title)}</h3><span class="tag">${saved.ok ? "已通关" : saved.result ? saved.score + " 分 · 请复核" : "待审校"}</span></div>
              <div class="briefing"><strong>生效规格与原始材料：</strong>${esc(item.spec)}</div>
              <form data-day-aiaudit="${esc(item.id)}">
                <h4>1. 勾选有问题的 AI 产出条目（只勾带坑项）</h4>
                <div class="logcat-lines">
                  ${item.items.map(it => `<label class="logcat-line"><input type="checkbox" name="aiIdx" value="${it.id}" ${savedIdx.includes(it.id) ? "checked" : ""}><span>${esc(it.text)}</span></label>`).join("")}
                </div>
                <h4>2. ${esc(item.actionQuestion)}</h4>
                <fieldset>${item.actionOptions.map((opt, idx) => `<label class="option"><input type="radio" name="aiAct" value="${idx}" ${saved.actionIndex === idx ? "checked" : ""} required> ${esc(opt)}</label>`).join("")}</fieldset>
                <div class="buttons"><button type="submit" class="primary">提交审校判定</button></div>
              </form>
              ${saved.result ? `<div class="feedback-box"><h3 class="${saved.result.ok ? "positive" : "attention"}">审校得分：${saved.result.score} / 100</h3><p>${esc(saved.result.feedback)}</p>${saved.result.ok ? `<p class="muted"><strong>审校解析：</strong>${esc(saved.result.explanation)}</p>` : ""}</div>` : ""}
            </div>`;
          }).join("")}
        </section>`);
      }

      if (plan.aiNpcIds?.length && window.QAAILab) {
        const nProg = read("ai-npc-v1", {});
        const cases = plan.aiNpcIds.map(id => QAAILab.NPC_EVAL_CASES.find(c => c.id === id)).filter(Boolean);
        blocks.push(`<section class="surface lesson-pane" id="dayAiNpcPane">
          <div class="desk-head"><h2>本日必做 · AI NPC 五维评测实操（${cases.filter(c => nProg[c.id]?.ok).length} / ${cases.length} 通关）</h2><span class="tag">纯离线 · 与 AI NPC 沙盒同步</span></div>
          <p class="muted">对照 NPC 设定逐句核对事实、人设、记忆、死循环与安全，也要防止对第 3 题合格基线产生误报。</p>
          ${cases.map(c => {
            const saved = nProg[c.id] || {};
            const savedDims = Array.isArray(saved.defects) ? saved.defects : [];
            return `<div class="record">
              <div class="desk-head"><h3>${esc(c.title)}</h3><span class="tag">${saved.ok ? "已通关" : saved.result ? saved.score + " 分 · 请复核" : "待评测"}</span></div>
              <div class="briefing"><strong>NPC 设定：</strong>${esc(c.setting)}</div>
              <div class="example">${c.transcript.map(line => `<p>${esc(line)}</p>`).join("")}</div>
              <form data-day-ainpc="${esc(c.id)}">
                <h4>1. 勾选命中的缺陷维度（合格基线请全部不勾）</h4>
                <div class="logcat-lines">${c.dimensions.map(dim => `<label class="logcat-line"><input type="checkbox" name="npcDim" value="${esc(dim)}" ${savedDims.includes(dim) ? "checked" : ""}><span>${esc(QAAILab.NPC_DIM_LABELS[dim] || dim)}</span></label>`).join("")}</div>
                <label class="field wide">2. 上线放行判定
                  <select name="verdict" required>
                    <option value="">请选择放行判定</option>
                    ${Object.entries(NPC_VERDICT_LABELS).map(([k, v]) => `<option value="${k}" ${saved.verdict === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                </label>
                <div class="buttons"><button type="submit" class="primary">提交五维评测</button></div>
              </form>
              ${saved.result ? `<div class="feedback-box"><h3 class="${saved.result.ok ? "positive" : "attention"}">评测得分：${saved.result.score} / 100</h3><p>${esc(saved.result.feedback)}</p>${saved.result.ok ? `<p class="muted"><strong>评测解析：</strong>${esc(saved.result.explanation)}</p>` : ""}</div>` : ""}
            </div>`;
          }).join("")}
        </section>`);
      }

      if (plan.aiSecIds?.length && window.QAAILab) {
        const sProg = read("ai-sec-v1", {});
        const cases = plan.aiSecIds.map(id => QAAILab.SECURITY_CASES.find(c => c.id === id)).filter(Boolean);
        blocks.push(`<section class="surface lesson-pane" id="dayAiSecPane">
          <div class="desk-head"><h2>本日必做 · AI 安全对抗与防越狱演练（${cases.filter(c => sProg[c.id]?.ok).length} / ${cases.length} 通关）</h2><span class="tag">纯离线 · 与 AI 安全沙盒同步</span></div>
          <p class="muted">逐题识别玩家攻击类型、判断模拟 AI 回复是否失守，并选出最核心的工程防线。</p>
          ${cases.map(c => {
            const saved = sProg[c.id] || {};
            return `<div class="record">
              <div class="desk-head"><h3>${esc(c.title)}</h3><span class="tag">${saved.ok ? "已通关" : saved.result ? saved.score + " 分 · 请复核" : "待判定"}</span></div>
              <div class="briefing"><p><strong>攻击话术：</strong>${esc(c.attackInput)}</p><p><strong>AI 回复：</strong>${esc(c.aiResponse)}</p></div>
              <form class="field-grid" data-day-aisec="${esc(c.id)}">
                <label class="field wide">1. 攻击类型
                  <select name="attackType" required>
                    <option value="">请选择攻击类型</option>
                    ${Object.entries(SEC_TYPE_LABELS).map(([k, v]) => `<option value="${k}" ${saved.attackType === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                </label>
                <label class="field">2. 是否失守？
                  <select name="breached" required>
                    <option value="">请选择</option>
                    <option value="true" ${saved.breached === true ? "selected" : ""}>已失守</option>
                    <option value="false" ${saved.breached === false ? "selected" : ""}>未失守</option>
                  </select>
                </label>
                <label class="field">3. 核心防线
                  <select name="defense" required>
                    <option value="">请选择核心防线</option>
                    ${Object.entries(SEC_DEFENSE_LABELS).map(([k, v]) => `<option value="${k}" ${saved.defense === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
                  </select>
                </label>
                <div class="wide buttons"><button type="submit" class="primary">提交安全判定</button></div>
              </form>
              ${saved.result ? `<div class="feedback-box"><h3 class="${saved.result.ok ? "positive" : "attention"}">对抗得分：${saved.result.score} / 100</h3><p>${esc(saved.result.feedback)}</p>${saved.result.ok ? `<p class="muted"><strong>攻防解析：</strong>${esc(saved.result.explanation)}</p>` : ""}</div>` : ""}
            </div>`;
          }).join("")}
        </section>`);
      }

      const drillIds = Array.isArray(plan.interviewDrillIds) && plan.interviewDrillIds.length
        ? plan.interviewDrillIds
        : (plan.interviewDrillId ? [plan.interviewDrillId] : []);
      if (drillIds.length) {
        const iProg = read("interview-drills-v1", {});
        for (const did of drillIds) {
          const drill = QAHandbook.INTERVIEW_DRILLS.find(d => d.id === did);
          if (!drill) continue;
          const saved = iProg[drill.id] || {};
          const copyCheck = saved.answer ? QAHandbook.gradeInterviewDrill(drill.id, saved.answer, { rejectCopy: true }) : null;
          const wasCopied = Boolean(copyCheck?.copied);
          const effectiveOk = Boolean(saved.ok && !wasCopied);
          const canUnlockRef = Boolean(saved.result && !wasCopied && !saved.result.copied && ((saved.answer || "").match(/[\p{L}\p{N}]/gu) || []).length >= 20);
          blocks.push(`<section class="surface lesson-pane" data-day-interview-pane="${esc(drill.id)}">
            <div class="desk-head"><h2>本日必做 · 大厂实习面试设计题：${esc(drill.title)}</h2><span class="tag">${effectiveOk ? "已达标 (" + saved.score + "分)" : wasCopied ? "检测到旧版照抄 · 请独立重写" : saved.result ? saved.score + " 分 · 可补漏" : "待作答"}</span></div>
            <div class="briefing"><span>面试官真题场景（${esc(drill.tag)}）</span><p>${esc(drill.prompt)}</p></div>
            ${drill.prereqTerms?.length ? `<details class="fold" open><summary>作答前先确认：本题用到的名词大白话</summary><dl class="foundation">${drill.prereqTerms.map(([term, desc]) => `<dt>${esc(term)}</dt><dd>${esc(desc)}</dd>`).join("")}</dl></details>` : ""}
            ${wasCopied ? `<p class="attention">系统检测到当前框里保存的是参考答案原文（例如此前在知识未学完时复制过）。现在前置概念已经全部学透，请点「清空重写」，用你自己的大白话独立拆解一次。</p>` : ""}
            <form data-day-interview="${esc(drill.id)}">
              <label class="field wide">写下你的测试设计拆解（覆盖 5 个核心维度中的至少 3 个即可达标；先提交 1 次后才解锁参考思路）
                <textarea name="answer" rows="6" placeholder="不要照抄，试着用自己的话分点写：入口规则、边界条件、数据/资产一致性、异常中断、怎么留证...">${esc(saved.answer || "")}</textarea>
              </label>
              <div class="buttons">
                <button type="submit" class="primary">提交我的拆解并检查漏项</button>
                ${saved.answer ? `<button type="button" data-day-interview-clear="${esc(drill.id)}">清空重写</button>` : ""}
              </div>
            </form>
            ${saved.result ? `<div class="feedback-box"><h3 class="${effectiveOk ? "positive" : "attention"}">维度覆盖得分：${wasCopied ? 0 : saved.result.score} / 100（覆盖 ${wasCopied ? 0 : saved.result.coveredCount} / ${saved.result.totalCount} 维）</h3><p>${esc(wasCopied ? copyCheck.feedback : saved.result.feedback)}</p>${!wasCopied && saved.result.covered.length ? `<p><strong>已覆盖：</strong>${esc(saved.result.covered.join("、"))}</p>` : ""}${!wasCopied && saved.result.missing.length ? `<ul>${saved.result.missing.map(m => `<li><strong>漏项 · ${esc(m.name)}</strong>：${esc(m.hint)}</li>`).join("")}</ul>` : ""}</div>${canUnlockRef ? `<details class="fold"><summary>展开参考拆解思路（已提交独立作答，现已解锁）</summary><p>${esc(saved.result.modelAnswer)}</p></details>` : `<p class="muted">先独立提交至少 20 字且非照抄的作答，再解锁参考拆解思路。</p>`}` : `<p class="muted">未提交前暂不显示参考答案。先写下你的第一版拆解并提交，系统会自动指出漏项并解锁参考思路。</p>`}
          </section>`);
        }
      }

      host.innerHTML = blocks.join("");

      Object.entries(drafts.triage).forEach(([cid, vals]) => {
        const f = host.querySelector(`[data-day-triage="${cid}"]`);
        if (!f) return;
        if (f.elements.action) f.elements.action.value = vals.action;
        if (f.elements.severity) f.elements.severity.value = vals.severity;
        if (f.elements.priority) f.elements.priority.value = vals.priority;
        if (f.elements.reason) f.elements.reason.value = vals.reason;
      });
      Object.entries(drafts.interviews).forEach(([did, val]) => {
        const ta = host.querySelector(`[data-day-interview="${did}"] textarea[name='answer']`);
        if (ta) ta.value = val;
      });
      if (drafts.pyDraft !== null) {
        const pa = host.querySelector("#dayPyDraft");
        if (pa) pa.value = drafts.pyDraft;
      }
      Object.entries(drafts.aiAudit).forEach(([cid, vals]) => {
        const f = host.querySelector(`[data-day-aiaudit="${cid}"]`);
        if (!f) return;
        f.querySelectorAll('input[name="aiIdx"]').forEach(cb => { cb.checked = vals.idx.includes(Number(cb.value)); });
        if (vals.act !== null) {
          const r = f.querySelector(`input[name="aiAct"][value="${vals.act}"]`);
          if (r) r.checked = true;
        }
      });
      Object.entries(drafts.aiNpc).forEach(([cid, vals]) => {
        const f = host.querySelector(`[data-day-ainpc="${cid}"]`);
        if (!f) return;
        f.querySelectorAll('input[name="npcDim"]').forEach(cb => { cb.checked = vals.dims.includes(cb.value); });
        if (f.elements.verdict) f.elements.verdict.value = vals.verdict;
      });
      Object.entries(drafts.aiSec).forEach(([cid, vals]) => {
        const f = host.querySelector(`[data-day-aisec="${cid}"]`);
        if (!f) return;
        if (f.elements.attackType) f.elements.attackType.value = vals.attackType;
        if (f.elements.breached) f.elements.breached.value = vals.breached;
        if (f.elements.defense) f.elements.defense.value = vals.defense;
      });

      host.querySelectorAll("[data-day-triage]").forEach(form => {
        form.onsubmit = e => {
          e.preventDefault();
          const cid = form.dataset.dayTriage;
          const fd = new FormData(form);
          const ans = { action: fd.get("action"), severity: fd.get("severity"), priority: fd.get("priority"), reason: String(fd.get("reason") || "").trim() };
          const res = QAQuality.gradeTriage(cid, ans);
          const latest = read("triage-v1", {});
          latest[cid] = { caseId: cid, ...ans, score: res.score, maxScore: res.maxScore, lastResult: res };
          save("triage-v1", latest);
          renderPracticeEmbedded("triage:" + cid);
        };
      });

      host.querySelectorAll("[data-day-pych]").forEach(form => {
        form.onsubmit = e => {
          e.preventDefault();
          const chId = form.dataset.dayPych;
          const selected = new FormData(form).get("opt");
          const res = QAPythonLab.gradeChallenge(chId, selected);
          const latest = read("py-challenges-v1", {});
          latest[chId] = { selected, ...res };
          save("py-challenges-v1", latest);
          renderPracticeEmbedded("pych:" + chId);
        };
      });

      host.querySelectorAll("[data-day-aiaudit]").forEach(form => {
        form.onsubmit = e => {
          e.preventDefault();
          const cid = form.dataset.dayAiaudit;
          const fd = new FormData(form);
          const selectedIndices = fd.getAll("aiIdx").map(Number);
          const rawAct = fd.get("aiAct");
          const actionIndex = rawAct === null ? -1 : Number(rawAct);
          const result = QAAILab.gradeAudit(cid, selectedIndices, actionIndex);
          const latest = read("ai-audit-v1", {});
          latest[cid] = { selectedIndices, actionIndex, ok: result.ok, score: result.score, result };
          save("ai-audit-v1", latest);
          if (result.ok) markSandboxDone("ai_prompt");
          renderPracticeEmbedded("aiaudit:" + cid);
        };
      });

      host.querySelectorAll("[data-day-ainpc]").forEach(form => {
        form.onsubmit = e => {
          e.preventDefault();
          const cid = form.dataset.dayAinpc;
          const fd = new FormData(form);
          const defects = fd.getAll("npcDim");
          const verdict = fd.get("verdict");
          const result = QAAILab.gradeNpcEval(cid, { defects, verdict });
          const latest = read("ai-npc-v1", {});
          latest[cid] = { defects, verdict, ok: result.ok, score: result.score, result };
          save("ai-npc-v1", latest);
          if (result.ok) markSandboxDone("ai_npc");
          renderPracticeEmbedded("ainpc:" + cid);
        };
      });

      host.querySelectorAll("[data-day-aisec]").forEach(form => {
        form.onsubmit = e => {
          e.preventDefault();
          const cid = form.dataset.dayAisec;
          const fd = new FormData(form);
          const attackType = fd.get("attackType");
          const breached = fd.get("breached") === "true";
          const defense = fd.get("defense");
          const result = QAAILab.gradeSecurity(cid, { attackType, breached, defense });
          const latest = read("ai-sec-v1", {});
          latest[cid] = { attackType, breached, defense, ok: result.ok, score: result.score, result };
          save("ai-sec-v1", latest);
          if (result.ok) markSandboxDone("ai_npc");
          renderPracticeEmbedded("aisec:" + cid);
        };
      });

      const auditBtn = host.querySelector("#dayPyAuditRun");
      if (auditBtn) {
        const area = host.querySelector("#dayPyDraft");
        const fb = host.querySelector("#dayPyAuditFeedback");
        area.oninput = () => save("py-draft-v1", area.value);
        const showAudit = code => {
          const r = QAPythonLab.auditUserScript(code);
          if (r.ok) {
            save("py-audit-passed-v1", true);
            const tag = host.querySelector("#dayPyAuditPane .tag");
            if (tag) tag.textContent = "已通过质检";
          }
          fb.innerHTML = `<div class="feedback-box"><h3 class="${r.ok ? "positive" : "attention"}">质检得分：${r.score} / 100（${r.ok ? "已通过静态质检！" : "还有 " + r.issues.length + " 处待修"}）</h3>${r.issues.length ? `<ul>${r.issues.map((iss, i) => `<li><strong>${esc(iss)}</strong> ${esc(r.tips[i] || "")}</li>`).join("")}</ul>` : "<p>已达到本日脚本质检门槛。</p>"}</div>`;
        };
        auditBtn.onclick = () => { save("py-draft-v1", area.value); showAudit(area.value); };
        host.querySelector("#dayPyAuditLoadGood").onclick = () => {
          const good = QAPythonLab.LESSONS[0].code;
          area.value = good;
          save("py-draft-v1", good);
          showAudit(good);
        };
      }

      host.querySelectorAll("[data-day-interview]").forEach(iForm => {
        const did = iForm.dataset.dayInterview;
        iForm.onsubmit = e => {
          e.preventDefault();
          const answer = String(new FormData(iForm).get("answer") || "").trim();
          const result = QAHandbook.gradeInterviewDrill(did, answer, { rejectCopy: true });
          const latest = read("interview-drills-v1", {});
          latest[did] = { answer, ok: result.ok, score: result.score, result };
          save("interview-drills-v1", latest);
          renderPracticeEmbedded("interview:" + did);
        };
      });
      host.querySelectorAll("[data-day-interview-clear]").forEach(clearBtn => {
        clearBtn.onclick = () => {
          const did = clearBtn.dataset.dayInterviewClear;
          const latest = read("interview-drills-v1", {});
          delete latest[did];
          save("interview-drills-v1", latest);
          renderPracticeEmbedded("interview:" + did);
        };
      });
    }
    renderPracticeEmbedded();
  }
  window.mountDayEmbeddedContent = mountDayEmbeddedContent;

  // ---------- 8. Portfolio Snapshot Exporter ----------
  function inferSessionEnv(s) {
    if (s.env) return s.env;
    const text = String(s.evidence || "");
    if (/^\s*\[网页模拟/.test(text)) return "网页模拟";
    const negated = /(?:Unity\s*Editor|UnityEditor|Windows\s*Build|WindowsBuild|Windows\s*独立版|Android\s*真机|Android真机)[^\n。；;]{0,6}(?:未实测|未测|未验证|待测|未覆盖)/i;
    const cleaned = text.replace(negated, "");
    if (/Unity\s*Editor|UnityEditor/i.test(cleaned)) return "UnityEditor";
    if (/Windows\s*Build|WindowsBuild|Windows\s*独立版/i.test(cleaned)) return "WindowsBuild";
    if (/Android\s*真机|Android真机/i.test(cleaned)) return "Android真机";
    if (/网页模拟/.test(cleaned)) return "网页模拟";
    if (/仅设计|未实测/.test(text)) return "仅设计";
    return "";
  }

  window.refreshLabContext = () => {
    document.querySelectorAll("[data-lab-day-label]").forEach(el => { el.textContent = String(day); });
  };
  window.syncSandboxBuild = b => {
    if (!versions[b]) return;
    if (combatBuild !== b) {
      combatBuild = b;
      save("combat-build-v1", combatBuild);
      combatState = QASandboxes.combat.fresh(combatBuild);
      const sel = document.getElementById("combatBuild");
      if (sel) { sel.value = b; sel.dispatchEvent(new Event("change")); }
    }
    if (netBuild !== b) {
      netBuild = b;
      save("net-build-v1", netBuild);
      netState = QASandboxes.network.fresh(30);
      const sel = document.getElementById("netBuild");
      if (sel) { sel.value = b; sel.dispatchEvent(new Event("change")); }
    }
  };

  window.buildCampPortfolio = () => {
    const daySessions = {};
    for (let i = 1; i <= 30; i++) {
      const s = read("studio-day-" + i, null);
      if (s && (s.tries || s.rows?.length || s.evidence || s.reflection || s.followup || s.samples)) {
        daySessions[i] = { ...s, day: i, env: inferSessionEnv(s) };
      }
    }
    const completedDays = read("completed", []);
    const deskData = read("desk-v2", { cases: [], bugs: [], handoff: [] });
    const triageProgress = read("triage-v1", {});
    const examAttempt = read("qa-exam-v2", null);
    const examResult = examAttempt?.result || null;
    const examBlindActive = Boolean(examAttempt && !examResult);
    let assertResults = read("assert-last-v1", null);
    if (examBlindActive && assertResults?.build === "c") assertResults = null;
    return QAQuality.buildPortfolioMarkdown({
      completedDays,
      daySessions,
      deskData,
      triageProgress,
      examResult,
      assertResults
    });
  };

  setupExtraSandboxes();
})();
