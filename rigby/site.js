// Rigby dataset site: a hash-routed static app over data/*.json (build_site.py), hf/ (the dataset) and media/ (videos).
"use strict";
// the data files carry the build number of the page, so a browser keeps them until the next release
const BUILD = new URL(document.currentScript.src).searchParams.get("v") || "0";
// actuated joints: nq holds 7 more coordinates, the floating base's or (fixed base) the block's; a joint can have two actuators
const joints = b => Math.min(b.nq - 7, b.nu);
const S = { clips: [], bodies: [], meta: null, recorded: [], contrib: [], matrix: null, byBody: {}, bodyOf: {}, sideCache: {} };
const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nice = s => String(s ?? "").replace(/_/g, " ");
const fmt = (n, d = 0) => n == null ? "–" : Number(n).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
const label = b => (S.bodyOf[b] || {}).label || nice(b);
const ARM = { P: "Primitives", J: "Joint keyframes" };
const CHECK_NAMES = {
  joint_limits: "Joint limits", self_collision: "Self-collision", ground: "Floor penetration", foot_slip: "Planted feet stay put",
  support: "Centre of mass over support", reach: "Targets within reach", ik: "Targets reached (IK)", continuity: "Smooth joint motion",
  wheel_slip: "Wheels roll without slipping", arm_in_object: "Arm clear of objects", program: "Sequence compiles",
};
const SKILL_ORDER = ["wave", "point", "reach_forward", "trace_circle", "crouch", "turn_in_place", "bow", "twist", "lift_and_hold", "tap_twice", "kick_swing", "step_forward"];

// ------------------------------------------------------------------ video loading: only what is on screen plays
const io = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target;
  if (e.isIntersecting) { if (!v.src && v.dataset.src) v.src = v.dataset.src; v.play().catch(() => {}); }
  else if (!v.paused) v.pause();
}), { rootMargin: "200px" });
// a file of the site's own media folder, or a full address (a contributed recording plays from the dataset on Hugging Face)
const media = src => /^https:/.test(src || "") ? src : `media/${src}`;
function vid(src, cls = "") {
  if (!src) return `<div class="media ${cls}" aria-hidden="true"></div>`;
  return `<div class="media ${cls}"><video data-src="${esc(media(src))}" muted loop playsinline preload="none"></video></div>`;
}
function wireVideos(root = document) { root.querySelectorAll("video[data-src]").forEach(v => io.observe(v)); }

// ------------------------------------------------------------------ boot
async function boot() {
  const [clips, bodies, meta, recorded, contrib] = await Promise.all([...["clips", "bodies", "meta"].map(n => fetch(`data/${n}.json?v=${BUILD}`).then(r => r.json())),
    fetch(`data/recorded.json?v=${BUILD}`).then(r => r.ok ? r.json() : []).catch(() => []),
    fetch(`data/contributions.json?v=${BUILD}`).then(r => r.ok ? r.json() : []).catch(() => [])]);
  S.clips = clips; S.bodies = bodies; S.meta = meta; S.recorded = recorded || []; S.contrib = contrib || [];
  for (const b of bodies) S.bodyOf[b.body] = b;
  for (const c of clips) (S.byBody[c.body] ||= []).push(c);
  window.addEventListener("hashchange", route);
  route();
}
function route() {
  const h = location.hash.replace(/^#\/?/, "");
  const [page, ...rest] = h.split("/");
  document.querySelectorAll("[data-nav]").forEach(a => a.setAttribute("aria-current", a.dataset.nav === (page || "home") ? "page" : "false"));
  window.removeEventListener("scroll", heroScroll);
  const app = $("#app");
  if (page === "browse") app.innerHTML = browsePage(new URLSearchParams(rest.join("/")));
  else if (page === "clip") return clipPage(app, rest[0], rest.slice(1).join("/"));
  else if (page === "robot") app.innerHTML = robotPage(rest[0]);
  else if (page === "robots") app.innerHTML = robotsPage();
  else if (page === "recorded") { app.innerHTML = rest.length > 1 ? recordedClipPage(rest.join("/")) : recordedPage(); window.scrollTo(0, 0); }
  else if (page === "contributed") { app.innerHTML = contributedPage(rest.join("/")); window.scrollTo(0, 0); }
  else if (page === "matrix") return matrixPage(app, rest);
  else if (page === "contribute") app.innerHTML = `<div class="page-top">${contributeSection(true)}</div>`;
  else if (page === "get") app.innerHTML = getPage();
  else app.innerHTML = homePage();
  if (page === "browse") wireBrowse();
  if (!page) wireHome();
  wireVideos(app);
  if (!rest.length) window.scrollTo(0, 0);
}

// ------------------------------------------------------------------ home
const REPO_URL = "https://github.com/zanebeeai/rigby", REPO_OPEN = false;   // the code repository: a link once it is public
const PAPER_URL = "";   // the paper's address on arXiv. While this is empty the Paper button is shown dimmed and is not a link.
// First screen: every one of the 43 robots, mixed, in no order of body plan or skill, all of one size and on one ground;
// two robots are there twice, to fill nine columns by five rows. g: a generated clip (robot, skill); r: a recorded clip
// (its id), shown in its light render.
const FIRST = [
  { m: "monkey-push", h: "physics/astral_monkey-push", t: "Monkey: push a block" }, { g: ["franka_emika_panda", "trace_circle"] }, { g: ["astral_kitsune", "wave"] }, { g: ["unitree_h1", "wave"] },
  { r: "astral_shark/bank_recover" }, { g: ["v3_hexapod_s3101", "step_forward"] }, { g: ["boston_dynamics_spot", "bow"] }, { m: "mantis-stack", h: "physics/astral_prism_m-stack", t: "Praying mantis: stack blocks" },
  { g: ["universal_robots_ur5e", "wave"] }, { r: "astral_octopus/coconut_den" }, { g: ["unitree_go2", "trace_circle"] }, { g: ["apptronik_apollo", "point"] },
  { m: "crocodile-carry", h: "physics/astral_crocodile-carry", t: "Crocodile: carry an object" }, { g: ["mobile_crane", "reach_forward"] }, { g: ["astral_weaver_s", "wave"] }, { g: ["kinova_gen3", "point"] },
  { r: "astral_jellyfish/capture_release" }, { g: ["unitree_g1", "kick_swing"] }, { r: "astral_ember_f_b/cache_food" }, { m: "xarm7-push", h: "physics/ufactory_xarm7-push", t: "xArm7: push a block" },
  { g: ["anybotics_anymal_c", "turn_in_place"] }, { r: "astral_serpens_arbor/up_down" }, { g: ["mobile_wheeled_biped", "turn_in_place"] }, { m: "tortoise-push", h: "physics/astral_aegis_t-push", t: "Tortoise: push a block" },
  { g: ["mobile_dog_arm_v2", "lift_and_hold"] }, { r: "astral_vanta_l_b/ceiling_catch" }, { g: ["kuka_iiwa_14", "lift_and_hold"] }, { r: "astral_manta_ray_c/feeding_loop" },
  { g: ["v3_six_arm_crawler_s3103", "wave"] }, { g: ["booster_t1", "twist"] }, { g: ["unitree_a1", "crouch"] }, { g: ["astral_iguana", "reach_forward"] },
  { m: "octopus-carry", h: "physics/mobile_octopus-carry", t: "Mobile octopus: carry an object" }, { m: "dual-arm-stack", h: "physics/zoo_dual_arm-stack", t: "Dual arm: stack blocks" }, { g: ["astral_salamander", "lift_and_hold"] }, { g: ["v3_reverse_knee_quadruped_s3104", "kick_swing"] },
  { g: ["v3_hexapod_s20261104", "tap_twice"] }, { g: ["simple_dog", "twist"] }, { g: ["random_gripper_s41", "reach_forward"] }, { g: ["v3_reverse_knee_quadruped_s20261104", "step_forward"] },
  { r: "astral_dolphin_c/echo_retrieval" }, { r: "astral_seahorse_c/courtship_duet" }, { r: "astral_serpens_b/pipe_concertina" }, { r: "astral_kitsune/tipping_beam" }, { r: "astral_vanta_l_b/branch_hide" },
];
// The authors, in the paper's order, each with the numbers of their affiliations.
const AFFILS = ["University of Waterloo", "University of Toronto", "Simon Fraser University", "NVIDIA"];
const AUTHORS = [["Zane Beeai", "https://www.zanebeeai.com/", [1]], ["Angelo Wei", "https://www.linkedin.com/in/angelo-wei-a638232a2/", [2]],
  ["Tony Pan", "https://www.tony-pan.com/", [1]], ["Xue Bin Peng", "https://xbpeng.github.io/", [3, 4]],
  ["Russell Buchanan", "https://uwaterloo.ca/mechanical-mechatronics-engineering/profile/r6buchan", [1]], ["Yi Zhou", "https://zhouyisjtu.github.io/", []]];
function authorsHTML() {
  return `<p class="authors">${AUTHORS.map(([n, u, a]) => `<span class="au"><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>${a.length ? `<sup>${a.join(",")}</sup>` : ""}</span>`).join("")}</p>
      <p class="affils">${AFFILS.map((x, i) => `<span><sup>${i + 1}</sup>${esc(x)}</span>`).join("")}</p>`;
}
// The organized grid: animal robots among the others, the livelier skills first.
const GRID_ROWS = ["astral_kitsune", "unitree_h1", "astral_monkey", "unitree_go2", "astral_prism_m", "mobile_dog_arm_v2", "astral_weaver_s", "boston_dynamics_spot"];
const GRID_COLS = ["wave", "kick_swing", "trace_circle", "step_forward", "turn_in_place", "twist", "bow", "lift_and_hold"];
function bestClip(body, skill) {
  const cs = (S.byBody[body] || []).filter(c => c.src === "skill" && c.skill === skill && c.video);
  const score = c => (c.valid ? 4 : 0) + (c.label ? 1 : 0) + (c.arm === "P" ? .5 : 0) - (c.v || 0) * .1;
  return cs.sort((a, b) => score(b) - score(a))[0];
}
const recFind = id => { for (const g of S.recorded) { const c = g.clips.find(k => k.id === id); if (c) return { g, c }; } return null; };
function firstTiles() {
  return FIRST.map((t, i) => {
    const seed = Math.sin((i + 1) * 12.9898 + 78.233) * 43758.5453, z = (seed - Math.floor(seed)).toFixed(3);
    if (t.m) return `<a class="tile" href="#/contributed/${esc(t.h)}" data-z="${z}" aria-label="${esc(t.t)}"><video data-src="media/contrib/${esc(t.m)}.mp4" muted loop playsinline preload="none"></video></a>`;
    if (t.r) {
      const x = recFind(t.r), v = x && (x.c.video_light || x.c.video); if (!v) return "";
      return `<a class="tile" href="#/recorded/${esc(x.c.id)}" data-z="${z}" aria-label="${esc(x.g.name)}: ${esc(x.c.title)}"><video data-src="media/${esc(v)}" muted loop playsinline preload="none"></video></a>`;
    }
    const k = bestClip(t.g[0], t.g[1]); if (!k) return "";
    return `<a class="tile" href="#/clip/${esc(k.id)}" data-z="${z}" aria-label="${esc(label(k.body))}: ${esc(nice(k.skill))}"><video data-src="media/${esc(k.video)}" muted loop playsinline preload="none"></video></a>`;
  }).join("");
}
function paperButton() {
  const icon = `<img class="axi" src="arxiv-logo.svg" alt="">`;
  return PAPER_URL ? `<a class="btn ghost" href="${esc(PAPER_URL)}" target="_blank" rel="noopener">${icon}Paper</a>`
    : `<span class="btn ghost soon" aria-disabled="true" title="The paper is not on arXiv yet">${icon}Paper<small>soon</small></span>`;
}
function skillGrid() {
  const rows = GRID_ROWS.filter(b => S.bodyOf[b]), cols = GRID_COLS.filter(s => S.meta.skills.includes(s));
  let t = `<div class="ax corner"></div>` + cols.map(s => `<div class="ax top">${esc(nice(s))}</div>`).join("");
  for (const b of rows) {
    t += `<a class="ax side" href="#/robot/${esc(b)}">${esc(label(b))}</a>`;
    for (const sk of cols) {
      const k = bestClip(b, sk);
      t += k ? `<a class="tile" href="#/clip/${esc(k.id)}" aria-label="${esc(label(b))}, ${esc(nice(sk))}"><video data-src="media/${esc(k.video)}" muted loop playsinline preload="none"></video></a>`
        : `<div class="tile empty" aria-hidden="true"></div>`;
    }
  }
  return `<div class="mx-wrap"><div class="matrix flat" style="grid-template-columns:auto repeat(${cols.length}, minmax(84px, 1fr))">${t}</div></div>`;
}
// One released motion (the Panda's circle) carried to five robots by the released transfer; each passes all four of the
// paper's tests (transfer_demo.py scores and renders them).
const TRANSFER = [["source", "Franka Panda", "source, gripper"], ["unitree_h1", "Unitree H1", "arm"], ["boston_dynamics_spot", "Spot", "front foot"],
  ["v3_hexapod_s3101", "Hexapod", "front foot"], ["astral_crocodile", "Crocodile", "jaw"], ["mobile_dog_arm_v2", "Dog with an arm", "gripper"]];
function transferSection() {
  const fig = ([f, t, how]) => `<figure><div class="media"><video data-src="media/transfer/${f}.mp4" muted loop playsinline preload="none"></video></div><figcaption><b>${esc(t)}</b><span>${esc(how)}</span></figcaption></figure>`;
  const [src, ...to] = TRANSFER;
  return `<section class="band">
  <div class="wrap">
    <h2 class="h2">Cross-embodiment <b>skill transfer</b></h2>
    <p class="lede">Compose a motion once, and Rigby transfers it to other robots. Each robot reproduces it with its own primitives.</p>
    <div class="xfer"><div class="src">${fig(src)}</div><i class="xarrow" aria-hidden="true"></i><div class="to">${to.map(fig).join("")}</div></div>
    <p class="note tkey"><i class="s"></i>path on the source robot<i class="t"></i>path on the new robot</p>
    <div class="duel" role="img" aria-label="Transfers that are valid motions: Rigby 74 percent, inverse kinematics 27 percent">
      <h3>Transfers that give a valid motion</h3>
      <div><span>Rigby (ours)</span><i style="--p:74%" class="us"></i><b>74%</b></div>
      <div><span>Inverse kinematics (IK)</span><i style="--p:27%"></i><b>27%</b></div>
    </div>
  </div>
</section>`;
}
// Contributed recordings that show the breadth of the set, in the scenes they were made in.
const SHOW = [["dolphin-sprint", "water/astral_dolphin_b-sprint", "Dolphin", "sprint"], ["spider-beam", "physics/astral_weaver_s-cross_beam", "Spider", "cross a beam"],
  ["crocodile-bank", "water/astral_crocodile_b-bank_crossing", "Crocodile", "swim from bank to bank"], ["fox-dig", "physics/astral_ember_f_b-dig", "Fox", "dig"],
  ["jellyfish-maze", "water/astral_jellyfish-navigate_maze", "Jellyfish", "navigate a maze"], ["anymal-beam", "precision/anybotics_anymal_c-cross_beam", "ANYmal C", "cross a narrow beam"],
  ["octopus-prey", "water/astral_octopus-capture_prey", "Marine octopus", "capture prey"], ["spot-stairs", "physics/boston_dynamics_spot-climb_stairs", "Spot", "climb stairs"]];
function matrixSection() {
  const st = S.meta.stats, x = st.matrix || {};
  return `<section class="band dots">
  <div class="wrap">
    <h2 class="h2">Motion dataset and <b>Robot&ndash;Skill Matrix</b></h2>
    <p class="lede">${fmt(st.total_motions)} recordings on ${st.total_robots} robots. The matrix arranges them with robots as rows and skills as columns, on land and in the water: ${x.skills} skills, ${x.skills_seen} of them with at least one recording. Open a cell to compare its recordings.</p>
    <div class="showrow">${SHOW.map(([f, h, r, k]) => `<a href="#/contributed/${esc(h)}"><div class="media"><video data-src="media/contrib/${f}.mp4" muted loop playsinline preload="none"></video></div><b>${esc(r)}</b><span>${esc(k)}</span></a>`).join("")}</div>
    <div class="ctas" style="margin-top:22px"><a class="btn" href="#/matrix/land">Open the matrix</a><a class="btn ghost" href="#/matrix/marine">Marine robots</a></div>
    <h3 class="h3">Eight skills on eight robots</h3>
    <p class="note" style="max-width:70ch">A corner of the matrix. Each skill is asked for in one sentence, and each robot answers it in its own primitives.</p>
    ${skillGrid()}
  </div>
</section>`;
}
function homePage() {
  const st = S.meta.stats;
  const valid = (100 * st.valid / Math.max(st.clips, 1)).toFixed(1);
  const only = S.recorded.filter(g => !g.body).length;
  const nVal = S.recorded.reduce((a, g) => a + g.clips.filter(c => c.validated).length, 0);
  return `
<section class="hero" id="hero">
  <div class="hero-stick">
    <div class="hero-copy wrap">
      <h1 id="hero-title"><b>Rigby:</b> Motion Primitives for <span class="nb">Cross-Embodiment</span> Skill Transfer</h1>
      <div class="hero-rest" id="hero-rest">
      ${authorsHTML()}
      <p class="sub"><b>${st.total_robots} robots</b>, <b>${fmt(st.total_motions)} recordings</b>. From nothing but a robot's model, a language model proposes the robot's motion primitives and composes them into motions, which are checked on every frame and can be carried to other robots.</p>
      <div class="ctas"><a class="btn" href="https://huggingface.co/datasets/${esc(S.meta.hf_repo)}" target="_blank" rel="noopener"><img class="hfi" src="hf-logo.svg" alt="">Download dataset</a><a class="btn ghost" href="#/browse">Browse clips</a>${paperButton()}</div>
      </div>
    </div>
    <div class="stage" id="stage">
      <div class="plane" id="plane">
        <div class="mosaic" id="matrix">${firstTiles()}</div>
      </div>
    </div>
  </div>
</section>
<section class="band dots">
  <div class="wrap">
    <h2 class="h2">How Rigby generates motions <b>with motion primitives</b></h2>
    <p class="lede">From the robot model to a checked motion in four steps: the robot's primitives, the keyframe sequence that composes them, and the checks every frame passes. Pick an example; each panel shows the real files for that clip.</p>
    <div class="rail" id="rail"></div>
    <div class="pipe" id="pipe"></div>
  </div>
</section>
${transferSection()}
${matrixSection()}
<section class="band dark">
  <div class="wrap">
    <h2 class="h2">One pipeline, <b>every body plan</b></h2>
    <p class="lede">Arms, quadrupeds, humanoids, hexapods, octopuses, wheeled bodies, a crane and animal-inspired robots: each gets its own primitives, measured by forward kinematics, and every clip is composed from them.</p>
    <div class="stats four">
      <div class="stat"><b class="num">${fmt(st.total_motions)}</b><span>recordings in all, on ${st.total_robots} robots: ${fmt(st.total_hours, 1)} hours</span></div>
      <div class="stat"><b class="num">${fmt(st.clips)}</b><span>generated by the pipeline on ${st.bodies} robots, ${fmt(st.hours, 1)} hours (${fmt(st.skill_clips)} skill, ${fmt(st.taskblind_clips)} open-ended, ${fmt(st.procedural_clips)} procedural)</span></div>
      <div class="stat"><b class="num">${fmt(st.recorded_clips)}</b><span>recorded in physics simulation on the ${st.recorded_robots} animal-inspired robots: ${st.recorded_both} of them also have generated motions, ${st.recorded_only} (${esc((st.recorded_only_names || []).join(", "))}) have no generated motions</span></div>
      <div class="stat"><b class="num">${fmt(st.contributed)}</b><span>contributed recordings on all ${st.total_robots} robots, ${fmt(st.contributed_hours, 1)} hours: ${st.contributed_kinematic} kinematic and ${st.contributed_sim} in physics simulation, each passing a test of its task</span></div>
      <div class="stat"><b class="num">${st.total_robots}</b><span>robots: ${st.bodies} with generated motions (the paper's experiments ran on ${st.experiment_bodies} of them, ${st.held_out} held out for the transfer test) and ${st.recorded_only} in simulation only</span></div>
      <div class="stat"><b class="num">${fmt(st.primitives)}</b><span>pose primitives and ${fmt(st.gaits)} gaits, made before any motion is requested</span></div>
      <div class="stat"><b class="num">100%</b><span>of the generated clips pass every motion check on every frame; failing takes were removed</span></div>
      <div class="stat"><b class="num">${(st.matrix || {}).skills}</b><span>skills in the matrix, ${(st.matrix || {}).skills_seen} with a recording; ${st.skills} of them are the benchmark of the paper's experiments</span></div>
    </div>
  </div>
</section>
<section class="band dots">
  <div class="wrap">
    <h2 class="h2">${st.bodies} robots, <b>one method</b></h2>
    <p class="lede">The pipeline wrote primitives and motions for all ${st.bodies}.${only ? ` Another ${only} robots, swimmers and snakes, are in the dataset with physics simulations only.` : ""}</p>
    ${robotCards(true)}
    <a class="btn small ghost" style="margin-top:14px" href="#/robots">See all robots</a>
  </div>
</section>
${contributeSection(false)}
${getSection()}`;
}
function robotCards(scroll) {                     // scroll: one row that scrolls sideways (the home page), else a grid
  const gen = S.bodies.map(b => `
    <a class="rcard" href="#/robot/${esc(b.body)}">
      <div class="media">${b.still ? `<img src="media/${esc(b.still)}" alt="" loading="lazy">` : ""}</div>
      <div class="t"><span class="tag ${b.held_out ? "ho" : ""}">${esc(b.kind_label)}${b.held_out ? " · held out" : ""}</span><b>${esc(b.label)}</b>
      <span>${joints(b)} joints · ${b.modes} pose primitives · ${fmt((b.counts.skill || 0) + (b.counts.taskblind || 0))} skill clips</span></div>
    </a>`);
  // robots that are in the dataset with recorded motions only: among the others, and marked
  const rec = S.recorded.filter(g => !g.body).map(g => { const c = g.clips.find(k => k.video); return `
    <a class="rcard" href="#/robot/${esc(g.page_body)}">
      <div class="media">${c ? `<video data-src="media/${esc(c.video)}" muted loop playsinline preload="none"></video>` : ""}</div>
      <div class="t"><span class="tag ho">simulation only</span><b>${esc(g.name)}</b>
      <span>${g.clips.length} motions recorded in simulation</span></div>
    </a>`; });
  return `<div class="robots${scroll ? " hscroll" : ""}"${scroll ? ' tabindex="0" role="region" aria-label="Robots, scroll sideways"' : ""}>${gen.concat(rec).join("")}</div>`;
}
function getSection() {
  const repo = S.meta.hf_repo;
  return `<section class="band dark" id="get">
  <div class="wrap">
    <h2 class="h2">Get the data</h2>
    <p class="lede">Everything is on Hugging Face as plain files: NumPy arrays for the motion, JSON for everything else. Pull one robot or the whole set.</p>
    <div class="gs">
      <div class="stack">
<pre class="code">pip install huggingface_hub numpy

from huggingface_hub import snapshot_download
import json, numpy as np

root = snapshot_download("${esc(repo)}", repo_type="dataset",
    allow_patterns=["index/*", "bodies/unitree_go2.*",
                    "primitives/unitree_go2.json", "clips/unitree_go2/*"])
rows = [json.loads(l) for l in open(f"{root}/index/clips.jsonl")]
go2 = [r for r in rows if r["body"] == "unitree_go2" and r["valid"]]
clip = np.load(f"{root}/{go2[0]['npz']}")
qpos = clip["qpos"]    # (frames, nq) in bodies/unitree_go2.xml's qpos order
print(go2[0]["skill"], qpos.shape, clip["fps"])</pre>
<pre class="code"># a recorded motion of an animal-inspired robot
import gzip

root = snapshot_download("${esc(repo)}", repo_type="dataset",
    allow_patterns=["index/imported.jsonl", "bodies/astral_octopus*",
                    "imported/astral_octopus*/*"])
rows = [json.loads(l) for l in open(f"{root}/index/imported.jsonl")]
r = next(x for x in rows
         if x["robot"] == "octopus" and x["task"] == "coconut_den")
clip = np.load(f"{root}/{r['npz']}")
qpos = clip["qpos"]              # the robot alone, 50 fps
scene_qpos = clip["scene_qpos"]  # every body of the scene r["scene"]
program = json.load(gzip.open(f"{root}/{r['program']}"))
print(r["title"], qpos.shape, scene_qpos.shape, list(program))</pre>
        <a class="btn" style="background:var(--dark-ink);color:var(--dark);border-color:var(--dark-ink);align-self:flex-start" href="https://huggingface.co/datasets/${esc(repo)}" target="_blank" rel="noopener"><img class="hfi" src="hf-logo.svg" alt="">Download dataset</a>
        <p class="licence">Licence: <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener">CC BY-NC 4.0</a>, free for non-commercial use with credit. For commercial use, contact the authors through the dataset's <a href="https://huggingface.co/datasets/${esc(repo)}/discussions" target="_blank" rel="noopener">Community tab</a>. Robot models derived from MuJoCo Menagerie keep their own licences.</p>
      </div>
      <div class="files-wrap"><table class="files">
        <tr><td>index/clips.jsonl</td><td>one row per clip: robot, skill, arm, checks, success criterion (<span class="mono">label_check</span>), file paths</td></tr>
        <tr><td>clips/&lt;robot&gt;/&lt;skill&gt;_&lt;arm&gt;_v&lt;k&gt;.npz</td><td>qpos, qvel, end-effector positions (<span class="mono">tip_pos</span>), contacts, fps</td></tr>
        <tr><td>clips/…/*.json</td><td>the clip's sequence (<span class="mono">program</span>), every check with its worst value, repair history</td></tr>
        <tr><td>procedural/&lt;robot&gt;/*.npz</td><td>gait, balance, drive and random clips made without a model</td></tr>
        <tr><td>index/imported.jsonl</td><td>one row per recorded motion: robot, model (body), task, title, file paths</td></tr>
        <tr><td>imported/&lt;body&gt;/&lt;task&gt;.*</td><td>a motion recorded in simulation (a separate subset, not pipeline output): .npz the robot's qpos and the whole scene as recorded, .scene.xml its scene, .composition.json.gz its primitive program, .json its record</td></tr>
        <tr><td>index/contributions.jsonl</td><td>one row per contributed recording: robot, skill, outcome, contributor, file paths (under contributions/&lt;id&gt;/)</td></tr>
        <tr><td>primitives/&lt;robot&gt;.json</td><td>the robot's primitives and gaits, their coverage, the model that wrote them</td></tr>
        <tr><td>bodies/&lt;robot&gt;.xml, .json</td><td>the MuJoCo model each clip is in, and its measured description</td></tr>
        <tr><td>index/bodies.jsonl, primitives.jsonl</td><td>one row per robot and per primitive</td></tr>
      </table>
        <p class="licence" style="margin-top:16px">A robot whose joints changed between recordings has more than one model: <span class="mono">astral_&lt;robot&gt;</span>, then <span class="mono">_b</span> and <span class="mono">_c</span>. They are one robot: its rows in <span class="mono">index/imported.jsonl</span> share the same <span class="mono">robot</span>, and each row names the model its motion uses in <span class="mono">body</span>.</p></div>
    </div>
  </div>
</section>`;
}
// hero: tiles start spread in depth with the plane tilted, and settle flat as the hero scrolls past
let heroEls = null;
function heroLayout() {
  const m = $("#matrix"); if (!m) return;
  const vw = window.innerWidth, small = vw < 760;
  const cols = small ? 4 : 9, rows = small ? 6 : 5;
  const band = small ? 148 : 92;                  // room above the settled tiles: the title stays there
  const w = Math.min(vw * 0.92, 1240), h = window.innerHeight - 56 - band - 28;
  const tw = Math.max(72, Math.min(216, (w - (cols - 1) * 8) / cols, ((h - (rows - 1) * 8) / rows) * 4 / 3));
  m.style.setProperty("--tw", tw + "px"); m.style.setProperty("--mc", cols);
  m.dataset.band = band; $("#stage").style.paddingTop = band + "px";
  m.classList.toggle("small", small);            // a narrow screen: four columns, twenty-four tiles
  [...m.querySelectorAll(".tile")].forEach((t, i) => { t.hidden = small && i >= 24; });
}
function heroScroll() {
  if (!heroEls) return;
  const hero = $("#hero"); if (!hero) return;
  const r = hero.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
  const e = 1 - easeInOut(Math.min(1, p * 1.25));          // explode: 1 at the top, 0 when settled
  heroEls.plane.style.transform = `translateY(${((window.innerWidth < 760 ? 330 : 160) * e).toFixed(1)}px) rotateX(${(50 * e).toFixed(2)}deg) rotateZ(${(-30 * e).toFixed(2)}deg) scale(${(0.86 + 0.14 * (1 - e)).toFixed(3)})`;
  for (const t of heroEls.tiles) t.style.transform = `translateZ(${(e * (40 + t._z * 260)).toFixed(1)}px)`;
  // the title stays, at its size: it moves to sit just above the settled tiles; the rest of the copy fades
  const fade = Math.max(0, 1 - p * 2.6), k = 1 - e, h1 = heroEls.title, band = +heroEls.matrix.dataset.band || 88;
  heroEls.rest.style.opacity = fade.toFixed(3);
  heroEls.rest.style.visibility = fade < 0.02 ? "hidden" : "visible";          // faded buttons must not take clicks
  heroEls.copy.style.setProperty("--scrim", fade.toFixed(3));
  const tilesTop = band + (heroEls.stage.clientHeight - band - heroEls.matrix.offsetHeight) / 2;   // where the settled tiles begin
  const top = Math.max(10, tilesTop - 20 - h1.offsetHeight);                                       // the title ends just above them, at its own size
  h1.style.transform = `translateY(${((top - h1.offsetTop) * k).toFixed(1)}px)`;
}
const easeInOut = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
function wireHome() {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  heroLayout();
  heroEls = { plane: $("#plane"), copy: $(".hero-copy"), title: $("#hero-title"), rest: $("#hero-rest"), matrix: $("#matrix"), stage: $("#stage"), tiles: [...document.querySelectorAll("#matrix .tile")] };
  heroEls.tiles.forEach(t => { t._z = +t.dataset.z; });
  if (reduce) {                                   // no scroll effect: the copy, then the tiles below it, both in the flow
    $("#hero").style.height = "auto"; $(".hero-stick").style.position = "static"; $(".hero-stick").style.height = "auto";
    $("#stage").style.cssText = "position:static;padding:28px 0 48px"; heroEls = null;
  }
  else { window.addEventListener("scroll", heroScroll, { passive: true }); heroScroll(); }
  window.onresize = () => { heroLayout(); heroScroll(); };
  wireWave(reduce);
  pipeline();
}
function wireWave(reduce) {
  const m = $("#matrix");
  if (!m || reduce || !matchMedia("(hover: hover)").matches) return;
  const tiles = [...m.querySelectorAll(".tile")];
  let raf = 0, px = 0, py = 0;
  const apply = () => {
    raf = 0;
    for (const t of tiles) {
      if (t.hidden) continue;
      const r = t.getBoundingClientRect();
      const d = Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height / 2)) / Math.max(t.offsetWidth, 1);
      const k = Math.exp(-(d * d) / 1.25);                       // 1 under the cursor, about a half one tile away
      t.style.scale = (1 + 0.17 * k).toFixed(3);
      t.style.zIndex = String(Math.round(k * 100));
    }
  };
  m.addEventListener("pointermove", e => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(apply); });
  m.addEventListener("pointerleave", () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } for (const t of tiles) { t.style.scale = ""; t.style.zIndex = ""; } });
}
// pipeline showcase
function showcaseClips() {
  const want = [["astral_kitsune", "wave"], ["unitree_h1", "wave"], ["astral_monkey", "trace_circle"], ["unitree_go2", "step_forward"], ["astral_prism_m", "reach_forward"], ["franka_emika_panda", "trace_circle"]];
  return want.map(([b, s]) => bestClip(b, s)).filter(c => c && c.arm === "P").concat(
    want.map(([b, s]) => bestClip(b, s)).filter(c => c && c.arm !== "P")).slice(0, 6);
}
async function pipeline(sel = 0) {
  const ex = showcaseClips(); if (!ex.length) return;
  const rail = $("#rail");
  rail.innerHTML = ex.map((c, i) => `<button class="pill" aria-pressed="${i === sel}" data-i="${i}">${esc(label(c.body))}<span class="c">${esc(nice(c.skill))}</span></button>`).join("");
  rail.querySelectorAll("button").forEach(b => b.onclick = () => pipeline(+b.dataset.i));
  const c = ex[sel], b = S.bodyOf[c.body];
  const side = await sidecar(c);
  const used = usedPrims(side?.program);
  const prims = (b.prims || []).filter(p => used.has(p.name)).concat((b.prims || []).filter(p => !used.has(p.name))).slice(0, 4);
  const checks = Object.entries(side?.filters || {}).filter(([k, v]) => v && typeof v === "object" && "pass" in v);
  // what one step hands to the next, on an arrow from its box to the next one: on a wide screen it leaves the bottom of the
  // box, runs across below and rises into the next; on narrower screens it is a straight arrow between the two
  const flow = (t, k) => `<div class="flow f${k}${k === 2 ? " mid" : ""}"><span>${t}</span><i aria-hidden="true"></i></div>`;
  const nPass = checks.filter(([, v]) => v.pass).length;
  $("#pipe").innerHTML = `
    <div class="step"><div class="n">Robot model</div><h3>${esc(b.label)}</h3>
      <div class="media">${b.still ? `<img src="media/${esc(b.still)}" alt="">` : ""}</div>
      <p>${esc(b.origin)} · ${joints(b)} joints · ${esc(b.kind_label.toLowerCase())}. The only input.</p></div>
    ${flow("robot description", 1)}
    <div class="step"><div class="n">Primitives</div><h3>${b.modes} pose primitives, ${b.gaits} gaits</h3>
      <div class="minis">${prims.map(p => `<div class="mini">${vid(p.video)}<span>${esc(p.name)}</span></div>`).join("")}</div>
      <p>Written once per robot by the model, before any motion is requested, and each measured by forward kinematics.${used.size ? " Outlined: used by this clip." : ""}</p></div>
    ${flow("primitive library", 2)}
    <div class="step"><div class="n">Sequence</div><h3>${esc(nice(c.skill))}, ${(side?.program?.keyframes || []).length} keyframes</h3>
      <pre class="code">${esc(programText(side?.program))}</pre>
      <p>The model wrote it from the skill's sentence and the primitive cards${c.repairs ? `, repaired ${c.repairs}×` : ""}.</p></div>
    ${flow("compiled motion", 3)}
    <div class="step"><div class="n">Checked clip</div><h3>${c.valid ? "Valid motion" : "Fails a check"}</h3>
      ${vid(c.video)}
      ${checks.length ? `<p>${nPass === checks.length ? `Every frame passes all ${checks.length} motion checks.` : `${nPass} of its ${checks.length} motion checks pass.`}</p>` : ""}
      <a class="btn small ghost" href="#/clip/${esc(c.id)}" style="align-self:flex-start">Open this clip</a></div>`;
  // mark used primitives
  $("#pipe").querySelectorAll(".mini").forEach((m, i) => { if (used.has(prims[i]?.name)) m.querySelector(".media").style.outline = "2px solid var(--accent)"; });
  wireVideos($("#pipe"));
}
function programText(p) {
  if (!p) return "(no sequence)";
  const kf = (p.keyframes || []).map(k => {
    const parts = [`t=${k.t}`];
    if (k.modes) parts.push(Object.entries(k.modes).map(([n, v]) => `${n}:${v}`).join(" "));
    if (k.joints) parts.push(Object.entries(k.joints).map(([n, v]) => `${n}:${v}`).join(" "));
    if (k.gait) parts.push(`gait ${k.gait.name} ${JSON.stringify(k.gait.cmd ?? "")}`);
    if (k.stance) parts.push(`stance [${k.stance.join(", ")}]`);
    if (k.base) parts.push(`base ${JSON.stringify(k.base)}`);
    return parts.join("  ");
  });
  return `duration ${p.duration_s} s\n` + kf.join("\n");
}
function usedPrims(p) {
  const u = new Set();
  for (const k of (p?.keyframes || [])) { Object.keys(k.modes || {}).forEach(n => u.add(n)); if (k.gait?.name) u.add(k.gait.name); }
  return u;
}
async function sidecar(c) {
  if (S.sideCache[c.id]) return S.sideCache[c.id];
  try { const r = await fetch(`hf/${c.sidecar}`); if (!r.ok) return null; return (S.sideCache[c.id] = await r.json()); } catch { return null; }
}

// ------------------------------------------------------------------ browse
const F = { src: "", skill: "", kind: "", body: "", arm: "", valid: "", label: "", q: "", n: 60 };     // src "": every clip, the recorded scenes among them
function browsePage(params) {
  for (const k of Object.keys(F)) if (params.has(k)) F[k] = k === "n" ? +params.get(k) : params.get(k);
  const kinds = [...new Set(S.bodies.map(b => b.kind_label).concat(S.recorded.map(g => g.kind_label)).filter(Boolean))].sort();
  const skills = SKILL_ORDER.filter(s => S.meta.skills.includes(s));
  const pills = (key, opts) => opts.map(([v, t]) => `<button class="pill" data-k="${key}" data-v="${esc(v)}" aria-pressed="${F[key] === v}">${esc(t)}</button>`).join("");
  return `<div class="wrap page">
  <div class="bhead"><div><h1 class="h2">Every recording</h1></div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="count" id="count"></span><button class="btn small ghost" id="rand">Random clip</button></div></div>
  <div class="facets" id="facets">
    <div class="frow"><span class="lab">Source</span>${pills("src", [["", "All"], ["skill", "Skill clips"], ["taskblind", "Open-ended"], ["procedural", "Procedural"], ["recorded", "Recorded scenes"], ["contributed", "Contributed"]])}</div>
    <div class="frow"><span class="lab">Skill</span>${pills("skill", [["", "Any"], ...skills.map(s => [s, nice(s)])])}</div>
    <div class="frow"><span class="lab">Body plan</span>${pills("kind", [["", "Any"], ...kinds.map(k => [k, k])])}</div>
    <div class="frow"><span class="lab">Made with</span>${pills("arm", [["", "Any"], ["P", "Primitives"], ["J", "Joint keyframes"]])}</div>
    <div class="frow"><span class="lab">Success criterion</span>${pills("label", [["", "Any"], ["1", "Met"], ["0", "Not met"]])}</div>
    <div class="frow"><span class="lab">Robot</span><select class="sel" id="fbody"><option value="">Any robot</option>${S.bodies.map(b => [b.body, b.label]).concat(S.recorded.filter(g => !g.body).map(g => [g.page_body, g.name])).map(([v, t]) => `<option value="${esc(v)}" ${F.body === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
      <input class="search" id="fq" placeholder="Search robot, skill or motion" value="${esc(F.q)}" aria-label="Search"></div>
  </div>
  <div class="grid" id="grid"></div>
  <div class="more"><button class="btn ghost" id="moreb">Show more</button></div>
</div>`;
}
// A search is matched without regard to case or to the kind of dash, so "VANTA-L" finds "VANTA–L". A robot is also found
// by the names its recordings carry: its design name, its id, the animal.
const norm = t => String(t ?? "").toLowerCase().replace(/[\u2010-\u2015\u2212]/g, "-");
const aliasOf = body => { const g = S.recorded.find(x => x.body === body); return g ? (g.aliases || []).join(" ") : ""; };
function filtered() {
  const q = norm(F.q.trim());
  return S.clips.filter(c => (!F.src || c.src === F.src) && (!F.skill || c.skill === F.skill) && (!F.body || c.body === F.body)
    && (!F.kind || S.bodyOf[c.body]?.kind_label === F.kind) && (!F.arm || c.arm === F.arm)
    && (F.valid === "" || String(+!!c.valid) === F.valid) && (F.label === "" || (c.label != null && String(+c.label) === F.label))
    && (!q || norm(`${label(c.body)} ${c.body} ${aliasOf(c.body)} ${c.skill || ""} ${c.v ?? ""}`).includes(q)));
}
function card(c) {
  const b = S.bodyOf[c.body] || {};
  const title = c.src === "skill" ? nice(c.skill) : c.src === "taskblind" ? "open-ended" : nice(String(c.v || "procedural").split(":")[0]);
  const sub = c.src === "procedural" ? nice(c.v) : `${ARM[c.arm] || c.arm} v${c.v}`;
  const badges = [`<span class="badge ${c.valid ? "ok" : "bad"}">${c.valid ? "valid" : (c.failed || [])[0] || "fails"}</span>`];
  if (c.label != null) badges.push(`<span class="badge ${c.label ? "ok" : "mid"}">${c.label ? "criterion met" : "criterion not met"}</span>`);
  return `<a class="card" href="#/clip/${esc(c.id)}">${vid(c.video)}<div class="t"><div class="h"><b>${esc(b.label || c.body)}</b><span>${fmt(c.dur, 1)} s</span></div>
    <div class="h"><b style="font-weight:500">${esc(title)}</b><span>${esc(sub)}</span></div><div class="badges">${badges.join("")}</div></div></a>`;
}
function wireBrowse() {
  // What the filters leave: generated clips ({c}) and recorded motions in their scenes ({g, c}) in one list. A recorded
  // motion has a body plan (its robot's) and was made with primitives (its program is one), so those two filters keep
  // it; it has no skill and no label check, so it drops out when one of those is set. With no robot chosen the list
  // takes one clip from each robot in turn, a robot's scenes first, so the page opens on the widest mix.
  const items = () => {
    const q = norm(F.q.trim()), plain = !F.skill && F.arm !== "J" && F.valid === "" && F.label === "";
    const rank = { skill: 0, taskblind: 1, procedural: 2 };
    // contributed recordings: a task as their skill, and a label check only where the benchmark's test was passed
    const con = (F.src === "" || F.src === "contributed") && F.arm !== "J" && F.valid === "" && F.label !== "0"
      ? S.contrib.filter(k => (!F.skill || k.skill === F.skill) && (!F.body || k.page === F.body) && (!F.kind || k.plan === F.kind) && (F.label === "" || k.label)
          && (!F.arm || k.motion === "kinematic") && (!q || norm(`${k.robot} ${k.body} ${k.skill} ${nice(k.skill)} ${k.by} ${aliasOf(k.page)}`).includes(q))).map(k => ({ k })) : [];
    const gen = F.src === "recorded" || F.src === "contributed" ? [] : filtered().map(c => ({ c })).sort((a, b) => (!a.c.video - !b.c.video) || (rank[a.c.src] - rank[b.c.src]));
    const rec = (F.src === "" || F.src === "recorded") && plain
      ? S.recorded.flatMap(g => g.clips.map(c => ({ g, c }))).filter(x => (!F.body || x.g.page_body === F.body) && (!F.kind || x.g.kind_label === F.kind)
          && (!q || norm(`${x.g.name} ${(x.g.aliases || []).join(" ")} ${x.g.page_body} ${x.c.title} ${x.c.task} ${x.c.made?.category || ""}`).includes(q))) : [];
    if (F.body) return rec.concat(gen, con);
    const by = new Map();
    for (const x of rec.concat(gen, con)) { const k = x.k ? x.k.page : x.g ? x.g.page_body : x.c.body; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
    const all = [...by.values()], withScenes = all.filter(v => v[0].g), without = all.filter(v => !v[0].g), qs = [];
    for (let i = 0; i < Math.max(withScenes.length, without.length); i++) { if (without[i]) qs.push(without[i]); if (withScenes[i]) qs.push(withScenes[i]); }
    const out = [], n = rec.length + gen.length + con.length;
    for (let i = 0; out.length < n; i++) for (const v of qs) if (i < v.length) out.push(v[i]);
    return out;
  };
  const draw = () => {
    const xs = items(), nr = xs.filter(x => x.g).length, nc = xs.filter(x => x.k).length, ng = xs.length - nr - nc, g = $("#grid");
    $("#count").textContent = [ng && `${ng.toLocaleString()} clips`, nr && `${nr} in recorded scenes`, nc && `${nc} contributed`].filter(Boolean).join(" · ") || "0 clips";
    g.innerHTML = xs.length ? xs.slice(0, F.n).map(x => x.k ? conCard(x.k) : x.g ? recCard(x.g, x.c) : card(x.c)).join("") : `<div class="empty-state" style="grid-column:1/-1">No clips match these filters. Clear one of them to see more.</div>`;
    $("#moreb").hidden = xs.length <= F.n;
    wireVideos(g);
  };
  $("#facets").querySelectorAll(".pill").forEach(p => p.onclick = () => {
    F[p.dataset.k] = p.dataset.v; F.n = 60;
    $("#facets").querySelectorAll(`.pill[data-k="${p.dataset.k}"]`).forEach(x => x.setAttribute("aria-pressed", x === p ? "true" : "false"));
    draw();
  });
  $("#fbody").onchange = e => { F.body = e.target.value; F.n = 60; draw(); };
  let t; $("#fq").oninput = e => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; F.n = 60; draw(); }, 200); };
  $("#moreb").onclick = () => { F.n += 60; draw(); };
  $("#rand").onclick = () => {
    const xs = items().filter(x => (x.k || x.c).video); if (!xs.length) return;
    const x = xs[Math.floor(Math.random() * xs.length)];
    location.hash = x.k ? `#/contributed/${x.k.id}` : x.g ? `#/recorded/${x.c.id}` : `#/clip/${x.c.id}`;
  };
  draw();
}

// ------------------------------------------------------------------ clip page
async function clipPage(app, body, stem) {
  const c = S.clips.find(x => x.id === `${body}/${stem}`);
  if (!c) { app.innerHTML = `<div class="wrap page"><div class="empty-state">No clip ${esc(body)}/${esc(stem)} in this release. <a href="#/browse">Browse clips</a></div></div>`; return; }
  const b = S.bodyOf[c.body] || {};
  const title = c.src === "skill" ? nice(c.skill) : c.src === "taskblind" ? "Open-ended take" : nice(String(c.v).split(":")[0]);
  app.innerHTML = `<div class="wrap page">
  <div class="crumbs"><a href="#/browse">Browse</a> / <a href="#/robot/${esc(c.body)}">${esc(b.label)}</a> / ${esc(stem)}</div>
  <div class="chead"><h1><b>${esc(title)}</b> on ${esc(b.label)}</h1>
    <div class="badges"><span class="badge ${c.valid ? "ok" : "bad"}">${c.valid ? "valid" : "fails " + (c.failed || []).join(", ")}</span>
    ${c.label != null ? `<span class="badge ${c.label ? "ok" : "mid"}">success criterion ${c.label ? "met" : "not met"}</span>` : ""}
    ${c.src !== "procedural" ? `<span class="badge">${esc(ARM[c.arm] || c.arm)} · v${esc(c.v)}</span>` : `<span class="badge">${esc(c.v)}</span>`}</div></div>
  <p class="task">${esc(S.meta.skill_text[c.skill || (c.src === "taskblind" ? "taskblind" : "")] || (c.src === "procedural" ? "Made without a model: a gait, balance, drive or random motion over the robot's own primitives." : ""))}</p>
  <div class="cgrid">
    <div class="stack">
      <div class="player">${c.video ? `<video src="media/${esc(c.video)}" muted loop playsinline autoplay controls></video>` : ""}</div>
      <div class="panel"><h2>Sequence <small id="pg-n"></small></h2><div class="tl-wrap" id="timeline"></div><details style="margin-top:10px"><summary>Sequence JSON (<span class="mono">program</span>)</summary><pre class="code" id="prog" style="margin-top:8px">Loading…</pre></details></div>
      <div class="panel"><h2>Primitives <small>outlined: used in this clip</small></h2><div class="prims" id="prims"></div></div>
    </div>
    <div class="stack">
      <div class="panel"><h2>Robot <small><a href="#/robot/${esc(c.body)}">all of its clips</a></small></h2>${robotKV(b)}</div>
      <div class="panel"><h2>Checks on motion quality <small id="ck-n"></small></h2><table class="checks" id="checks"></table></div>
      ${c.label != null ? `<div class="panel"><h2>Success criterion <small>${c.label ? "met" : "not met"}</small></h2><dl class="kv" id="pred"></dl></div>` : ""}
      ${c.src !== "procedural" ? `<div class="panel"><h2>Generation</h2><dl class="kv" id="gen"></dl></div>` : ""}
      <div class="panel"><h2>Files</h2><dl class="kv">
        <dt>Motion</dt><dd class="mono">${esc(c.npz)}</dd><dt>Record</dt><dd class="mono">${esc(c.sidecar)}</dd>
        <dt>Model</dt><dd class="mono">bodies/${esc(c.body)}.xml</dd><dt>Frames</dt><dd>${fmt(c.frames)} at 50 fps (${fmt(c.dur, 2)} s)</dd></dl></div>
    </div>
  </div>
  ${relatedRows(c)}
</div>`;
  wireVideos(app);
  window.scrollTo(0, 0);
  const side = await sidecar(c);
  if (location.hash.replace(/^#\/?clip\//, "") !== `${body}/${stem}`) return;
  const prog = side?.program;
  $("#prog").textContent = prog ? JSON.stringify(prog, null, 1) : "No sequence: this clip was made without a model.";
  $("#pg-n").textContent = prog ? `${(prog.keyframes || []).length} keyframes · ${prog.duration_s} s` : "";
  $("#timeline").innerHTML = prog ? timeline(prog) : `<p class="note">${c.src === "procedural" ? "Procedural clips are generated directly from the robot's gaits and primitives." : "No sequence compiled."}</p>`;
  const used = usedPrims(prog);
  $("#prims").innerHTML = (b.prims || []).map(p => `<div class="prim ${used.has(p.name) ? "used" : ""}">${vid(p.video)}<b>${esc(p.name)}</b><span>${esc(p.type)}${p.joints ? ` · ${p.joints.length} joints` : ""}${p.cycle_s ? ` · ${p.cycle_s} s cycle` : ""}</span></div>`).join("") || `<p class="note">No primitives library for this robot.</p>`;
  wireVideos($("#prims"));
  const checks = Object.entries(side?.filters || {}).filter(([k, v]) => v && typeof v === "object" && "pass" in v);
  $("#ck-n").textContent = checks.length ? `${checks.filter(([, v]) => v.pass).length} of ${checks.length} pass` : "";
  $("#checks").innerHTML = checks.map(([k, v]) => `<tr><td class="n">${esc(CHECK_NAMES[k] || nice(k))}</td><td><span class="st ${v.pass ? "ok" : "bad"}">${v.pass ? "pass" : "fail"}</span></td><td class="r">${esc(worst(v))}</td></tr>`).join("") || `<tr><td class="note">No check record.</td></tr>`;
  if ($("#pred")) {
    const p = side?.predicate || {};
    $("#pred").innerHTML = Object.entries(p).filter(([k]) => !["skill", "pass", "applicable"].includes(k)).map(([k, v]) => `<dt>${esc(nice(k))}</dt><dd class="mono">${esc(typeof v === "number" ? fmt(v, 3) : JSON.stringify(v))}</dd>`).join("");
  }
  if ($("#gen") && side) {
    const calls = side.call_log || [];
    const tin = calls.reduce((a, x) => a + (x.prompt_tokens || 0), 0), tout = calls.reduce((a, x) => a + (x.completion_tokens || 0), 0);
    const att = (side.attempts || []).map(a => `round ${a.round}: ${a.filters?.pass ? "passed" : "failed " + (a.filters?.failed || []).join(", ")}`);
    $("#gen").innerHTML = `<dt>Calls</dt><dd>${fmt(side.calls)} · ${fmt(tin)} tokens in, ${fmt(tout)} out</dd>
      <dt>Cost</dt><dd>$${fmt(side.cost_usd, 4)}</dd>
      <dt>Repairs</dt><dd>${fmt(side.repair_rounds ?? 0)}${att.length ? `<br><span class="note">${esc(att.join(" · "))}</span>` : ""}</dd>
      <dt>Primitives</dt><dd class="mono">${esc(side.library || "–")}</dd>
      <dt>Made</dt><dd>${esc(side.at || "–")}</dd>`;
  }
}
function worst(v) {
  const k = Object.keys(v).find(x => x.startsWith("worst"));
  if (!k) return "";
  const lim = Object.keys(v).find(x => x.startsWith("limit"));
  const val = typeof v[k] === "number" ? fmt(v[k], 4) : JSON.stringify(v[k]);
  return `${nice(k.replace("worst_", "worst "))} ${val}${lim ? ` / limit ${typeof v[lim] === "number" ? fmt(v[lim], 4) : v[lim]}` : ""}`;
}
function robotKV(b) {
  return `<div class="media" style="margin-bottom:12px">${b.still ? `<img src="media/${esc(b.still)}" alt="">` : ""}</div><dl class="kv">
    <dt>Body plan</dt><dd>${esc(b.kind_label)}${b.held_out ? " · held out" : ""}</dd>
    <dt>Source model</dt><dd>${esc(b.origin)}${b.detail ? ` · ${esc(b.detail)}` : ""}${b.url ? ` · <a href="${esc(b.url)}" target="_blank" rel="noopener">link ↗</a>` : ""}</dd>
    <dt>Joints</dt><dd>${joints(b)} actuated${b.free_base ? " + floating base" : ""}</dd>
    <dt>Size</dt><dd>${fmt(b.L_m, 3)} m (L) · ${fmt(b.mass_kg, 1)} kg · time scale ${fmt(b.T_s, 3)} s</dd>
    <dt>End effectors</dt><dd class="mono" style="font-size:12px">${esc((b.tips || []).join(", "))}</dd>
    <dt>Primitives</dt><dd>${b.modes} pose primitives, ${b.gaits} gaits${b.primitives_cost_usd != null ? ` · $${fmt(b.primitives_cost_usd, 3)}` : ""}</dd></dl>`;
}
function timeline(p) {
  const kfs = p.keyframes || [], T = p.duration_s || (kfs.at(-1)?.t ?? 1);
  const tracks = {};
  for (const k of kfs) for (const [n, v] of Object.entries({ ...(k.modes || {}), ...(k.joints || {}) })) (tracks[n] ||= []).push([k.t, +v]);
  const gaits = kfs.filter(k => k.gait).map(k => [k.t, k.gait.name]);
  const names = Object.keys(tracks).slice(0, 14);
  const W = 640, L = 150, rowH = 24, H = (names.length + (gaits.length ? 1 : 0)) * rowH + 24;
  const x = t => L + (W - L - 10) * (t / T);
  let s = `<svg class="tl" viewBox="0 0 ${W} ${H}" width="100%" style="min-width:520px" role="img" aria-label="Sequence timeline">`;
  for (const k of kfs) s += `<line x1="${x(k.t)}" x2="${x(k.t)}" y1="0" y2="${H - 18}" stroke="var(--line)"/>`;
  names.forEach((n, i) => {
    const y = i * rowH + rowH / 2, pts = tracks[n].sort((a, b) => a[0] - b[0]);
    const mx = Math.max(1e-6, ...pts.map(q => Math.abs(q[1])));
    const py = v => y - (v / mx) * (rowH * 0.4);
    s += `<text x="${L - 8}" y="${y + 3}" text-anchor="end">${esc(n.length > 22 ? n.slice(0, 21) + "…" : n)}</text>`;
    s += `<line x1="${L}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-dasharray="2 3"/>`;
    s += `<polyline fill="none" stroke="var(--accent)" stroke-width="1.6" points="${[[0, 0], ...pts, [T, pts.at(-1)[1]]].map(q => `${x(q[0]).toFixed(1)},${py(q[1]).toFixed(1)}`).join(" ")}"/>`;
    pts.forEach(q => { s += `<circle cx="${x(q[0]).toFixed(1)}" cy="${py(q[1]).toFixed(1)}" r="2.4" fill="var(--accent)"/>`; });
  });
  if (gaits.length) {
    const y = names.length * rowH + 4;
    s += `<text x="${L - 8}" y="${y + 12}" text-anchor="end">gaits</text>`;
    gaits.forEach(([t, n], i) => { const t2 = (kfs.find(k => k.t > t && !k.gait)?.t) ?? T; s += `<rect x="${x(t)}" y="${y}" width="${Math.max(3, x(t2) - x(t))}" height="14" rx="3" fill="var(--accent-soft)" stroke="var(--accent)"/><text x="${x(t) + 4}" y="${y + 11}">${esc(n)}</text>`; });
  }
  s += `<text x="${L}" y="${H - 4}">0 s</text><text x="${W - 10}" y="${H - 4}" text-anchor="end">${T} s</text></svg>`;
  return s + (Object.keys(tracks).length > names.length ? `<p class="note">${Object.keys(tracks).length - names.length} more tracks in the sequence below.</p>` : "");
}
function relatedRows(c) {
  const same = c.skill ? S.clips.filter(x => x.skill === c.skill && x.body !== c.body && x.video && x.src === "skill" && x.v === 0 && x.arm === "P").slice(0, 16) : [];
  const other = S.clips.filter(x => x.body === c.body && x.id !== c.id && x.video && x.src !== "procedural").slice(0, 16);
  const row = (t, xs) => xs.length ? `<div style="margin-top:28px"><div class="eyebrow" style="margin-bottom:10px">${t}</div><div class="rowclips">${xs.map(card).join("")}</div></div>` : "";
  return row(`${nice(c.skill || "")} on other robots`, same) + row(`Other clips of ${label(c.body)}`, other);
}

// ------------------------------------------------------------------ recorded motions, each in the scene it was made in
const hfFile = p => `https://huggingface.co/datasets/${S.meta.hf_repo}/blob/main/${p}`;
// how a recorded motion's primitive program came about, in a sentence
const MADE_TEXT = { "New composition": "a new composition of the robot's primitives", "Imported conversion": "an earlier motion converted to primitives (imported motor primitives)",
  "Feedback conversion": "an earlier motion converted to primitives that use feedback from the measured state", "Conversion": "an earlier motion converted to primitives" };
function recCard(g, c) {
  return `<a class="card" href="#/recorded/${esc(c.id)}" title="${esc(c.title)}">${vid(c.video)}<div class="t"><div class="h"><b>${esc(g.name)}</b><span>${fmt(c.dur, 1)} s</span></div>
    <div class="rt">${esc(c.title)}</div><div class="badges"><span class="badge mid">recorded in simulation</span>${c.made?.category ? `<span class="badge">${esc(c.made.category.toLowerCase())}</span>` : ""}</div></div></a>`;
}
function recordedPage() {
  if (!S.recorded.length) return `<div class="wrap page"><div class="empty-state">This build has no recorded motions.</div></div>`;
  const st = S.meta.stats;
  return `<div class="wrap page"><h1 class="h2">Recorded motions, each in its own scene</h1>
    <p class="lede">${st.recorded_clips} motions of ${st.recorded_robots} robots, about ${st.recorded_minutes} minutes in all. Each was recorded in physics simulation in a scene built for it, and is shown in that scene: its surroundings and the objects the robot works with move as they did in the recording. These motions were not generated by the pipeline and are not counted in the dataset's figures.</p>
    ${S.recorded.map(g => `<div style="margin-top:30px"><div class="chead" style="margin-top:0"><b>${esc(g.name)}</b><a class="btn small ghost" href="#/robot/${esc(g.page_body)}">The robot</a></div>
      <div class="grid">${g.clips.map(c => recCard(g, c)).join("")}</div></div>`).join("")}
  </div>`;
}
function recordedClipPage(id) {
  const hit = recFind(id);
  if (!hit) return `<div class="wrap page"><div class="empty-state">No recorded motion ${esc(id)}.</div></div>`;
  const { g, c } = hit, f = c.files || {}, m = c.made || {};
  const file = (k, t) => f[k] ? `<a href="${esc(hfFile(f[k]))}" target="_blank" rel="noopener">${t}</a>` : "";
  return `<div class="wrap page">
  <div class="crumbs"><a href="#/browse/src=recorded">Recorded motions</a> / <a href="#/robot/${esc(g.page_body)}">${esc(g.name)}</a></div>
  <div class="chead"><h1><b>${esc(c.title)}</b></h1><span class="tag">${esc(g.name)}</span></div>
  <div class="cgrid">
    <div class="stack"><div class="player">${c.video ? `<video src="media/${esc(c.video)}" muted loop playsinline autoplay controls></video>` : ""}</div></div>
    <div class="stack"><div class="panel"><h2>Recording</h2><dl class="kv">
      <dt>Robot</dt><dd><a href="#/robot/${esc(g.page_body)}">${esc(g.name)}</a></dd>
      <dt>How it was made</dt><dd>recorded in physics simulation while its primitive sequence ran; not generated by the pipeline</dd>
      ${m.category ? `<dt>Primitive sequence</dt><dd>${esc(MADE_TEXT[m.category] || m.category)}${m.method && !/^(new|imported_motor_primitives|feedback_controller_primitives)$/.test(m.method) ? `<br><span class="note">${esc(m.method)}</span>` : ""}</dd>` : ""}
      ${m.executor || m.schema ? `<dt>${m.executor ? "Executor" : "Sequence format"}</dt><dd class="mono">${esc(m.executor || m.schema)}</dd>` : ""}
      ${m.scope ? `<dt>Author's validation</dt><dd>${c.validated ? "passed" : "recorded"}: ${esc(m.scope)}</dd>` : ""}
      <dt>Scene</dt><dd>${c.own_scene ? "the scene built for this motion, with its surroundings and objects" : "a bare floor"}</dd>
      <dt>Length</dt><dd>${fmt(c.dur, 1)} s</dd>
      ${c.kind ? `<dt>Kind</dt><dd>${esc(nice(c.kind))}</dd>` : ""}
      ${c.body ? `<dt>Model</dt><dd><a class="mono" href="${esc(hfFile(`bodies/${c.body}.xml`))}" target="_blank" rel="noopener">bodies/${esc(c.body)}.xml</a>${g.bodies && g.bodies.length > 1 ? `<br><span class="note">This robot's joints changed between recordings, so it has ${g.bodies.length} models (${esc(g.bodies.join(", "))}); they are one robot.</span>` : ""}</dd>` : ""}
      ${c.origin ? `<dt>Original viewer</dt><dd><a href="${esc(c.origin)}" target="_blank" rel="noopener">interactive viewer on the author's gallery</a></dd>` : ""}
      <dt>Files</dt><dd>${[file("npz", "motion (.npz)"), file("scene", "scene (.xml)"), file("program", "sequence"), file("sidecar", "record")].filter(Boolean).join(" · ")}</dd>
    </dl></div></div>
  </div>
  <div style="margin-top:28px"><div class="eyebrow" style="margin-bottom:10px">Other recorded motions of this robot</div><div class="rowclips">${g.clips.filter(k => k.id !== c.id).map(k => recCard(g, k)).join("")}</div></div>
</div>`;
}
function recordedOf(body) {
  const g = S.recorded.find(x => x.body === body);
  return g ? `<div style="margin-top:28px"><div class="eyebrow" style="margin-bottom:10px">Recorded in simulation, in its own scenes (not generated by the pipeline)</div><div class="grid">${g.clips.map(c => recCard(g, c)).join("")}</div></div>` : "";
}

// ------------------------------------------------------------------ robots
function robotsPage() {
  return `<div class="wrap page"><h1 class="h2">Robots</h1>
    <p class="lede">Each robot's primitives were written once from its model alone, before any motion is requested, and every generated clip on that robot is composed from them.</p>${robotCards()}</div>`;
}
function robotPage(body) {
  const b = S.bodyOf[body];
  if (!b) {                                       // a robot that is in the dataset with recorded motions only
    const g = S.recorded.find(x => x.page_body === body);
    if (!g) return `<div class="wrap page"><div class="empty-state">No robot ${esc(body)}.</div></div>`;
    return `<div class="wrap page">
  <div class="crumbs"><a href="#/robots">Robots</a> / ${esc(g.name)}</div>
  <div class="chead"><h1><b>${esc(g.name)}</b></h1><span class="tag ho">simulation only</span></div>
  <p class="lede">This robot is in the dataset with ${g.clips.length} motions recorded in physics simulation, each in a scene built for it. They were not generated by the pipeline, which has written no primitives for this robot.</p>
  <div class="grid">${g.clips.map(c => recCard(g, c)).join("")}</div>
  ${contribOf(body)}
</div>`;
  }
  const cs = (S.byBody[body] || []);
  const skillClips = cs.filter(c => c.src !== "procedural" && c.video);
  const proc = cs.filter(c => c.src === "procedural" && c.video);
  return `<div class="wrap page">
  <div class="crumbs"><a href="#/robots">Robots</a> / ${esc(b.label)}</div>
  <div class="chead"><h1><b>${esc(b.label)}</b></h1><span class="tag ${b.held_out ? "ho" : ""}">${esc(b.kind_label)}${b.held_out ? " · held out" : ""}</span></div>
  <div class="cgrid">
    <div class="stack"><div class="panel"><h2>Primitives <small>${b.modes} pose primitives · ${b.gaits} gaits · each swept across w ∈ [−1, 1]</small></h2>
      <div class="prims">${(b.prims || []).map(p => `<div class="prim">${vid(p.video)}<b>${esc(p.name)}</b><span>${esc(p.type)}${p.joints ? ` · ${esc(p.joints.slice(0, 4).join(", "))}${p.joints.length > 4 ? "…" : ""}` : ""}</span></div>`).join("")}</div></div></div>
    <div class="stack"><div class="panel"><h2>Robot</h2>${robotKV(b)}</div>
      <div class="panel"><h2>Clips</h2><dl class="kv"><dt>Skill</dt><dd>${fmt(b.counts.skill || 0)} (${fmt(b.counts.valid_skill || 0)} valid)</dd>
      <dt>Open-ended</dt><dd>${fmt(b.counts.taskblind || 0)}</dd><dt>Procedural</dt><dd>${fmt(b.counts.procedural || 0)} (${fmt(b.counts.valid_procedural || 0)} valid)</dd></dl>
      <a class="btn small ghost" style="margin-top:12px" href="#/browse/src=&body=${esc(body)}">Browse all of them</a></div></div>
  </div>
  <div style="margin-top:28px"><div class="eyebrow" style="margin-bottom:10px">Skill and open-ended clips</div><div class="grid">${skillClips.map(card).join("")}</div></div>
  ${proc.length ? `<div style="margin-top:28px"><div class="eyebrow" style="margin-bottom:10px">Procedural sample</div><div class="grid">${proc.map(card).join("")}</div></div>` : ""}
  ${recordedOf(body)}
  ${contribOf(body)}
</div>`;
}
function getPage() {
  return `<div class="page" style="padding:0">${getSection()}</div>`;
}

// ------------------------------------------------------------------ contributed recordings (index/contributions.jsonl)
const CREDIT = () => { const m = new Map(); for (const k of S.contrib) { const c = m.get(k.by) || { n: 0, r: new Set(), s: new Set() }; c.n++; c.r.add(k.robot); c.s.add(k.skill); m.set(k.by, c); } return [...m].sort((a, b) => b[1].n - a[1].n); };
const upper = t => t.replace(/^./, c => c.toUpperCase());
function conCard(k) {
  return `<a class="card" href="#/contributed/${esc(k.id)}">${vid(k.video)}<div class="t"><div class="h"><b>${esc(k.robot)}</b><span>${fmt(k.dur, 1)} s</span></div>
    <div class="rt">${esc(nice(k.skill))}</div><div class="badges"><span class="badge">${k.motion === "kinematic" ? "kinematic" : "physics simulation"}</span></div></div></a>`;
}
function contribOf(body) {
  const ks = S.contrib.filter(k => k.page === body); if (!ks.length) return "";
  return `<div style="margin-top:28px"><div class="eyebrow" style="margin-bottom:10px">Contributed recordings</div><div class="grid">${ks.slice(0, 12).map(conCard).join("")}</div>
    ${ks.length > 12 ? `<a class="btn small ghost" style="margin-top:12px" href="#/browse/src=contributed&body=${esc(body)}">All ${ks.length} of them</a>` : ""}</div>`;
}
function contributedPage(id) {
  const k = S.contrib.find(x => x.id === id);
  if (!k) return `<div class="wrap page"><div class="empty-state">No contributed recording ${esc(id)}.</div></div>`;
  const file = (p, t) => `<a href="${esc(hfFile(p))}" target="_blank" rel="noopener">${t}</a>`, kin = k.motion === "kinematic";
  const more = S.contrib.filter(x => x.page === k.page && x.id !== id).sort((a, b) => (b.skill === k.skill) - (a.skill === k.skill)).slice(0, 8);
  return `<div class="wrap page">
  <div class="crumbs"><a href="#/browse/src=contributed&body=&q=">Contributed recordings</a> / <a href="#/robot/${esc(k.page)}">${esc(k.robot)}</a></div>
  <div class="chead"><h1><b>${esc(upper(nice(k.skill)))}</b> on ${esc(k.robot)}</h1></div>
  <div class="cgrid">
    <div class="stack"><div class="player"><video src="${esc(k.video)}" muted loop playsinline autoplay controls></video></div></div>
    <div class="stack"><div class="panel"><h2>Recording</h2><dl class="kv">
      <dt>Task</dt><dd>${esc(k.goal || nice(k.skill))}</dd>
      <dt>How it was made</dt><dd>${kin ? `kinematic: a sequence over ${k.prims === "standard" ? "the robot's released primitives" : "the robot's primitives, extended for this clip"}, passing every motion check` : "physics simulation in a scene built for the task"}</dd>
      <dt>Test it passed</dt><dd>${esc({ "benchmark pass": "the benchmark's fixed test of this skill", "task-specific pass": "a test written for this task", "scene simulation pass": "a test written for this scene" }[k.outcome] || k.outcome)}</dd>
      <dt>Length</dt><dd>${fmt(k.dur, 1)} s${k.cut ? " (the preview is sped up or cut)" : ""}</dd>
      <dt>Contributor</dt><dd>${esc(k.by)}, <a href="https://huggingface.co/datasets/${esc(S.meta.hf_repo)}/discussions/${k.pr}" target="_blank" rel="noopener">pull request ${k.pr}</a></dd>
      <dt>Files</dt><dd>${file(k.npz, "arrays (.npz)")} · ${file(k.side, "record (.json)")}</dd></dl></div></div>
  </div>
  <div style="margin-top:28px"><div class="eyebrow" style="margin-bottom:10px">More of this robot</div><div class="grid">${more.map(conCard).join("")}</div></div>
</div>`;
}

// ------------------------------------------------------------------ contribute
function contributeSection(full) {
  const repo = S.meta.hf_repo, code = REPO_OPEN ? `<a href="${REPO_URL}" target="_blank" rel="noopener">the Rigby repository</a>` : "the Rigby repository, which opens with the paper,";
  return `<section class="band${full ? "" : " dots"}" id="contribute">
  <div class="wrap">
    <h2 class="h2">Add <b>your robot</b></h2>
    <p class="lede">The dataset grows with motions from the community. Bring a robot model, or make new motions for one of the ${S.meta.stats.total_robots} robots here, and they join the dataset with your name on every recording.</p>
    <div class="steps3">
      <div class="step"><h3>Make motions</h3><p>Run ${code} on your robot's URDF or MJCF file. It measures the robot, builds its primitives and writes motions. You or your coding agent can drive it with your own API key.</p></div>
      <div class="step"><h3>Check them</h3><p>Every kinematic motion has to pass the same checks as the released ones. A physics simulation comes with its scene and the test it passed.</p></div>
      <div class="step"><h3>Open a pull request</h3><p>One command offers your motions as a pull request on Hugging Face, in a folder of their own. We review it, merge it and add it to the matrix.</p></div>
    </div>
    <div class="ctas" style="margin-top:20px"><a class="btn" href="https://huggingface.co/datasets/${esc(repo)}/discussions" target="_blank" rel="noopener"><img class="hfi" src="hf-logo.svg" alt="">Pull requests and questions</a>${REPO_OPEN ? `<a class="btn ghost" href="${REPO_URL}" target="_blank" rel="noopener">Code on GitHub</a>` : `<span class="btn ghost soon" aria-disabled="true">Code on GitHub<small>soon</small></span>`}</div>
    ${S.contrib.length ? `<h3 class="h3">Contributors</h3><table class="credits"><thead><tr><th>Name</th><th>Recordings</th><th>Robots</th><th>Skills</th></tr></thead><tbody>${CREDIT().map(([n, c]) => `<tr><td>${esc(n)}</td><td>${fmt(c.n)}</td><td>${c.r.size}</td><td>${c.s.size}</td></tr>`).join("")}</tbody></table>` : ""}
    <p class="note" style="margin-top:14px;max-width:80ch">Contributions are released under CC BY-NC 4.0, so send only models and motions you may share.</p>
  </div>
</section>`;
}

// ------------------------------------------------------------------ the Robot-Skill Matrix
const OUT = { b: "passed the benchmark's test", t: "passed a task-specific test", s: "passed its scene's test", h: "passed its author's validation",
  u: "valid motion, missed the skill's test", m: "matches this skill by its measured motion", g: "named by the script that made it", x: "unclassified" };
const SIM_TYPES = new Set(["imported", "physics", "precision", "water"]);
const MX = { hab: "land", show: "pass", q: "", sel: null, i: 0 };
async function matrixPage(app, rest) {
  if (!S.matrix) {
    app.innerHTML = `<div class="wrap page"><p class="note">Loading the matrix…</p></div>`;
    try { S.matrix = await fetch(`data/matrix.json?v=${BUILD}`).then(r => r.json()); } catch { app.innerHTML = `<div class="wrap page"><div class="empty-state">The matrix could not be loaded. Reload the page to try again.</div></div>`; return; }
    if (!/^#\/?matrix/.test(location.hash)) return;
  }
  const M = S.matrix, [h, body, skill] = rest;
  if (h === "marine" || h === "land") MX.hab = h;
  MX.sel = null; MX.i = 0;
  app.innerHTML = `<div class="wrap page">
  <h1 class="h2">Robot&ndash;Skill <b>Matrix</b></h1>
  <p class="lede">Each cell counts the recordings of one robot doing one skill. An empty cell means the dataset has no such recording, not that the robot could not do it.</p>
  <div class="mxbar">
    <div class="seg" role="group" aria-label="Robots">${M.habitats.map(x => `<button data-h="${x.id}" aria-pressed="${x.id === MX.hab}">${esc(x.name)}</button>`).join("")}</div>
    <div class="seg" role="group" aria-label="Recordings"><button data-s="pass" aria-pressed="${MX.show === "pass"}">Successful</button><button data-s="all" aria-pressed="${MX.show === "all"}">All recordings</button></div>
    <input class="search" id="mxq" placeholder="Find a robot or a skill" aria-label="Find a robot or a skill" value="${esc(MX.q)}">
    <span class="mxkey"><i class="k"></i>kinematic<i class="p"></i>physics simulation</span><span class="count" id="mxn"></span>
  </div>
  <div class="mxbody"><div class="mxscroll" id="mxt" tabindex="0" role="region" aria-label="Robot-Skill Matrix, scroll sideways"></div><aside class="panel mxside" id="mxside" aria-live="polite"></aside></div>
</div>`;
  const pass = r => "bts".includes(r[2]);
  const H = () => M.habitats.find(x => x.id === MX.hab);
  const recs = (r, s) => (H().cells[`${r},${s}`] || []).map(i => M.recs[i]).filter(x => MX.show === "all" || pass(x))
    .sort((a, b) => (pass(b) - pass(a)) || (!a[4] - !b[4]));
  const side = () => {
    const el = $("#mxside"), hb = H();
    if (!MX.sel) { el.innerHTML = `<p class="note">Pick a cell to watch its recordings.</p>`; return; }
    const [r, s] = MX.sel, xs = recs(r, s); if (!xs.length) { MX.sel = null; return side(); }
    MX.i = (MX.i + xs.length) % xs.length;
    const x = xs[MX.i], con = S.contrib.find(k => k.id === x[0]);
    const href = con ? `#/contributed/${x[0]}` : x[1] === "imported" ? `#/recorded/${x[0]}` : `#/clip/${x[0]}`;
    el.innerHTML = `<div class="mxhead"><b>${esc(upper(nice(hb.skills[s][0])))}</b><span>${hb.robots[r][1] ? `<a href="#/robot/${esc(hb.robots[r][1])}">${esc(hb.robots[r][0])}</a>` : esc(hb.robots[r][0])}</span></div>
      ${x[4] ? `<div class="player"><video src="${esc(media(x[4]))}" muted loop playsinline autoplay controls></video></div>` : `<div class="nopre">No preview video. The motion's page has its data files.</div>`}
      <div class="mxnav"><button class="btn small ghost" id="mxp" ${xs.length < 2 ? "disabled" : ""} aria-label="Previous recording">Previous</button><span class="count">${MX.i + 1} of ${xs.length}</span><button class="btn small ghost" id="mxx" ${xs.length < 2 ? "disabled" : ""} aria-label="Next recording">Next</button></div>
      <p class="mxout">${SIM_TYPES.has(x[1]) ? "Physics simulation" : "Kinematic"}; ${esc(OUT[x[2]])}.</p>
      <a class="btn small ghost" href="${esc(href)}">Open this recording</a>`;
    $("#mxp").onclick = () => { MX.i--; side(); }; $("#mxx").onclick = () => { MX.i++; side(); };
  };
  const pick = (r, s, show) => {
    MX.sel = [r, s]; MX.i = 0; side();
    document.querySelectorAll("#mxt .on").forEach(e => e.classList.remove("on"));
    const c = $(`#mxt [data-c="${r},${s}"]`); if (c) { c.classList.add("on"); if (show) c.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" }); }
    const hb = H(); history.replaceState(null, "", `#/matrix/${hb.id}/${hb.robots[r][1] || r}/${hb.skills[s][0]}`);
  };
  const draw = () => {
    const hb = H(), q = norm(MX.q.trim()), hitR = hb.robots.map(([n, b]) => norm(`${n} ${b || ""} ${aliasOf(b)}`).includes(q)), hitS = hb.skills.map(([k, g]) => norm(`${nice(k)} ${k} ${g}`).includes(q));
    // a search that names robots keeps their rows; one that names skills keeps their columns
    const anyR = hitR.some(Boolean), anyS = hitS.some(Boolean);
    const rs = hb.robots.map((_, i) => i).filter(i => !q || (anyR ? hitR[i] : anyS));
    const ss = hb.skills.map((_, i) => i).filter(i => !q || (anyR ? true : hitS[i]));
    let used = 0; const seen = new Set(), groups = [];
    for (const s of ss) { const g = hb.skills[s][1]; if (groups.length && groups.at(-1)[0] === g) groups.at(-1)[1]++; else groups.push([g, 1]); }
    const first = new Set(); let at = 0; for (const [, n] of groups) { first.add(ss[at]); at += n; }
    const rows = rs.map(r => `<tr><th scope="row">${hb.robots[r][1] ? `<a href="#/robot/${esc(hb.robots[r][1])}">${esc(hb.robots[r][0])}</a>` : esc(hb.robots[r][0])}</th>${ss.map(s => {
      const xs = recs(r, s); xs.forEach(x => seen.add(x[0])); if (xs.length) used++;
      return `<td${first.has(s) ? ' class="f"' : ""}>${xs.length ? `<button data-c="${r},${s}" class="${SIM_TYPES.has(xs[0][1]) ? "p" : "k"}${xs.length > 4 ? " d3" : xs.length > 1 ? " d2" : ""}" aria-label="${esc(hb.robots[r][0])}, ${esc(nice(hb.skills[s][0]))}: ${xs.length}">${xs.length}</button>` : ""}</td>`; }).join("")}</tr>`).join("");
    $("#mxt").innerHTML = rs.length && ss.length ? `<table class="mxx"><thead><tr><th class="c" rowspan="2"></th>${groups.map(([g, n]) => `<th class="g f" colspan="${n}" scope="colgroup" title="${esc(g)}"><span>${esc(g)}</span></th>`).join("")}</tr>
      <tr>${ss.map(s => `<th class="s${first.has(s) ? " f" : ""}" scope="col"><span>${esc(nice(hb.skills[s][0]))}</span></th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>` : `<div class="empty-state">No robot or skill matches. Clear the search to see all of them.</div>`;
    $("#mxn").textContent = `${fmt(seen.size)} recordings in ${fmt(used)} cells`;
    document.querySelectorAll("#mxt button").forEach(b => b.onclick = () => pick(...b.dataset.c.split(",").map(Number)));
    if (MX.sel && !recs(...MX.sel).length) MX.sel = null;
    if (MX.sel) $(`#mxt [data-c="${MX.sel}"]`)?.classList.add("on");
    side();
  };
  const start = () => { if (MX.sel) return; const b = $("#mxt button"); if (b) { MX.sel = b.dataset.c.split(",").map(Number); MX.i = 0; b.classList.add("on"); side(); } };
  document.querySelectorAll(".mxbar .seg button").forEach(b => b.onclick = () => {
    if (b.dataset.h) { MX.hab = b.dataset.h; MX.sel = null; history.replaceState(null, "", `#/matrix/${MX.hab}`); } else MX.show = b.dataset.s;
    b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); draw(); start();
  });
  let t; $("#mxq").oninput = e => { clearTimeout(t); t = setTimeout(() => { MX.q = e.target.value; draw(); }, 150); };
  if (body && skill) {
    MX.q = ""; $("#mxq").value = "";
    const hb = H(), r = hb.robots.findIndex(x => x[1] === body), s = hb.skills.findIndex(x => x[0] === skill);
    if (r >= 0 && s >= 0) {
      if (!recs(r, s).length) { MX.show = "all"; document.querySelectorAll("[data-s]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.s === "all"))); }
      if (recs(r, s).length) { draw(); return pick(r, s, true); }
    }
  }
  draw(); start(); window.scrollTo(0, 0);
}

boot().catch(e => { $("#app").innerHTML = `<div class="wrap page"><div class="empty-state">The dataset index could not be loaded (${esc(e.message)}). Run build_site.py on the release folder, then serve that folder.</div></div>`; });
