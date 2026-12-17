/* ================= الإعدادات: عدّلي هنا بس ================= */
const SEED_NAMES = [
  "مستر جاد",
  "مستر بولس",
  "مستر وليد منير",
  "ميس راندا",
  "يؤنا",
  "إبرام",
  "ماركو",
  "مستر صفوت",
  "مستر وليد كمال",
  "مستر هاني",
  "مستر جوزيف",
  "مستر كيرلس صفوت",
  "مستر ميشيل",
  "ميس مني",
  "ميس ايريني",
  "ميس جاناكليس",
  "ميس مريم",
  "ميس مارينا صفوت",
  "ميس مارسيل",
  "ميس ميرفت",
  "ميس نورا",
  "ميس سماح",
  "ميس شيرين",
  "ميس ساميه",
  "ميس مادلين",
  "مستر أشرف",
  "مستر بيشوي",
];
const ADMIN_HASH =
  "04beb040c71c5c67ca9a0d7f06ae332dcd79c511abc3306c95e54884670dc3be";
const CONFIG = {
  apiKey: "AIzaSyC1GL6CMdNFIGh8_fFrDvgyZ9ssBmAHu4M",
  databaseURL: "https://secret-santa-6129b-default-rtdb.firebaseio.com/",
  projectId: "secret-santa-6129b",
};
/* =========================================================== */

const $ = (s) => document.querySelector(s),
  app = $("#app");
let players = null,
  me = null,
  token = "",
  adminOk = localStorage.getItem("ss_admin") === ADMIN_HASH,
  opened = false,
  hide = false,
  refresh = () => {};

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids);
  return e;
}
const btn = (text, alt, fn, type = "button") =>
  h("button", { class: "btn" + (alt ? " alt" : ""), type, onclick: fn }, text);
function toast(t) {
  const x = $("#toast");
  x.textContent = t;
  x.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (x.hidden = true), 2600);
}
async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
window.hashPw = async (s) => {
  const x = await sha(s);
  console.log(x);
  return x;
}; // للـ Console: hashPw('باسوردك')

/* ---------- Firebase ---------- */
firebase.initializeApp(CONFIG);
const ref = firebase.database().ref("game/players");
const blank = (idx) => ({
  idx,
  claimed: false,
  token: "",
  receiver: "",
  confirmed: false,
  rerolled: false,
});
const names = () =>
  Object.keys(players).sort((a, b) => players[a].idx - players[b].idx);

// الاختيار: مش نفسه، ومش واحد اتاخد، ومينفعش آخر واحد يتبقى له اسمه هو
function pickFor(ps, who) {
  const all = Object.keys(ps),
    cur = ps[who].receiver;
  const taken = new Set(
    all.filter((n) => n !== who && ps[n].receiver).map((n) => ps[n].receiver),
  );
  const cands = all.filter((n) => n !== who && !taken.has(n) && n !== cur);
  const giversLeft = all.filter((n) => n !== who && !ps[n].receiver);
  const good = cands.filter((c) => {
    const recLeft = all.filter((n) => !taken.has(n) && n !== c);
    return !(
      giversLeft.length === 1 &&
      recLeft.length === 1 &&
      giversLeft[0] === recLeft[0]
    );
  });
  const pool = good.length ? good : cands;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
async function claim(n) {
  const t = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let ok = false;
  const r = await ref.transaction((ps) => {
    ok = false;
    if (!ps || !ps[n] || ps[n].claimed) return;
    ps[n].claimed = true;
    ps[n].token = t;
    ok = true;
    return ps;
  });
  if (r.committed && ok) {
    me = n;
    token = t;
    localStorage.setItem("ss_me", n);
    localStorage.setItem("ss_tok", t);
    route();
  } else toast("الاسم ده اتسحب خلاص");
}
async function act(kind) {
  let ok = false;
  const r = await ref.transaction((ps) => {
    ok = false;
    if (!ps) return;
    const p = ps[me];
    if (!p || p.token !== token) return;
    if (kind === "confirm") {
      if (!p.receiver) return;
      p.confirmed = true;
      ok = true;
      return ps;
    }
    if (kind === "draw") {
      if (p.receiver) return;
    }
    if (kind === "reroll") {
      if (!p.receiver || p.confirmed || p.rerolled) return;
    }
    const c = pickFor(ps, me);
    if (!c) return;
    p.receiver = c;
    if (kind === "reroll") p.rerolled = true;
    ok = true;
    return ps;
  });
  if (!(r.committed && ok)) {
    toast("مش فاضل غير الاسم دة, دخلت/ي متأخر");
    return false;
  }
  return r.snapshot.val()[me].receiver || true;
}
async function addName(n) {
  n = n.trim();
  if (!n || n.length > 30 || /[.#$\[\]\/]/.test(n))
    throw new Error("اكتبي اسم صالح (من غير . # $ [ ] /)");
  let dup = false;
  const r = await ref.transaction((ps) => {
    dup = false;
    ps = ps || {};
    if (ps[n]) {
      dup = true;
      return;
    }
    ps[n] = blank(Math.max(-1, ...Object.values(ps).map((p) => p.idx)) + 1);
    return ps;
  });
  if (dup) throw new Error("الاسم موجود بالفعل");
  if (!r.committed) throw new Error("حصلت مشكلة، جرّبي تاني");
}
const resetPlayer = (n) =>
  ref.transaction((ps) => {
    if (!ps || !ps[n]) return;
    ps[n] = blank(ps[n].idx);
    return ps;
  });
async function delName(n) {
  let bad = false;
  await ref.transaction((ps) => {
    bad = false;
    if (!ps || !ps[n]) return;
    if (ps[n].claimed || Object.values(ps).some((p) => p.receiver === n)) {
      bad = true;
      return;
    }
    delete ps[n];
    return ps;
  });
  if (bad)
    throw new Error("مينفعش تمسحي اسم اتسحب أو حد سحبه. صفّري الناس الأول.");
}

/* ---------- قايمة الأسماء ---------- */
function showList() {
  const sub = h("p", { class: "sub" }),
    grid = h("div", { class: "grid" });
  app.replaceChildren(h("h1", {}, "عجلة سانتا🎅"), sub, grid);
  refresh = () => {
    const list = names();
    // sub.textContent = `اختار اسمك من القايمة (اختيروا ${list.filter((n) => players[n].claimed).length} من ${list.length})`;
    grid.replaceChildren(
      ...list.map((n) => {
        const c = players[n].claimed,
          b = h("button", { class: "name", disabled: c }, (c ? "✅ " : "") + n);
        if (c) b.append(h("small", {}, "اتسحب خلاص"));
        else b.onclick = () => ask(n);
        return b;
      }),
    );
  };
  refresh();
}
function ask(n) {
  const o = h(
    "div",
    { class: "sheet" },
    h(
      "div",
      {},
      h("h2", {}, `كل سنة و انت طيب يا  ${n} Happy New Year 🎉`),
      //   h("p", {}, "بعد ما تأكد مش هتقدري تغيريه."),
      btn("يلا نختار", false, () => {
        o.remove();
        claim(n);
      }),
      h("button", { class: "no", onclick: () => o.remove() }, "الغاء"),
    ),
  );
  document.body.append(o);
}

/* ---------- شاشة العجلة ---------- */
const esc = (s) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
function wheelSVG(list) {
  const N = list.length,
    C = 150,
    R = 146,
    seg = 360 / N,
    pal = ["#c1121f", "#1f8a4c", "#f2c15b"];
  const pt = (deg, r) => {
    const a = (deg * Math.PI) / 180;
    return [C + r * Math.sin(a), C - r * Math.cos(a)];
  };
  const fs = N <= 8 ? 16 : N <= 14 ? 13 : N <= 22 ? 10 : 8;
  let out = "";
  list.forEach((n, i) => {
    let col = pal[i % 3];
    if (i === N - 1 && N > 1 && col === pal[0]) col = "#7a0c14";
    const txt = col === "#f2c15b" ? "#3a0a10" : "#fff",
      label = esc(n.length > 12 ? n.slice(0, 11) + "…" : n);
    if (N === 1) out += `<circle cx="${C}" cy="${C}" r="${R}" fill="${col}"/>`;
    else {
      const [x0, y0] = pt(i * seg, R),
        [x1, y1] = pt((i + 1) * seg, R);
      out += `<path d="M${C} ${C}L${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}Z" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
    }
    out += `<text x="${C + R * 0.6}" y="${C}" transform="rotate(${(i + 0.5) * seg - 90} ${C} ${C})" text-anchor="middle" dominant-baseline="middle" font-size="${fs}" font-weight="800" fill="${txt}">${label}</text>`;
  });
  return `<svg viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg"><circle cx="150" cy="150" r="149" fill="#f2c15b"/>${out}</svg>`;
}

function showGift() {
  opened = false;
  hide = false;
  let spinning = false,
    rot = 0;
  let others = [],
    wheelKey = "";
  const msg = h("p", { class: "msg" }),
    btns = h("div"),
    name = h("span");
  const result = h("div", { class: "result" }, name);
  const disc = h("div", { id: "disc" });
  buildWheel();
  const wrap = h(
    "div",
    { class: "wheelwrap" },
    h("div", { class: "pointer" }),
    disc,
    h("div", { class: "hub" }, "لف"),
  );
  app.replaceChildren(
    h("h1", {}, `أهلاً يا ${me} 🎄`),
    msg,
    wrap,
    result,
    btns,
  );
  // العجلة بتعرض بس الأسماء المتاحة: من غير اسمك، ومن غير اللي حد تاني سحبه
  function buildWheel(exclude) {
    const taken = new Set(
      names()
        .filter((n) => n !== me && players[n].receiver)
        .map((n) => players[n].receiver),
    );
    const list = names().filter(
        (n) => n !== me && !taken.has(n) && n !== exclude,
      ),
      key = list.join("|");
    if (key === wheelKey) return;
    wheelKey = key;
    others = list;
    disc.innerHTML = wheelSVG(list);
  }
  function spinTo(n) {
    return new Promise((res) => {
      const i = others.indexOf(n);
      if (i < 0) return res();
      const seg = 360 / others.length,
        center = (i + 0.5) * seg,
        jitter = (Math.random() - 0.5) * seg * 0.6;
      const cur = ((rot % 360) + 360) % 360;
      rot += 360 * 5 + ((((360 - center + jitter - cur) % 360) + 360) % 360);
      disc.style.transform = `rotate(${rot}deg)`;
      setTimeout(res, 5200);
    });
  }
  async function run(kind) {
    if (kind === "reroll") {
      wheelKey = "";
      buildWheel(players[me].receiver);
    }
    spinning = true;
    refresh();
    const rec = await act(kind);
    if (!rec) {
      spinning = false;
      refresh();
      return;
    }
    await spinTo(rec);
    spinning = false;
    opened = true;
    refresh();
    if (kind === "reroll") {
      result.classList.remove("pop");
      void result.offsetWidth;
      result.classList.add("pop");
    }
  }
  refresh = () => {
    const p = players[me];
    if (!p || p.token !== token) {
      me = null;
      token = "";
      localStorage.removeItem("ss_tok");
      return route();
    } // اتصفّر من الأدمن
    if (!spinning && !opened) buildWheel();
    msg.textContent = spinning
      ? "العجلة بتلف... 🎡"
      : !opened
        ? p.receiver
          ? "دوس على العجلة تشوف الاسم"
          : "دوس على العجلة تلفّها 🎡"
        : p.confirmed
          ? "كل سنة و انت/ي طيب/ة! 🥰 هتجيب/ي هدية ل "
          : "";
    const show = opened && !spinning;
    result.style.display = show ? "flex" : "none";
    name.textContent = hide ? "🤫" : p.receiver;
    btns.replaceChildren();
    if (!show) return;
    if (!p.confirmed) {
      btns.append(btn("تمام، أكّد", false, () => act("confirm")));
      if (!p.rerolled) btns.append(btn("اعد اللف", true, () => run("reroll")));
    }
  };
  wrap.onclick = async () => {
    if (opened || spinning) return;
    const p = players[me];
    if (p.receiver) {
      spinning = true;
      refresh();
      await spinTo(p.receiver);
      spinning = false;
      opened = true;
      refresh();
    } else run("draw");
  };
  refresh();
}

/* ---------- صفحة الأدمن (#admin) ---------- */
function showAdmin() {
  if (!adminOk) return adminLogin();
  const err = h("p", { class: "err" }),
    body = h("div"),
    title = h("h1", {}, "المتابعة 👀");
  const nameInput = h("input", { placeholder: "ضيفي اسم جديد" });
  const run = async (fn) => {
    try {
      await fn();
      err.textContent = "";
      return true;
    } catch (e) {
      err.textContent = e.message;
      return false;
    }
  };
  const addForm = h(
    "form",
    {
      class: "row",
      onsubmit: async (e) => {
        e.preventDefault();
        if (await run(() => addName(nameInput.value))) nameInput.value = "";
      },
    },
    nameInput,
    btn("إضافة", false, null, "submit"),
  );
  app.replaceChildren(
    title,
    addForm,
    err,
    body,
    btn("تسجيل خروج", true, () => {
      adminOk = false;
      localStorage.removeItem("ss_admin");
      route();
    }),
  );
  refresh = () => {
    const list = names(),
      got = new Set(list.map((n) => players[n].receiver).filter(Boolean));
    title.textContent = `المتابعة 👀 (اختيروا ${list.filter((n) => players[n].claimed).length} من ${list.length})`;
    const tags = (a) =>
      h(
        "div",
        {},
        ...(a.length ? a : ["لا أحد"]).map((n) =>
          h("span", { class: "tag" }, n),
        ),
      );
    const rows = list.map((n) => {
      const p = players[n];
      return h(
        "tr",
        {},
        h("td", {}, h("b", {}, n)),
        h(
          "td",
          {},
          !p.claimed
            ? "لسه مدخلش"
            : !p.receiver
              ? "دخل ومسحبش"
              : "سحب: " + p.receiver + (p.confirmed ? " ✅" : " (لسه مأكدش)"),
        ),
        h(
          "td",
          {},
          p.claimed
            ? btn(
                "تصفير",
                true,
                () => confirm("تصفير " + n + "؟") && run(() => resetPlayer(n)),
              )
            : "",
          !p.claimed && !got.has(n)
            ? btn(
                "مسح",
                true,
                () => confirm("مسح " + n + "؟") && run(() => delName(n)),
              )
            : "",
        ),
      );
    });
    body.replaceChildren(
      h("table", {}, ...rows),
      h("h3", {}, "ناس محدش اختارهم"),
      tags(list.filter((n) => !got.has(n))),
      h("h3", {}, "ناس لسه ملعبوش"),
      tags(list.filter((n) => !players[n].receiver)),
    );
  };
  refresh();
}
function adminLogin() {
  const pw = h("input", { type: "password", placeholder: "الباسورد" }),
    err = h("p", { class: "err" });
  const form = h(
    "form",
    {
      onsubmit: async (e) => {
        e.preventDefault();
        try {
          if ((await sha(pw.value)) === ADMIN_HASH) {
            adminOk = true;
            localStorage.setItem('ss_admin', ADMIN_HASH);
            route();
          } else {
            err.textContent = "الباسورد غلط";
          }
        } catch {
          err.textContent = "افتحي الموقع من اللينك (https) مش من الملف مباشرة";
        }
      },
    },
    pw,
    btn("دخول", false, null, "submit"),
    err,
  );
  app.replaceChildren(h("h1", {}, "دخول الأدمن 🔐"), form);
}

/* ---------- التوجيه والتشغيل ---------- */
function route() {
  refresh = () => {};
  if (location.hash === "#admin") return showAdmin();
  me ? showGift() : showList();
}
addEventListener("hashchange", route);

if (CONFIG.apiKey === "YOUR_API_KEY") {
  app.replaceChildren(
    h("h1", {}, "سيكريت سانتا 🎅"),
    h("p", {}, "لسه محتاجة تحطي إعدادات Firebase في أول الملف."),
  );
} else {
  app.replaceChildren(h("p", {}, "ثواني..."));
  ref.transaction(
    (ps) => ps || Object.fromEntries(SEED_NAMES.map((n, i) => [n, blank(i)])),
  ); // أول مرة بس
  let ready = false;
  ref.on(
    "value",
    (s) => {
      players = s.val() || {};
      if (!ready) {
        ready = true;
        const n = localStorage.getItem("ss_me"),
          t = localStorage.getItem("ss_tok");
        if (n && players[n] && players[n].token === t) {
          me = n;
          token = t;
        }
        route();
      } else refresh();
    },
    () => toast("مشكلة في الاتصال"),
  );
}

/* ---------- الشجرة والتلج ---------- */
$("#lights").innerHTML = [
  [50, 38, "#ffd84d", 0],
  [38, 60, "#ff5a5a", 0.4],
  [64, 62, "#7ad7ff", 0.8],
  [30, 86, "#ffd84d", 1.2],
  [52, 84, "#ff5a5a", 0.2],
  [72, 88, "#ffd84d", 0.6],
  [22, 108, "#7ad7ff", 1],
  [46, 110, "#ffd84d", 1.4],
  [68, 110, "#ff5a5a", 0.3],
  [84, 110, "#ffd84d", 0.9],
]
  .map(
    ([x, y, c, d]) =>
      `<circle cx="${x}" cy="${y}" r="3.4" fill="${c}" class="twinkle" style="animation-delay:${d}s"/>`,
  )
  .join("");
(function () {
  const c = $("#snow"),
    x = c.getContext("2d");
  let W, H;
  const size = () => {
    W = c.width = innerWidth;
    H = c.height = innerHeight;
  };
  size();
  addEventListener("resize", size);
  const NUM = 90,
    f = Array.from({ length: NUM }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 3,
      s: 0.4 + Math.random() * 1.2,
      d: Math.random() * 6,
    }));
  const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  (function tick() {
    x.clearRect(0, 0, W, H);
    x.fillStyle = "rgba(255,255,255,.85)";
    x.beginPath();
    f.forEach((p) => {
      if (!rm) {
        p.y += p.s;
        p.d += 0.01;
        p.x += Math.sin(p.d) * 0.5;
        if (p.y > H) {
          p.y = -5;
          p.x = Math.random() * W;
        }
      }
      x.moveTo(p.x + p.r, p.y);
      x.arc(p.x, p.y, p.r, 0, 7);
    });
    x.fill();
    if (!rm) requestAnimationFrame(tick);
  })();
})();
