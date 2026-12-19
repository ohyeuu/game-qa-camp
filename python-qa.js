(function (root) {
  "use strict";

  const sim = `class GameRunnerSim:
    """站内稳定版的本机模拟。每条测试创建新实例，重开一局只保留资产和联网设置。"""

    def __init__(self):
        self.balance = self.items = 0
        self.online = True
        self.reset_round("待开始")

    def reset_round(self, mode):
        self.mode = mode
        self.distance = self.coins = 0
        self.speed = 10
        self.hp = 3

    def apply(self, action, arg=None):
        if action == "setBalance":
            self.balance = arg
        elif action == "setOnline":
            self.online = arg
        elif action == "start":
            self.reset_round("运行中")
        elif action == "buy":
            if self.online and self.balance >= 10:
                self.balance -= 10
                self.items += 1
        elif action == "pause":
            if self.mode == "运行中":
                self.mode = "暂停"
            elif self.mode == "暂停":
                self.mode = "运行中"
        elif self.mode == "运行中":
            if action in ("step", "step25"):
                self.distance += 1 if action == "step" else 25
                # 用整米分段计算，恰好到 25 m 时就切换速度档位。
                self.speed = (100 + 2 * (self.distance // 25)) / 10
            elif action == "coin":
                self.coins += 1
                self.balance += 1
            elif action == "hit":
                self.hp -= 1
                if self.hp == 0:
                    self.mode = "结算"

    def read(self, field):
        return getattr(self, field)
`;

  const boundsCode = `import pytest


${sim}

@pytest.fixture
def game():
    # 函数级夹具重置所有资产，参数化的每一行都从同一初态开始。
    runner = GameRunnerSim()
    runner.apply("start")
    return runner


@pytest.mark.parametrize("meters, expected", [(24, 10), (25, 10.2), (26, 10.2)])
def test_speed_boundary(game, meters, expected):
    for _ in range(meters):
        game.apply("step")
    assert game.distance == meters
    assert game.speed == pytest.approx(expected)


def test_pause_and_resume(game):
    game.apply("pause")
    game.apply("step")
    game.apply("coin")
    assert (game.mode, game.distance, game.coins) == ("暂停", 0, 0)
    game.apply("pause")
    game.apply("step")
    assert (game.mode, game.distance) == ("运行中", 1)


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-q"]))
`;

  const logCode = String.raw`import json
import math
import re
import sys
from pathlib import Path


CRASH = re.compile(r"\b(?:NullReferenceException|FATAL\s+EXCEPTION)\b", re.I)
FRAME = re.compile(r"\bframe(?:_time)?\s*[=:]\s*(\d+(?:\.\d+)?)\s*ms\b", re.I)
SAMPLE = """frame=12ms
frame=16.67ms
frame_time: 31.4ms
order_id=A17 NullReferenceException: HUD
order_id=B21 FATAL EXCEPTION: RenderThread"""


def summarize(lines):
    crashes, frames = [], []
    for line_no, line in enumerate(lines, 1):
        if CRASH.search(line):
            # 保留原文和行号，可回查线程、订单号与堆栈。
            crashes.append({"line": line_no, "message": line.strip()})
        frames.extend(float(value) for value in FRAME.findall(line))
    frames.sort()
    # 最近秩 P95：升序后取第 ceil(0.95*N) 项。无样本时报告 null。
    return {
        "crashes": crashes,
        "frames": len(frames),
        "over_16_67ms": sum(ms > 16.67 for ms in frames),
        "p95_ms": frames[math.ceil(0.95 * len(frames)) - 1] if frames else None,
    }


if __name__ == "__main__":
    if len(sys.argv) > 1:
        with Path(sys.argv[1]).open(encoding="utf-8", errors="replace") as log:
            report = summarize(log)
    else:
        report = summarize(SAMPLE.splitlines())
    print(json.dumps(report, ensure_ascii=False, indent=2))
`;

  const airPage = `# 真机课：连接已打开 Unity QA 场景的 Android 设备，游戏须集成 Poco SDK。
# 将下列节点名映射到工程。QA_reset 恢复初态；每个动作结束并刷新 HUD 后，
# 面板将 QA_revision 的十进制文本递增 1（包括被拒绝的购买及重置）。
from contextlib import contextmanager
import os
import unittest

from airtest.core.api import auto_setup, snapshot, Template, touch, wait
from poco.drivers.unity3d import UnityPoco


class RunnerPageObject:
    def __init__(self, poco):
        self.poco = poco

    def node(self, name):
        node = self.poco("QA_" + name)
        node.wait_for_appearance(timeout=8)
        return node

    def read(self, field):
        text = self.node(field).get_text()
        if field == "mode":
            return text
        return float(text) if field == "speed" else int(text)

    def assets(self):
        return self.read("balance"), self.read("items")

    def command(self, button):
        revision = int(self.node("revision").get_text())
        # 控件树可见时按稳定名称定位。纯渲染购买按钮可配置同分辨率模板。
        template = os.environ.get("QA_BUY_TEMPLATE")
        if button == "buy" and template:
            touch(wait(Template(template), timeout=8))
        else:
            self.node(button).click()
        self.poco("QA_revision", text=str(revision + 1)).wait_for_appearance(timeout=8)

    def apply(self, action, arg=None):
        if action == "setBalance":
            self.node("balanceInput").set_text(str(arg))
        if action == "setOnline":
            self.command("online" if arg else "offline")
            self.online = arg
        elif action == "buy":
            before_balance, before_items = self.assets()
            self.command("buy")
            after_balance, after_items = self.assets()
            delta = after_balance - before_balance, after_items - before_items
            expected = (-10, 1) if self.online and before_balance >= 10 else (0, 0)
            assert delta == expected, f"购买资产差 {delta}，预期 {expected}"
        else:
            self.command(action)

    def reset(self):
        self.command("reset")
        self.online = True


@contextmanager
def checked_page():
    auto_setup(__file__, devices=[os.getenv("QA_DEVICE", "Android:///")], logdir=True)
    try:
        page = RunnerPageObject(UnityPoco())
        page.reset()
        yield page
    except Exception:
        # 断言失败、定位超时都截屏，重新抛出异常以便测试框架判红。
        snapshot()
        raise
`;

  const apiCode = `import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from uuid import uuid4

import pytest
import requests


@pytest.fixture
def shop_url():
    # 回环地址上的教学商店。每条用例独享账户和订单记录，无需游戏后端。
    assets = {"balance": 20, "items": 0}
    orders = set()

    class Shop(BaseHTTPRequestHandler):
        def reply(self, data):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(data).encode())

        def do_GET(self):
            if self.path != "/assets":
                return self.send_error(404)
            self.reply(assets)

        def do_POST(self):
            if self.path != "/buy":
                return self.send_error(404)
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            order_id = body["order_id"]
            if order_id in orders:
                code = "IDEMPOTENT_HIT"
            elif assets["balance"] < 10:
                code = "INSUFFICIENT_BALANCE"
            else:
                orders.add(order_id)
                assets["balance"] -= 10
                assets["items"] += 1
                code = "SUCCESS"
            self.reply({"order_id": order_id, "biz_code": code})

    with HTTPServer(("127.0.0.1", 0), Shop) as server:
        worker = Thread(target=server.serve_forever)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            worker.join()


def test_purchase_retry(shop_url):
    def assets():
        response = requests.get(shop_url + "/assets", timeout=3)
        response.raise_for_status()
        data = response.json()
        return data["balance"], data["items"]

    order_id = uuid4().hex  # 在循环外生成，两次投递同一笔逻辑订单。
    previous = assets()
    for code, delta in [("SUCCESS", (-10, 1)), ("IDEMPOTENT_HIT", (0, 0))]:
        reply = requests.post(shop_url + "/buy", json={"order_id": order_id}, timeout=3)
        assert reply.status_code == 200
        assert reply.json()["order_id"] == order_id
        assert reply.json()["biz_code"] == code
        current = assets()
        assert (current[0] - previous[0], current[1] - previous[1]) == delta
        previous = current


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-q"]))
`;

  const LESSONS = [
    {
      id: "pytest_bounds", title: "用 pytest 参数化测速度边界与暂停状态",
      jobTag: "玩法功能测试 / Python 自动化", summary: "在本机模拟跑酷规则，用同一条断言检查 24、25、26 米，再验证暂停和恢复。",
      whenToUse: "策划调整加速阈值或暂停逻辑后，用 Python 和 pytest 回归；无需游戏客户端。",
      pitfalls: ["只测阈值之后会漏掉延迟一米才加速的错误。", "复用上一行的里程会破坏边界前置条件。"],
      commands: ["python -m pytest -q test_bounds.py"], code: boundsCode
    },
    {
      id: "log_perf_parser", title: "从崩溃日志和帧耗时还原现场",
      jobTag: "客户端稳定性 / 性能测试", summary: "保留异常所在行，统计超过 16.67 ms 的帧数，并计算最近秩 P95。",
      whenToUse: "本机用 Python 标准库分析采集的 UTF-8 日志；无日志文件时运行内置样本。",
      pitfalls: ["等于 16.67 ms 的帧不计入超预算。", "空样本无法计算分位数，写成 0 会掩盖采集失败。"],
      commands: ["python log_perf.py", "python log_perf.py game.log"], code: logCode
    },
    {
      id: "airtest_poco_ui", title: "用 Airtest 和 Poco 验证真机商店购买",
      jobTag: "Unity 手游 / UI 自动化", summary: "Page Object 封装控件等待、购买和资产回读，失败时截图并保留异常。",
      whenToUse: "需要 Airtest、pocoui、Android 设备和接入 Poco SDK 的 Unity 测试场景。先按脚本映射 QA 面板节点，再运行。",
      pitfalls: ["优先用 UnityPoco 控件树定位；没有节点的纯渲染按钮可设置 QA_BUY_TEMPLATE 指向截图模板。", "按钮出现和资产刷新是两个时点，按提交序号等待刷新完成再读余额。"],
      commands: ["python test_shop_ui.py"], code: airPage + `

class ShopChecks(unittest.TestCase):
    def test_buy_at_ten(self):
        with checked_page() as page:
            page.apply("setBalance", 10)
            self.assertEqual(page.assets(), (10, 0))
            page.apply("buy")
            self.assertEqual(page.assets(), (0, 1))


if __name__ == "__main__":
    unittest.main(verbosity=2)
`
    },
    {
      id: "api_idempotency", title: "用 requests 和 pytest 验证商店订单幂等",
      jobTag: "服务端接口 / 交易一致性", summary: "固定订单号重试，通过 HTTP 状态、业务码和两次独立的资产差判断是否重复扣款或发货。",
      whenToUse: "本机已具备 requests 和 pytest 时可直接启动临时回环商店；夹具自动释放端口，无需账号或客户端。",
      pitfalls: ["HTTP 200 也可能表示余额不足。", "重试时换订单号会触发第二笔合法购买。", "只看最终余额会漏掉重复发货。"],
      commands: ["python -m pytest -q test_shop_api.py"], code: apiCode
    }
  ];

  const CHALLENGES = [
    {
      id: "speed_edges", lessonId: "pytest_bounds", title: "精确到哪一米才加速？",
      prompt: "一次 25 米的检查通过了。怎样同时捕捉提前或延后加速，并容忍浮点舍入？",
      buggyCode: 'def test_speed(game):\n    game.apply("step25")\n    assert game.speed == 10.2',
      options: [
        { id: "round", label: "取整后只检查 25 米", codeFix: "assert int(game.speed) == 10" },
        { id: "edges", label: "独立检查阈值前、阈值和阈值后", codeFix: '@pytest.mark.parametrize("m,s", [(24,10), (25,10.2), (26,10.2)])\ndef test_speed(game, m, s):\n    for _ in range(m):\n        game.apply("step")\n    assert game.speed == pytest.approx(s)' }
      ], answerId: "edges", explanation: "函数级 game 夹具让每组从零米出发。三点覆盖加速档位的切换时机，approx 处理微小舍入误差。"
    },
    {
      id: "wait_node", lessonId: "airtest_poco_ui", title: "低帧率设备总是点空",
      prompt: "面板异步出现。哪种修复能在面板就绪时立即继续，并在超时后报告失败？",
      buggyCode: 'time.sleep(2)\npoco("QA_buy").click()',
      options: [
        { id: "wait", label: "等待目标节点出现", codeFix: 'buy = poco("QA_buy")\nbuy.wait_for_appearance(timeout=8)\nbuy.click()' },
        { id: "longer", label: "延长固定等待", codeFix: 'time.sleep(8)\npoco("QA_buy").click()' }
      ], answerId: "wait", explanation: "条件等待随设备加载速度返回；超时会抛出异常，可保留失败现场。"
    },
    {
      id: "business_result", lessonId: "api_idempotency", title: "购买失败，接口用例却通过",
      prompt: "已记录购买前后资产。哪条检查能识别 HTTP 200 中的业务拒绝、错误扣款和漏发货？",
      buggyCode: "assert reply.status_code == 200",
      options: [
        { id: "json", label: "额外检查 JSON 非空", codeFix: "assert reply.status_code == 200 and reply.json()" },
        { id: "assets", label: "核对业务结果和资产增量", codeFix: 'assert reply.status_code == 200\nassert reply.json()["biz_code"] == "SUCCESS"\nassert (after["balance"] - before["balance"], after["items"] - before["items"]) == (-10, 1)' }
      ], answerId: "assets", explanation: "成功订单需要业务码 SUCCESS，且账户实扣 10、库存实增 1。分开断言能指出失败层次。"
    },
    {
      id: "retry_order", lessonId: "api_idempotency", title: "重试后为什么扣了两次？",
      prompt: "商品允许连续购买。怎样只重放同一订单，检查第二次没有资产变化？",
      buggyCode: "for _ in range(2):\n    buy(uuid4().hex)",
      options: [
        { id: "reuse", label: "重用首次下单的订单号", codeFix: 'order_id = uuid4().hex\nassert buy(order_id)["biz_code"] == "SUCCESS"\nafter_first = assets()\nassert buy(order_id)["biz_code"] == "IDEMPOTENT_HIT"\nassert assets() == after_first' },
        { id: "fresh", label: "重试时换一个新的订单号", codeFix: "first = buy(uuid4().hex)\nretry = buy(uuid4().hex)" }
      ], answerId: "reuse", explanation: "服务端按订单号去重。保存首次成功后的余额和库存，就能发现重放导致的第二次扣款或发货。"
    },
    {
      id: "false_green", lessonId: "airtest_poco_ui", title: "库存错误却显示绿色",
      prompt: "怎样让定位异常或库存错误都留下截图，并使测试报告失败？",
      buggyCode: 'print(page.read("items"))',
      options: [
        { id: "print", label: "打印失败信息并截图", codeFix: 'if page.read("items") != 1:\n    print("库存不符")\n    snapshot()' },
        { id: "raise", label: "断言、截图并重新抛出异常", codeFix: 'try:\n    assert page.read("items") == 1\nexcept Exception:\n    snapshot()\n    raise' }
      ], answerId: "raise", explanation: "输出日志本身不会判红。让失败继续传给测试框架，截图用于复查当时的页面。"
    },
    {
      id: "log_context", lessonId: "log_perf_parser", title: "交错订单中的崩溃属于谁？",
      prompt: "每行都有 order_id。只提取订单 A1 的异常，同时兼容大小写，避免误收 A10。",
      buggyCode: 'hits = [line for line in lines if "FATAL EXCEPTION" in line]',
      options: [
        { id: "upper", label: "统一大写后保留全部异常行", codeFix: 'hits = [line for line in lines if "FATAL EXCEPTION" in line.upper()]' },
        { id: "correlate", label: "提取订单字段并匹配异常类型", codeFix: String.raw`crash = re.compile(r"\b(?:FATAL\s+EXCEPTION|NullReferenceException)\b", re.I)
hits = []
for line in lines:
    order = re.search(r"\border_id=([^\s,;]+)", line)
    if order and order.group(1) == "A1" and crash.search(line):
        hits.append(line)` }
      ], answerId: "correlate", explanation: "异常名忽略大小写，订单号按完整字段精确比较，交错输出时仍能保留正确的现场。"
    }
  ];

  function gradeChallenge(challengeId, selectedOptionId) {
    const question = CHALLENGES.find(q => q.id === challengeId);
    if (!question) return { ok: false, feedback: "找不到这道题。", explanation: "请检查题目编号。" };
    const ok = selectedOptionId === question.answerId;
    return { ok, feedback: ok ? "回答正确。" : "该选项未解决题中的故障。", explanation: question.explanation };
  }

  function auditUserScript(rawCode) {
    const raw = typeof rawCode === "string" ? rawCode.trim() : "";
    // 屏蔽注释和字符串，保留换行，避免把教学注释、日志或文档字符串当成测试。
    const tokens = /("""|''')(?:(?!\1)[^\\]|\\[\s\S])*(?:\1|$)|"(?:[^"\\\n]|\\[\s\S])*(?:"|$)|'(?:[^'\\\n]|\\[\s\S])*(?:'|$)|#[^\n]*/gm;
    const code = raw.replace(tokens, token => token.replace(/[^\n]/g, " "));
    const issues = [], tips = [];
    let score = 100;
    function flag(points, issue, tip) {
      score -= points;
      issues.push(issue);
      tips.push(tip);
    }
    if (raw.length < 30)
      flag(30, "脚本为空或不足 30 个字符。", "补全前置条件、动作和可核对的结果。");
    if (!/^[ \t]*(?:async\s+)?def[ \t]+test_\p{ID_Continue}*\s*\(/mu.test(code))
      flag(25, "缺少 def test_ 测试函数。", "将回归步骤放入 pytest 能收集的 test_ 函数。");
    if (!/\bassert\b|\bassert(?:Equal|NotEqual|GreaterEqual|LessEqual|AlmostEqual|True|False|Raises)\s*\(/.test(code))
      flag(25, "缺少 assert 或 assertEqual 等断言。", "把实读数值与预期比较，使错误能够判红。");
    if (/\btime\s*\.\s*sleep\s*\(/.test(code))
      flag(15, "检测到 time.sleep 硬等待。", "使用 wait_for_appearance 或带超时的条件轮询。");
    if (/\bexcept\s*:/.test(code))
      flag(15, "裸 except: 可能吞掉异常。", "捕获具体异常，记录现场并重新抛出。");
    const decimal = /(?:\d[\d_]*\.[\d_]*|\.\d[\d_]*)(?:e[+-]?\d+)?|\d[\d_]*e[+-]?\d+/i.source;
    const directFloat = new RegExp("==\\s*[+-]?(?:" + decimal + ")|(?:^|[^\\w.])(?:" + decimal + ")\\s*==", "im");
    if (directFloat.test(code))
      flag(10, "浮点数直接用 == 比较。", "速度或耗时可使用 pytest.approx 或明确的容差范围。");
    if (!/\b(?:setup\w*|fixture|reset\w*)\b/i.test(code))
      flag(10, "未发现测试夹具或重置步骤，状态可能跨用例污染。", "使用函数级 fixture、setUp 或 reset 重建初态。");
    return { ok: issues.length === 0, score: Math.max(0, score), issues, tips };
  }

  // 独立加载本模块时也能生成脚本。动作、参数范围和比较规则与 QAAssertLab 对齐。
  const steps = ["start", "step", "step25", "coin", "hit", "pause", "buy", "setBalance", "setOnline"];
  const fields = ["mode", "distance", "speed", "hp", "coins", "balance", "items"];
  const comparisons = new Map([
    ["===", "assertEqual"], ["!==", "assertNotEqual"], [">=", "assertGreaterEqual"], ["<=", "assertLessEqual"]
  ]);
  const demoCases = [
    { name: "25 m 精确加速", steps: ["start", "step25"], field: "speed", op: "===", expected: 10.2 },
    { name: "反例：故意写错 25 m 的预期速度", steps: ["start", "step25"], field: "speed", op: "===", expected: 10.5 }
  ];

  function literal(value) {
    if (typeof value === "boolean") return value ? "True" : "False";
    return JSON.stringify(value);
  }

  function caseMethods(cases, airtest) {
    if (!Array.isArray(cases)) throw new TypeError("用例必须为数组");
    return Array.from(cases, (entry, index) => {
      const { steps: actions, field, op, expected, name } = entry || {};
      function invalid(reason) { throw new TypeError("用例 " + (index + 1) + "：" + reason); }
      if (!Array.isArray(actions)) invalid("步骤必须为数组");
      if (!fields.includes(field)) invalid("断言字段不在白名单中");
      if (!comparisons.has(op)) invalid("比较符不在白名单中");
      if (field === "mode" ? typeof expected !== "string" : !Number.isFinite(expected)) invalid("预期值类型与字段不符");
      const lines = ["    def test_case_" + (index + 1) + "(self):"];
      if (typeof name === "string") lines.push("        " + literal(name));
      lines.push(airtest ? "        with checked_page() as game:" : "        game = GameRunnerSim()");
      const indent = airtest ? "            " : "        ";
      for (const step of actions) {
        const action = typeof step === "string" ? step : step?.action;
        if (!steps.includes(action)) invalid("步骤不在动作白名单中");
        const args = [literal(action)];
        if (action === "setBalance" || action === "setOnline") {
          const arg = step.arg;
          if (action === "setBalance" && !(Number.isInteger(arg) && arg >= 0 && arg <= 999)) invalid("余额必须是 0 至 999 的整数");
          if (action === "setOnline" && typeof arg !== "boolean") invalid("在线状态必须是布尔值");
          args.push(literal(arg));
        }
        lines.push(indent + "game.apply(" + args.join(", ") + ")");
      }
      lines.push(indent + "self." + comparisons.get(op) + "(game.read(" + literal(field) + "), " + literal(expected) + ")");
      return lines.join("\n");
    }).join("\n\n") || "    pass";
  }

  const main = '\n\n\nif __name__ == "__main__":\n    unittest.main(verbosity=2)\n';

  function generateRunnablePytest(assertCases = demoCases) {
    return "# 本机模拟，无需游戏客户端。运行 python test_game_qa.py 或 python -m pytest -q test_game_qa.py。\n" +
      "import unittest\n\n\n" + sim + "\n\nclass GameChecks(unittest.TestCase):\n" + caseMethods(assertCases, false) + main;
  }

  function generateAirtestSuite(assertCases) {
    return airPage + "\n\nclass DeviceChecks(unittest.TestCase):\n" + caseMethods(assertCases, true) + main;
  }

  const api = { LESSONS, CHALLENGES, gradeChallenge, auditUserScript, generateRunnablePytest, generateAirtestSuite };
  if (typeof module !== "undefined") module.exports = api; else root.QAPythonLab = api;
})(globalThis);
