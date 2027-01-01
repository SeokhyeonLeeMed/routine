// 동작 그림: 관절 좌표 두 자세(a → b, 사이에 m을 둘 수 있다)를 2-bone IK로 이어 움직이는 사람 그림을 그린다.
//   RT_FIG.svg(운동 id, { live: true })  → <svg> 글자. live면 RT_FIG.play(root)가 움직인다(동작 줄이기 설정이면 멈춘 그림)
// 자세: h 엉덩이 · s 어깨 · hd 머리(없으면 몸통 방향) · a1/a2 손 · l1/l2 발목(1이 앞쪽, 2가 뒤쪽) · f1/f2 발끝 방향
//   손은 [x, y, 팔 마디 길이]도 된다. k1/k2·e1/e2는 무릎·팔꿈치를 직접 정할 때(바닥에 댄 무릎, 화면 쪽으로 굽힌 다리). 바닥은 y=130.
// 운동: st 곧게 편 다리 [1, 2] · sa 곧게 편 팔 · po 엉덩이·어깨를 축으로 도는 팔다리(["l2"]) · lift 옮길 때 드는 높이 [l1, l2] · up2 뒤 팔꿈치를 위로
//   cyc 걷기·달리기(한 바퀴 8칸을 되풀이, 반대쪽은 반 바퀴 뒤)
// 고친 뒤에는 node _tools/test/figure_test.cjs — 디딘 발이 미끄러지는지, 마디 길이·무릎 방향·바닥을 지키는지 본다
(function () {
  "use strict";
  var ARM = 20, LEG = 29;
  var STAND = { h: [98, 68], s: [98, 24], a1: [102, 63], a2: [96, 63], l1: [100, 126], l2: [95, 126] };
  function st(o) { return Object.assign({}, STAND, o); }
  function up(o, p) { return Object.assign({}, o, p); }
  var T = { f1: [2, 8], f2: [2, 8] }, W = { f1: [6, 7], f2: [6, 7] }, BACK = { f1: [-9, 2], f2: [-9, 2] }; // 발끝으로 딛기 · 뒤꿈치 들기 · 발등을 바닥에
  var PUSH = { st: [1, 1],
    a: up(T, { h: [96.5, 101.7], s: [138, 87], a1: [140, 126], a2: [136, 126], l1: [42, 121], l2: [42, 121] }),
    b: up(T, { h: [99.8, 116.5], s: [143.6, 113], a1: [140, 126], a2: [136, 126], l1: [42, 121], l2: [42, 121] }) };
  var PLANK = up(T, { h: [97, 112], s: [140.5, 106], a1: [160, 126], a2: [158, 126], l1: [39.2, 120], l2: [39.2, 120] });
  var SIDE = { h: [95.3, 113.9], s: [138.8, 107], a1: [139, 127, 10], a2: [106, 107], l1: [38, 123], l2: [38, 123], f1: [-4, 0], f2: [-4, 0] };
  var PRONE = { h: [96, 122], s: [140, 122], a1: [179, 125], a2: [179, 125], l1: [38, 124], l2: [38, 124], f1: [-9, 0], f2: [-9, 0] };
  var SUP_L = { l1: [39.5, 110], l2: [39.5, 112], f1: [-9, -1], f2: [-9, -1] }, SUP_A = { s: [139.2, 113.5], a1: [176.5, 101], a2: [176.5, 103] };
  var SUPINE = { h: [92, 122], s: [48, 122], hd: [31, 120], a1: [52, 83], a2: [47, 83], l1: [121, 93], l2: [118, 91], f1: [3, -8], f2: [3, -8] };
  var F = {
    // 제자리 걷기: 무릎을 번갈아 들고, 바꾸는 사이에는 두 발이 바닥에 있다
    warmup: { a: st({ l1: [108, 98], a2: [116, 52], a1: [84, 56] }), m: st({}), b: st({ l2: [104, 98], a1: [116, 52], a2: [84, 56] }) },
    squat: { a: st({ a1: [108, 60], a2: [106, 60], l2: [96, 126] }), b: { h: [77, 98], s: [101, 61], a1: [140, 57], a2: [138, 59], l1: [100, 126], l2: [96, 126] } },
    pushup: PUSH, close_pushup: PUSH,
    // 앞발은 제자리, 뒷발만 들어서 뒤로 딛는다
    reverse_lunge: { lift: [0, 9], a: { h: [110, 68], s: [110, 24], a1: [114, 63], a2: [108, 63], l1: [112, 126], l2: [107, 126] }, b: { h: [86, 97], s: [89, 53], a1: [93, 92], a2: [87, 92], l1: [112, 126], l2: [46, 119], f2: [5, 9] } },
    plank: { slow: 1, st: [1, 1], a: PLANK, b: up(PLANK, { h: [97, 111] }) },
    calf_raise: { wall: 137, st: [1, 1], a: st({ h: [99, 68], s: [99, 24], a1: [134, 38], a2: [134, 40], f1: [12, 2], f2: [12, 2] }), b: { h: [102.5, 60], s: [102.5, 16], a1: [134, 38], a2: [134, 40], l1: [104.5, 118], l2: [99.5, 118], f1: [7.5, 10], f2: [7.5, 10] } },
    door_row: { post: 148, st: [1, 1], a: { h: [124.1, 71.2], s: [109.8, 29.6], a1: [146, 45], a2: [146, 47], l1: [143, 126], l2: [140, 126] }, b: { h: [134.9, 68.6], s: [128.8, 25], a1: [146, 45], a2: [146, 47], l1: [143, 126], l2: [140, 126] } },
    // 몸통과 뒷다리가 한 줄로 같이 기운다
    sl_rdl: { st: [0, 1], po: ["l2"], a: st({ l2: [90, 124], a1: [104, 63], a2: [100, 63] }), b: { h: [90, 72], s: [133.7, 77.4], a1: [137, 116], a2: [133, 116], l1: [100, 126], l2: [32.5, 65], f2: [-1, 9] } },
    // 위에서 어깨–엉덩이–무릎이 한 줄, 정강이는 수직
    glute_bridge: { sa: 1, a: { h: [85, 123], s: [41, 122], hd: [24, 121], a1: [80, 127], a2: [80, 127], l1: [111, 126], l2: [108, 126] }, b: { h: [82.6, 107], s: [41, 122], hd: [24, 121], a1: [80, 127], a2: [80, 127], l1: [111, 126], l2: [108, 126] } },
    prone_yt: { top: 1, sa: 1, st: [1, 1], po: ["a1", "a2"], a: { h: [84, 66], s: [128, 66], a1: [161, 43], a2: [161, 89], l1: [27, 59], l2: [27, 73], f1: [-7, 0], f2: [-7, 0] }, b: { h: [84, 66], s: [128, 66], a1: [128, 26], a2: [128, 106], l1: [27, 59], l2: [27, 73], f1: [-7, 0], f2: [-7, 0] } },
    dead_bug: { sa: 1, po: ["a2"], a: SUPINE, b: up(SUPINE, { a2: [12, 106], l1: [149, 113] }) },
    // 두 발은 제자리, 엉덩이가 곧게 아래로. 뒷무릎은 엉덩이 조금 뒤에서 바닥 가까이
    split_squat: { chair: [34, 97], a: { h: [99, 73], s: [101, 29], a1: [105, 68], a2: [98, 68], l1: [121, 126], l2: [63, 92.5], f2: [-9, 1] }, b: { h: [94, 97], s: [99, 53.5], a1: [103, 92], a2: [96, 92], l1: [121, 126], l2: [63, 92.5], f2: [-9, 1] } },
    pike_pushup: { st: [1, 1], a: up(W, { h: [86, 68], s: [123.1, 91.7], a1: [142, 127, 20], a2: [139, 127, 20], l1: [63, 121], l2: [61, 121] }), b: up(W, { h: [93, 72], s: [125, 102.5], hd: [138, 115.5], a1: [142, 127, 16], a2: [139, 127, 16], l1: [63, 121], l2: [61, 121] }) },
    side_plank: { slow: 1, st: [1, 1], up2: 1, a: up(SIDE, { h: [95, 122], s: [137, 109], a2: [105, 115] }), b: SIDE },
    superman: { st: [1, 1], a: PRONE, b: up(PRONE, up(SUP_L, SUP_A)) },
    side_abduction: { st: [1, 0], up2: 1, po: ["l1"], a: { h: [94, 120], s: [50, 118], hd: [33, 114], a1: [14, 124], a2: [82, 112], l1: [151.5, 117], k2: [122, 124], l2: [146, 125] }, b: { h: [94, 120], s: [50, 118], hd: [33, 114], a1: [14, 124], a2: [82, 112], l1: [141, 86.5], k2: [122, 124], l2: [146, 125] } },
    walk: { cyc: { dur: 1.15, h: [[98, 70]], s: [1, -44], arm: [37, 5, 28], leg: [[122, 122, 8, -3], [110, 126, 9, 2], [98, 126, 9, 2], [86, 125, 9, 3], [75, 119, 6, 7], [80, 111, 6, 6], [98, 116, 9, 1], [115, 117, 9, -2]] } },
    run: { cyc: { dur: 0.8, h: [[96, 66], [96, 69], [96, 66], [96, 63]], s: [7, -43], arm: [28, 11, 47], leg: [[107, 121, 9, 2], [95, 124, 9, 2], [81, 120, 7, 6], [69, 113, 4, 9], [54, 97, -5, 8], [70, 88, -2, 9], [100, 98, 8, 5], [116, 109, 9, 1]] } },
    hip_flexor_stretch: { slow: 1, a: { h: [97, 97.6], s: [97, 53.6], a1: [117, 86], a2: [115, 88], l1: [131, 126], k2: [91, 126], l2: [63, 125], f2: [-9, 2] }, b: { h: [108, 102.5], s: [108, 58.5], a1: [125, 93], a2: [123, 95], l1: [131, 126], k2: [91, 126], l2: [63, 125], f2: [-9, 2] } },
    // 팔꿈치와 팔뚝은 문틀에 붙어 있고 몸만 앞으로 나간다
    doorway_stretch: { slow: 1, post: 120, lift: [6, 0], a: { h: [100, 70], s: [101, 26], e1: [117, 26], a1: [117, 6], e2: [115, 27], a2: [115, 7], l1: [104, 126], l2: [96, 126] }, b: { h: [124, 72], s: [127, 28], e1: [117, 26], a1: [117, 6], e2: [115, 27], a2: [115, 7], l1: [138, 126], l2: [97, 121.5], f2: [6, 7] } },
    hamstring_stretch: { slow: 1, st: [1, 1], po: ["l1"], a: { h: [90, 122], s: [46, 122], hd: [29, 120], a1: [84, 104, 24], a2: [82, 106, 24], l1: [131, 81], l2: [148, 124], f1: [-6, -6], f2: [2, -8] }, b: { h: [90, 122], s: [46, 122], hd: [29, 120], a1: [88, 102, 24], a2: [86, 104, 24], l1: [88, 64], l2: [148, 124], f1: [-8, -2], f2: [2, -8] } },
    // 위에서 본 모습: 배 쪽이 화면 아래. 허벅지가 배 쪽으로 90°, 정강이는 발 쪽으로 90°
    open_book: { slow: 1, top: 1, sa: 1, a: { h: [104, 58], s: [60, 58], a1: [62, 98], a2: [58, 98], k1: [110, 86.4], l1: [138.5, 91], k2: [106, 87], l2: [134.5, 93], f1: [-1, 8], f2: [-1, 8] }, b: { h: [104, 58], s: [60, 58], a1: [60, 18], a2: [58, 98], k1: [110, 86.4], l1: [138.5, 91], k2: [106, 87], l2: [134.5, 93], f1: [-1, 8], f2: [-1, 8] } },
    childs_pose: { slow: 1, a: up(BACK, { h: [64, 104], s: [72, 61], a1: [92, 95], a2: [89, 96], l1: [57, 125], l2: [55, 125] }), b: up(BACK, { h: [64, 104], s: [106, 117], hd: [121, 121], a1: [145, 126], a2: [143, 126], l1: [57, 125], l2: [55, 125] }) }
  };
  // 단계에 따라 자세가 달라지는 것: "운동@단계 번호"(lib.js levels 순서). 없으면 기본 그림
  var STEP = { wall: 137, box: [107, 124, 30], st: [1, 1], a: { h: [99, 66], s: [99, 22], a1: [134, 36], a2: [134, 38], l1: [101, 123.5], l2: [99, 123.5], f1: [12, -3], f2: [12, -3] }, b: { h: [103, 56], s: [103, 12], a1: [134, 36], a2: [134, 38], l1: [105.5, 112], l2: [103.5, 112], f1: [7.5, 8.5], f2: [7.5, 8.5] } };
  var V = {
    "squat@0": { box: [42, 104, 38], a: F.squat.a, b: { h: [70, 96], s: [92, 58], a1: [130, 54], a2: [128, 56], l1: [100, 126], l2: [96, 126] } },
    "squat@4": { box: [42, 104, 38], a: up(F.squat.a, { l2: [114, 119], f2: [9, -3] }), b: { h: [70, 96], s: [94, 59], a1: [132, 55], a2: [130, 57], l1: [100, 126], l2: [126, 108], f2: [7, -6] } },
    "pushup@0": { wall: 140, st: [1, 1], a: { h: [94.8, 68.7], s: [100, 25], a1: [138, 36], a2: [138, 38], l1: [88, 126], l2: [85, 126] }, b: { h: [105, 71], s: [118, 29], a1: [138, 36], a2: [138, 38], l1: [88, 126], l2: [85, 126] } },
    "pushup@1": { box: [124, 90, 54], st: [1, 1], a: up(T, { h: [74.2, 84.1], s: [108, 56], a1: [132, 87], a2: [129, 87], l1: [30, 121], l2: [30, 121] }), b: up(T, { h: [79.9, 92.6], s: [118, 71], a1: [132, 87], a2: [129, 87], l1: [30, 121], l2: [30, 121] }) },
    "pushup@4": { box: [14, 98, 38], st: [1, 1], a: up(T, { h: [99.9, 89.1], s: [143.9, 90], a1: [139, 127], a2: [136, 127], l1: [42, 88], l2: [42, 88] }), b: up(T, { h: [98.1, 102.8], s: [140.6, 114], a1: [139, 127], a2: [136, 127], l1: [42, 88], l2: [42, 88] }) },
    "plank@0": { slow: 1, a: up(BACK, { h: [98.4, 118.6], s: [140.5, 106], a1: [160, 126], a2: [158, 126], l1: [42, 125], l2: [42, 125] }), b: up(BACK, { h: [98.4, 117.8], s: [140.5, 106], a1: [160, 126], a2: [158, 126], l1: [42, 125], l2: [42, 125] }) },
    "plank@3": { slow: 1, st: [1, 1], a: PLANK, b: up(PLANK, { l1: [39.8, 102], f1: [-1, 8] }) },
    "pike_pushup@0": { box: [138, 100, 38], st: [1, 1], a: up(W, { h: [66, 74], s: [110, 75], a1: [144, 96, 20], a2: [141, 96, 20], l1: [33, 121], l2: [31, 121] }), b: up(W, { h: [73, 79.5], s: [116.5, 84], hd: [133, 87], a1: [144, 96, 16.5], a2: [141, 96, 16.5], l1: [33, 121], l2: [31, 121] }) },
    "pike_pushup@3": { box: [18, 98, 38], st: [1, 1], a: up(W, { h: [95, 60], s: [127.5, 89.5], a1: [142, 127, 20], a2: [139, 127, 20], l1: [47, 89], l2: [45, 89] }), b: up(W, { h: [98, 66], s: [127, 99.5], hd: [138, 114], a1: [142, 127, 16.5], a2: [139, 127, 16.5], l1: [47, 89], l2: [45, 89] }) },
    "side_plank@0": { slow: 1, up2: 1, a: up(SIDE, { h: [97, 123], s: [137.5, 109.5], a2: [106, 116], k1: [68.5, 125], k2: [68.5, 125], l1: [58, 125], l2: [58, 125] }), b: up(SIDE, { h: [97.6, 117.7], s: [138.8, 107], a2: [107, 110], k1: [69, 125], k2: [69, 125], l1: [58, 125], l2: [58, 125] }) },
    "side_plank@2": { slow: 1, up2: 1, st: [1, 1], po: ["l1"], a: SIDE, b: up(SIDE, { l1: [44, 88] }) },
    "door_row@0": { post: 148, st: [1, 1], a: { h: [118.5, 70.6], s: [108, 28], a1: [146, 39], a2: [146, 40], l1: [132, 126], l2: [129, 126] }, b: { h: [129.5, 68.2], s: [127.6, 24.3], a1: [146, 39], a2: [146, 40], l1: [132, 126], l2: [129, 126] } },
    "glute_bridge@2": { sa: 1, st: [0, 1], a: up(F.glute_bridge.a, { l2: [139.5, 103], f2: [3, -8] }), b: up(F.glute_bridge.b, { l2: [137, 87], f2: [1, -9] }) },
    "glute_bridge@3": { sa: 1, st: [0, 1], box: [126, 99, 38], a: up(F.glute_bridge.a, { h: [84.5, 121], l1: [134, 93], f1: [2, -8], l2: [131, 86], f2: [2, -8] }), b: up(F.glute_bridge.b, { h: [80, 101], l1: [134, 93], f1: [2, -8], l2: [131, 73], f2: [0, -9] }) },
    "superman@0": { st: [1, 1], a: up(PRONE, SUP_A), m: PRONE, b: up(PRONE, SUP_L) },
    "dead_bug@0": { sa: 1, a: SUPINE, b: up(SUPINE, { l1: [149, 113] }) },
    "sl_rdl@0": { side: [112, 66], st: [0, 1], po: ["l2"], a: up(F.sl_rdl.a, { a2: [128, 48] }), b: up(F.sl_rdl.b, { a2: [165, 58] }) },
    "calf_raise@1": STEP,
    "calf_raise@2": up(STEP, { st: [1, 0], a: up(STEP.a, { l2: [78, 108], f2: [-4, 8] }), b: up(STEP.b, { l2: [82, 98], f2: [-4, 8] }) })
  };
  V["door_row@3"] = up(F.door_row, { a: up(F.door_row.a, { a2: [115, 69] }), b: up(F.door_row.b, { a2: [130, 64] }) });
  V["calf_raise@3"] = V["calf_raise@2"];
  [5, 6].forEach(function (i) { V["pushup@" + i] = V["pushup@4"]; });
  V["close_pushup@0"] = V["pushup@1"];
  F.stretch = F.hip_flexor_stretch;

  function n1(x) { return Math.round(x * 10) / 10; }
  function joint(p, q, l, sign) {
    var dx = q[0] - p[0], dy = q[1] - p[1], d = Math.max(0.01, Math.hypot(dx, dy)), e = q;
    if (d > 2 * l) { e = [p[0] + dx / d * 2 * l, p[1] + dy / d * 2 * l]; dx = e[0] - p[0]; dy = e[1] - p[1]; d = 2 * l; }
    var k = Math.sqrt(Math.max(0, l * l - d * d / 4));
    return { m: [p[0] + dx / 2 + sign * dy / d * k, p[1] + dy / 2 - sign * dx / d * k], e: e };
  }
  function mix(a, b, t) { return a.map(function (v, i) { return v + ((b[i] == null ? v : b[i]) - v) * t; }); }
  // 축 c를 중심으로 도는 점(마디 길이가 줄지 않게 각도로 섞는다)
  function swing(ca, a, cb, b, c, t) {
    var x = a[0] - ca[0], y = a[1] - ca[1], u = b[0] - cb[0], v = b[1] - cb[1], g = Math.atan2(y, x), d = Math.atan2(v, u) - g;
    if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    var r = Math.hypot(x, y); r += (Math.hypot(u, v) - r) * t; g += d * t;
    return [c[0] + r * Math.cos(g), c[1] + r * Math.sin(g)];
  }
  // 되풀이하는 8칸 값을 부드럽게 잇는다(Catmull-Rom)
  function loop(K, p) {
    var n = K.length; if (n === 1) return K[0];
    p = ((p % 1) + 1) % 1 * n; var i = Math.floor(p), t = p - i, q = [0, 1, 2, 3].map(function (d) { return K[(i + d - 1 + n) % n]; });
    return q[1].map(function (v, j) { var a = q[0][j], c = q[2][j], d = q[3][j]; return v + 0.5 * t * (c - a + t * (2 * a - 5 * v + 4 * c - d + t * (3 * (v - c) + d - a))); });
  }
  function gait(c, p) {
    var h = loop(c.h, p * 2), s = [h[0] + c.s[0], h[1] + c.s[1]], P = { h: h, s: s };
    [["1", 0], ["2", 0.5]].forEach(function (x) {
      var q = p + x[1], L = loop(c.leg, q), an = (c.arm[1] - c.arm[2] * Math.cos(2 * Math.PI * q)) * Math.PI / 180; // 팔은 같은 쪽 다리와 반대로
      P["l" + x[0]] = [L[0], L[1]]; P["f" + x[0]] = [L[2], L[3]];
      P["a" + x[0]] = [s[0] + c.arm[0] * Math.sin(an), s[1] + c.arm[0] * Math.cos(an)];
    });
    return P;
  }
  function pt(p) { return n1(p[0]) + " " + n1(p[1]); }
  // t(0–1)일 때의 모든 관절
  function pose(f, t) {
    var P = {}, k, A = f.a, B = f.b, u = t;
    if (f.cyc) P = gait(f.cyc, t);
    else {
      if (f.m) { if (t < 0.5) { B = f.m; u = ease(t * 2); } else { A = f.m; u = ease(t * 2 - 1); } }
      for (k in A) P[k] = mix(A[k], B[k] || A[k], u);
      P.s = swing(A.h, A.s, B.h, B.s, P.h, u);
      (f.po || []).forEach(function (x) { var c = x[0] === "l" ? "h" : "s"; P[x] = swing(A[c], A[x], B[c], B[x], P[c], u); });
      ["f1", "f2"].forEach(function (x) { P[x] = mix(A[x] || [9, 2], B[x] || [9, 2], u); });
      if (f.lift) { P.l1[1] -= f.lift[0] * Math.sin(Math.PI * t); P.l2[1] -= f.lift[1] * Math.sin(Math.PI * t); }
    }
    if (!P.hd) { var dx = P.s[0] - P.h[0], dy = P.s[1] - P.h[1], d = Math.hypot(dx, dy) || 1; P.hd = [P.s[0] + dx / d * 17, P.s[1] + dy / d * 17]; }
    ["1", "2"].forEach(function (n, i) {
      var a = P["a" + n], l = P["l" + n], half = function (p, q) { return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }, j;
      if (!P["k" + n]) { if (f.st && f.st[i]) P["k" + n] = half(P.h, l); else { j = joint(P.h, l, LEG, 1); P["k" + n] = j.m; P["l" + n] = j.e; } }
      if (!P["e" + n]) { if (f.sa) P["e" + n] = half(P.s, a); else { j = joint(P.s, a, a[2] || ARM, i && f.up2 ? 1 : -1); P["e" + n] = j.m; P["a" + n] = j.e; } }
    });
    return P;
  }
  function frame(f, t) {
    var P = pose(f, t);
    function leg(n) { return "M" + pt(P.h) + "L" + pt(P["k" + n]) + "L" + pt(P["l" + n]) + "l" + pt(P["f" + n]); }
    function arm(n) { return "M" + pt(P.s) + "L" + pt(P["e" + n]) + "L" + pt(P["a" + n]); }
    return '<g class="fb"><path class="fl" d="' + leg(2) + '"/><path class="fa" d="' + arm(2) + '"/></g>' +
      '<path class="ft" d="M' + pt(P.h) + "L" + pt(P.s) + '"/><circle class="fh" cx="' + n1(P.hd[0]) + '" cy="' + n1(P.hd[1]) + '" r="8.5"/>' +
      '<path class="fl" d="' + leg(1) + '"/><path class="fa" d="' + arm(1) + '"/>';
  }
  function props(f) {
    var h = f.top ? "" : '<path d="M8 131.5H192"/>';
    if (f.chair) h += '<path d="M' + f.chair[0] + " " + f.chair[1] + "h32v34M" + f.chair[0] + " " + (f.chair[1] - 34) + 'v68"/>';
    if (f.box) h += '<path d="M' + f.box[0] + " 131V" + f.box[1] + "h" + f.box[2] + 'V131"/>';
    if (f.side) h += '<path d="M' + f.side[0] + " 131V-8h" + f.side[1] + 'V131"/>'; // 옆에 있는 벽
    if (f.post) h += '<path d="M' + f.post + ' -8V131.5"/>';
    if (f.wall) h += '<path d="M' + f.wall + ' -8V131.5"/>';
    return '<g class="fp">' + h + "</g>";
  }
  function svg(id, o) {
    o = o || {};
    if (o.lv != null && V[id + "@" + o.lv]) id += "@" + o.lv;
    var f = F[id] || V[id]; if (!f) return "";
    return '<svg class="fig" viewBox="0 -10 200 146" aria-hidden="true"' + (o.live ? ' data-fig="' + id + '"' : "") + ">" + props(f) + '<g class="fm">' + frame(f, o.t == null ? (f.cyc ? 0 : 1) : o.t) + "</g></svg>";
  }
  function ease(x) { return x <= 0 ? 0 : x >= 1 ? 1 : (1 - Math.cos(Math.PI * x)) / 2; }
  function phase(f, s) {
    if (f.cyc) return s / f.cyc.dur % 1;
    // 멈춤 0.4 → 가기 1.3 → 멈춤 0.5 → 오기 1.0초(천천히 내리고 조금 빠르게 올라오는 박자)
    var c = (f.slow ? s / 2 : s) % 3.2;
    return c < 0.4 ? 0 : c < 1.7 ? ease((c - 0.4) / 1.3) : c < 2.2 ? 1 : 1 - ease(c - 2.2);
  }
  function play(root) {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.querySelectorAll("svg[data-fig]").forEach(function (el) {
      if (el._on) return; el._on = 1;
      var seen = true;
      if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }).observe(el);
      var f = F[el.dataset.fig] || V[el.dataset.fig], g = el.querySelector(".fm"), t0 = 0, last = 0;
      requestAnimationFrame(function step(t) {
        if (!el.isConnected) return;
        if (!t0) t0 = t;
        if (seen && t - last > 30) { last = t; g.innerHTML = frame(f, phase(f, (t - t0) / 1000)); }
        requestAnimationFrame(step);
      });
    });
  }
  window.RT_FIG = { has: function (id) { return !!F[id]; }, top: function (id) { return !!(F[id] && F[id].top); }, svg: svg, play: play, pose: function (id, t) { return pose(F[id] || V[id], t); }, def: function (id) { return F[id] || V[id]; }, ids: Object.keys(F), variants: Object.keys(V) };
})();
