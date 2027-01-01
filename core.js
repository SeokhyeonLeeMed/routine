// 루틴 판정 공용 코드 — 브라우저(app.js)와 알림 보내기(.github/push.mjs)가 함께 쓴다.
// 날짜는 모두 한국 시각(KST) 기준 'YYYY-MM-DD'.
//
// 상태(state) = { cfg, log, upd }
//   cfg: 설정(data/defaults.js 모양 — 루틴·과목·알림)
//   log[날짜][열쇠] = { n: 한 횟수(체크는 1, 운동은 끝낸 세트 수), t: 바꾼 시각 }
//     운동 칸에는 r: [세트마다 한 횟수·초], lv: 그때 단계, g: [목표 아래, 위]도 있다(운동 시작 화면에서 적은 것 — 단계 올리기 판단에 쓴다)
//   log[날짜]["_ses/<루틴>"] = { v: 세션 id 또는 null, t }   그날 세션을 바꾼 것(못 한 날 만회 등)
//   log[날짜]["_mini/<루틴>"] = { v: 1 또는 0, t }          그날은 짧은 버전
//   log[날짜]._major = { v: [과목 id] 또는 null(되돌림), t }   그날 전공 수업 과목을 손으로 바꾼 것
//   log[날짜]._sum = { due, done, cats: {cat: [done, due]} }   그날 요약(기록 화면이 쓴다, 설정이 바뀌어도 지난날은 그대로)
//   log[날짜]["_td/<id>"] = { title, cat, tag, c: 만든 시각, t, del }   그날만 하는 할 일(오늘 화면에서 추가). cat = 분류 id(그 분류 카드에 들어감) 또는 "",
//                                                                      tag = 직접 지은 이름표 또는 "". 지우면 del: true(두 기기 합치기에서 되살아나지 않게)
//   log[날짜]["_tk/<id>"] = { n, t }   그 할 일의 체크. 할 일 하나 = 루틴 하나로 센다(분류 없는 것은 cats._todo)
// 달력(cal) = { from, to, days: { 날짜: [과목 id] } }   iCloud 시간표(_tools/calendar_sync.py)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RT_CORE = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var KST = 9 * 3600e3;
  var WD = ["일", "월", "화", "수", "목", "금", "토"];

  function dkey(ts) { return new Date((ts == null ? Date.now() : ts) + KST).toISOString().slice(0, 10); }
  function wday(dk) { return new Date(dk + "T00:00:00Z").getUTCDay(); }
  function addDays(dk, n) { var d = new Date(dk + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function nowMin(ts) { var d = new Date((ts == null ? Date.now() : ts) + KST); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
  function hm(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; }
  function label(dk) { var p = dk.split("-"); return +p[1] + "월 " + +p[2] + "일 (" + WD[wday(dk)] + ")"; }

  function subjById(cfg, id) { for (var i = 0; i < cfg.subjects.length; i++) if (cfg.subjects[i].id === id) return cfg.subjects[i]; return null; }

  // 그날 전공 수업 과목 id 목록. 손으로 바꾼 것 > iCloud 달력(범위 안) > 요일표
  function majorsOn(cfg, cal, log, dk) {
    var o = log && log[dk] && log[dk]._major;
    var study = function (id) { var s = subjById(cfg, id); return s && s.study; };
    if (o && o.v) return o.v.filter(study);
    if (cal && cal.days && cal.from && dk >= cal.from && dk < cal.to) return (cal.days[dk] || []).filter(study);
    var w = wday(dk);
    return cfg.subjects.filter(function (s) { return s.study && s.days.indexOf(w) >= 0; }).map(function (s) { return s.id; });
  }
  function majorSource(cfg, cal, log, dk) {
    var o = log && log[dk] && log[dk]._major;
    if (o && o.v) return "manual";
    if (cal && cal.days && cal.from && dk >= cal.from && dk < cal.to) return "calendar";
    return "week";
  }

  function whenOk(r, dk) {
    var w = r.when || { type: "daily" };
    if (w.type === "days") return (w.days || []).indexOf(wday(dk)) >= 0;
    return true; // daily, major(과목 판정은 아래에서)
  }

  // 그날 세션: 손으로 바꾼 것 > 요일표
  function sessionOf(r, dk, log) {
    var o = log && log[dk] && log[dk]["_ses/" + r.id];
    var sid = o && o.v && r.sessions && r.sessions[o.v] ? o.v : r.week ? r.week[wday(dk)] : null;
    if (!sid || !r.sessions || !r.sessions[sid]) return null;
    return { id: sid, s: r.sessions[sid] };
  }
  function isStrength(s) { return !!(s && s.items && s.items.length && !s.any); }
  function miniOn(r, dk, log) { var o = log && log[dk] && log[dk]["_mini/" + r.id]; return !!(o && o.v); }
  function rampOn(r, dk) { return !!(r.ramp && dk >= (r.from || "") && dk < r.ramp.until); }
  function monday(dk) { return addDays(dk, -((wday(dk) + 6) % 7)); }

  // "한 다리 8–10회" → { lo: 8, hi: 10, unit: "회" }
  function parseReps(t) {
    var m = /(\d+)\s*(?:[–~-]\s*(\d+))?\s*(회|초|분)/.exec(t || "");
    return m ? { lo: +m[1], hi: +(m[2] || m[1]), unit: m[3] } : { lo: 1, hi: 1, unit: "" };
  }
  // 걸리는 시간(분) 어림: 1회 3초(Y·T는 두 동작), 좌우 따로면 두 배, 세트 사이 쉬는 시간 포함
  function estimate(items, lib) {
    var s = 0;
    items.forEach(function (it) {
      var p = parseReps(it.reps), e = lib && lib.exercises && lib.exercises[it.ex] || {};
      if (p.unit === "분") { s += p.lo * 60 * it.need; return; }
      var w = (p.unit === "초" ? p.hi : p.hi * 3) * (e.perSide || /Y·T/.test(it.reps || "") ? 2 : 1);
      s += it.need * (w + (e.rest || 0));
    });
    return Math.max(1, Math.round(s / 60));
  }
  // 운동 하나의 지난 기록(횟수를 적은 것만, 오래된 것부터)
  function exHistory(cfg, log, ex) {
    var out = [], ids = {};
    (cfg.routines || []).forEach(function (r) { if (r.kind === "workout") ids[r.id] = 1; });
    Object.keys(log || {}).sort().forEach(function (dk) {
      Object.keys(log[dk]).forEach(function (k) {
        var p = k.split("/"), c = log[dk][k];
        if (p.length === 3 && ids[p[0]] && p[2].replace(/_\d+$/, "") === ex && c && c.n > 0 && c.r && c.r.length) out.push({ dk: dk, r: c.r, lv: c.lv || 0, g: c.g || [0, 0], t: c.t || 0 });
      });
    });
    return out;
  }
  // 지금 단계에서 최근 두 번: 모든 세트가 목표 위쪽이면 "up", 첫 세트부터 목표 아래면 "down"
  function advice(cfg, log, ex, lv, count) {
    var h = exHistory(cfg, log, ex).filter(function (x) { return x.r.length >= 2; }).slice(-2);
    if (h.length < 2 || h[0].lv !== lv || h[1].lv !== lv) return null;
    if (lv < count - 1 && h.every(function (x) { return x.g[1] > 0 && x.r.every(function (v) { return v >= x.g[1]; }); })) return "up";
    if (lv > 0 && h.every(function (x) { return x.r[0] < x.g[0]; })) return "down";
    return null;
  }

  // 그날만 하는 할 일 목록(만든 순서)
  function todosOn(log, dk) {
    var L = log && log[dk], out = [];
    if (!L) return out;
    for (var k in L) if (k.slice(0, 4) === "_td/" && L[k] && !L[k].del && L[k].title) out.push(Object.assign({ id: k.slice(4) }, L[k]));
    out.sort(function (a, b) { return (a.c || 0) - (b.c || 0) || (a.id < b.id ? -1 : 1); });
    return out;
  }
  function hasCat(cfg, id) { return !!id && (cfg.cats || []).some(function (c) { return c.id === id; }); }

  // 그날 해야 할 루틴 목록. 각 루틴: { r, groups:[{id, title, items:[{key,t,need,hint,link,ex,reps,idx}]}], min, rest, session }
  function dueFor(cfg, cal, log, dk) {
    var out = [];
    (cfg.routines || []).forEach(function (r) {
      if (r.off || !whenOk(r, dk)) return;
      var items = r.items || [];
      var mk = function (gid, it, i) {
        return { key: r.id + "/" + gid + "/" + it.id, id: it.id, t: it.t, need: 1, hint: it.hint, link: it.link, idx: i };
      };
      if (r.kind === "workout") {
        var se = sessionOf(r, dk, log);
        if (!se) return;
        var str = isStrength(se.s), mini = str && miniOn(r, dk, log), cap = str && rampOn(r, dk) ? r.ramp.sets : 0;
        if (mini) cap = 2;
        var hasMini = (se.s.items || []).some(function (it) { return it.mini; });
        var seen = {};
        var its = (se.s.items || []).map(function (it, i) {
          var id = it.ex; if (seen[id]) id = it.ex + "_" + i; seen[id] = 1;
          var need = Math.max(1, +it.sets || 1);
          return { key: r.id + "/" + se.id + "/" + id, id: id, ex: it.ex, t: it.t || null, need: cap ? Math.min(need, cap) : need, reps: it.reps, idx: i, mini: it.mini };
        });
        if (mini) its = hasMini ? its.filter(function (it) { return it.mini; }) : its.filter(function (it) { return it.ex !== "warmup"; }).slice(0, 3);
        out.push({ r: r, session: se, strength: str, mini: mini, ramp: str && !mini && rampOn(r, dk), rest: !its.length, min: se.s.any || 0, groups: [{ id: se.id, title: se.s.name, items: its }] });
        return;
      }
      if (r.when && r.when.type === "major") {
        var subs = majorsOn(cfg, cal, log, dk);
        if (!subs.length) return;
        if (r.perSubject === false) {
          out.push({ r: r, groups: [{ id: "_", title: subs.map(function (id) { return subjById(cfg, id).name; }).join(" · "), items: items.map(function (it, i) { return mk("_", it, i); }) }] });
        } else {
          out.push({ r: r, groups: subs.map(function (id) { return { id: id, title: subjById(cfg, id).name, items: items.map(function (it, i) { return mk(id, it, i); }) }; }) });
        }
        return;
      }
      out.push({ r: r, min: r.kind === "any" ? Math.max(1, +r.min || 1) : 0, groups: [{ id: "_", title: null, items: items.map(function (it, i) { return mk("_", it, i); }) }] });
    });
    todosOn(log, dk).forEach(function (td) {
      var cat = hasCat(cfg, td.cat) ? td.cat : "_todo";
      out.push({ r: { id: "_td", kind: "todo", cat: cat, title: td.title, tag: cat === "_todo" ? (td.tag || "") : "" }, todo: td,
        groups: [{ id: "_", title: null, items: [{ key: "_tk/" + td.id, id: td.id, t: td.title, need: 1, idx: 0 }] }] });
    });
    return out;
  }

  function nOf(log, dk, key) { var e = log && log[dk] && log[dk][key]; return e ? e.n || 0 : 0; }

  // 루틴 하나의 진행 상황
  function status(D, log, dk) {
    var total = 0, done = 0, next = null, groups = [];
    D.groups.forEach(function (g) {
      var gd = 0, gnext = null;
      g.items.forEach(function (it) {
        var ok = nOf(log, dk, it.key) >= it.need;
        if (ok) gd++; else if (!gnext) gnext = it;
      });
      total += g.items.length; done += gd;
      groups.push({ id: g.id, done: gd, total: g.items.length, next: gnext });
      if (!next && gnext) next = { g: g, it: gnext };
    });
    var complete;
    if (D.rest) complete = true;
    else if (D.min) complete = done >= D.min;
    else complete = total > 0 && done >= total;
    return { total: total, done: done, complete: complete, next: next, groups: groups };
  }

  function summary(cfg, cal, log, dk) {
    var due = dueFor(cfg, cal, log, dk), s = { due: 0, done: 0, cats: {} };
    due.forEach(function (D) {
      if (D.rest) return;
      var st = status(D, log, dk), c = D.r.cat;
      s.cats[c] = s.cats[c] || [0, 0];
      s.cats[c][1]++; s.due++;
      if (st.complete) { s.cats[c][0]++; s.done++; }
    });
    return s;
  }

  // 기록 합치기: 칸마다 늦게 바꾼 쪽, 설정은 upd가 늦은 쪽
  function mergeLog(a, b) {
    var out = {}, k;
    [a || {}, b || {}].forEach(function (L) {
      for (var dk in L) {
        out[dk] = out[dk] || {};
        for (k in L[dk]) {
          var x = L[dk][k], y = out[dk][k];
          if (k === "_sum") { if (!y || (x && x.t || 0) >= (y.t || 0)) out[dk][k] = x; continue; }
          if (!y || (x && x.t || 0) > (y.t || 0)) out[dk][k] = x;
        }
      }
    });
    return out;
  }
  // 합친 뒤, 양쪽 어느 한쪽과도 칸이 다른 날(두 기기가 같은 날을 고침)은 그날 요약을 다시 계산한다.
  // 요약 시각은 그날 칸·양쪽 요약 중 가장 늦은 시각 — 두 기기가 같은 값을 만들어 서로 다시 올리지 않는다. 고친 날 수를 돌려준다
  function cellsOf(L) { var o = {}; if (L) for (var k in L) if (k !== "_sum") o[k] = L[k]; return JSON.stringify(o, Object.keys(o).sort()); }
  function freshenSums(cfg, cal, log, a, b) {
    var n = 0;
    for (var dk in log) {
      var L = log[dk], m = cellsOf(L);
      if (m === cellsOf(a && a[dk]) || m === cellsOf(b && b[dk])) continue;
      var mx = 0;
      [L, a && a[dk], b && b[dk]].forEach(function (X) { if (X) for (var k in X) if (X[k] && (X[k].t || 0) > mx) mx = X[k].t; });
      L._sum = Object.assign(summary(cfg, cal, log, dk), { t: mx });
      n++;
    }
    return n;
  }
  function mergeState(a, b) {
    if (!a) return b; if (!b) return a;
    var cfg = (a.cfg && b.cfg) ? ((a.cfg.upd || 0) >= (b.cfg.upd || 0) ? a.cfg : b.cfg) : (a.cfg || b.cfg);
    return { cfg: cfg, log: mergeLog(a.log, b.log), upd: Math.max(a.upd || 0, b.upd || 0) };
  }

  function exName(lib, it) {
    if (it.t) return it.t;
    var e = lib && lib.exercises && lib.exercises[it.ex];
    return e ? e.name : it.ex;
  }

  // 알림 문구
  function shortSubj(name) { return name.replace(/사회적 뇌와 인간 행동/, "사뇌인").replace(/의과학연구기초III?/, "의과연"); }
  function planText(cfg, cal, log, dk, lib) {
    var parts = [], tds = [];
    dueFor(cfg, cal, log, dk).forEach(function (D) {
      if (D.rest) return;
      if (D.r.kind === "todo") { tds.push(D.r.title); return; }
      if (D.r.kind === "steps" || (D.r.when && D.r.when.type === "major")) parts.push(D.r.title + ": " + D.groups.map(function (g) { return shortSubj(g.title || ""); }).join("·"));
      else if (D.r.kind === "workout") parts.push(D.r.title + " " + D.session.s.name + (D.min ? "(" + D.min + "개 이상)" : ""));
      else if (D.r.kind === "any") parts.push(D.r.title + " " + D.min + "개 이상");
      else parts.push(D.r.title);
    });
    if (tds.length) parts.push("할 일 " + tds.join("·"));
    return parts.length ? parts.join(" · ") : "오늘은 정해진 루틴이 없습니다.";
  }
  function leftText(cfg, cal, log, dk, lib) {
    var parts = [];
    dueFor(cfg, cal, log, dk).forEach(function (D) {
      if (D.rest) return;
      var st = status(D, log, dk);
      if (st.complete) return;
      if (D.r.kind === "steps") {
        D.groups.forEach(function (g, i) {
          var gs = st.groups[i];
          if (gs.next) parts.push(shortSubj(g.title || D.r.title) + " " + gs.next.t + (gs.done ? "부터" : ""));
        });
      } else if (D.r.kind === "workout") {
        parts.push(D.r.title + (D.min ? " (" + D.session.s.name + ")" : " " + st.done + "/" + st.total));
      } else if (D.r.kind === "any") {
        parts.push(D.r.title + " 아직");
      } else {
        parts.push(D.r.title + (st.total > 1 ? " " + st.done + "/" + st.total : ""));
      }
    });
    return parts.join(" · ");
  }

  // 운동할 시각 알림: 근력 날이고 아직 안 끝냈을 때만
  function exText(cfg, cal, log, dk, lib) {
    var parts = [];
    dueFor(cfg, cal, log, dk).forEach(function (D) {
      if (!D.strength || D.rest) return;
      var st = status(D, log, dk); if (st.complete) return;
      parts.push(D.session.s.name + " · 운동 " + D.groups[0].items.length + "가지" + (st.done ? " 중 " + st.done + "가지 완료" : "") + ". 시간이 없으면 짧은 버전만 하십시오.");
    });
    return parts.join(" ");
  }

  // 지난 세션 만회: 이번 주(월~) 어제까지의 근력 세션 중 이번 주에 한 번도 못 끝낸 것. 어제 근력을 했으면 쉬는 게 먼저라 비운다
  function missed(cfg, cal, log, r, dk) {
    var m = monday(dk), need = [], done = {};
    for (var i = 0; i < 7; i++) {
      var d = addDays(m, i), p = sessionOf(r, d, log);
      if (!p || !isStrength(p.s)) continue;
      var D = dueFor(cfg, cal, log, d).filter(function (x) { return x.r === r; })[0];
      var ok = D && status(D, log, d).complete;
      if (ok) { done[p.id] = 1; if (d === addDays(dk, -1)) return []; }
      else if (d < dk && d >= (r.from || "")) need.push({ dk: d, id: p.id });
    }
    return need.filter(function (x) { return !done[x.id]; });
  }

  // 알림 시각 판정: 정한 시각부터 150분 안, 그날 그 칸을 아직 안 보냈으면 보낸다
  function dueSlots(cfg, sent, ts) {
    var dk = dkey(ts), m = nowMin(ts), out = [];
    if (!cfg || !cfg.notify || !cfg.notify.on) return out;
    (cfg.notify.slots || []).forEach(function (s) {
      var t = hm(s.t);
      if (t == null) return;
      if (m >= t && m < t + 150 && !(sent && sent[dk] && sent[dk][s.id])) out.push(s);
    });
    return out;
  }

  return {
    WD: WD, dkey: dkey, wday: wday, addDays: addDays, nowMin: nowMin, hm: hm, label: label,
    subjById: subjById, majorsOn: majorsOn, majorSource: majorSource, sessionOf: sessionOf, isStrength: isStrength, rampOn: rampOn, monday: monday,
    parseReps: parseReps, estimate: estimate, exHistory: exHistory, advice: advice, missed: missed, exText: exText,
    dueFor: dueFor, todosOn: todosOn, status: status, summary: summary, nOf: nOf,
    mergeLog: mergeLog, mergeState: mergeState, freshenSums: freshenSums, exName: exName,
    planText: planText, leftText: leftText, dueSlots: dueSlots, shortSubj: shortSubj
  };
});
