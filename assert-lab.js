(function (root) {
  "use strict";
  const commonJS = typeof module !== "undefined";
  const lab = commonJS ? require("./lab.js") : root.GameLab;
  const STEPS = Object.freeze(["start", "step", "step25", "coin", "hit", "pause", "buy", "setBalance", "setOnline"]);
  const FIELDS = Object.freeze(["mode", "distance", "speed", "hp", "coins", "balance", "items"]);
  const OPS = Object.freeze(["===", "!==", ">=", "<="]);
  // steps 接受动作名或 { action, arg }。field、op、expected 放在用例顶层。
  const PRESETS = [
    { id: "speed24", name: "24 m 尚未加速", steps: ["start", ...Array(24).fill("step")], field: "speed", op: "===", expected: 10 },
    { id: "speed25", name: "25 m 精确加速", steps: ["start", "step25"], field: "speed", op: "===", expected: 10.2 },
    { id: "offline", name: "断线购买不扣款", steps: [{ action: "setBalance", arg: 10 }, { action: "setOnline", arg: false }, "buy"], field: "balance", op: "===", expected: 10 },
    { id: "paused", name: "暂停时禁止拾币", steps: ["start", "pause", "coin"], field: "coins", op: "===", expected: 0 },
    { id: "wrong25", name: "故意写错 25 m 的预期速度", steps: ["start", "step25"], field: "speed", op: "===", expected: 10.5 }
  ];

  function actionOf(step) {
    return typeof step === "string" ? step : step?.action;
  }

  function invalid(t) {
    if (!Array.isArray(t.steps)) return "步骤必须为数组";
    for (const step of t.steps) {
      const action = actionOf(step);
      if (!STEPS.includes(action)) return "步骤不在动作白名单中";
      if (action === "setBalance" && !(Number.isInteger(step.arg) && step.arg >= 0 && step.arg <= 999)) return "余额必须是 0 至 999 的整数";
      if (action === "setOnline" && typeof step.arg !== "boolean") return "在线状态必须是布尔值";
    }
    if (!FIELDS.includes(t.field)) return "断言字段不在白名单中";
    if (!OPS.includes(t.op)) return "比较符不在白名单中";
    if (t.field === "mode" ? typeof t.expected !== "string" : !Number.isFinite(t.expected)) return "预期值类型与字段不符";
    return "";
  }

  function execute(t, build) {
    const { id = "", name = "", field = "", op = "", expected = null } = t;
    const result = { id, name, ok: false, field, op, expected, actual: null, message: "", setupSummary: "" };
    result.message = invalid(t);
    if (!["stable", "a", "b", "c"].includes(build)) result.message = "未知构建";
    if (result.message) return result;
    const state = lab.fresh();
    let online = true;
    const log = [];
    for (const step of t.steps) {
      const action = actionOf(step);
      if (action === "setBalance") {
        state.balance = step.arg;
        log.push("设置余额 " + step.arg);
      } else if (action === "setOnline") {
        online = step.arg;
        log.push(online ? "设为联网" : "设为断线");
      } else {
        log.push(lab.labels[action] + "：" + lab.move(state, action, build, online));
      }
    }
    result.setupSummary = log.join(" → ") || "初始状态";
    const actual = state[field];
    result.actual = actual;
    switch (op) {
      case "===": result.ok = actual === expected; break;
      case "!==": result.ok = actual !== expected; break;
      case ">=": result.ok = actual >= expected; break;
      case "<=": result.ok = actual <= expected; break;
    }
    result.message = (result.ok ? "通过" : "失败") + "：" + field + " 实际 " + actual + "，预期 " + op + " " + expected;
    return result;
  }

  function runSuite(cases, build = "stable") {
    const results = Array.from(cases, t => execute(t ?? {}, build));
    const passed = results.filter(r => r.ok).length;
    return { build, total: results.length, passed, failed: results.length - passed, results };
  }
  function runCase(testCase, build = "stable") { return runSuite([testCase], build); }

  function literal(value, python) {
    if (python && typeof value === "boolean") return value ? "True" : "False";
    return JSON.stringify(value).replace(/[\u007f-\uffff]/g, ch =>
      "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
  }

  function exportScript(cases, target) {
    if (!["utf", "airtest"].includes(target)) throw new RangeError("请选择 utf 或 airtest");
    const py = target === "airtest";
    const heading = "基于当前断言导出的教学脚本骨架";
    const lines = py ? [
      "# " + heading, "import unittest", "from airtest.core.api import auto_setup",
      "from poco.drivers.unity3d import UnityPoco", "", "class GameChecks(unittest.TestCase):",
      "    def setUp(self):", "        auto_setup(__file__)", "        self.poco = UnityPoco()",
      "        self.reset_game() # 接入工程，重置游戏、余额、道具及联网状态", "",
      "    def reset_game(self):", "        raise NotImplementedError",
      "    def apply(self, action, arg=None):", "        raise NotImplementedError",
      "    def read(self, field):", "        raise NotImplementedError"
    ] : [
      "// " + heading, "using NUnit.Framework;", "", "// 在具体测试夹具中实现三个工程适配方法。",
      "public abstract class GameChecks", "{", "    [SetUp] public abstract void ResetGame();",
      "    protected abstract void Apply(string action, object arg = null);",
      "    protected abstract object Read(string field);"
    ];
    const comparisons = py ? ["assertEqual", "assertNotEqual", "assertGreaterEqual", "assertLessEqual"] :
      ["EqualTo", "Not.EqualTo", "GreaterThanOrEqualTo", "LessThanOrEqualTo"];
    cases.forEach((t, i) => {
      const error = invalid(t ?? {});
      if (error) throw new TypeError("用例 " + (i + 1) + "：" + error);
      lines.push("", py ? "    def test_case_" + (i + 1) + "(self):" : "    [Test] public void Case" + (i + 1) + "() {");
      for (const step of t.steps) {
        const action = actionOf(step);
        const args = [literal(action, py)];
        if (["setBalance", "setOnline"].includes(action)) args.push(literal(step.arg, py));
        lines.push("        " + (py ? "self.apply(" : "Apply(") + args.join(", ") + (py ? ")" : ");"));
      }
      const op = comparisons[OPS.indexOf(t.op)];
      const field = literal(t.field, py), expected = literal(t.expected, py);
      lines.push(py ? "        self." + op + "(self.read(" + field + "), " + expected + ")" :
        "        Assert.That(Read(" + field + "), Is." + op + "(" + expected + "));");
      if (!py) lines.push("    }");
    });
    lines.push(py ? "\nif __name__ == '__main__':\n    unittest.main()" : "}");
    return lines.join("\n") + "\n";
  }

  const api = { STEPS, FIELDS, OPS, PRESETS, runCase, runSuite, exportScript };
  if (commonJS) module.exports = api; else root.QAAssertLab = api;
})(globalThis);
