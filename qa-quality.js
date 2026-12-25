(function (root) {
  "use strict";
  const str = value => typeof value === "string" ? value.trim() : "";
  const meaningful = text => (str(text).match(/[\p{L}\p{N}]/gu) || []).length;
  const filler = /^(?:正常|没问题|没有问题|ok|pass|通过|无|test|测试|待补|待定|稍后|填写|暂缺|略|占位)+$/i;
  const evasive = /^(?:暂时|目前|当前|现在)?(?:未知|不知|不知道|不清楚|不明|不明确|不了解|暂无|无|没有|没|未|还没|尚未|看不出|看不出来|以后再|随便|略过)(?:结果|内容|数据|预期|影响|说明|答案|现象|确定|清楚|知道|了解|测试|验证|填写|补充|填|写|来)?$/i;
  function isEvasive(text) {
    const compact = str(text).replace(/[\s\p{P}\p{S}]/gu, "");
    return Boolean(compact) && evasive.test(compact);
  }
  function vague(text) {
    const compact = str(text).replace(/[\s\p{P}\p{S}]/gu, "");
    return meaningful(text) < 6 || filler.test(compact) || evasive.test(compact) || /^\p{N}+$/u.test(compact) || /^(?:待补|待定|稍后|填写|暂缺|略|占位|\d)+$/u.test(compact);
  }
  const action = /开局|点击|点按|按下|按|点|进入|退出|切换|切回|返回|拾取|拾币|拾|捡|前进|移动|走|跳|起跳|跑|落地|落点|接近|撞|碰撞|攻击|治疗|释放|购买|买|下单|重试|重开|重启|重登|开始|暂停|恢复|登录|断开|切断|断网|切网|重连|弱网|触发|设置|设|输入|执行|打开|关闭|刷新|缩窄|缩放|放大|切后台|来电|锁屏|旋转|占用|对照|对比|比较|复测|复查|复跑|抽跑|检查|查|核对|验证|测试|测|采样|记录|记|填写|填|写|抄|算|数|列|定位|排查|分析|追问|请策划|确认|澄清|规划|准备|指定|关联|指向|回应|评估|区分|标明|补|删|改|导|传|发|扣|收|读|看|试|玩|操作|拖动|滑动|聚焦|放入|替换|激活|约定|设计|选|运行(?!中)|Tab|Enter|Esc|编写|提示|约束|生成|审校|审查|复核|拦截|脱敏|遮蔽|掩码|打分|评测|诱导|套取|注入|越狱|攻击|巡检|跑批|聚类|润色|筛选|归因|兜底|降级|回退|陈述|讲述|汇报|总结|提炼|模拟|喂给|去掉|替换|搭建|抽检|过滤|排雷|纠错/i;
  const observed = /显示|提示|保持|变为|变成|增加|减少|不变|仍为|出现|消失|扣除|扣款|扣币|发放|发货|日志|返回码|余额|距离|速度|血量|生命|HP|金币|币|超时|崩溃|闪退|报错|结算|阻塞|未执行|未测|没测|未跑|待测|待跑|待补|截断|溢出|遮挡|遮住|残留|未到账|无法|不能|未能|未进入|未生效|没反应|无响应|卡住|卡死|卡顿|掉帧|长帧|最慢|均值|预算|持续|停在|停留|状态|页面|界面|画面|控件|标签|流程|体验|道具|背包|资产|存档|数据|丢失|清空|清零|归零|保留|重置|恢复|退回|错乱|填错|异常|失败|成功|生效|通过|拒绝|拒购|允许|影响|损失|优先|严重度|S[1-4]|P[0-2]|定级|排序|弹窗|弹出|用例|编号|前置|检查点|边界|规格|复测|回归|补测|重开|关闭|放行|暂缓|回滚|止损|决定|结论|依据|证明|证据|记录|事件|快照|截图|录像|原单|工单|时间|时长|读数|实读|初值|终值|差值|前后|比较|对照|范围|覆盖|分母|占比|百分比|比例|频率|次数|人数|风险|限制|缺口|位置|落点|重生|穿透|阻挡|方向|声音|音频|静音|字号|宽度|单数|复数|词尾|数字|单位|订单|流水|成交|终态|刷新|接续|丢弃|复活点|负责人|跟进人|材料|计划|方案|构建|版本|设备|真机|网页|模拟|仅设计|答复|答案|确认|Prompt|提示词|幻觉|脑补|OOC|出戏|人设|世界观|上下文|记忆|死循环|复读|卡关|降级|兜底|脱敏|隐私|密钥|Token|根因|假绿|断言|等待|sleep|except|浮点|误报|漏报|VLM|视觉|贴图|紫块|穿模|Benchmark|评测集|Rubric|及格线|退化|注入|越狱|违禁|敏感词|Bot|热力图|CI|门禁|护城河|简历|手感|拍板|责任|盲区|模型|概率|输出|回答|回复|规则|事实|设定|工具|接口|成本|刷屏|合规|防沉迷|充值|\d/i;
  const colBConcrete = observed;
  function themeIssue(day, text) {
    if ([3, 7].includes(day)) {
      if (!/前置|初始|起始|起点|开局|重开|已登录|未登录|离线|断线|运行中|战斗中|暂停|结算|待开始|满血|空背包|余额|生命|HP|币|距离|原编号|编号|当.+时|\d/i.test(text))
        return "建议补上前置条件、具体状态或数值（如：运行中、暂停时、余额 10）";
    } else if ([4, 12].includes(day)) {
      if (!/\d|[零一二三四五六七八九十百千万]+(?:米|秒|帧|枚|次|点|币|件|个|元)|毫秒|像素|帧率|百分比|余额|资产|扣币|发货|差值|单价|订单|流水|\b(?:ms|fps|px)\b/i.test(text))
        return "建议标明边界数值、资产变化、订单号或计量单位（如：24 m、25 m、10 币、余额差）";
    } else if ([8, 9, 10].includes(day)) {
      if (!/构建|版本|\b(?:stable|v?\d+\.\d+|[abc]版)\b|\d+\s*[/／%次]|必现|偶现|频率|次数|严重度|优先级|S[1-4]|P[0-2]|损失|影响|定级|复现|重登|绕行|分诊|工单|日志|证据|决定|补证|延期|负责人|探索|章程/i.test(text) && !(action.test(text) && observed.test(text)))
        return "建议补上构建版本、复现次数（如 3/3 次）、影响定级或具体操作与结果";
    } else if ([17, 19].includes(day)) {
      if (/(全过|全部通过|全都通过)/.test(text) && !/范围|仅测|已测|未测|抽测|\d+\s*[/／项条个]/.test(text))
        return "不能笼统写全过，请限定执行范围、分母或未测项";
      if (!/范围|覆盖|未测|未验证|未执行|未跑|待测|待补|缺包|阻塞|仅测|抽测|分母|通过|失败|构建|版本|K[012]|预期|实读|实际|落点|穿透|阻挡|复测|回归|门槛|条件|决定|暂缓|放行|回滚|止损|绕行|风险|负责人|证据|读数|\d/i.test(text))
        return "请限定执行范围，说明分母、构建证据或未测项，不能笼统写全过";
    } else {
      const hasAct = action.test(text), hasObs = observed.test(text);
      if (!hasAct && !hasObs) return "请补上具体操作/检查条件和可观察的结果、数值或影响";
      if (!hasAct) return "缺少操作或检查条件：请写出玩家或测试员做了什么（如：点击、切换、重开、检查、追问等）";
      if (!hasObs) return "缺少可观察结果或测试影响：请写出预期变化、数值、证据或对用例的影响";
    }
    return "";
  }
  // 同时接受 (day, sheetConfig, rows) 和单个包含这三类信息的工作单对象。
  function validateWorksheet(day, sheetConfig = {}, rows) {
    if (day && typeof day === "object") { sheetConfig = day; day = sheetConfig.day; }
    rows = rows ?? sheetConfig.rows;
    const cells = Array.isArray(rows) ? rows : [];
    const labels = Array.isArray(sheetConfig.rowLabels) ? sheetConfig.rowLabels : [];
    const totalCount = Math.max(cells.length, labels.length);
    const rowFeedback = Array.from({ length: totalCount }, (_, index) => {
      const pair = Array.isArray(cells[index]) ? cells[index] : [];
      const issues = [];
      const isExecSheet = [3, 6, 7, 10, 18, 19].includes(Number(day));
      const notRunColB = isExecSheet && /^(?:未执行|待复测)$/.test(str(pair[1]));
      for (const [j, col] of [sheetConfig.colA || "第 1 列", sheetConfig.colB || "第 2 列"].entries()) {
        if (j === 1 && notRunColB) continue;
        if (isEvasive(pair[j])) issues.push(col + "：不能填「" + str(pair[j]) + "」这类敷衍/未知词，请写出具体预期、实际读数或判断");
        else if (vague(pair[j])) issues.push(col + "：请写至少 6 个有效字符，避免占位词和无单位的纯数字");
        else if (j === 1 && !colBConcrete.test(str(pair[j]))) issues.push(col + "：请写出具体可观察的结果、数值、玩家影响或用例变化");
      }
      const theme = themeIssue(Number(day), str(pair[0]) + " " + str(pair[1]));
      if (theme) issues.push(theme);
      return { index, label: labels[index] || "第 " + (index + 1) + " 行", ok: !issues.length, issues };
    });
    const passedCount = rowFeedback.filter(row => row.ok).length;
    return { ok: totalCount > 0 && passedCount === totalCount, passedCount, totalCount, rowFeedback,
      summary: totalCount ? "质量检核通过 " + passedCount + " / " + totalCount + " 行" : "工作单尚无检查项" };
  }
  function validateDeskEntry(type, entry = {}) {
    const errors = [], warnings = [];
    if (type === "cases") {
      const compactExp = str(entry.expected).replace(/[\s\p{P}\p{S}]/gu, "");
      if (meaningful(entry.expected) < 2 || filler.test(compactExp) || evasive.test(compactExp)) errors.push("预期要写可观察的结果");
      const compactSteps = str(entry.steps).replace(/[\s\p{P}\p{S}]/gu, "");
      if (meaningful(entry.steps) < 8 || filler.test(compactSteps) || evasive.test(compactSteps)) errors.push("前置与步骤至少需要 8 个有效字符且不能用占位词");
      if (entry.env === "仅设计" && ["pass", "fail"].includes(entry.result)) errors.push("仅设计未测的用例不能登记通过或失败");
    } else if (type === "bugs") {
      if (meaningful(entry.steps) < 15 || !action.test(entry.steps)) errors.push("请写清可复跑的步骤，至少 15 个有效字符");
      if (!/\d+\s*[/／]\s*\d+|\d+\s*(?:%|次)|必现|偶现|日志|log(?:cat)?\b|版本\s*[\w.-]+|构建\s*[\w.-]+|\bv?\d+\.\d+|\bstable\b/i.test(str(entry.evidence))) errors.push("证据缺少频率、日志或版本线索");
      if (/代码写错|服务器挂了|数据库崩了/.test(str(entry.actual) + " " + str(entry.title))) warnings.push("请改为可观测事实，不要猜根因");
    } else if (type === "handoff") {
      if (meaningful(entry.risks) < 12 || !/未测|没测|未覆盖|未验证|未执行|漏测|待测|待验|待补|尚未|风险|可能|仍有|仍会|仍存在|阻塞/.test(str(entry.risks)))
        errors.push("请具体说明未测范围或剩余风险，至少 12 个有效字符");
    } else errors.push("未知工作台记录类型");
    return { ok: !errors.length, errors, warnings };
  }

  // 最后一项是理由需覆盖的概念组；组内为可替换的表述。
  const specimens = [
    ["asset", "重登后已购资产消失", "1.7.0-41", "Android真机", "经济系统 QA", "10 次重登均丢失已付款道具，余额没有退回。", ["订单流水与重登前后背包录像"], "fix", "S1", "P0", "付费资产丢失稳定复现且无法恢复，应立即阻断发布。", "不能因仍可登录而降级", [/资产|道具|付费|扣款/, /丢失|消失|清零|未恢复|无法恢复/]],
    ["build", "来单缺构建号", "未提供", "WindowsBuild", "外测组", "跳过剧情后画面冻结，附件中无法辨认版本。", ["冻结截图"], "triage", "待定", "待定", "先补构建号，再在同版本对照复现。", "截图不能标识二进制版本", [/构建|版本/, /补|缺|确认|核对|索取/]],
    ["guess", "将加载超时写成数据库崩溃", "1.7.0-41", "网页模拟", "轮班 QA", "大厅显示加载超时，报告声称数据库崩了。", ["大厅提示截图"], "triage", "待定", "待定", "超时是可观测事实，数据库根因缺少日志证据。", "不能仅凭客户端提示归责", [/超时|观测|现象|事实/, /根因|证据|日志|猜测/]],
    ["wad", "开盾后流血仍扣血", "stable", "网页模拟", "战斗 QA", "护盾图标仍在，流血结算后生命下降。", ["战斗规格 §护盾", "结算前后状态"], "wad", "不适用", "不适用", "规格规定护盾不抵挡流血真实伤害，按设计工作（WAD）。", "不能把玩家直觉当作验收规格", [/规格|设计|规则|需求|wad/i, /流血|真实伤害|护盾|dot/i]],
    ["duplicate", "同一工单被再次上报", "1.7.0-42", "Android真机", "兼容组", "与已进入修复的主单 BUG-014（原单定级 S2 / P1：背包切后台返回闪退）同构建、同路径、同调用栈，无新增受影响机型。", ["BUG-014", "匹配的栈摘要"], "closed", "不适用", "不适用", "重复副单关联主单 BUG-014 后直接关闭，不再单独排期（选「不适用」，或在必填工单系统里镜像主单 S2/P1 备查），由主单统一跟踪修复。", "不能把主单一起关闭", [/重复|同一|相同/, /关联|原单|主单|014/]],
    ["retest", "修复包复测仍然失败", "1.7.1-02", "UnityEditor", "回归 QA", "原单（定级 S2 / P1：主线结算页卡住无法返回大厅，本版本必修）收到修复包后，按原步骤复跑三次，三次仍停在结算页。", ["修复包编号", "原路径录像"], "reopen", "S2", "P1", "修复包按原步骤复测仍然失败，应沿用原单定级重开原工单。", "不能因收到修复包直接关闭", [/修复|复测|回归/, /失败|仍|重现|重开|复现/]],
    ["rare", "低概率偶发卡顿待补对照", "1.7.0-42", "Android真机", "性能 QA", "夜间长跑一次出现长帧，设备温度、后台负载和基线未记录。", ["单次长帧时间戳"], "triage", "待定", "待定", "偶发样本不足，需固定负载、设备并补采基线对照。", "一次命中不足以估算发生率", [/偶发|低概率|一次|频率|样本/, /对照|基线|补采|补测|复跑/]],
    ["copy", "活动合规文案漏字", "1.8.0-rc1", "WindowsBuild", "发行 QA", "审批要求的概率说明漏了百分号，其他功能正常，活动明日送审。", ["审批退回通知", "活动截图"], "fix", "S4", "P0", "文案对功能影响轻微，但合规送审被阻断，须优先修正。", "严重度与优先级不能绑定", [/文案|漏字|轻微|文字|错字|百分号/, /合规|审批|送审|提审|审核|活动上线/]],
    ["blocked", "测试账号未开通却记为失败", "1.8.0-rc1", "Android真机", "执行 QA", "测试服没有活动权限，尚未进入活动，奖励用例被填为失败。", ["权限提示", "执行记录"], "blocked", "不适用", "不适用", "权限前置不满足，无法执行奖励步骤，登记阻塞并补账号。", "无法执行与实际偏离预期要分开", [/权限|账号|前置/, /阻塞|未执行|无法执行|没跑/]],
    ["device", "网页模拟冒充真机通过", "b", "网页模拟", "轮岗 QA", "仅缩窄浏览器窗口，日报却把 Android 兼容性标绿。", ["浏览器截图"], "triage", "不适用", "不适用", "网页模拟仅覆盖浏览器行为，真机未验证，须补设备实测。", "窄屏不能证明系统中断恢复", [/网页|浏览器|模拟|窄屏/, /真机|设备|手机|安卓|android/i]]
  ];
  const TRIAGE_BANK = specimens.map(([id, title, build, env, reporter, rawReport, attachments, correctAction, correctSeverity, correctPriority, explanation, pitfall]) =>
    ({ id, title, build, env, reporter, rawReport, attachments, correctAction, correctSeverity, correctPriority, explanation, pitfalls: [pitfall] }));
  const reasonChecks = new Map(specimens.map(row => [row[0], row.at(-1)]));
  function gradeTriage(caseId, answer = {}) {
    const c = TRIAGE_BANK.find(item => item.id === caseId);
    if (!c) return { ok: false, score: 0, maxScore: 100, feedback: ["未知分诊标本"], explanation: "" };
    const feedback = [];
    let score = 0;
    const altLevels = caseId === "duplicate" ? { 严重度: ["不适用", "S2"], 优先级: ["不适用", "P1"] } : {};
    for (const [value, expected, points, label] of [
      [answer.action, c.correctAction, 30, "流转动作"], [answer.severity, c.correctSeverity, 15, "严重度"], [answer.priority, c.correctPriority, 15, "优先级"]
    ]) {
      const allowed = altLevels[label] || [expected];
      if (allowed.includes(value)) score += points;
      else feedback.push(label + "应为 " + (allowed.length > 1 ? allowed.join("（或镜像主单填 ") + "）" : expected));
    }
    const reason = str(answer.reason);
    if (meaningful(reason) < 6) feedback.push("理由过短，请说明判据与对应证据");
    else if (!reasonChecks.get(caseId).every(concept => concept.test(reason))) feedback.push("理由未命中核心判据：" + c.explanation);
    else score += 40;
    if (!feedback.length) feedback.push("动作、定级与判据均符合案例");
    return { ok: score === 100, score, maxScore: 100, feedback, explanation: c.explanation };
  }

  const array = value => Array.isArray(value) ? value : [];
  const recordEntries = value => Object.entries(value || {}).filter(([, v]) => v && typeof v === "object");
  function environment(env) {
    if (env === "网页模拟") return env;
    if (["UnityEditor", "WindowsBuild", "Android真机", "Unity或真机"].includes(env)) return "Unity或真机";
    if (["仅设计", "仅设计未测"].includes(env)) return "仅设计未测";
    return "环境未确认";
  }
  function fields(record, labels) {
    return Object.entries(labels).filter(([key]) => record[key] !== undefined && record[key] !== null && String(record[key]).trim() !== "")
      .map(([key, label]) => label + " " + String(record[key]).replace(/[\r\n]+/g, " ")).join(" ｜ ");
  }
  function execution(records) {
    if (!records.length) return [];
    const n = { pass: 0, fail: 0, blocked: 0, notrun: 0, pending: 0 };
    const lines = [];
    for (const r of records) {
      const env = environment(r.env);
      let status = r.result;
      if (env === "仅设计未测" && status !== "blocked") status = "notrun";
      else if (!["pass", "fail", "blocked", "notrun"].includes(status) || (env === "环境未确认" && ["pass", "fail"].includes(status))) status = "pending";
      n[status]++;
      const label = { pass: "通过", fail: "失败", blocked: "阻塞", notrun: "未执行", pending: "待核实" }[status];
      lines.push("[" + env + "] " + fields(r, { id: "编号", title: "用例", env: "环境", build: "构建" }) + " ｜ " + label);
    }
    const ran = n.pass + n.fail;
    return ["计划（已登记用例）" + records.length + " 条，已执行 " + ran + " 条，通过 " + n.pass + "，失败 " + n.fail + "，阻塞 " + n.blocked + "，未执行 " + n.notrun + "，待核实 " + n.pending,
      "执行率 " + ran + "/" + records.length + "（" + (100 * ran / records.length).toFixed(2) + "%）；已执行通过率 " +
      (ran ? n.pass + "/" + ran + "（" + (100 * n.pass / ran).toFixed(2) + "%）" : "无已执行分母"), ...lines];
  }
  function buildPortfolioMarkdown(snapshot = {}) {
    const desk = snapshot.deskData || {};
    const lines = ["# 个人游戏测试工程师实习作品集"];
    function section(title, items, missing = "暂无已填写记录") {
      lines.push("", "## " + title, "", ...(items.length ? items.map(v => "- " + v) : [missing]));
    }
    const sessions = recordEntries(snapshot.daySessions);
    const days = [...new Set(array(snapshot.completedDays).filter(n => Number.isInteger(n) && n >= 1 && n <= 30))].sort((a, b) => a - b);
    const handoffs = array(desk.handoff);
    const plan = days.length ? ["完成班次 " + days.join("、")] : [];
    const registered = array(desk.cases);
    const builds = [...new Set(registered.map(r => str(r.build)).filter(Boolean))];
    const scope = [...new Set(registered.map(r => str(r.title)).filter(Boolean))];
    if (builds.length) plan.push("用例登记构建：" + builds.join("、"));
    if (scope.length) plan.push("用例登记范围：" + scope.join("、"));
    for (const h of handoffs) {
      const detail = fields(h, { title: "交接", build: "构建", results: "执行范围", decision: "建议" });
      if (detail) plan.push(detail);
    }
    section("测试计划摘要", plan);
    section("执行统计与分母核算", execution(registered), "暂无用例记录，执行率与通过率均无分母。");
    section("代表性缺陷工单", array(desk.bugs).map(b => "[" + environment(b.env) + "] " + fields(b, {
      id: "工单", title: "标题", build: "构建", env: "环境", severity: "严重度", priority: "优先级", steps: "复现步骤",
      expected: "预期", actual: "实际", evidence: "证据", status: "流转"
    })));
    const grades = recordEntries(snapshot.triageProgress).map(([key, r]) => {
      const id = r.caseId || r.id || key;
      const detail = fields(r, { action: "动作", reason: "理由", score: "分数", maxScore: "满分" });
      return detail ? "[网页模拟] " + id + " ｜ " + detail : "";
    }).filter(Boolean);
    const exam = snapshot.examResult;
    if (exam) {
      const detail = fields(exam, { objective: "客观分", self: "自评分" });
      if (detail || typeof exam.pass === "boolean") grades.push("[网页模拟] 站内验收 " + detail +
        (typeof exam.pass === "boolean" ? (exam.pass ? " 达标" : " 未达标") : ""));
    }
    section("分诊能力记录", grades);
    const evidence = [], boundaries = [];
    for (const [key, s] of sessions) {
      const day = s.day ?? (Array.isArray(snapshot.daySessions) ? Number(key) + 1 : key);
      if (str(s.evidence)) evidence.push("第 " + day + " 天 [" + environment(s.env) + "] " + s.evidence);
      for (const [name, r] of recordEntries(s.samples)) {
        const detail = fields(r, { version: "构建", action: "动作", field: "字段", expected: "预期", actual: "实读", time: "采样时间" });
        if (detail) evidence.push("第 " + day + " 天 [网页模拟] " + name + " ｜ " + detail);
      }
      if (str(s.followup)) boundaries.push("第 " + day + " 天下次验证：" + s.followup);
    }
    section("专项工具实操证据", evidence);
    const assertions = [];
    const batches = Array.isArray(snapshot.assertResults) ? snapshot.assertResults : [snapshot.assertResults];
    for (const batch of batches.filter(Boolean)) {
      const rows = Array.isArray(batch.results) ? batch.results : [batch];
      for (const r of rows) {
        if (typeof r.ok !== "boolean") continue;
        assertions.push("[网页模拟] " + fields(r, { id: "编号", name: "断言", field: "字段", op: "比较", expected: "预期", actual: "实际", message: "判定" }) +
          (batch.build ? " ｜ 构建 " + batch.build : "") + (r.ok ? " ｜ 通过" : " ｜ 未通过"));
      }
    }
    section("自动化断言与脚本片段", assertions);
    // 片段仅引用结果中已记录的字段和值，不推断执行步骤。
    for (const batch of batches.filter(Boolean)) {
      for (const r of Array.isArray(batch.results) ? batch.results : [batch]) {
        if (typeof r.ok !== "boolean" || !["mode", "distance", "speed", "hp", "coins", "balance", "items"].includes(r.field) ||
          !["===", "!==", ">=", "<="].includes(r.op) || !(typeof r.expected === "string" || Number.isFinite(r.expected))) continue;
        const literal = JSON.stringify(r.expected).replace(/</g, "\\u003c");
        lines.push("", "已登记断言的教学片段", "", "~~~js", "console.assert(state." + r.field + " " + r.op + " " + literal + ");", "~~~");
        break;
      }
    }
    for (const h of handoffs) if (str(h.risks)) boundaries.push("交接记录：" + h.risks);
    boundaries.push("网页模拟只覆盖记录中的模拟条件。Unity或真机的覆盖范围以对应环境的执行记录为准。仅设计未测的条目不计入已执行分母。");
    section("未验证边界声明", boundaries);
    section("90 秒面试项目讲述模板", ["0–20 秒：我在［构建与环境］负责［范围］，优先验证［风险及依据］。",
      "20–50 秒：我用［步骤与输入］对照［规格］，在［日志或工单］记录了［观察结果］。",
      "50–75 秒：据［已执行数 / 计划数］和［分诊证据］，我的建议是［发布决策及理由］。",
      "75–90 秒：［未验证环境或边界］仍需由［负责人］按［补测条件］验证。"]);
    return lines.join("\n") + "\n";
  }
  const sampleMarker = /异题示范|仅看格式勿照抄|公会招募|公会签到|钓鱼单|模拟农场版|角色染色|体力站|模拟邮件版|模拟宠物|模拟烟花|模拟图鉴版|好友赠礼|模拟竞技场版|模拟副本版|红饵|蓝饵|农券|发色列表|宠物孵化|宠物喂食|鱼干|烟花广场|烟花活动|宠物寄养|图鉴单|音乐节版/;
  function normalizeCopyText(text) {
    return str(text).replace(/^\[异题示范·仅看格式勿照抄\]\s*/, "").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]/gu) || [];
  }
  function pairs(chars) {
    return new Set(chars.slice(1).map((ch, i) => chars[i] + ch));
  }
  function similarity(a, b) {
    if (!a.size || !b.size) return { overlap: 0, jaccard: 0 };
    let shared = 0;
    for (const pair of a) if (b.has(pair)) shared++;
    return { overlap: shared / Math.min(a.size, b.size), jaccard: shared / (a.size + b.size - shared) };
  }
  function resembles(text, samples, windowSize, threshold) {
    const sub = normalizeCopyText(text);
    if (sub.length < 10) return false;
    const joined = sub.join("");
    const a = pairs(sub);
    for (const sample of samples) {
      const ref = normalizeCopyText(sample);
      if (ref.length < 6) continue;
      const width = Math.min(windowSize, ref.length);
      for (let i = 0; i + width <= ref.length; i++) {
        if (joined.includes(ref.slice(i, i + width).join(""))) return true;
      }
      if (a.size >= 6 && similarity(a, pairs(ref)).overlap >= threshold) return true;
    }
    return false;
  }
  function isCopiedFromSamples(text, forbiddenSamples) {
    return sampleMarker.test(str(text)) || resembles(text, forbiddenSamples, 10, 0.45);
  }

  function canUnlockRowReference(section, rowObj, forbiddenSamples = []) {
    const textKeys = section.columns.filter(col => col.type === "text").map(col => col.key);
    const values = textKeys.map(key => str(rowObj?.[key])).filter(Boolean);
    if (meaningful(values.join("")) < 15) {
      return { ok: false, reason: "请先用自己的话在本行至少试写 15 个有效字（不限对错），再点解锁参考答案。" };
    }
    // 页面会把示范的下拉值也传进来。独立草稿中提到 P1 等等级不算照抄。
    const samples = new Set(forbiddenSamples);
    for (const col of section.columns) {
      const sample = str(section.sample?.cells?.[col.key]);
      if (!sample) continue;
      if (col.type === "select") samples.delete(sample);
      else samples.add(sample);
    }
    const placeholder = val => {
      const compact = normalizeCopyText(val).join("");
      return !compact || filler.test(compact) || isEvasive(val) || /^\p{N}+$/u.test(compact) ||
        /^(?:不知道|不清楚|未知|待补|占位|随便|不会写|测试|\d)+$/u.test(compact);
    };
    if (values.every(placeholder) || values.some(val => isCopiedFromSamples(val, samples))) {
      return { ok: false, reason: "不能照抄异题示范或只填占位词来解锁，请先用自己的话针对今天的游戏试写一次。" };
    }
    return { ok: true, reason: "已收到你的独立尝试，本行带教参考答案已解锁！请看懂思路后结合自己的实测数据修改上方内容（不能直接照抄参考答案）。" };
  }

  const triageImpactRe = /损失|影响|恢复|挽回|绕行|绕过|阻断|无法|不能|人数|频率|概率|崩溃|进不去|误导|误操作|错失|体验|合规|审批|活动|截止|流失|扣款|丢档|丢失|损坏|严重|轻微|功能/;
  const triageChangeRe = /若|如果|假如|一旦|当.+时|改级|升级|降级|提高|降低|调整|先查|补证|复核|核对|确认|查|统计|改判|除非|否则|发现|核实|复现/;
  const exploreMultiRe = /[1-5一二三四五]|[；;、,，\n]|先.+再|依次|交替|分别|组合|连续|轮|组/;
  const exploreNextRe = /未测|没测|待查|待确认|下轮|下一步|复跑|重放|验证|对照|改.+再|排查|核对|留证|追查|补测|继续|后续|再试|确认/;
  const boundaryNumRe = /\d|[零一二三四五六七八九十百千万]+(?:米|秒|帧|枚|次|点|币|件|个|元)|毫秒|像素|帧率|百分比|余额|资产|扣币|发货|差值|单价|订单|流水|\b(?:ms|fps|px)\b/i;
  const scopeRiskRe = /范围|覆盖|未测|未验证|未执行|未跑|待测|待补|缺包|缺设备|阻塞|仅测|仅设计|模拟|抽测|分母|通过|失败|构建|版本|K[012]|复测|回归|门槛|条件|决定|暂缓|放行|回滚|止损|绕行|风险|负责人|跟进|证据|边界|红线|拦截|门禁|诚实|离线|训练营|\d/i;

  function validateStructuredCell(col, value, rowObj, forbiddenSamples) {
    const val = str(value);
    if (col.type === "select") {
      const validKeys = (col.options || []).map(([k]) => k);
      if (!validKeys.includes(val)) return col.label + "：请先下拉选择一项";
      return "";
    }
    if (!val) return col.label + "：尚未填写";
    if (isEvasive(val)) return col.label + "：不能填「" + val + "」这类敷衍/未知词";
    if (isCopiedFromSamples(val, forbiddenSamples)) return col.label + "：检测到照抄了「异题示范」，请换成本天实际测试对象用自己的话重写";
    const minLen = Number(col.minChars) || 10;
    const compact = val.replace(/[\s\p{P}\p{S}]/gu, "");
    if (filler.test(compact) || /^\p{N}+$/u.test(compact)) return col.label + "：不能只填占位词或无单位纯数字";
    if (meaningful(val) < minLen) return col.label + "：内容过短（至少 " + minLen + " 个有效字，避免只写简短结论）";

    const rule = col.rule || "observed";
    if (rule === "action" && !action.test(val)) {
      return col.label + "：请写清具体操作动作、输入或触发步骤";
    }
    if (rule === "observed" && !observed.test(val)) {
      return col.label + "：请写出具体可观察的现象、数值、证据或判断依据";
    }
    if (rule === "actionObserved" && !(action.test(val) || observed.test(val))) {
      return col.label + "：请写出具体操作条件与可观察结果或影响";
    }
    if (rule === "triageReason") {
      if (!triageImpactRe.test(val)) return col.label + "：请说明玩家受损程度、能否恢复或绕行成本，不能只写 S/P 等级";
      if (!triageChangeRe.test(val)) return col.label + "：请补上「如果出现什么新证据」会让优先级升/降级的改判条件";
    }
    if (rule === "exploreOps") {
      if (!action.test(val)) return col.label + "：请写清实际尝试的具体操作动作";
      if (!exploreMultiRe.test(val)) return col.label + "：请列出多组有区别的操作顺序或组合（用序号或顿号分条）";
    }
    if (rule === "exploreNext") {
      if (!observed.test(val)) return col.label + "：请写明实际观察到的读数、现象或疑点";
      if (!exploreNextRe.test(val)) return col.label + "：请补上未测范围或下一轮只改哪项条件的验证计划";
    }
    if (rule === "boundary" && !boundaryNumRe.test(val)) {
      return col.label + "：请写明具体数值、资产差值、订单号或计量单位（如 10 币、16.7 ms）";
    }
    if (rule === "actualOrPending") {
      const status = str(rowObj?.status);
      if (["pending", "blocked"].includes(status)) {
        if (!/缺|未|待|收包|借|阻塞|条件|后续|复测|补测/.test(val)) return col.label + "：选了待复测/阻塞时，请写清缺少什么包/环境条件及后续复测计划";
      } else if (!observed.test(val)) {
        return col.label + "：请写明实测读数、状态或日志/截图证据位置";
      }
    }
    if (rule === "scopeOrRisk") {
      if (/(全过|全部通过|全都通过)/.test(val) && !/范围|仅测|已测|未测|抽测|\d+\s*[/／项条个]/.test(val)) {
        return col.label + "：不能笼统写全过，请限定执行范围、分母或未测项";
      }
      if (!scopeRiskRe.test(val)) return col.label + "：请写清覆盖范围、未测边界、风险依据或负责人";
    }
    return "";
  }

  function validateStructuredWorksheet(day, schema, rows, extraForbiddenSamples = [], options = {}) {
    if (!schema || !Array.isArray(schema.sections)) {
      return { ok: false, passedCount: 0, totalCount: 0, rowFeedback: [], summary: "缺少结构化表单定义" };
    }
    const forbidden = [...(Array.isArray(extraForbiddenSamples) ? extraForbiddenSamples : [])];
    const flat = [];
    for (const sec of schema.sections) {
      const textKeys = sec.columns.filter(col => col.type === "text").map(col => col.key);
      for (const key of textKeys) {
        const sample = str(sec.sample?.cells?.[key]);
        if (sample) forbidden.push(sample);
      }
      for (const row of sec.rows) flat.push({ sec, row, textKeys });
    }
    const allDayReferences = options.allowReference === true
      ? []
      : flat.flatMap(({ row, textKeys }) => textKeys.map(key => row.reference?.cells?.[key]).filter(Boolean));
    const comparable = [];
    const rowFeedback = flat.map(({ sec, row, textKeys }) => {
      const cellMap = rows?.[row.index] && typeof rows[row.index] === "object" && !Array.isArray(rows[row.index])
        ? rows[row.index] : {};
      const issues = [];
      const colIssues = {};
      for (const col of sec.columns) {
        const value = cellMap[col.key];
        const msg = col.type === "text" && allDayReferences.length && resembles(value, allDayReferences, 12, 0.55)
          ? "检测到照抄了「本行参考答案」，请看懂思路后结合你自己的实测操作与读数改写"
          : validateStructuredCell(col, value, cellMap, forbidden);
        if (msg) {
          issues.push(msg);
          colIssues[col.key] = msg;
        }
      }
      const feedback = { index: row.index, sectionId: sec.id, label: row.label, ok: !issues.length, issues, colIssues, rowIssue: "" };
      const chars = normalizeCopyText(textKeys.map(key => str(cellMap[key])).join(""));
      const joined = chars.join("");
      if (chars.length >= 10 && row.topicKeywords?.length && !row.topicKeywords.some(key => joined.includes(normalizeCopyText(key).join("")))) {
        feedback.rowIssue = "内容偏离本行主题（" + row.label + "）：请围绕「" + (row.topicHint || row.label) + "」来写，不要答非所问";
      }
      if (chars.length >= 15) comparable.push({ feedback, joined, pairs: pairs(chars) });
      return feedback;
    });

    function flagDuplicate(current, other) {
      const message = "检测到与「" + other.label + "」内容高度重复，每行必须填写各自独立的测试内容，不能复制同一段话凑行";
      current.rowIssue = [current.rowIssue, message].filter(Boolean).join("；");
    }
    for (let i = 0; i < comparable.length; i++) {
      const a = comparable[i];
      for (let j = i + 1; j < comparable.length; j++) {
        const b = comparable[j];
        const { jaccard, overlap } = similarity(a.pairs, b.pairs);
        if (a.joined === b.joined || jaccard >= 0.72 || overlap >= 0.85) {
          flagDuplicate(a.feedback, b.feedback);
          flagDuplicate(b.feedback, a.feedback);
        }
      }
    }
    for (const feedback of rowFeedback) {
      if (feedback.rowIssue) {
        feedback.issues.push(feedback.rowIssue);
        feedback.ok = false;
      }
    }
    const passedCount = rowFeedback.filter(r => r.ok).length;
    const totalCount = rowFeedback.length;
    return {
      ok: totalCount > 0 && passedCount === totalCount,
      passedCount,
      totalCount,
      rowFeedback,
      summary: "真实岗位多列质检通过 " + passedCount + " / " + totalCount + " 行"
    };
  }

  const api = { validateWorksheet, validateStructuredWorksheet, canUnlockRowReference, validateDeskEntry, TRIAGE_BANK, gradeTriage, buildPortfolioMarkdown };
  if (typeof module !== "undefined") module.exports = api; else root.QAQuality = api;
})(globalThis);
