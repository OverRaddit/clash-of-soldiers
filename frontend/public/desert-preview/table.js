const $ = (id) => document.getElementById(id);
const names = [
  "스카라베",
  "태양원반",
  "앙크열쇠",
  "금목걸이",
  "고양이상",
  "항아리",
  "연료",
  "식수고갈",
  "화재",
  "망원경",
  "비상 배낭",
  "투탕카멘의 계약",
];
const sub = [
  "아멘호테프 3세",
  "아케나텐",
  "하트셉수트",
  "클레오파트라 7세",
  "오소르콘 2세",
  "쿠푸",
  "오아시스로",
  "식수 부족",
  "연료 2장에 고립",
  "다음 카드 확인",
  "보급 또는 신호탄",
  "중복 1회 방어",
];
const effects = [
  "공용 구역에 3장이 모이면 오아시스에 도착합니다.",
  "3장이면 고립됩니다. 혼자 남으면 한도가 4장으로 늘어납니다.",
  "연료가 2장이면 즉시 고립됩니다. 그 전에는 불이 꺼집니다.",
  "다음 카드를 혼자 보고 처리한 뒤 바로 철수할 수 있습니다.",
  "식수고갈 1장을 덱에 섞거나 고립 시 유물 하나를 구할 신호탄을 챙깁니다.",
  "중복을 한 번 막습니다. 남아 있으면 유물과 도착 보너스를 잃고 신호탄도 쓸 수 없습니다.",
];
function card(n) {
  return (
    '<div class="card" data-n="' +
    n +
    '"><div class="art" style="background-position:' +
    (n % 4) * 33.33 +
    "% " +
    Math.floor(n / 4) * 50 +
    '%"></div><strong ' +
    (n === 11 ? 'style="font-size:.124em"' : "") +
    ">" +
    names[n] +
    "</strong><small>" +
    sub[n] +
    "</small></div>"
  );
}
const slot = (icon) =>
  '<div class="slot"><svg><use href="#' + icon + '"/></svg></div>';
let hand, scene, contract, busy, entries, remaining, exitPoints;
function log(t) {
  entries.unshift(t);
  $("history").innerHTML = entries
    .map(
      (e, i) =>
        "<div><span>" +
        String(entries.length - i).padStart(2, "0") +
        "</span>" +
        e +
        "</div>",
    )
    .join("");
  $("history").scrollTop = 0;
}
function render() {
  const n = hand.length,
    bonus = n >= 7 ? 12 : n >= 5 ? 5 : 0;
  exitPoints = (contract ? 0 : n + bonus) - 1;
  $("count").textContent =
    "내 유물 " + n + "종" + (contract ? " · 계약 보유" : "");
  $("bonus").textContent = contract
    ? "중복을 막기 전 철수하면 −1점"
    : (n < 5 ? 5 - n : 7 - n) + "종 더 모으면 세트 +" + (n < 5 ? 5 : 12) + "점";
  $("meter").innerHTML = Array.from(
    { length: 7 },
    (_, i) => '<span class="' + (i < n ? "lit" : "") + '"></span>',
  ).join("");
  $("cargo").innerHTML = [...hand, ...(contract ? [11] : [])]
    .map((x, i, a) =>
      card(x).replace(
        'class="card"',
        'class="card" style="--i:' +
          (i - (a.length - 1) / 2) +
          ";--d:" +
          Math.abs(i - (a.length - 1) / 2) +
          '"',
      ),
    )
    .join("");
}
function button(title, fn, gold = false) {
  const b = document.createElement("button");
  b.innerHTML = title;
  b.onclick = fn;
  if (gold) b.className = "gold";
  return b;
}
function actions(...buttons) {
  $("actions").replaceChildren(...buttons);
}
function lock(v) {
  busy = v;
  for (const key of ["restart", "guide", "scene", "settlement", "deck"])
    $(key).disabled = v;
  if (v) actions();
}
function reset() {
  document.querySelector(".notice").innerHTML =
    "<b>!</b> 화재가 나면 고립 · 연료가 나오면 도착";
  $("modal").close();
  scene = $("scene").selectedIndex;
  hand = [0, 1, 2, 3];
  contract = scene === 2;
  lock(false);
  $("others").innerHTML = ["지훈", "수진"]
    .map(
      (name, i) =>
        '<article><div class="who"><i>' +
        name[0] +
        "</i>" +
        name +
        ' <b>0점</b></div><div class="mini">' +
        card(5) +
        card(i ? 4 : 2) +
        '</div><span class="tag ' +
        (i ? "flare" : "") +
        '">' +
        (i ? "⚑ 신호탄" : "◆ 계약") +
        "</span></article>",
    )
    .join("");
  $("fuel").previousElementSibling.querySelector("b").innerHTML =
    "2 <em>/ 3</em>";
  $("fuel").innerHTML = card(6) + card(6) + slot("gas");
  $("water").innerHTML = card(7) + slot("drop") + slot("drop");
  $("discard").innerHTML = card(contract ? 9 : 8);
  remaining = 48 - Number(contract);
  $("left").textContent = remaining + "장";
  entries = [
    "민수 · 스카라베",
    "지훈 · 항아리",
    "수진 · 비상 배낭 → 신호탄",
    "민수 · 태양원반",
    "지훈 · 투탕카멘의 계약",
    "수진 · 식수고갈",
    "민수 · 앙크열쇠",
    "지훈 · 화재 진압",
    "수진 · 항아리",
    "민수 · 금목걸이",
    "지훈 · 앙크열쇠",
    "수진 · 고양이상",
    contract ? "민수 · 투탕카멘의 계약" : "민수 · 화재 진압",
  ].reverse();
  if (contract) entries.splice(1, 0, "민수 · 망원경 → 즉시 공개");
  log("지훈 · 연료");
  log("수진 · 연료 2장째");
  render();
  $("message").textContent = "내 차례 · 한 장 더 뒤집을까요?";
  actions(
    button('<svg><use href="#cards"/></svg>질주 계속', draw, true),
    button("조기 철수　" + exitPoints + "점", retreat),
  );
}
const wait = (ms) =>
  new Promise((r) =>
    setTimeout(
      r,
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 40 : ms,
    ),
  );
async function fly(from, to, n, flip = false) {
  const a = from.getBoundingClientRect(),
    b = to.getBoundingClientRect(),
    el = document.createElement("div");
  el.className = "fly";
  el.innerHTML = flip ? $("deck").innerHTML : card(n);
  document.body.append(el);
  const point = (r, w = r.width) => [
    r.x + (r.width - w) / 2,
    r.y + (r.height - 1.41 * w) / 2,
    w / 120,
  ];
  const start = point(a),
    end = point(
      b,
      to === $("stage") ? Math.min(innerWidth * 0.245, 128) : b.width,
    );
  const mid = [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2 - 32,
    Math.max(...[start[2], end[2]]) * 1.09,
  ];
  el.style.left = "0";
  el.style.top = "0";
  const frame = ([x, y, s], deg) => ({
    transform:
      "translate(" +
      x +
      "px," +
      y +
      "px) scale(" +
      s +
      ") perspective(600px) rotateY(" +
      deg +
      "deg)",
  });
  const animate = async (f, t) => {
    const anim = el.animate(f, {
      duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : t,
      easing: "ease-in-out",
      fill: "forwards",
    });
    await anim.finished;
  };
  if (flip) {
    await animate([frame(start, 0), frame(mid, 89)], 285);
    el.innerHTML = card(n);
    await animate([frame(mid, -89), frame(end, 0)], 285);
  } else await animate([frame(start, 0), frame(mid, 0), frame(end, 0)], 400);
  return el;
}
async function reveal(n, who = "민수") {
  $("left").textContent = --remaining + "장";
  $("message").textContent = who + " · 카드 공개";
  const el = await fly($("deck"), $("stage"), n, true);
  log(who + " · " + names[n]);
  $("message").textContent = who + " · " + names[n];
  await wait(780);
  return el;
}
async function toss(el, n) {
  const src = el.querySelector(".card") || el;
  const move = fly(src, $("discard"), n);
  el.style.visibility = "hidden";
  (await move).remove();
  $("discard").innerHTML = card(n);
  if (el.classList.contains("fly")) el.remove();
}
function dialog(html, ...buttons) {
  $("modal").innerHTML = html;
  $("modal").append(...buttons);
  $("modal").showModal();
}
function finish(t) {
  lock(false);
  $("deck").disabled = true;
  $("message").textContent = t;
  actions(
    button("다시 체험", reset, true),
    button("다른 장면 선택", () => {
      $("scene").selectedIndex = (scene + 1) % 5;
      reset();
    }),
  );
}
async function draw() {
  if (busy) return;
  lock(true);
  const n = [9, 0, 0, 8, 6][scene],
    el = await reveal(n);
  if (n === 9) {
    await toss(el, n);
    const peek = () =>
      dialog(
        "<h2>망원경 · 나만 보는 카드</h2>" +
          card(4) +
          "<p>새 유물입니다. 지금 공개하면 5종 세트를 완성합니다.</p>",
        button("즉시 공개", collect, true),
        ...["맨 위에 두기", "맨 아래로 보내기"].map((t) =>
          button(t, () => {
            $("modal").close();
            log("민수 · " + t);
            after(t + " · 카드는 비공개입니다", t === "맨 위에 두기");
          }),
        ),
      );
    actions(button("다시 확인", peek, true));
    peek();
  } else if (n === 0) {
    $("message").textContent = contract
      ? "계약 발동 · 중복만 버립니다"
      : "미이라의 저주 · 유물 4종을 잃습니다";
    const field = document.querySelector(".field");
    field.dataset.effect = contract ? "계약 발동" : "미이라의 저주";
    const duplicate = $("cargo").firstChild;
    duplicate.style.outline = "3px solid #ff7958";
    await wait(850);
    const targets = contract
      ? [$("cargo").lastChild]
      : Array.from($("cargo").children);
    for (const target of targets) {
      $("message").textContent = names[target.dataset.n] + " 버리기";
      await toss(target, +target.dataset.n);
      await wait(200);
    }
    await toss(el, n);
    delete field.dataset.effect;
    if (!contract) hand = [];
    log(contract ? "계약 소모 · 유물 보존" : "저주 · 유물 전부 상실");
    contract = false;
    render();
    finish(
      hand.length
        ? "계약으로 유물 4종을 지켰습니다"
        : "유물 0종 · 다음 차례부터 다시 모을 수 있어요",
    );
  } else await endEvent(n, el);
}
async function collect() {
  $("modal").close();
  actions();
  log("민수 · 즉시 공개");
  const el = await reveal(4);
  hand.push(4);
  render();
  const dest = $("cargo").lastChild;
  dest.style.visibility = "hidden";
  const move = fly(el.firstChild, dest, 4);
  el.remove();
  (await move).remove();
  dest.style.visibility = "";
  after("5종 완성 · 세트 보너스 +5점");
}
function after(t, top = false) {
  if (top) {
    $("message").textContent = t;
    actions(
      button(
        "조기 철수　3점",
        () => finish("3점 확정 · 다음 카드는 그대로 유지됩니다"),
        true,
      ),
      button("원정 유지", () =>
        finish("차례 종료 · 다음 카드는 그대로 유지됩니다"),
      ),
    );
    return;
  }
  $("message").textContent = t;
  actions(
    button("조기 철수　" + exitPoints + "점", retreat, true),
    button("원정 유지", () => opponent(false)),
  );
}
function retreat() {
  opponent(true);
}
async function opponent(exit) {
  lock(true);
  log("민수 · " + (exit ? "조기 철수" : "원정 유지"));
  $("message").textContent = exit
    ? exitPoints + "점 확정 · 지훈 차례"
    : "지훈 차례";
  await wait(800);
  await endEvent(8, await reveal(8, "지훈"), exit);
}
async function endEvent(n, el, exit = false) {
  if (n === 8) await toss(el, 8);
  else {
    const move = fly(el.firstChild, $("fuel").lastChild, 6);
    el.remove();
    (await move).remove();
    $("fuel").lastChild.outerHTML = card(6);
    $("fuel").previousElementSibling.querySelector("b").innerHTML =
      "3 <em>/ 3</em>";
  }
  if (n === 6)
    document.querySelector(".notice").textContent = "연료 3장 · 오아시스 도착";
  const t =
    n === 8 ? "연료 2장에 화재 발생 · 사막 고립" : "연료 3장 · 오아시스 도착";
  log(t);
  $("message").textContent = t;
  await wait(800);
  lock(false);
  $("deck").disabled = true;
  const show = () => score(exit, n === 6);
  actions(button("정산 다시 보기", show, true), button("다시 체험", reset));
  show();
}
function score(exit, arrival, preview = false) {
  const n = preview ? 5 : hand.length,
    bonus = n >= 5 ? 5 : 0;
  const rows = [
    [
      "민수",
      exit ? "조기 철수" : arrival ? "오아시스 도착" : "화재 고립",
      exit || arrival
        ? "유물 " + n + " + 세트 " + bonus + (exit ? " − 철수 1" : " + 도착 5")
        : "유물 " + n + "종 상실 · 신호탄 없음",
      exit || arrival ? n + bonus + (exit ? -1 : 5) : 0,
    ],
    [
      "지훈",
      "계약 몰수",
      "미발동 계약 · 유물 2종" + (arrival ? "과 도착 보너스" : "") + " 몰수",
      0,
    ],
    [
      "수진",
      arrival ? "오아시스 도착" : "신호탄 사용",
      arrival ? "유물 2 + 도착 5" : "유물 2종 중 1장 구출 · 세트 제외",
      arrival ? 7 : 1,
    ],
  ];
  dialog(
    "<h2>" +
      (preview ? "정산 예시 · " : "1차 원정 · ") +
      (arrival ? "오아시스 도착" : "화재 고립") +
      "</h2>" +
      rows
        .map(
          ([p, t, info, v], i) =>
            '<div class="result"><strong>' +
            p +
            "</strong><div>" +
            t +
            '<section class="mini recap">' +
            (i === 0
              ? preview
                ? [0, 1, 2, 3, 4]
                : hand
              : i === 1
                ? [5, 2, 11]
                : [5, 4, 10]
            )
              .map(
                (x, j) =>
                  '<span class="' +
                  ((i === 0 && !exit && !arrival) ||
                  i === 1 ||
                  (i === 2 && (j === 2 || (!arrival && j === 1)))
                    ? "lost"
                    : "") +
                  '">' +
                  card(x) +
                  "</span>",
              )
              .join("") +
            "</section><small>" +
            info +
            "</small></div><b>" +
            v +
            "점</b></div>",
        )
        .join("") +
      "<p>다음 선 플레이어 · " +
      (exit ? "민수 (첫 철수자)" : "지훈 (다음 좌석)") +
      "</p>",
    button("테이블 보기", () => $("modal").close()),
    button("다시 체험", reset, true),
  );
}
$("guide").onclick = () =>
  dialog(
    '<h2>이벤트 카드 도감</h2><div class="gallery">' +
      effects.map((t, i) => "<div>" + card(i + 6) + t + "</div>").join("") +
      "</div>",
    button("닫기", () => $("modal").close(), true),
  );
$("settlement").onclick = () => score(true, false, true);
$("restart").onclick = $("scene").onchange = reset;
$("deck").onclick = draw;
reset();
