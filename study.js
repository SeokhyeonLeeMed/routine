// 공부 시간 — 음악 사이트(Claude-assisted Projects/music) 집중 타이머가 적는 기록을 여기서도 보고 고친다.
//  - 같은 저장 계정의 같은 줄 study/log.json을 함께 쓴다. 모양과 합치는 규칙은 music/web/js/study.js와 똑같아야 한다:
//    {v:1, segs: {id: {s, e, sub, m, src: timer|manual, del}}, cfg: {subjects: [{id, name, slot, hidden}], goal(분, 0=없음), upd}, upd}
//    구간은 id마다 m이 늦은 쪽(같으면 서버 쪽), 설정은 upd가 늦은 쪽, 판(ver)으로 동시에 쓰기를 막는다.
//  - 날짜는 새벽 5시에 바뀐다(루틴의 날짜는 자정). 밤을 넘긴 구간은 나누지 않고 보여 줄 때 5시에서 자른다.
//  - 과목은 지우지 않고 hidden(지난 기록의 이름·색을 지킴). 하루 목표는 이 기록 안의 표시일 뿐, 루틴 달성률에는 넣지 않는다.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RT_STUDY = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var HR = 3600e3, KST = 9 * HR, CUT = 5 * HR, DAY = 24 * HR;
  var WD = ["일", "월", "화", "수", "목", "금", "토"];

  // ---------- 셈 ----------
  function dayOf(ms) { return new Date(ms + KST - CUT).toISOString().slice(0, 10); }
  function dayStart(dk) { return Date.parse(dk + "T00:00:00Z") + CUT - KST; }
  function addDays(dk, n) { return new Date(Date.parse(dk + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10); }
  function wday(dk) { return new Date(dk + "T00:00:00Z").getUTCDay(); }
  function weekOf(dk) { return addDays(dk, -((wday(dk) + 6) % 7)); }
  function range(a, n) { var o = []; for (var i = 0; i < n; i++) o.push(addDays(a, i)); return o; }
  function daysIn(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate(); }
  function p2(x) { return String(x).padStart(2, "0"); }
  function clock(ms) { return new Date(ms + KST).toISOString().slice(11, 16); }
  /** 공부 날짜 dk의 시각 "HH:MM" → ms (5시 전은 다음 날 새벽) */
  function at(dk, v) {
    var m = /^(\d\d):(\d\d)/.exec(v || ""); if (!m) return null;
    var t = +m[1] * HR + +m[2] * 60e3;
    return dayStart(dk) - CUT + t + (t < CUT ? DAY : 0);
  }
  function hmm(ms) { var m = Math.floor(Math.max(0, ms) / 60e3); return Math.floor(m / 60) + ":" + p2(m % 60); }
  function say(ms) { if (ms > 0 && ms < 60e3) return "1분 미만"; var m = Math.floor(Math.max(0, ms) / 60e3), h = Math.floor(m / 60); return h ? h + "시간" + (m % 60 ? " " + m % 60 + "분" : "") : m + "분"; }
  function empty() { return { segs: {}, cfg: { subjects: [], goal: 0, upd: 0 } }; }
  function merge(local, remote) {
    var segs = Object.assign({}, remote.segs || {}), changed = false;
    Object.keys(local.segs || {}).forEach(function (id) {
      var x = local.segs[id], y = segs[id];
      if (!y || (x.m || 0) > (y.m || 0)) { segs[id] = x; changed = true; }
    });
    var lc = local.cfg || empty().cfg, rc = remote.cfg || empty().cfg, cfg = (lc.upd || 0) > (rc.upd || 0) ? lc : rc;
    if (cfg !== rc) changed = true;
    return { segs: segs, cfg: cfg, changed: changed };
  }
  function all(d) {
    return Object.keys(d.segs).map(function (id) { return Object.assign({ id: id }, d.segs[id]); }).filter(function (x) { return !x.del && x.e > x.s; });
  }
  function onDay(d, dk) {
    var a = dayStart(dk), b = a + DAY;
    return all(d).filter(function (x) { return x.e > a && x.s < b; })
      .map(function (x) { x.cs = Math.max(x.s, a); x.ce = Math.min(x.e, b); return x; })
      .sort(function (p, q) { return p.cs - q.cs; });
  }
  function total(d, dk) { return onDay(d, dk).reduce(function (t, x) { return t + x.ce - x.cs; }, 0); }
  function sum(d, days) { return days.reduce(function (t, k) { return t + total(d, k); }, 0); }
  function bySub(d, days) {
    var m = {};
    days.forEach(function (k) { onDay(d, k).forEach(function (x) { var s = x.sub || ""; m[s] = (m[s] || 0) + x.ce - x.cs; }); });
    return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  /** 넣으려는 시간이 괜찮은지. 문제가 있으면 그 까닭 */
  function problem(d, a, b, except, now) {
    if (a == null || b == null) return "시작과 끝 시각을 넣어 주십시오.";
    if (b <= a) return "끝이 시작보다 늦어야 합니다. 날짜는 새벽 5시에 바뀝니다.";
    if (b > (now || Date.now())) return "아직 오지 않은 시각입니다.";
    var hit = all(d).filter(function (x) { return x.id !== except && x.s < b && x.e > a; })[0];
    return hit ? clock(hit.s) + "–" + clock(hit.e) + " 기록과 겹칩니다." : null;
  }
  function freeSlot(d, except) {
    var used = {}; d.cfg.subjects.forEach(function (x) { if (!x.hidden && x.id !== except) used[x.slot] = 1; });
    for (var i = 0; i < 8; i++) if (!used[i]) return i;
    return -1;
  }

  // ---------- 화면 ----------
  // A: app.js가 넘기는 것 {esc, uid, lsGet, lsSet, ICON, main, setTop, sheet, closeSheet, toast, rerender, chip, readRow, writeRow, remote, path, redraw}
  function make(A) {
    var esc = A.esc, LS = "rt_study";
    var D = A.lsGet(LS); if (!D || !D.segs) D = empty();
    D.cfg = D.cfg || empty().cfg; D.cfg.subjects = D.cfg.subjects || [];
    var SY = { state: "ok", busy: false, again: false, timer: 0, got: !A.remote };

    function save() { A.lsSet(LS, D); }
    function changed() { save(); if (A.remote) { setSync("busy"); clearTimeout(SY.timer); SY.timer = setTimeout(sync, 1000); } }
    function setSync(s) { SY.state = s; A.chip(); }
    function sync() {
      if (!A.remote) return Promise.resolve();
      if (SY.busy) { SY.again = true; return Promise.resolve(); }
      SY.busy = true; clearTimeout(SY.timer);
      var before = JSON.stringify(D), first = !SY.got, tries = 0;
      function attempt() {
        return A.readRow(A.path).then(function (row) {
          var mg = merge(D, (row && row.data) || empty());
          D = { segs: mg.segs, cfg: mg.cfg }; D.cfg.subjects = D.cfg.subjects || [];
          if (!mg.changed) return; // 고친 것이 없으면 서버에 쓰지 않는다
          return A.writeRow(A.path, { v: 1, segs: D.segs, cfg: D.cfg, upd: Date.now() }, row ? row.ver : null).then(function (v) {
            if (v == null) { if (++tries < 4) return attempt(); throw new Error("다른 기기와 동시에 저장하는 중"); }
          });
        });
      }
      return attempt().then(function () {
        SY.got = true; save(); setSync("ok");
        if (first || JSON.stringify(D) !== before) A.redraw();
      }).catch(function () {
        setSync("err"); SY.timer = setTimeout(sync, 30000);
      }).then(function () { SY.busy = false; if (SY.again) { SY.again = false; return sync(); } });
    }

    function today() { return dayOf(Date.now()); }
    function goal() { return Math.max(0, +D.cfg.goal || 0) * 60e3; }
    function subj(id) { return D.cfg.subjects.filter(function (x) { return x.id === id; })[0] || null; }
    function name(id) { if (!id) return "과목 없음"; var x = subj(id); return x ? x.name : "지운 과목"; }
    function color(id) { var x = id && subj(id); return "var(--s" + (x && x.slot >= 0 && x.slot < 8 ? x.slot : "x") + ")"; }
    function dot(id) { return '<i class="sdot" style="background:' + color(id) + '"></i>'; }
    function md(dk) { return +dk.slice(5, 7) + "월 " + +dk.slice(8) + "일"; }
    function addSeg(a, b, sub) { D.segs[A.uid("r") + Date.now().toString(36)] = { s: a, e: b, sub: sub || null, m: Date.now(), src: "manual" }; changed(); }
    function editSeg(id, patch) { if (!D.segs[id]) return; D.segs[id] = Object.assign({}, D.segs[id], patch, { m: Date.now() }); changed(); }
    function editCfg(fn) { D.cfg = JSON.parse(JSON.stringify(D.cfg)); fn(D.cfg); D.cfg.upd = Date.now(); changed(); }

    function strip(dk, segs) {
      var a = dayStart(dk), now = Date.now() - a, h = '<div class="stl" role="img" aria-label="' + esc(segs.length ? segs.map(function (x) { return clock(x.cs) + "부터 " + clock(x.ce) + "까지 " + name(x.sub); }).join(", ") : "적힌 시간 없음") + '">';
      segs.forEach(function (x) { h += '<i style="left:' + ((x.cs - a) / DAY * 100).toFixed(2) + "%;width:max(3px," + ((x.ce - x.cs) / DAY * 100).toFixed(2) + "%);background:" + color(x.sub) + '"></i>'; });
      if (now > 0 && now < DAY) h += '<u style="left:' + (now / DAY * 100).toFixed(2) + '%"></u>';
      return h + '</div><div class="stx" aria-hidden="true">' + [5, 11, 17, 23, 5].map(function (t) { return "<span>" + t + "시</span>"; }).join("") + "</div>";
    }
    function subBars(days) {
      var rows = bySub(D, days).filter(function (r) { return r[1] >= 60e3; }), sumAll = rows.reduce(function (t, r) { return t + r[1]; }, 0);
      if (!rows.length || (rows.length === 1 && !rows[0][0])) return "";
      return '<section class="ssec"><h2>과목별</h2>' + rows.map(function (r) {
        return '<div class="sbar"><span class="n">' + esc(name(r[0])) + '</span><span class="v">' + say(r[1]) + "<small>" + Math.round(r[1] / sumAll * 100) + '%</small></span><div class="tr"><i style="width:' + Math.max(1, r[1] / rows[0][1] * 100).toFixed(1) + "%;background:" + color(r[0]) + '"></i></div></div>';
      }).join("") + "</section>";
    }
    function hero(ms, lines, prog) {
      return '<section class="plan study"><h2>' + say(ms) + "</h2>" + lines.filter(Boolean).map(function (l) { return "<p>" + l + "</p>"; }).join("") +
        (prog == null ? "" : '<div class="sgoal"><i style="width:' + Math.min(100, prog * 100).toFixed(1) + '%"></i></div>') + "</section>";
    }

    // 오늘 화면의 칸
    function todayCard(dk, isToday) {
      var k = isToday ? today() : dk; if (k > today()) return "";
      var segs = onDay(D, k), t = total(D, k), g = goal();
      if (!isToday && !t) return "";
      return '<section class="cat study" data-tone="study"><div class="cat-h"><h2>공부 시간</h2><a class="cnt" href="#/study/day/' + k + '">' + say(t) + (g ? " / " + say(g) : "") + "</a></div>" +
        (k !== dk ? '<p class="note">새벽 5시까지는 ' + md(k) + " 기록에 이어집니다.</p>" : "") +
        '<a class="stlink" href="#/study/day/' + k + '" aria-label="공부 기록 열기">' + strip(k, segs) + "</a>" +
        '<div class="btns"><a class="go" href="' + A.timerUrl + '" target="_blank" rel="noopener">집중 타이머' + A.ICON.ext + '</a><button class="go alt" data-study="add" data-dk="' + k + '">시간 더하기</button></div></section>';
    }
    // 기록 탭의 칸: 8주 추이
    function historyCard() {
      var w0 = weekOf(today()), ws = [], i;
      for (i = 7; i >= 0; i--) ws.push(addDays(w0, -7 * i));
      var vs = ws.map(function (w) { return sum(D, range(w, 7)); }), top = Math.max.apply(null, vs.concat([HR])), d30 = range(addDays(today(), -29), 30), n = d30.filter(function (k) { return total(D, k) > 0; }).length;
      return '<h2 class="sec-h">공부 시간</h2><div class="card"><p class="lead">최근 30일에 <b>' + say(sum(D, d30)) + "</b>, 공부한 날 " + n + '일입니다.</p><div class="sweek w8">' + ws.map(function (w, j) {
        return '<a href="#/study/week/' + w + '" aria-label="' + md(w) + "부터 한 주 " + say(vs[j]) + '"' + (w === w0 ? ' class="now"' : "") + '><span class="v">' + (vs[j] ? hmm(vs[j]) : "") + '</span><span class="p"><i style="height:' + (vs[j] / top * 100).toFixed(1) + '%"></i></span><span class="d">' + (+w.slice(5, 7)) + "/" + (+w.slice(8)) + "</span></a>";
      }).join("") + '</div><p class="small muted" style="margin:10px 0 0">막대 하나가 월요일부터 한 주입니다. 누르면 그 주가 열립니다.</p></div>';
    }

    function view(mode, dk) {
      if (mode === "setup") return setup();
      var t = today();
      if (["day", "week", "month"].indexOf(mode) < 0) mode = "day";
      if (!/^\d{4}-\d\d-\d\d$/.test(dk || "") || isNaN(Date.parse(dk)) || dk > t) dk = t;
      A.setTop("공부", null, "study");
      var ym = dk.slice(0, 7), first = ym + "-01", lab, prev, next, last, days;
      if (mode === "day") { lab = md(dk) + " (" + WD[wday(dk)] + ")"; prev = addDays(dk, -1); next = addDays(dk, 1); last = dk >= t; days = [dk]; }
      else if (mode === "week") { var w = weekOf(dk), e = addDays(w, 6); lab = md(w) + " – " + (w.slice(5, 7) === e.slice(5, 7) ? +e.slice(8) + "일" : md(e)); prev = addDays(w, -7); next = addDays(w, 7); last = e >= t; days = range(w, 7); }
      else { lab = +ym.slice(0, 4) + "년 " + +ym.slice(5) + "월"; prev = addDays(first, -1).slice(0, 7) + "-01"; next = addDays(first, daysIn(ym)); last = next > t; days = range(first, daysIn(ym)); }
      var h = '<div class="smodes" role="group" aria-label="기간">' + [["day", "일"], ["week", "주"], ["month", "월"]].map(function (m) { return '<a href="#/study/' + m[0] + "/" + dk + '"' + (m[0] === mode ? ' aria-current="true"' : "") + ">" + m[1] + "</a>"; }).join("") + "</div>" +
        '<div class="monthnav snav"><a class="chipbtn" aria-label="이전" href="#/study/' + mode + "/" + prev + '">' + A.ICON.left + "</a><b>" + lab + "</b>" +
        (last ? '<span class="chipbtn off" aria-hidden="true">' + A.ICON.right + "</span>" : '<a class="chipbtn" aria-label="다음" href="#/study/' + mode + "/" + (next > t ? t : next) + '">' + A.ICON.right + "</a>") + "</div>";
      if (!SY.got && !Object.keys(D.segs).length) h += '<p class="muted">' + (SY.state === "err" ? "기록을 받지 못했습니다. 잠시 뒤 다시 시도합니다." : "기록을 받는 중입니다.") + "</p>";
      else h += mode === "day" ? dayBody(dk) : mode === "week" ? weekBody(days, t) : monthBody(days, t);
      h += '<div class="list sfoot"><a class="li" href="' + A.timerUrl + '" target="_blank" rel="noopener"><div class="grow"><div class="t">집중 타이머 열기</div><div class="h">음악 사이트에서 잰 시간은 타이머를 멈추거나 끝내면 여기에 나타납니다.</div></div>' + A.ICON.ext + '</a><a class="li" href="#/study/setup"><div class="grow"><div class="t">과목과 하루 목표</div><div class="h">' +
        esc(D.cfg.subjects.filter(function (x) { return !x.hidden; }).length + "과목, " + (goal() ? "하루 " + say(goal()) : "목표 없음")) + "</div></div>" + A.ICON.chev + "</a></div>";
      A.main.innerHTML = h;
      A.main.onclick = function (e) { onClick(e); }; // false를 돌려주면 링크·추가 단추가 막힌다
    }
    function dayBody(dk) {
      var segs = onDay(D, dk), t = total(D, dk), g = goal();
      var h = hero(t, [segs.length ? segs.length + "번 집중, " + clock(segs[0].cs) + "부터 " + clock(segs[segs.length - 1].ce) + "까지" : "아직 적힌 시간이 없습니다.",
        g ? "목표 " + say(g) + (t >= g ? "을 채웠습니다." : "까지 " + say(Math.ceil((g - t) / 60e3) * 60e3) + " 남았습니다.") : ""], g ? t / g : null);
      h += '<div class="stwo"><div><section class="ssec"><h2>하루 흐름</h2>' + strip(dk, segs) + "</section>" + subBars([dk]) + "</div>";
      h += '<section class="ssec"><div class="ssh"><h2>적힌 시간</h2><button class="chipbtn" data-study="add" data-dk="' + dk + '">' + A.ICON.plus + "더하기</button></div>" +
        (segs.length ? segs.slice().reverse().map(function (x) {
          return '<button class="sseg" data-study="edit" data-id="' + esc(x.id) + '">' + dot(x.sub) + '<span class="grow"><b>' + esc(name(x.sub)) + "</b><small>" + clock(x.cs) + "–" + clock(x.ce) + (x.src === "manual" ? ", 직접 적음" : "") + '</small></span><span class="v">' + say(x.ce - x.cs) + "</span>" + A.ICON.chev + "</button>";
        }).join("") : '<p class="muted">타이머 없이 공부한 시간은 "더하기"로 적을 수 있습니다.</p>') + "</section></div>";
      return h;
    }
    function weekBody(days, t) {
      var past = days.filter(function (k) { return k <= t; }), vs = days.map(function (k) { return total(D, k); }), tot = sum(D, past), g = goal(), best = Math.max.apply(null, vs), top = Math.max(best, g, HR);
      var before = sum(D, past.map(function (k) { return addDays(k, -7); })), diff = tot - before, same = Math.abs(diff) < 5 * 60e3;
      var h = hero(tot, ["하루 평균 " + say(tot / past.length) + (best ? ", 가장 많이 한 날은 " + WD[wday(days[vs.indexOf(best)])] + "요일" : ""),
        before || tot ? "지난주" + (past.length < 7 ? " 같은 요일까지" : "") + (same ? "와 비슷합니다." : "보다 " + say(Math.abs(diff)) + (diff > 0 ? " 많습니다." : " 적습니다.")) : "",
        g ? "목표를 채운 날 " + past.filter(function (k) { return total(D, k) >= g; }).length + "일" : ""]);
      h += '<div class="stwo"><section class="ssec"><h2>날마다</h2><div class="sweek">' + days.map(function (k, i) {
        var in_ = '<span class="v">' + (vs[i] ? hmm(vs[i]) : "") + '</span><span class="p">' + (g ? '<em style="bottom:' + (g / top * 100).toFixed(1) + '%"></em>' : "") + '<i style="height:' + (vs[i] / top * 100).toFixed(1) + '%"></i></span><span class="d">' + WD[wday(k)] + "</span>";
        return k > t ? '<span class="fut">' + in_ + "</span>" : '<a href="#/study/day/' + k + '"' + (k === t ? ' class="now"' : "") + ' aria-label="' + md(k) + " " + say(vs[i]) + '">' + in_ + "</a>";
      }).join("") + "</div>" + (g ? '<p class="small muted">점선은 하루 목표 ' + say(g) + "입니다.</p>" : "") + "</section>" + subBars(past) + "</div>";
      return h;
    }
    function monthBody(days, t) {
      var past = days.filter(function (k) { return k <= t; }), vs = {}, tot = 0, n = 0, g = goal(), ref = HR;
      past.forEach(function (k) { vs[k] = total(D, k); tot += vs[k]; if (vs[k]) n++; ref = Math.max(ref, vs[k]); });
      if (g) ref = g;
      var h = hero(tot, ["공부한 날 " + n + "일" + (n ? ", 그날들의 평균 " + say(tot / n) : ""), g ? "목표를 채운 날 " + past.filter(function (k) { return vs[k] >= g; }).length + "일" : ""]);
      h += '<div class="stwo"><section class="ssec"><h2>날마다</h2><div class="cal scal">' + [1, 2, 3, 4, 5, 6, 0].map(function (w) { return '<div class="wd">' + WD[w] + "</div>"; }).join("");
      for (var i = 0; i < (wday(days[0]) + 6) % 7; i++) h += '<span class="blank"></span>';
      days.forEach(function (k) {
        var v = vs[k], lv = !v ? 0 : v >= ref ? 4 : 1 + Math.floor(v / ref * 3);
        h += k > t ? '<span class="blank fut">' + +k.slice(8) + "</span>" : '<a class="lv' + lv + (k === t ? " today" : "") + '" href="#/study/day/' + k + '" aria-label="' + md(k) + " " + say(v) + '">' + +k.slice(8) + "<small>" + (v ? hmm(v) : "") + "</small></a>";
      });
      return h + '</div><p class="small muted">' + (g ? "가장 진한 칸은 목표를 채운 날입니다." : "많이 한 날일수록 진합니다.") + "</p></section>" + subBars(past) + "</div>";
    }

    function subPick(cur) {
      var L = D.cfg.subjects.filter(function (x) { return !x.hidden || x.id === cur; });
      return '<div class="field"><span class="lab">과목</span><div class="seg spick">' + [{ id: "", name: "과목 없음" }].concat(L).map(function (x) {
        return '<label><input type="radio" name="ssub" value="' + esc(x.id) + '"' + ((cur || "") === x.id ? " checked" : "") + ">" + (x.id ? dot(x.id) : "") + esc(x.name) + "</label>";
      }).join("") + "</div></div>";
    }
    function segSheet(id, dk) {
      var x = id ? D.segs[id] : null; if (id && !x) return;
      var ds = x ? dayOf(x.s) : dk, de = x ? dayOf(x.e - 1) : dk, v0 = x ? clock(x.s) : "", v1 = x ? clock(x.e) : "", lastSub = null;
      if (!x) { var A0 = all(D).sort(function (p, q) { return q.e - p.e; })[0]; lastSub = A0 && subj(A0.sub) && !subj(A0.sub).hidden ? A0.sub : null; }
      A.sheet("<h2>" + (x ? "적힌 시간 고치기" : "공부한 시간 더하기") + "</h2><p class='lead'>" + md(ds) + (de !== ds ? "부터 " + md(de) + "까지 이어진 기록입니다." : ". 새벽 5시 전은 그날 밤으로 봅니다.") + "</p>" +
        '<div class="grid2"><div class="field"><label for="sgA">시작</label><input type="time" id="sgA" value="' + v0 + '"></div><div class="field"><label for="sgB">끝</label><input type="time" id="sgB" value="' + v1 + '"></div></div>' + subPick(x ? x.sub : lastSub) +
        '<p class="serr" role="alert" hidden></p><div class="btns"><button class="btn" id="sgOk">' + (x ? "저장" : "더하기") + "</button>" + (x ? '<button class="btn danger" id="sgDel">지우기</button>' : "") + "</div>", function (el) {
        el.querySelector("#sgOk").onclick = function () {
          var a = el.querySelector("#sgA").value, b = el.querySelector("#sgB").value, sub = (el.querySelector("[name=ssub]:checked") || {}).value || null;
          // 시각을 안 바꿨으면 초까지 그대로 둔다
          var s = x && a === v0 ? x.s : at(ds, a), e = x && b === v1 ? x.e : at(b === "05:00" ? addDays(de, 1) : de, b), moved = !x || s !== x.s || e !== x.e;
          var bad = moved ? problem(D, s, e, id) : null, er = el.querySelector(".serr");
          if (bad) { er.textContent = bad; er.hidden = false; return; }
          if (x) editSeg(id, { s: s, e: e, sub: sub }); else addSeg(s, e, sub);
          A.closeSheet(); A.rerender(); A.toast(x ? "고쳤습니다." : say(e - s) + "을 더했습니다.");
        };
        var del = el.querySelector("#sgDel");
        if (del) del.onclick = function () {
          editSeg(id, { del: 1 }); A.closeSheet(); A.rerender();
          A.toast(v0 + "–" + v1 + " 기록을 지웠습니다.", 7000, "되돌리기", function () { editSeg(id, { del: 0 }); A.rerender(); });
        };
      });
    }

    // 과목·목표
    function setup() {
      A.setTop("과목과 하루 목표", "#/study", "study");
      var on = D.cfg.subjects.filter(function (x) { return !x.hidden; }), off = D.cfg.subjects.filter(function (x) { return x.hidden; });
      A.main.innerHTML = '<p class="lead">음악 사이트의 집중 타이머와 함께 쓰는 설정입니다. 어느 쪽에서 바꿔도 양쪽에 반영됩니다.</p>' +
        '<div class="card"><h2>하루 목표</h2><div class="sgl"><input type="number" id="sgGoal" inputmode="decimal" min="0" max="24" step="0.5" aria-label="하루 목표 시간" value="' + (D.cfg.goal ? D.cfg.goal / 60 : "") + '" placeholder="없음"><span>시간</span><button class="btn" data-study="goal">저장</button></div><p class="small muted">비우면 목표 없이 기록만 합니다. 루틴 달성률에는 들어가지 않습니다.</p></div>' +
        '<div class="card"><h2>과목</h2><div class="list">' + on.map(function (x) { return '<button class="li sli" data-study="sub" data-id="' + esc(x.id) + '">' + dot(x.id) + '<span class="grow t">' + esc(x.name) + "</span>" + A.ICON.chev + "</button>"; }).join("") + '</div><form class="tdin" id="ssAdd" autocomplete="off"><input type="text" id="ssNew" maxlength="40" placeholder="새 과목 이름" aria-label="새 과목 이름"><button class="btn sm" type="submit">추가</button></form></div>' +
        (off.length ? '<div class="card"><h2>뺀 과목</h2><p class="lead">지난 기록에는 이름과 색이 남아 있습니다.</p><div class="list">' + off.map(function (x) { return '<div class="li">' + dot(x.id) + '<span class="grow t">' + esc(x.name) + '</span><button class="chipbtn" data-study="back" data-id="' + esc(x.id) + '">다시 넣기</button></div>'; }).join("") + "</div></div>" : "");
      A.main.onclick = function (e) { onClick(e); }; // false를 돌려주면 링크·추가 단추가 막힌다
      A.main.querySelector("#ssAdd").onsubmit = function (e) {
        e.preventDefault();
        var v = A.main.querySelector("#ssNew").value.trim(); if (!v) return;
        var old = D.cfg.subjects.filter(function (x) { return x.name === v; })[0];
        if (old && !old.hidden) { A.toast("이미 있는 과목입니다."); return; }
        if (old) restore(old.id); else editCfg(function (c) { c.subjects.push({ id: A.uid("r") + Date.now().toString(36), name: v, slot: freeSlot(D) }); });
        A.rerender();
      };
    }
    function restore(id) {
      editCfg(function (c) {
        var x = c.subjects.filter(function (y) { return y.id === id; })[0]; if (!x) return;
        delete x.hidden;
        if (!(x.slot >= 0) || c.subjects.some(function (y) { return y.id !== id && !y.hidden && y.slot === x.slot; })) x.slot = freeSlot(D, id);
      });
    }
    function subSheet(id) {
      var x = subj(id); if (!x) return;
      A.sheet('<h2>과목 고치기</h2><div class="field"><label for="ssName">이름</label><input type="text" id="ssName" maxlength="40" value="' + esc(x.name) + '"></div><p class="small muted">빼도 지난 기록은 그대로 남습니다.</p><div class="btns"><button class="btn" id="ssOk">저장</button><button class="btn ghost" id="ssOff">과목 빼기</button></div>', function (el) {
        function put(fn) { editCfg(function (c) { c.subjects.forEach(function (y) { if (y.id === id) fn(y); }); }); A.closeSheet(); A.rerender(); }
        el.querySelector("#ssOk").onclick = function () { var v = el.querySelector("#ssName").value.trim(); if (v) put(function (y) { y.name = v; }); };
        el.querySelector("#ssOff").onclick = function () { put(function (y) { y.hidden = true; }); };
      });
    }
    function onClick(e) {
      var b = e.target.closest("[data-study]"); if (!b) return false;
      var a = b.dataset.study;
      if (a === "add") segSheet(null, b.dataset.dk);
      else if (a === "edit") segSheet(b.dataset.id);
      else if (a === "sub") subSheet(b.dataset.id);
      else if (a === "back") { restore(b.dataset.id); A.rerender(); }
      else if (a === "goal") {
        var v = parseFloat(A.main.querySelector("#sgGoal").value) || 0;
        if (v < 0 || v > 24) { A.toast("0에서 24시간 사이로 적어 주십시오."); return true; }
        editCfg(function (c) { c.goal = Math.round(v * 60); }); A.rerender(); A.toast(v ? "하루 목표를 저장했습니다." : "목표 없이 기록합니다.");
      }
      return true;
    }
    return { sync: sync, view: view, todayCard: todayCard, historyCard: historyCard, onClick: onClick, state: function () { return SY.state; }, today: today };
  }

  return { dayOf: dayOf, dayStart: dayStart, at: at, clock: clock, merge: merge, onDay: onDay, total: total, bySub: bySub, problem: problem, weekOf: weekOf, say: say, make: make };
});
