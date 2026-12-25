(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) {
    let ws = null;
    try { ws = require("./qa-worksheets.js"); } catch {}
    module.exports = factory(ws);
  } else if (typeof define === "function" && define.amd) {
    define([], function () { return factory(root.QAWorksheets || null); });
  } else {
    root.QACloudSync = factory(root.QAWorksheets || null);
  }
})(globalThis, function (injectedWorksheets) {
  "use strict";

  function getWorksheets() {
    return globalThis.QAWorksheets || injectedWorksheets || null;
  }

  const SYNC_FILENAME = "qa-camp-cloud-sync-v1.json";
  const CONFIG_KEY = "qa-camp-cloud-auth-v1";
  const SYNC_FORMAT = "qa-camp-cloud-v1";
  const PREFIX = "qa-camp-v1/";
  const GISTS = "https://api.github.com/gists";
  const NETWORK_MESSAGE = "无法连接 GitHub（请检查网络或代理），本地学习进度未受任何影响。";
  const SENSITIVE = /token|secret|auth|cloud-auth/i;
  const DICTIONARIES = new Set([
    "triage-v1", "py-challenges-v1", "interview-drills-v1", "ai-audit-v1",
    "ai-npc-v1", "ai-sec-v1", "logcat-progress-v1", "theory-checks-v1", "sandbox-done-v1"
  ]);
  const DESK_PREFIX = { cases: "TC-", bugs: "BUG-", handoff: "LOG-" };
  const LOGCAT_SOLUTIONS = {
    stable: { answer: 1, lines: [1] },
    a: { answer: 0, lines: [1] },
    b: { answer: 2, lines: [1, 2] },
    c: { answer: 1, lines: [0, 1] }
  };

  class SyncError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  function isRecord(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === null || proto === Object.prototype;
  }

  function clean(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function configFields(value) {
    const data = isRecord(value) ? value : {};
    const cfg = {
      token: clean(data.token), gistId: clean(data.gistId),
      lastSyncedAt: clean(data.lastSyncedAt), lastRemoteUpdatedAt: clean(data.lastRemoteUpdatedAt),
      deviceLabel: clean(data.deviceLabel)
    };
    const ver = clean(data.lastRemoteVersion);
    if (ver) cfg.lastRemoteVersion = ver;
    return cfg;
  }

  function loadConfig(storage) {
    try {
      return configFields(JSON.parse((storage ?? globalThis.localStorage).getItem(CONFIG_KEY)));
    } catch {
      return configFields(null);
    }
  }

  function saveConfig(patch, storage) {
    try {
      const config = configFields({ ...loadConfig(storage), ...patch });
      (storage ?? globalThis.localStorage).setItem(CONFIG_KEY, JSON.stringify(config));
      return config;
    } catch {
      return null;
    }
  }

  function clearConfig(storage = globalThis.localStorage) {
    try {
      storage.removeItem(CONFIG_KEY);
      return true;
    } catch {
      return false;
    }
  }

  function snapshotKeys(prefix, storage) {
    const snapshot = new Map();
    for (let i = 0; i < storage.length; i++) {
      const full = storage.key(i);
      if (full !== null && full.startsWith(prefix)) {
        snapshot.set(full.slice(prefix.length), storage.getItem(full));
      }
    }
    return snapshot;
  }

  function collectLocalKeys(prefix = PREFIX, storage = globalThis.localStorage, tempMap) {
    const keys = snapshotKeys(prefix, storage);
    if (tempMap instanceof Map) {
      for (const [key, value] of tempMap) {
        if (typeof key === "string" && !SENSITIVE.test(key)) keys.set(key, JSON.stringify(value));
      }
    }
    return Object.fromEntries([...keys].filter(([key, raw]) => !SENSITIVE.test(key) && typeof raw === "string"));
  }

  function invalidData() {
    return new SyncError("INVALID_DATA", "云端存档格式不对，无法合并。请检查上传的学习进度。");
  }

  function parseRecord(raw) {
    let value;
    try { value = JSON.parse(raw); } catch { throw invalidData(); }
    if (!isRecord(value)) throw invalidData();
    return value;
  }

  function completedDays(raw) {
    let days;
    try { days = JSON.parse(raw); } catch { days = null; }
    if (!Array.isArray(days)) {
      throw new SyncError("INVALID_DATA", "已完成天数的格式不对，应该是一个数组。本地记录没有改动。");
    }
    return days;
  }

  function sameTicket(a, b) {
    const uidA = clean(a?.uid), uidB = clean(b?.uid);
    if (uidA && uidB) return uidA === uidB;
    const createdA = clean(a?.created), createdB = clean(b?.created);
    if (createdA && createdB) return createdA === createdB;
    if (uidA || uidB || createdA || createdB) return false;
    return a?.id != null && a.id === b?.id;
  }

  function mergeTicket(existing, incoming) {
    const before = existing.history?.length ?? 0;
    const after = incoming.history?.length ?? 0;
    const updA = Date.parse(existing.updatedAt || "");
    const updB = Date.parse(incoming.updatedAt || "");
    const existingNewer = (Number.isFinite(updA) && Number.isFinite(updB) && updA > updB) ||
      (Number.isFinite(updA) && !Number.isFinite(updB));
    const incomingNewer = (Number.isFinite(updA) && Number.isFinite(updB) && updB > updA) ||
      (!Number.isFinite(updA) && Number.isFinite(updB));
    let contentWinner;
    if (existingNewer) contentWinner = existing;
    else if (incomingNewer) contentWinner = incoming;
    else if (before > after) contentWinner = existing;
    else contentWinner = incoming;
    const contentOther = contentWinner === existing ? incoming : existing;
    const merged = { ...contentOther, ...contentWinner, id: existing.id };
    for (const [k, v] of Object.entries(contentOther)) {
      if (k === "id" || k === "status" || k === "history" || k === "updatedAt") continue;
      if (!cellNonempty(merged[k]) && cellNonempty(v)) merged[k] = v;
    }
    const flowWinner = before > after ? existing : (after > before ? incoming : contentWinner);
    if (Array.isArray(flowWinner.history)) merged.history = flowWinner.history;
    if (flowWinner.status != null) merged.status = flowWinner.status;
    if (Number.isFinite(updA) || Number.isFinite(updB)) {
      merged.updatedAt = (Number.isFinite(updA) && (!Number.isFinite(updB) || updA >= updB)) ? existing.updatedAt : incoming.updatedAt;
    }
    return merged;
  }

  function allocateTicketId(bucket, preferredId, usedIds) {
    const idStr = String(preferredId);
    if (!usedIds.has(idStr)) return idStr;
    const match = idStr.match(/^([A-Za-z]+-)/);
    const pfx = match ? match[1] : (DESK_PREFIX[bucket] || "ID-");
    let maxNum = 0;
    for (const id of usedIds) {
      if (String(id).startsWith(pfx)) {
        const m = String(id).match(/-(\d+)$/);
        if (m) maxNum = Math.max(maxNum, Number(m[1]));
      }
    }
    let next = maxNum + 1;
    let candidate = pfx + String(next).padStart(2, "0");
    while (usedIds.has(candidate)) {
      next++;
      candidate = pfx + String(next).padStart(2, "0");
    }
    return candidate;
  }

  function mergeDesk(local, remote) {
    const result = { ...local, ...remote };
    for (const bucket of ["cases", "bugs", "handoff"]) {
      const merged = [];
      const usedIds = new Set();
      if (Array.isArray(local[bucket])) {
        for (const item of local[bucket]) {
          if (item?.id == null) continue;
          const id = allocateTicketId(bucket, item.id, usedIds);
          usedIds.add(id);
          merged.push(id === item.id ? item : { ...item, id });
        }
      }
      if (Array.isArray(remote[bucket])) {
        for (const item of remote[bucket]) {
          if (item?.id == null) continue;
          const idx = merged.findIndex(old => sameTicket(old, item));
          if (idx >= 0) {
            merged[idx] = mergeTicket(merged[idx], item);
          } else {
            const id = allocateTicketId(bucket, item.id, usedIds);
            usedIds.add(id);
            merged.push(id === item.id ? item : { ...item, id });
          }
        }
      }
      result[bucket] = merged;
    }
    return result;
  }

  function nonempty(value) {
    return Array.isArray(value) ? value.length > 0 : Boolean(clean(value));
  }

  function cellNonempty(value) {
    return typeof value === "string" ? value.trim().length > 0 : value != null && value !== "";
  }

  function rowHasContent(row) {
    if (Array.isArray(row)) return row.some(cellNonempty);
    if (isRecord(row)) return Object.values(row).some(cellNonempty);
    return cellNonempty(row);
  }

  function mergeRow(otherRow, prefRow, tieKeepLonger = false) {
    if (!rowHasContent(prefRow)) return rowHasContent(otherRow) ? otherRow : prefRow;
    if (!rowHasContent(otherRow)) return prefRow;
    const pickCell = (oCell, pCell) => {
      if (!cellNonempty(pCell)) return oCell ?? "";
      if (!cellNonempty(oCell)) return pCell;
      if (tieKeepLonger && typeof oCell === "string" && typeof pCell === "string" &&
          clean(oCell).length > clean(pCell).length) return oCell;
      return pCell;
    };
    if (Array.isArray(otherRow) && Array.isArray(prefRow)) {
      const len = Math.max(otherRow.length, prefRow.length);
      const out = [];
      for (let j = 0; j < len; j++) {
        out.push(pickCell(otherRow[j], prefRow[j]));
      }
      return out;
    }
    if (isRecord(otherRow) && isRecord(prefRow)) {
      const out = { ...otherRow };
      for (const [k, v] of Object.entries(prefRow)) {
        out[k] = pickCell(out[k], v);
      }
      return out;
    }
    return isRecord(prefRow) ? prefRow : (isRecord(otherRow) ? otherRow : prefRow);
  }

  function mergeRows(otherRows, prefRows, tieKeepLonger = false) {
    const oArr = Array.isArray(otherRows) ? otherRows : [];
    const pArr = Array.isArray(prefRows) ? prefRows : [];
    if (!pArr.length) return oArr;
    if (!oArr.length) return pArr;
    const len = Math.max(oArr.length, pArr.length);
    const out = [];
    for (let i = 0; i < len; i++) {
      if (i >= pArr.length) out.push(oArr[i]);
      else if (i >= oArr.length) out.push(pArr[i]);
      else out.push(mergeRow(oArr[i], pArr[i], tieKeepLonger));
    }
    return out;
  }

  function mergeAnswers(otherAns, prefAns, prefLocked) {
    const oArr = Array.isArray(otherAns) ? otherAns : [];
    const pArr = Array.isArray(prefAns) ? prefAns : [];
    if (prefLocked && pArr.some(cellNonempty)) return pArr;
    if (!pArr.length) return oArr;
    if (!oArr.length) return pArr;
    const len = Math.max(oArr.length, pArr.length);
    const out = [];
    for (let i = 0; i < len; i++) {
      out.push(cellNonempty(pArr[i]) ? pArr[i] : oArr[i]);
    }
    return out;
  }

  function sampleHasJudgment(sample) {
    return sample?.judgment === "pass" || sample?.judgment === "fail";
  }

  function sampleJudgmentCorrect(sample) {
    if (!sampleHasJudgment(sample)) return false;
    return sample.judgment === (sample.actual === sample.expected ? "pass" : "fail");
  }

  function mergeSamples(otherSamples, prefSamples) {
    const other = isRecord(otherSamples) ? otherSamples : {};
    const pref = isRecord(prefSamples) ? prefSamples : {};
    const merged = { ...other };
    for (const [k, pVal] of Object.entries(pref)) {
      const oVal = other[k];
      if (!isRecord(oVal) || !isRecord(pVal)) {
        merged[k] = pVal;
        continue;
      }
      if (sampleJudgmentCorrect(oVal) && !sampleJudgmentCorrect(pVal)) {
        merged[k] = oVal;
      } else if (sampleHasJudgment(oVal) && !sampleHasJudgment(pVal)) {
        merged[k] = { ...pVal, judgment: oVal.judgment };
      } else {
        merged[k] = pVal;
      }
    }
    return merged;
  }

  function convertLegacyRow(dayNum, rowIndex, legacyArr, sampleObjRow) {
    const a = String(legacyArr?.[0] ?? "");
    const b = String(legacyArr?.[1] ?? "");
    const ws = Number.isInteger(dayNum) ? getWorksheets() : null;
    const flat = ws?.getSchemaFlatRows?.(dayNum);
    const meta = Array.isArray(flat) ? flat[rowIndex] : null;
    if (meta?.section && meta?.row) {
      const mapped = typeof meta.row.legacyMap === "function" ? meta.row.legacyMap(a, b) : {};
      const cleanObj = {};
      for (const col of meta.section.columns) cleanObj[col.key] = String(mapped[col.key] ?? "");
      return cleanObj;
    }
    if (isRecord(sampleObjRow)) {
      const keys = Object.keys(sampleObjRow);
      const out = Object.fromEntries(keys.map(k => [k, ""]));
      if (keys[0]) out[keys[0]] = a;
      if (keys[1]) out[keys[1]] = b;
      return out;
    }
    return { colA: a, colB: b };
  }

  function alignCrossFormatRows(dayNum, rowsA, rowsB) {
    const arrA = Array.isArray(rowsA) ? rowsA : [];
    const arrB = Array.isArray(rowsB) ? rowsB : [];
    const hasArrA = arrA.some(Array.isArray), hasObjA = arrA.some(isRecord);
    const hasArrB = arrB.some(Array.isArray), hasObjB = arrB.some(isRecord);
    if (!((hasArrA && hasObjB) || (hasArrB && hasObjA))) {
      return { rowsA, rowsB, legacyBackup: null };
    }
    const sampleObj = [...arrA, ...arrB].find(isRecord) || null;
    const legacySource = hasArrA && arrA.some(r => Array.isArray(r) && rowHasContent(r)) ? arrA
      : (hasArrB && arrB.some(r => Array.isArray(r) && rowHasContent(r)) ? arrB : null);
    const legacyBackup = legacySource
      ? legacySource.map(r => Array.isArray(r) ? [String(r[0] ?? ""), String(r[1] ?? "")] : ["", ""])
      : null;
    const norm = list => list.map((r, idx) => Array.isArray(r) ? convertLegacyRow(dayNum, idx, r, sampleObj) : r);
    return {
      rowsA: Array.isArray(rowsA) ? norm(arrA) : rowsA,
      rowsB: Array.isArray(rowsB) ? norm(arrB) : rowsB,
      legacyBackup
    };
  }

  function mergeDay(local, remote, preferLocalDraft = false, dayNum = null, remoteRefTs = NaN) {
    const locTs = Date.parse(local.updatedAt || "");
    const remTs = Number.isFinite(Date.parse(remote.updatedAt || ""))
      ? Date.parse(remote.updatedAt) : remoteRefTs;
    const localNewer = (Number.isFinite(locTs) && Number.isFinite(remTs) && locTs > remTs) ||
      (Number.isFinite(locTs) && !Number.isFinite(remTs));
    const noTimestamps = !Number.isFinite(locTs) && !Number.isFinite(Date.parse(remote.updatedAt || "")) &&
      local.certified !== true && remote.certified !== true && !preferLocalDraft;
    const keepLocal = (local.certified === true && remote.certified !== true) ||
      ((preferLocalDraft || localNewer) && remote.certified !== true);
    const [other, preferred] = keepLocal ? [remote, local] : [local, remote];
    const result = { ...other, ...preferred };
    if (local.certified === true || remote.certified === true) result.certified = true;
    const aligned = alignCrossFormatRows(dayNum, other.rows, preferred.rows);
    if (Array.isArray(aligned.rowsA) || Array.isArray(aligned.rowsB)) {
      result.rows = mergeRows(aligned.rowsA, aligned.rowsB, noTimestamps);
    }
    if (Array.isArray(other.answers) || Array.isArray(preferred.answers)) {
      const prefLocked = preferred.certified === true && other.certified !== true;
      result.answers = mergeAnswers(other.answers, preferred.answers, prefLocked);
    }
    if (other.checked === true || preferred.checked === true) result.checked = true;
    if (other.quality === true || preferred.quality === true) result.quality = true;
    if (typeof other.tries === "number" || typeof preferred.tries === "number") {
      result.tries = Math.max(Number(other.tries) || 0, Number(preferred.tries) || 0);
    }
    for (const field of ["legacyRowsBackup", "evidence", "reflection", "followup", "extension"]) {
      if (!nonempty(preferred[field]) && nonempty(other[field])) {
        result[field] = other[field];
      } else if (noTimestamps && typeof other[field] === "string" && typeof preferred[field] === "string" &&
          clean(other[field]).length > clean(preferred[field]).length) {
        result[field] = other[field];
      }
    }
    if (!nonempty(result.legacyRowsBackup) && nonempty(aligned.legacyBackup)) {
      result.legacyRowsBackup = aligned.legacyBackup;
    }
    if (isRecord(other.samples) || isRecord(preferred.samples)) {
      result.samples = mergeSamples(other.samples, preferred.samples);
    }
    if (Array.isArray(other.judgments) || Array.isArray(preferred.judgments)) {
      result.judgments = mergeAnswers(other.judgments, preferred.judgments, false);
    }
    if (local.unlockedRows || remote.unlockedRows) {
      const unlocked = { ...(isRecord(other.unlockedRows) ? other.unlockedRows : {}) };
      for (const [k, v] of Object.entries(isRecord(preferred.unlockedRows) ? preferred.unlockedRows : {})) {
        unlocked[k] = Boolean(unlocked[k] || v);
      }
      result.unlockedRows = unlocked;
    }
    return result;
  }

  function passedLogcatRecord(id, record) {
    const sol = LOGCAT_SOLUTIONS[id];
    if (!sol || !record || typeof record !== "object") return false;
    if (record.answer !== sol.answer || !Array.isArray(record.lines)) return false;
    const selected = new Set(record.lines);
    return selected.size === sol.lines.length && sol.lines.every(line => selected.has(line));
  }

  function passed(key, id, record) {
    if (record?.ok === true || record?.score === 100) return true;
    if (key === "logcat-progress-v1") return passedLogcatRecord(id, record);
    return false;
  }

  function mergeDictionary(key, local, remote) {
    const result = { ...local, ...remote };
    const flags = key === "theory-checks-v1" || key === "sandbox-done-v1";
    for (const [id, old] of Object.entries(local)) {
      if (flags ? old === true : passed(key, id, old) && !passed(key, id, remote[id])) result[id] = old;
    }
    return result;
  }

  function examRank(attempt) {
    if (!isRecord(attempt)) return [0, 0, 0];
    if (attempt.result?.pass === true) {
      const score = (Number(attempt.result.objective) || 0) + (Number(attempt.result.self) || 0);
      return [3, score, Number(attempt.started) || 0];
    }
    if (isRecord(attempt.result)) {
      const score = (Number(attempt.result.objective) || 0) + (Number(attempt.result.self) || 0);
      return [2, score, Number(attempt.started) || 0];
    }
    const draftCount = isRecord(attempt.draft) ? Object.values(attempt.draft).filter(cellNonempty).length : 0;
    return [1, draftCount, Number(attempt.started) || 0];
  }

  function mergeExam(previous, raw) {
    let localVal = null, remoteVal = null;
    if (previous != null) {
      try { localVal = JSON.parse(previous); } catch { localVal = null; }
    }
    try { remoteVal = JSON.parse(raw); } catch { throw invalidData(); }
    if (remoteVal !== null && !isRecord(remoteVal)) throw invalidData();
    if (!isRecord(localVal)) return raw;
    if (!isRecord(remoteVal)) return previous;
    const [rL, sL, tL] = examRank(localVal);
    const [rR, sR, tR] = examRank(remoteVal);
    if (rL === 1 && rR === 1) {
      const [older, newer] = tL > tR ? [remoteVal, localVal] : [localVal, remoteVal];
      const mergedDraft = { ...(isRecord(older.draft) ? older.draft : {}) };
      for (const [k, v] of Object.entries(isRecord(newer.draft) ? newer.draft : {})) {
        if (cellNonempty(v) || !cellNonempty(mergedDraft[k])) mergedDraft[k] = v;
      }
      return JSON.stringify({ ...older, ...newer, draft: mergedDraft });
    }
    if (rL > rR || (rL === rR && sL > sR) || (rL === rR && sL === sR && tL > tR)) {
      return JSON.stringify(localVal);
    }
    return JSON.stringify(remoteVal);
  }

  const DEFAULT_PY_STARTER = [
    "import time",
    "",
    "def run_shop_check(game):",
    "    time.sleep(3)",
    "    try:",
    "        game.apply(\"step25\")",
    "        if game.speed == 10.2:",
    "            print(\"ok\")",
    "    except:",
    "        pass"
  ].join("\n");

  function isStarterPyDraft(code) {
    if (typeof code !== "string") return false;
    return code.replace(/\r\n/g, "\n").trim() === DEFAULT_PY_STARTER;
  }

  function mergeAssertCases(previous, raw) {
    let rem;
    try { rem = JSON.parse(raw); } catch { throw invalidData(); }
    if (!Array.isArray(rem)) throw invalidData();
    if (previous == null) return raw;
    let loc;
    try { loc = JSON.parse(previous); } catch { return raw; }
    if (!Array.isArray(loc)) return raw;
    const merged = [...loc];
    const indexById = new Map();
    const seenJson = new Set();
    merged.forEach((item, idx) => {
      if (item && typeof item === "object" && item.id != null && clean(String(item.id))) {
        indexById.set(String(item.id), idx);
      }
      seenJson.add(JSON.stringify(item));
    });
    for (const item of rem) {
      if (item && typeof item === "object" && item.id != null && clean(String(item.id))) {
        const key = String(item.id);
        if (indexById.has(key)) {
          merged[indexById.get(key)] = item;
        } else {
          indexById.set(key, merged.length);
          merged.push(item);
        }
      } else {
        const sig = JSON.stringify(item);
        if (!seenJson.has(sig)) {
          seenJson.add(sig);
          merged.push(item);
        }
      }
    }
    return JSON.stringify(merged);
  }

  function mergePyDraft(previous, raw, localAuditPassed, remoteAuditPassed) {
    let localCode, remoteCode;
    try { remoteCode = JSON.parse(raw); } catch { throw invalidData(); }
    if (typeof remoteCode !== "string") throw invalidData();
    if (previous == null) return raw;
    try { localCode = JSON.parse(previous); } catch { return raw; }
    if (typeof localCode !== "string") return raw;
    if (!clean(remoteCode) && clean(localCode)) return previous;
    if (localAuditPassed && !remoteAuditPassed && clean(localCode)) return previous;
    if (isStarterPyDraft(remoteCode) && clean(localCode) && !isStarterPyDraft(localCode)) return previous;
    return raw;
  }

  function mergeDay1Review(local, remote) {
    const keepLocal = local.submitted === true && remote.submitted !== true;
    const [other, preferred] = keepLocal ? [remote, local] : [local, remote];
    const values = { ...(isRecord(other.values) ? other.values : {}) };
    for (const [k, v] of Object.entries(isRecord(preferred.values) ? preferred.values : {})) {
      if (cellNonempty(v) || !cellNonempty(values[k])) values[k] = v;
    }
    return { ...other, ...preferred, submitted: Boolean(other.submitted || preferred.submitted), values };
  }

  function mergeValue(key, previous, raw, days, context) {
    if (key === "completed") {
      const allDays = [...completedDays(previous ?? "[]"), ...days];
      const valid = allDays.filter(n => Number.isInteger(n) && n >= 1 && n <= 30);
      return JSON.stringify([...new Set(valid)].sort((a, b) => a - b));
    }
    if (key === "py-audit-passed-v1") {
      return JSON.stringify(previous?.trim() === "true" || raw.trim() === "true");
    }
    if (key === "qa-exam-v2") {
      return mergeExam(previous, raw);
    }
    if (key === "py-draft-v1") {
      return mergePyDraft(previous, raw, context.localPyPassed, context.remotePyPassed);
    }
    if (key === "day1-review-v1") {
      return JSON.stringify(mergeDay1Review(parseRecord(previous ?? "{}"), parseRecord(raw)));
    }
    if (key === "day1-trace-v1") {
      let rem;
      try { rem = JSON.parse(raw); } catch { throw invalidData(); }
      if (!Array.isArray(rem)) throw invalidData();
      if (previous) {
        try {
          const loc = JSON.parse(previous);
          if (Array.isArray(loc) && (loc.length > rem.length || (loc.length >= 4 && context.localDay1Submitted && !context.remoteDay1Submitted))) {
            return previous;
          }
        } catch {}
      }
      return raw;
    }
    if (key === "assert-cases-v1") {
      return mergeAssertCases(previous, raw);
    }
    if (key === "assert-last-v1") {
      let rem;
      try { rem = JSON.parse(raw); } catch { throw invalidData(); }
      if (previous) {
        try {
          const loc = JSON.parse(previous);
          const locPass = isRecord(loc) && loc.total > 0 && loc.passed === loc.total;
          const remPass = isRecord(rem) && rem.total > 0 && rem.passed === rem.total;
          if (locPass && !remPass) return previous;
        } catch {}
      }
      return raw;
    }
    if (key === "coach-choice-v1" || key === "coach-draft-v1") {
      const local = parseRecord(previous ?? "{}"), remote = parseRecord(raw);
      const out = { ...local };
      for (const [k, v] of Object.entries(remote)) {
        if (cellNonempty(v) || !cellNonempty(out[k])) out[k] = v;
      }
      return JSON.stringify(out);
    }
    const dayMatch = key.match(/^studio-day-(\d+)$/);
    if (key !== "desk-v2" && !dayMatch && !DICTIONARIES.has(key)) return raw;
    const local = parseRecord(previous ?? "{}");
    const remote = parseRecord(raw);
    if (key === "desk-v2") return JSON.stringify(mergeDesk(local, remote));
    if (dayMatch) {
      return JSON.stringify(mergeDay(
        local, remote, Boolean(context.tempKeys?.has(key) || context.remoteNoNewer),
        Number(dayMatch[1]), context.remoteRefTs
      ));
    }
    return JSON.stringify(mergeDictionary(key, local, remote));
  }

  function mergeLocalKeys(remoteKeys, prefix = PREFIX, storage = globalThis.localStorage, tempMap, mergeMeta = {}) {
    if (!isRecord(remoteKeys)) throw invalidData();
    // 先把所有值校验、合并好，避免遇到坏存档时只写了一半。
    const days = Object.prototype.hasOwnProperty.call(remoteKeys, "completed")
      ? completedDays(remoteKeys.completed) : [];
    const snapshot = snapshotKeys(prefix, storage);
    const localBaseline = new Map(snapshot);
    const tempOnly = new Map();
    const tempKeys = new Set();
    if (tempMap instanceof Map) {
      for (const [key, value] of tempMap) {
        if (typeof key !== "string" || SENSITIVE.test(key)) continue;
        const serialized = JSON.stringify(value);
        if (typeof serialized === "string") {
          localBaseline.set(key, serialized);
          tempKeys.add(key);
          if (!Object.prototype.hasOwnProperty.call(remoteKeys, key)) tempOnly.set(key, serialized);
        }
      }
    }
    const day1Submitted = rawStr => {
      if (typeof rawStr !== "string") return false;
      try { return JSON.parse(rawStr)?.submitted === true; } catch { return false; }
    };
    const context = {
      tempKeys,
      remoteNoNewer: mergeMeta?.remoteNoNewer === true,
      remoteRefTs: Number.isFinite(mergeMeta?.remoteRefTs) ? mergeMeta.remoteRefTs : NaN,
      localPyPassed: localBaseline.get("py-audit-passed-v1")?.trim() === "true",
      remotePyPassed: typeof remoteKeys["py-audit-passed-v1"] === "string" &&
        remoteKeys["py-audit-passed-v1"].trim() === "true",
      localDay1Submitted: day1Submitted(localBaseline.get("day1-review-v1")),
      remoteDay1Submitted: day1Submitted(remoteKeys["day1-review-v1"])
    };
    const pending = new Map();
    for (const [key, raw] of Object.entries(remoteKeys)) {
      if (SENSITIVE.test(key)) continue;
      if (typeof raw !== "string") throw invalidData();
      pending.set(key, mergeValue(key, localBaseline.get(key), raw, days, context));
    }
    for (const [key, serialized] of tempOnly) {
      pending.set(key, serialized);
    }
    const mergedKeys = [];
    try {
      for (const [key, value] of pending) {
        storage.setItem(prefix + key, value);
        mergedKeys.push(key);
      }
    } catch {
      // 先腾出新增记录占用的空间。即使某一项恢复失败，也继续抢救其余记录。
      let failed = false;
      for (const key of mergedKeys) {
        if (snapshot.has(key)) continue;
        try { storage.removeItem(prefix + key); } catch { failed = true; }
      }
      for (const key of mergedKeys.reverse()) {
        if (!snapshot.has(key)) continue;
        try { storage.setItem(prefix + key, snapshot.get(key)); } catch { failed = true; }
      }
      if (failed) throw new SyncError("ROLLBACK_FAILED", "写入受限且部分原记录未能自动恢复，请重新导入完整备份");
      throw new SyncError("STORAGE_ERROR", "浏览器存储空间不足或写入受限，已自动回滚保留原有记录");
    }
    if (tempMap instanceof Map) {
      for (const key of mergedKeys) tempMap.delete(key);
    }
    return { appliedCount: mergedKeys.length, mergedKeys };
  }

  function headers(token) {
    return {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }

  async function request(fetchImpl, url, options, { allow404 = false, raw = false } = {}) {
    let response;
    try {
      response = await fetchImpl(url, options);
    } catch {
      throw new SyncError("NETWORK", NETWORK_MESSAGE);
    }
    const status = response.status;
    if (allow404 && status === 404) return null;
    if (status === 401) throw new SyncError("HTTP_401", "密钥无效或已过期，请核对是否完整粘贴了 GitHub 私人密钥。");
    if (status === 403) throw new SyncError("HTTP_403", "密钥权限不足或触发 GitHub 限流，请确认生成密钥时勾选了 gist 权限。");
    if (response.ok === false || status >= 400) {
      throw new SyncError("HTTP_" + status, "GitHub 暂时无法完成同步，请稍后再试。");
    }
    try {
      return raw ? await response.text() : await response.json();
    } catch {
      throw new SyncError("NETWORK", NETWORK_MESSAGE);
    }
  }

  function privateGist(data) {
    const file = data?.files?.[SYNC_FILENAME];
    if (data?.public !== false || !file || !data.id) return null;
    const out = { id: data.id, updated_at: data.updated_at, file };
    const version = clean(data?.history?.[0]?.version);
    if (version) out.version = version;
    return out;
  }

  function gistUrl(id) {
    return GISTS + "/" + encodeURIComponent(id);
  }

  async function readGistFileContent(file, fetchImpl) {
    let content = file.content;
    if (file.truncated === true && file.raw_url) {
      let parsedUrl;
      try { parsedUrl = new URL(file.raw_url); } catch { throw invalidData(); }
      if (parsedUrl.protocol !== "https:") throw invalidData();
      // raw_url 属于非 api.github.com 域，绝不携带 Authorization 请求头（且避免浏览器 CORS 预检失败）。
      content = await request(fetchImpl, file.raw_url, { method: "GET", headers: {} }, { raw: true });
    }
    return content;
  }

  async function findSyncGist(token, { gistId, fetchImpl = globalThis.fetch } = {}) {
    const options = { method: "GET", headers: headers(token) };
    if (clean(gistId)) {
      const data = await request(fetchImpl, gistUrl(clean(gistId)), options, { allow404: true });
      const known = privateGist(data);
      if (known) return known;
    }
    let latest = null;
    for (let page = 1; page <= 3; page++) {
      const list = await request(fetchImpl, GISTS + "?per_page=100&page=" + page, options);
      if (!Array.isArray(list)) throw invalidData();
      for (const data of list) {
        const candidate = privateGist(data);
        if (candidate && (!latest || Date.parse(candidate.updated_at) > Date.parse(latest.updated_at))) {
          latest = candidate;
        }
      }
      if (list.length < 100) break;
    }
    if (latest && latest.file.content == null) {
      const detail = await request(fetchImpl, gistUrl(latest.id), options);
      return privateGist(detail);
    }
    return latest;
  }

  function failure(error) {
    // 浏览器或服务器返回的原始异常可能带有密钥，只展示这里写好的提示。
    if (error instanceof SyncError) return { ok: false, code: error.code, message: error.message };
    return { ok: false, code: "SYNC_ERROR", message: "同步失败，请检查浏览器是否允许读写本地学习记录。" };
  }

  function noToken() {
    return { ok: false, code: "NO_TOKEN", message: "请先粘贴并保存你的 GitHub 私人密钥（仅需勾选 gist 权限）。" };
  }

  function isValidArchiveContent(file) {
    if (!file || file.truncated === true || typeof file.content !== "string") return false;
    try {
      const info = JSON.parse(file.content);
      if (!isRecord(info) || info.format !== SYNC_FORMAT || !isRecord(info.keys)) return false;
      for (const [k, v] of Object.entries(info.keys)) {
        if (SENSITIVE.test(k)) continue;
        if (typeof v !== "string") return false;
      }
      if (Object.prototype.hasOwnProperty.call(info.keys, "completed")) {
        const parsedDays = JSON.parse(info.keys.completed);
        if (!Array.isArray(parsedDays)) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function conflict(remote, reason) {
    let info;
    try { info = JSON.parse(remote.file.content); } catch { info = null; }
    let message = "云端已有进度，可能是另一台设备上传了更新的记录。建议先拉取合并再上传，确认不需要云端记录后再强制覆盖。";
    if (reason === "REBOUND") {
      message = "原绑定的云存档已不存在，自动发现了另一份私密存档。为避免误覆盖其他存档，建议先拉取合并再上传，确认无误后再强制覆盖。";
    } else if (reason === "UNVERIFIED") {
      message = "云端存档格式异常或未完整核验，为避免误覆盖其他数据已暂停上传。建议先拉取核对，确认不需要原内容后再强制覆盖。";
    }
    return {
      ok: false, code: "REMOTE_NEWER", gistId: remote.id, remoteUpdatedAt: remote.updated_at,
      remoteDevice: clean(info?.device), remoteCount: Number.isInteger(info?.keyCount) ? info.keyCount : 0,
      message
    };
  }

  async function pushProgress(opts = {}) {
    try {
      const { storage, prefix, tempMap, fetchImpl = globalThis.fetch, force } = opts;
      const config = loadConfig(storage);
      const token = clean(opts.token ?? config.token);
      if (!token) return noToken();
      const keys = collectLocalKeys(prefix, storage, tempMap);
      const keyCount = Object.keys(keys).length;
      if (!keyCount && !force) {
        return { ok: false, code: "EMPTY_LOCAL", message: "当前设备还没有可上传的学习进度，避免把空白进度覆盖到云端。" };
      }
      const remote = await findSyncGist(token, { gistId: config.gistId, fetchImpl });
      if (remote && !force) {
        if (remote.id !== config.gistId) {
          return conflict(remote, config.gistId ? "REBOUND" : "DISCOVERED");
        }
        if (!isValidArchiveContent(remote.file)) {
          return conflict(remote, "UNVERIFIED");
        }
        const remoteTs = Date.parse(remote.updated_at);
        const lastTs = Date.parse(config.lastRemoteUpdatedAt);
        const versionChanged = Boolean(remote.version && config.lastRemoteVersion && remote.version !== config.lastRemoteVersion);
        if (!config.lastRemoteUpdatedAt || Number.isNaN(remoteTs) || Number.isNaN(lastTs) || remoteTs > lastTs || versionChanged) {
          return conflict(remote);
        }
      }
      const device = clean(opts.deviceLabel) || config.deviceLabel || "未命名设备";
      const exportedAt = new Date().toISOString();
      const payload = { format: SYNC_FORMAT, exportedAt, device, keyCount, keys };
      const body = { files: { [SYNC_FILENAME]: { content: JSON.stringify(payload) } } };
      if (!remote) body.public = false;
      const data = await request(fetchImpl, remote ? gistUrl(remote.id) : GISTS, {
        method: remote ? "PATCH" : "POST",
        headers: { ...headers(token), "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const newVersion = clean(data?.history?.[0]?.version);
      const parentVersion = clean(data?.history?.[1]?.version);
      const expectedParent = remote?.version || config.lastRemoteVersion;
      // 并发上传检测：如果 PATCH 返回的上一版本不是我们刚读取的版本，说明有另一台设备刚刚抢先提交。
      if (remote && !force && expectedParent && parentVersion && parentVersion !== expectedParent) {
        try {
          const revUrl = gistUrl(data.id) + "/" + encodeURIComponent(parentVersion);
          const revData = await request(fetchImpl, revUrl, { method: "GET", headers: headers(token) });
          const revGist = privateGist(revData);
          if (!revGist) throw invalidData();
          const revContent = await readGistFileContent(revGist.file, fetchImpl);
          const revPayload = parseRecord(revContent);
          if (revPayload.format !== SYNC_FORMAT || !isRecord(revPayload.keys)) throw invalidData();
          mergeLocalKeys(revPayload.keys, prefix, storage, tempMap);
          const mergedKeys = collectLocalKeys(prefix, storage, tempMap);
          const mergedCount = Object.keys(mergedKeys).length;
          const mergedAt = new Date().toISOString();
          const mergedPayload = { format: SYNC_FORMAT, exportedAt: mergedAt, device, keyCount: mergedCount, keys: mergedKeys };
          const data2 = await request(fetchImpl, gistUrl(data.id), {
            method: "PATCH",
            headers: { ...headers(token), "Content-Type": "application/json" },
            body: JSON.stringify({ files: { [SYNC_FILENAME]: { content: JSON.stringify(mergedPayload) } } })
          });
          const ver2 = clean(data2?.history?.[0]?.version);
          const parent2 = clean(data2?.history?.[1]?.version);
          if (newVersion && parent2 && parent2 !== newVersion) {
            return {
              ok: false, code: "CONCURRENT_CONFLICT", gistId: data2.id, remoteUpdatedAt: data2.updated_at,
              overwrittenVersion: parent2,
              message: "检测到多台设备连续同时上传，为防止覆盖对方记录，本次上传未确认。请先点「一键从云端拉取并合并」再重试。"
            };
          }
          saveConfig({
            gistId: data2.id, lastSyncedAt: mergedAt, lastRemoteUpdatedAt: data2.updated_at,
            ...(ver2 ? { lastRemoteVersion: ver2 } : {})
          }, storage);
          return {
            ok: true, code: "PUSHED_MERGED", mergedConcurrent: true, gistId: data2.id,
            updatedAt: data2.updated_at, keyCount: mergedCount,
            message: "检测到另一台设备刚刚同时上传，已自动合并双方进度并重新保存到云端（共 " + mergedCount + " 项，两台设备记录均已保留）。"
          };
        } catch {
          return {
            ok: false, code: "CONCURRENT_CONFLICT", gistId: data.id, remoteUpdatedAt: data.updated_at,
            overwrittenVersion: parentVersion,
            message: "检测到另一台设备刚刚同时上传了进度，为避免覆盖对方记录，本次上传未确认。请先点「一键从云端拉取并合并」或稍后重试。"
          };
        }
      }
      saveConfig({
        gistId: data.id, lastSyncedAt: exportedAt, lastRemoteUpdatedAt: data.updated_at,
        ...(newVersion ? { lastRemoteVersion: newVersion } : {})
      }, storage);
      return {
        ok: true, code: "PUSHED", gistId: data.id, updatedAt: data.updated_at, keyCount,
        message: "已将 " + keyCount + " 项学习记录上传到私密云存档。"
      };
    } catch (error) { return failure(error); }
  }

  async function pullProgress(opts = {}) {
    try {
      const { storage, prefix, tempMap, fetchImpl = globalThis.fetch } = opts;
      const config = loadConfig(storage);
      const token = clean(opts.token ?? config.token);
      if (!token) return noToken();
      const remote = await findSyncGist(token, { gistId: config.gistId, fetchImpl });
      if (!remote) {
        return { ok: false, code: "NOT_FOUND", message: "云端还没有找到你的私密存档。请先在有进度的设备上点一次「一键上传到云端」。" };
      }
      const content = await readGistFileContent(remote.file, fetchImpl);
      const payload = parseRecord(content);
      if (payload.format !== SYNC_FORMAT || !isRecord(payload.keys)) throw invalidData();
      const lastTs = Date.parse(config.lastRemoteUpdatedAt || "");
      const remUpdatedTs = Date.parse(remote.updated_at || "");
      const expTs = Date.parse(payload.exportedAt || "");
      const remoteNoNewer = Number.isFinite(lastTs) && Number.isFinite(remUpdatedTs) && remUpdatedTs <= lastTs &&
        (!remote.version || !config.lastRemoteVersion || remote.version === config.lastRemoteVersion);
      const remoteRefTs = Number.isFinite(expTs) ? expTs : remUpdatedTs;
      const { appliedCount } = mergeLocalKeys(payload.keys, prefix, storage, tempMap, { remoteNoNewer, remoteRefTs });
      saveConfig({
        gistId: remote.id, lastSyncedAt: new Date().toISOString(), lastRemoteUpdatedAt: remote.updated_at,
        ...(remote.version ? { lastRemoteVersion: remote.version } : {})
      }, storage);
      return {
        ok: true, code: "PULLED", gistId: remote.id, updatedAt: remote.updated_at,
        remoteDevice: clean(payload.device), appliedCount,
        message: "已从云端拉取并合并 " + appliedCount + " 项学习记录。"
      };
    } catch (error) { return failure(error); }
  }

  return {
    SYNC_FILENAME, CONFIG_KEY, SYNC_FORMAT, loadConfig, saveConfig, clearConfig,
    collectLocalKeys, mergeLocalKeys, findSyncGist, pushProgress, pullProgress
  };
});
