'use strict';

/* ===========================================================================
   ICU Glucose Management — clinical reference / calculators
   Source: 花蓮慈濟醫院 成人加護病房血糖異常處理指引 (2024/02/20 第四版)
   All dosing tables transcribed from that protocol. Verify against original.
   =========================================================================== */

const SS = {
  low:  { label:'低強度 Low',    ratio:'1:40', tdd:'TDD ~40 u',
    bands:[[151,190,2],[191,230,3],[231,270,4],[271,310,5],[311,350,6],[391,Infinity,8]],
    note:'原指引低強度未列出 351–390 mg/dL 區段；BG > 390 → 8 u + call MD。' },
  med:  { label:'中強度 Medium', ratio:'1:20', tdd:'TDD ~70 u',
    bands:[[151,190,2],[191,230,4],[231,270,6],[271,310,8],[311,350,10],[351,390,12],[391,Infinity,14]] },
  high: { label:'高強度 High',   ratio:'1:10', tdd:'TDD ~150 u',
    bands:[[151,170,2],[171,190,4],[191,210,6],[211,230,8],[231,250,10],[251,270,12],[271,290,14],
           [291,310,16],[311,330,18],[331,350,20],[351,370,22],[371,390,24],[391,Infinity,26]] },
};
const CALLMD = 391;

const INF_START = [ /* [lo, hi, bolus(u), rate(u/hr)] */
  [151,200,2,3],[201,250,4,2],[251,300,6,2],[301,350,8,2],[351,400,10,2],[401,Infinity,12,2] ];

const INSULINS = [
  ['Rapid','Aspart','Novorapid','5–15 min','1–2 hr','4–6 hr'],
  ['Short','Regular insulin','Actrapid','30–60 min','2–4 hr','6–10 hr'],
  ['Intermediate','NPH','—','2–4 hr','6–12 hr','12–18 hr'],
  ['Long','Degludec','Tresiba','1 hr','Peakless','>42 hr'],
  ['Long','Glargine U300','Toujeo','6 hr','Peakless','~32 hr'],
];

const PAGES = {
  1:'封面 / 目錄', 2:'高血糖事件 + 矯正 sliding scale 流程', 3:'胰島素藥動學 + 壓力性高血糖',
  4:'TDD 強度 + Basal-bolus + 長效', 5:'HHS/DKA + 13 種藥物給予邏輯', 6:'接續頁（近空白）',
  7:'血糖劑量原則（TDD 預估）', 8:'矯正 sliding scale 強度檢視', 9:'二、HHS 高滲透壓狀態',
  10:'Na 校正 + Insulin infusion 設定', 11:'三、DKA 糖尿病酮酸血症', 12:'DKA（續）',
  13:'四、重症高血糖 Insulin Infusion', 14:'重症 Q2H 維持劑量調整表', 15:'Insulin infusion 轉皮下',
  16:'五、低血糖 Hypoglycemia', 17:'血糖控制 timeline', 18:'營養素參考表', 19:'營養素參考表（續）',
};

/* ---------- helpers ---------- */
const $ = (s, r=document) => r.querySelector(s);
const el = (id) => document.getElementById(id);
const num = (id) => { const v = parseFloat(el(id)?.value); return Number.isFinite(v) ? v : null; };
const esc = (s) => String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const fig = (p) => `figures/page-${String(p).padStart(2,'0')}.webp`;

function lookupBand(bands, bg){
  for (const b of bands){ if (bg >= b[0] && bg <= b[1]) return b; }
  return null;
}
function ladderTable(scale, bg){
  let rows = '';
  for (const [lo,hi,u] of scale.bands){
    const hit = bg!=null && bg>=lo && bg<=hi;
    const range = hi===Infinity ? `&gt; ${lo-1}` : `${lo}–${hi}`;
    const dose = (lo>=CALLMD) ? `${u} u + call MD` : `${u} u`;
    rows += `<tr class="${hit?'hit':''}"><td>${range}</td><td class="num">${dose}</td></tr>`;
  }
  return `<table class="tbl"><tr><th>BG (mg/dL)</th><th>劑量 Dose</th></tr>${rows}</table>`;
}

/* =========================================================================
   VIEWS
   ========================================================================= */
const views = {};

views.home = () => ({ title:'ICU 血糖管理', body:`
  <div class="banner">床邊決策輔助 · 依本院 2024 第四版指引。所有劑量請與原始流程圖核對，並依臨床判斷調整。</div>
  <div class="grid">
    ${tile('sliding','💉','矯正胰島素','Correctional sliding scale')}
    ${tile('tdd','🧮','TDD / Basal-Bolus','每日總劑量規劃')}
    ${tile('infusion','🩸','重症 Insulin Infusion','Critical care 起始/調整')}
    ${tile('convert','🔁','Infusion → 皮下','轉換劑量')}
    ${tile('na','🧂','Na 校正','高血糖鈉校正')}
    ${tile('potassium','⚡','鉀離子補充','K⁺ replacement (weight-based)')}
    ${tile('hypo','⬇️','低血糖','Hypoglycemia 處置')}
    ${tile('dka','🧪','DKA','糖尿病酮酸血症')}
    ${tile('hhs','💧','HHS','高滲透壓狀態')}
    ${tile('insulins','📋','胰島素藥動學','Onset / Peak / Duration')}
    ${tile('figures','🗂️','原始流程圖','Protocol pages 1–19')}
  </div>` });

const tile = (route,em,t,s) =>
  `<button class="tile" onclick="go('${route}')"><span class="em">${em}</span>
     <span class="t">${t}</span><span class="s">${s}</span></button>`;

/* ---- Sliding scale ---- */
views.sliding = () => ({ title:'矯正胰島素 Sliding Scale', body:`
  <div class="card">
    <label class="field">強度 Intensity
      <div class="segs" id="ssSeg">
        <div class="seg on" data-k="low">低 Low<br><small>1:40</small></div>
        <div class="seg" data-k="med">中 Med<br><small>1:20</small></div>
        <div class="seg" data-k="high">高 High<br><small>1:10</small></div>
      </div>
    </label>
    <label class="field">血糖 BG (mg/dL)
      <input type="number" id="ssBG" inputmode="numeric" placeholder="例 245">
    </label>
    <div id="ssOut"></div>
    <div id="ssLadder"></div>
    <p class="src">依強度選擇 TDD 1:40 / 1:20 / 1:10（指引 p.2–4）。</p>
  </div>`, init:initSliding });

function initSliding(){
  let key = 'low';
  const seg = el('ssSeg');
  seg.addEventListener('click', e => {
    const s = e.target.closest('.seg'); if(!s) return;
    [...seg.children].forEach(c=>c.classList.toggle('on', c===s));
    key = s.dataset.k; update();
  });
  el('ssBG').addEventListener('input', update);
  function update(){
    const scale = SS[key], bg = num('ssBG');
    el('ssLadder').innerHTML = `<h3>${scale.label} · ${scale.ratio} · ${scale.tdd}</h3>${ladderTable(scale,bg)}`
      + (scale.note?`<div class="note">${scale.note}</div>`:'');
    const out = el('ssOut');
    if (bg==null){ out.innerHTML=''; return; }
    if (bg < 70){ out.innerHTML = box('danger','⚠️ 低血糖 Hypoglycemia','BG &lt; 70 — 進入低血糖處置，勿給矯正胰島素。',
      `<a class="inline" onclick="go('hypo')">前往低血糖處置 →</a>`); return; }
    if (bg <= 150){ out.innerHTML = box('ok','不需矯正 No correction','BG ≤ 150 mg/dL — 此強度無矯正劑量。'); return; }
    const band = lookupBand(scale.bands, bg);
    if (!band){ out.innerHTML = box('warn','區段未列出','此血糖值在本強度指引中未明列，請核對原始表格。'); return; }
    const u = band[2], md = band[0] >= CALLMD;
    out.innerHTML = box(md?'warn':'ok','矯正劑量 Correction dose',
      `<span class="big">${u} u</span>${md?'<span class="pill">CALL MD</span>':''}`,
      `Aspart / RI 皮下注射 · BG ${bg} mg/dL`);
  }
  update();
}
function box(kind,lbl,big,sub=''){
  return `<div class="result ${kind}"><div class="lbl">${lbl}</div>
    <div>${big}</div>${sub?`<div class="sub">${sub}</div>`:''}</div>`;
}

/* ---- TDD / basal-bolus ---- */
const TDD_ADJ = [
  ['age','年齡 > 70 歲', -0.1],
  ['renal','腎功能不佳 Renal impairment', -0.1],
  ['hep','嚴重肝硬化 / 大量腹水', -0.1],
  ['a1c','HbA1c > 10%（規則服藥下）', +0.1],
];
views.tdd = () => ({ title:'TDD / Basal-Bolus', body:`
  <div class="card">
    <label class="field">體重 Weight (kg)
      <input type="number" id="tWt" inputmode="decimal" placeholder="例 60"></label>
    <h3>基礎 TDD：0.5 U/kg/day（依下列加減）</h3>
    <div id="tAdj">${TDD_ADJ.map(a=>
      `<label class="chk"><input type="checkbox" data-a="${a[0]}">${a[1]}
        <span class="adj">${a[2]>0?'+':''}${a[2]} U/kg</span></label>`).join('')}</div>
    <h3>分配 Split</h3>
    <label class="field">基礎 Basal
      <div class="segs" id="tBasal">
        <div class="seg on" data-v="50">50% TDD</div>
        <div class="seg" data-v="40">40%（肝腎/管灌/NPO）</div>
      </div></label>
    <label class="field">餐前 Bolus
      <div class="segs" id="tBolus">
        <div class="seg on" data-v="50">50% TDD</div>
        <div class="seg" data-v="60">60%（高血糖/創傷）</div>
      </div></label>
    <div id="tOut"></div>
    <div class="note">基礎 0.5 U/kg/day 為標準成人起始值（指引 p.7）。原表年長/器官因素加減判讀略有歧義，請核對原件。</div>
  </div>
  <div class="card">
    <h3>餐前血糖 → 劑量調整（指引 p.7）</h3>
    <table class="tbl"><tr><th>BG (mg/dL)</th><th>調整</th></tr>
      <tr><td>80–100</td><td>↓ 10%</td></tr><tr><td>60–70s</td><td>↓ 20%</td></tr>
      <tr><td>&lt; 60</td><td>↓ 30%</td></tr><tr><td>high 100s</td><td>↑ 10%</td></tr>
      <tr><td>200s</td><td>↑ 20%</td></tr><tr><td>300s</td><td>↑ 30%</td></tr></table>
  </div>`, init:initTDD });

function initTDD(){
  let basal=50, bolus=50;
  segPick('tBasal', v=>{basal=+v; update();});
  segPick('tBolus', v=>{bolus=+v; update();});
  el('tWt').addEventListener('input', update);
  el('tAdj').addEventListener('change', update);
  function update(){
    const wt = num('tWt');
    if (wt==null || wt<=0){ el('tOut').innerHTML=''; return; }
    let ukg = 0.5;
    TDD_ADJ.forEach(a=>{ if($(`[data-a="${a[0]}"]`).checked) ukg += a[2]; });
    ukg = Math.max(0.1, ukg);
    const tdd = ukg*wt;
    const basalU = tdd*basal/100, bolusU = tdd*bolus/100, perMeal = bolusU/3;
    const cf = Math.round(1500/tdd);
    el('tOut').innerHTML = `<div class="result">
      <div class="lbl">每日總劑量 TDD</div><div class="big">${r1(tdd)} u/day</div>
      <div class="sub">${ukg.toFixed(2)} U/kg/day × ${r1(wt)} kg</div>
      <div style="margin-top:10px">
        <div class="kv"><span>基礎 Basal (${basal}%) — QD 長效</span><b>${r1(basalU)} u</b></div>
        <div class="kv"><span>餐前 Bolus (${bolus}%) — 共 / 每餐 TIDAC</span><b>${r1(bolusU)} / ${r1(perMeal)} u</b></div>
        <div class="kv"><span>矯正係數 Correction (1500/TDD)</span><b>${cf}</b></div>
      </div></div>`;
  }
  update();
}
const r1 = (n) => (Math.round(n*10)/10).toString();

/* ---- Critical care infusion ---- */
views.infusion = () => ({ title:'重症 Insulin Infusion', body:`
  <div class="card">
    <p class="muted">適用：休克 / 多種強心升壓劑（皮下吸收不良）。目標 BG 120–180 mg/dL。
      濃度 Regular insulin 100 u in 0.9% NS 100 mL（1 u/mL）。</p>
    <label class="field">血糖 BG (mg/dL)
      <input type="number" id="ifBG" inputmode="numeric" placeholder="例 280"></label>
    <div id="ifOut"></div>
    <h3>起始劑量 Starting dose（指引 p.13）</h3>
    <div id="ifTbl"></div>
  </div>
  <div class="card">
    <h3>維持調整 Maintenance（指引 p.10/p.14）</h3>
    <ul class="tight">
      <li>每小時下降 &lt; 50 mg/dL → 上調 0.05 U/kg/hr</li>
      <li>維持下降 50–75 mg/dL/hr</li>
      <li>下降 &gt; 75 mg/dL/hr 或 BG &lt; 250 → 下調 0.05 U/kg/hr（BG &lt; 250 同時 call Dr，低速給含醣點滴）</li>
      <li>BG &lt; 70 → D50W 2 amp IV，每 15 分鐘監測直至 BG &gt; 70</li>
    </ul>
    <button class="figbtn" onclick="go('fig/14')"><b>📄 重症 Q2H 維持劑量調整表</b>（旋轉密集表格，見原圖 p.14）</button>
  </div>`, init:initInfusion });

function initInfusion(){
  el('ifBG').addEventListener('input', update);
  function update(){
    let rows='';
    const bg = num('ifBG');
    for (const [lo,hi,bolus,rate] of INF_START){
      const hit = bg!=null && bg>=lo && bg<=hi;
      const range = hi===Infinity ? `&gt; 400` : `${lo}–${hi}`;
      const md = lo>=401;
      rows += `<tr class="${hit?'hit':''}"><td>${range}</td><td class="num">${bolus} u${md?' + MD':''}</td><td class="num">${rate} u/hr</td></tr>`;
    }
    el('ifTbl').innerHTML = `<table class="tbl"><tr><th>BG</th><th>Bolus</th><th>Rate</th></tr>${rows}</table>`;
    const out = el('ifOut');
    if (bg==null){ out.innerHTML=''; return; }
    if (bg < 70){ out.innerHTML = box('danger','⚠️ 低血糖','BG &lt; 70 — 停 infusion，依低血糖處置。',
      `<a class="inline" onclick="go('hypo')">前往 →</a>`); return; }
    if (bg < 151){ out.innerHTML = box('ok','低於起始閾值','BG &lt; 151 — 表格未列起始劑量，依臨床判斷。'); return; }
    const b = INF_START.find(r=>bg>=r[0]&&bg<=r[1]);
    const md = b[0]>=401;
    out.innerHTML = box(md?'warn':'ok','起始 Bolus + Rate',
      `<span class="big">${b[2]} u → ${b[3]} u/hr</span>${md?'<span class="pill">CALL MD</span>':''}`,
      `Bolus ${b[2]} u IV，之後 ${b[3]} u/hr。BG ${bg} mg/dL`);
  }
  update();
}

/* ---- Infusion -> SC conversion ---- */
views.convert = () => ({ title:'Infusion → 皮下注射', body:`
  <div class="card">
    <label class="field">目前 infusion 速率 Rate (u/hr)
      <input type="number" id="cvRate" inputmode="decimal" placeholder="例 1.5"></label>
    <label class="field">營養狀態 Feeding
      <div class="segs" id="cvSeg">
        <div class="seg on" data-v="npo">NPO 禁食</div>
        <div class="seg" data-v="fed">進食 / PPN / TPN<br><small>D5%&gt;40 或 D10%&gt;20 mL/hr</small></div>
      </div></label>
    <div id="cvOut"></div>
    <div class="note">基礎 = rate × 20（NPO）或 × 10（進食），Q24H 長效 Tresiba。營養胰島素 = rate × 10 為一天總量，平分三餐。
      矯正胰島素依 TDD 強度（見矯正頁）。<br>※ 原指引營養範例算式（×10 vs ×20）標示不一，請以原圖 p.15 核對。</div>
    <button class="figbtn" onclick="go('fig/15')"><b>📄 原始轉換表 p.15</b></button>
  </div>`, init:initConvert });

function initConvert(){
  let fed='npo';
  segPick('cvSeg', v=>{fed=v; update();});
  el('cvRate').addEventListener('input', update);
  function update(){
    const rate = num('cvRate');
    if (rate==null || rate<=0){ el('cvOut').innerHTML=''; return; }
    const basal = fed==='npo' ? rate*20 : rate*10;
    let nut='';
    if (fed==='fed'){
      const day = rate*10, meal = day/3;
      nut = `<div class="kv"><span>營養 Aspart/RI（一天 / 每餐）</span><b>${r1(day)} / ${r1(meal)} u</b></div>`;
    } else {
      nut = `<div class="kv"><span>營養 Aspart/RI</span><b>無 None</b></div>`;
    }
    el('cvOut').innerHTML = `<div class="result">
      <div class="lbl">轉換建議 Conversion</div>
      <div class="kv"><span>基礎 Tresiba（Q24H）</span><b>${r1(basal)} u</b></div>
      ${nut}
      <div class="kv"><span>矯正 Correctional</span><b>依 TDD 強度</b></div></div>`;
  }
  update();
}

/* ---- Na correction ---- */
views.na = () => ({ title:'Na 校正 Correction', body:`
  <div class="card">
    <label class="field">測得 Na (mEq/L)
      <input type="number" id="naNa" inputmode="decimal" placeholder="例 132"></label>
    <label class="field">血糖 Glucose (mg/dL)
      <input type="number" id="naGlu" inputmode="numeric" placeholder="例 600"></label>
    <div id="naOut"></div>
    <div class="note">Corrected Na = Na + factor × ((Glucose − 100) / 100)。指引 p.10 列出 2.4 與 1.6 兩種係數。</div>
  </div>`, init:initNa });

function initNa(){
  ['naNa','naGlu'].forEach(id=>el(id).addEventListener('input',update));
  function update(){
    const na=num('naNa'), glu=num('naGlu');
    if (na==null||glu==null){ el('naOut').innerHTML=''; return; }
    const f = (k)=> na + k*((glu-100)/100);
    el('naOut').innerHTML = `<div class="result">
      <div class="lbl">校正後 Corrected Na</div>
      <div class="kv"><span>係數 2.4</span><b>${f(2.4).toFixed(1)} mEq/L</b></div>
      <div class="kv"><span>係數 1.6</span><b>${f(1.6).toFixed(1)} mEq/L</b></div></div>`;
  }
  update();
}

/* ---- Potassium replacement (weight-based, serum-K tiered) ----
   NOT from the 2024 institutional protocol — added clinical logic. */
const K_TIERS = [ /* [loInclusive, hiInclusive, mEqPerKg, label] */
  [3.0, 3.4, 0.25],
  [2.5, 2.9, 0.50],
  [-Infinity, 2.4, 0.75],
];
const K_ROUTES = {
  periph:{ label:'周邊 IV', cap:20, rate:'≤ 10 mEq/hr', note:'稀釋 ≤ 40 mEq/L；周邊高濃度易靜脈炎' },
  central:{ label:'中央 IV', cap:40, rate:'≤ 20 mEq/hr', note:'需連續心電圖監測' },
  po:{ label:'口服 PO', cap:40, rate:'分次', note:'腸胃道刺激；可重複給' },
};
views.potassium = () => ({ title:'鉀離子補充 K⁺', body:`
  <div class="banner">⚠️ 此模組非 2024 院內指引內容，為依「血清 K 分層 × 體重」加入之計算工具（每劑 mEq/kg）。給藥前請依臨床核對。</div>
  <div class="card">
    <label class="field">體重 Weight (kg)
      <input type="number" id="kWt" inputmode="decimal" placeholder="例 70"></label>
    <label class="field">血清鉀 Serum K⁺ (mEq/L)
      <input type="number" id="kK" inputmode="decimal" placeholder="例 2.8" step="0.1"></label>
    <label class="field">途徑 Route
      <div class="segs" id="kRoute">
        <div class="seg on" data-v="periph">周邊 IV</div>
        <div class="seg" data-v="central">中央 IV</div>
        <div class="seg" data-v="po">口服 PO</div>
      </div></label>
    <div id="kOut"></div>
    <h3>分層 Tiers（每劑 mEq/kg）</h3>
    <div id="kTbl"></div>
  </div>
  <div class="card">
    <h3>安全提醒 Cautions</h3>
    <ul class="tight">
      <li>給鉀前確認 <b>腎功能與尿量</b>；少尿 / AKI / 高血鉀 → 暫停並重新評估</li>
      <li>低血鉀常合併 <b>低血鎂</b> — 同時補鎂否則難矯正</li>
      <li>每劑後 <b>recheck K⁺</b> 再決定下一劑</li>
      <li>輸注速率 / 濃度依途徑（見上方）；快速靜脈補鉀須心電圖監測</li>
    </ul>
  </div>`, init:initK });

function initK(){
  let route='periph';
  segPick('kRoute', v=>{route=v; update();});
  ['kWt','kK'].forEach(id=>el(id).addEventListener('input', update));
  function tierFor(k){ return K_TIERS.find(t=>k>=t[0]&&k<=t[1]); }
  function update(){
    const r = K_ROUTES[route];
    el('kTbl').innerHTML = `<table class="tbl"><tr><th>K⁺ (mEq/L)</th><th>mEq/kg</th></tr>
      <tr><td>3.0–3.4</td><td class="num">0.25</td></tr>
      <tr><td>2.5–2.9</td><td class="num">0.50</td></tr>
      <tr><td>&lt; 2.5</td><td class="num">0.75</td></tr></table>
      <p class="muted">途徑：${r.label} · 速率 ${r.rate} · 每劑上限 ${r.cap} mEq · ${r.note}</p>`;
    const wt = num('kWt'), k = num('kK');
    const out = el('kOut');
    if (wt==null || wt<=0 || k==null){ out.innerHTML=''; return; }
    if (k > 5.0){ out.innerHTML = box('danger','高血鉀 Hyperkalemia',`K⁺ ${r1(k)} mEq/L`,'勿補鉀；評估降鉀處置。'); return; }
    if (k >= 3.5){ out.innerHTML = box('ok','已達目標 At goal',`K⁺ ${r1(k)} mEq/L ≥ 3.5`,'無需急性補充（依臨床維持）。'); return; }
    const t = tierFor(k);
    const perKg = t[2];
    const total = perKg*wt;
    const cap = r.cap;
    const doses = Math.ceil(total/cap);
    const each = total/doses;
    out.innerHTML = box(k<2.5?'warn':'ok','建議補鉀 Replacement',
      `<span class="big">${r1(total)} mEq</span>`,
      `${perKg} mEq/kg × ${r1(wt)} kg · ${K_ROUTES[route].label}` +
      (doses>1 ? `<br>分 <b>${doses}</b> 劑，每劑 ~${r1(each)} mEq（上限 ${cap} mEq）` :
                 `<br>單劑 ≤ 上限 ${cap} mEq`) +
      `<br>速率 ${r.rate}；每劑後 recheck K⁺。`);
  }
  update();
}

/* ---- Hypoglycemia ---- */
views.hypo = () => ({ title:'低血糖 Hypoglycemia', body:`
  <div class="card">
    <h3>定義（依症狀嚴重度）</h3>
    <ul class="tight">
      <li><b>Level 1</b>：54 ≤ BG &lt; 70 mg/dL，意識清楚</li>
      <li><b>Level 2</b>：BG &lt; 54 mg/dL</li>
      <li><b>Level 3</b>：BG &lt; 70 mg/dL，需他人協助處理的嚴重症狀</li>
    </ul>
  </div>
  <div class="card">
    <h3>處置 Treatment</h3>
    <p><b>Level 1 / 2：</b></p>
    <ul class="tight">
      <li>立即給予 <b>15–20 g 葡萄糖</b>（NG feeding 或 IV）</li>
      <li>15 分鐘後再測血糖；仍低 → 查明原因</li>
    </ul>
    <p><b>Level 3（意識不清）：</b></p>
    <ul class="tight">
      <li>靜脈注射 <b>25 g 的 50% 葡萄糖（D50 50 mL）</b>，並開始 NG feeding</li>
      <li>若無 NG → <b>Glucagon 1 mg IM/SC</b></li>
      <li>15 分鐘後再測；仍低 → 查明原因</li>
    </ul>
  </div>
  <div class="card">
    <h3>後續</h3>
    <ul class="tight">
      <li>調整治療血糖劑量，小心長效藥物造成的延遲性低血糖</li>
      <li>不自覺低血糖風險者可放寬目標（permissive hyperglycemia，BG 200s–300s）以恢復自覺</li>
      <li>嚴重 / 長期低血糖 → 永久性腦損傷與認知功能受損</li>
    </ul>
    <p class="src">指引 p.16</p>
  </div>` });

/* ---- DKA ---- */
views.dka = () => ({ title:'DKA 糖尿病酮酸血症', body:`
  <div class="card">
    <h3>診斷分級</h3>
    <table class="tbl">
      <tr><th></th><th>Mild</th><th>Moderate</th><th>Severe</th></tr>
      <tr><td>Arterial pH</td><td>7.25–7.30</td><td>7.00–7.24</td><td>&lt; 7.00</td></tr>
      <tr><td>HCO₃⁻ (mEq/L)</td><td>15–18</td><td>10–14</td><td>&lt; 10</td></tr>
      <tr><td>Anion gap</td><td>&gt; 12</td><td>&gt; 12</td><td>&gt; 12</td></tr>
      <tr><td>Mental</td><td>Alert</td><td>Alert/drowsy</td><td>Stupor/Coma</td></tr>
    </table>
    <p class="muted">Plasma glucose 一般 &gt; 250 mg/dL；ketones / β-hydroxybutyrate &gt; 3.0 mmol/L。
      飢餓 / 酒精性 ketoacidosis 只需治療根本原因 + 補水，不走此流程。</p>
  </div>
  <div class="card">
    <h3>前 8 小時處理重點</h3>
    <ul class="tight">
      <li><b>NPO</b></li>
      <li><b>補液：</b>缺水可達 ~5 L → 前 2 小時 1 L/hr N/S，後續視血流動力改用 lactated ringer（避免 hyperchloremic NAGMA）</li>
      <li><b>胰島素：</b>目標每小時 ↓ 50–150 mg/dL；Regular insulin 100 u / 0.9% NS 100 mL（1 u/mL）</li>
      <li><b>補鉀：</b>血鉀 &lt; 3.3 先補至 &gt; 3.3 再開 IVII；3.3–5.2 邊輸邊補（20–40 mEq/L）；&gt; 5.3 先不補，每 2 hr 測</li>
      <li>查 Na/K Q4H–Q6H</li>
      <li>pH 上升至 ≥ 7.0 一般不需 NaHCO₃；pH &lt; 6.9 → 100 mEq NaHCO₃ in NS 400 mL + KCl 20 mL 給 2 hr</li>
    </ul>
  </div>
  <div class="card">
    <h3>Resolution（轉 basal-bolus）</h3>
    <p>BG &lt; 200，AG &lt; 12，HCO₃ &gt; 18，pH &gt; 7.3（N/S 致 NAGMA 時 HCO₃ &gt; 15 亦可），且可進食 → 轉皮下。
      短效 infusion 停前先打長效並 overlap 2 小時。</p>
    <p class="muted">尋找誘因：CXR、心肌/胰臟酵素、腦中風、創傷、藥物（olanzapine、鋰）。併發症：肺水腫、低血鉀、低血糖、腦水腫。</p>
    <div style="margin-top:8px">
      <a class="inline" onclick="go('na')">Na 校正 →</a> &nbsp;·&nbsp;
      <a class="inline" onclick="go('infusion')">Insulin infusion →</a>
    </div>
    <p class="src">指引 p.11–12</p>
  </div>
  <button class="figbtn" onclick="go('fig/11')"><b>📄 原始 DKA 流程 p.11</b></button>
  <button class="figbtn" onclick="go('fig/12')"><b>📄 DKA（續）p.12</b></button>` });

/* ---- HHS ---- */
views.hhs = () => ({ title:'HHS 高滲透壓狀態', body:`
  <div class="card">
    <h3>定義</h3>
    <ul class="tight">
      <li>BG &gt; 600 mg/dL</li>
      <li>Effective osmolarity &gt; 320 mOsm/kg = BG/18 + 2 × Na（不計 BUN）</li>
      <li>可與 DKA 混合（須同時符合兩者定義）</li>
    </ul>
  </div>
  <div class="card">
    <h3>前 8 小時處理重點</h3>
    <ul class="tight">
      <li><b>NPO</b></li>
      <li><b>補液：</b>缺水可達 8–10 L → 前 2 小時 1 L/hr N/S，依校正後 Na 給 250–500 mL/hr N/S 或 1/2 NS；維持 BG 下降 ~250–300/hr</li>
      <li><b>胰島素：</b>目標每小時 ↓ 50–80 mg/dL；Regular 100 u / NS 100 mL（1 u/mL）；血鉀補至 &gt; 3.3 後再開 IVII，loading 0.1 U/kg 後 0.1 U/kg/hr</li>
      <li>下降 &lt; 50/hr → ↑ 0.05 U/kg/hr；&gt; 75/hr 或 BG &lt; 250 → ↓ 0.05 U/kg/hr</li>
      <li>查 Na/K Q4H–Q6H（補鉀規則同 DKA）</li>
    </ul>
  </div>
  <div class="card">
    <h3>BG &lt; 250 轉皮下</h3>
    <p>血糖監測改 Q2H（穩定後 Q4H–Q6H）；可進食 → 轉 basal-bolus；停短效 infusion 前先打長效並 overlap 2 小時。</p>
    <div style="margin-top:8px">
      <a class="inline" onclick="go('na')">Na 校正 →</a> &nbsp;·&nbsp;
      <a class="inline" onclick="go('convert')">轉皮下換算 →</a>
    </div>
    <p class="src">指引 p.9–10</p>
  </div>
  <button class="figbtn" onclick="go('fig/9')"><b>📄 原始 HHS 流程 p.9</b></button>` });

/* ---- Insulin reference ---- */
views.insulins = () => ({ title:'胰島素藥動學', body:`
  <div class="card">
    <table class="tbl">
      <tr><th>類別</th><th>學名</th><th>商品</th><th>Onset</th><th>Peak</th><th>Dur.</th></tr>
      ${INSULINS.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('')}
    </table>
    <p class="muted">IV 可給者僅 Regular insulin（與 N/S 稀釋成 1 u/mL）；IV onset 立即，作用 ~10–15 分鐘。</p>
    <p class="src">指引 p.3</p>
  </div>` });

/* ---- Figures index + single ---- */
views.figures = () => ({ title:'原始流程圖 Pages', body:`
  <div class="card"><p class="muted">點選頁面以檢視掃描原圖（含流程圖與密集表格）。</p>
    ${Object.entries(PAGES).map(([p,t])=>
      `<button class="figbtn" onclick="go('fig/${p}')"><b>p.${p}</b> · ${esc(t)}</button>`).join('')}
  </div>` });

function viewFig(p){
  const t = PAGES[p] || '';
  return { title:`p.${p}`, body:`
    <div class="card"><h2>p.${p} · ${esc(t)}</h2>
      <img class="figimg" src="${fig(p)}" alt="protocol page ${p}" loading="lazy">
      <div style="margin-top:10px">
        ${p>1?`<a class="inline" onclick="go('fig/${+p-1}')">‹ p.${+p-1}</a>`:''}
        &nbsp;&nbsp;<a class="inline" onclick="go('figures')">全部頁面</a>&nbsp;&nbsp;
        ${p<19?`<a class="inline" onclick="go('fig/${+p+1}')">p.${+p+1} ›</a>`:''}
      </div>
    </div>` };
}

/* ---------- shared UI helper ---------- */
function segPick(id, cb){
  const seg = el(id);
  seg.addEventListener('click', e=>{
    const s = e.target.closest('.seg'); if(!s) return;
    [...seg.children].forEach(c=>c.classList.toggle('on', c===s));
    cb(s.dataset.v);
  });
}

/* =========================================================================
   ROUTER
   ========================================================================= */
function go(route){ location.hash = '#/' + route; }

function render(){
  const hash = location.hash.replace(/^#\/?/, '') || 'home';
  let v;
  if (hash.startsWith('fig/')) v = viewFig(hash.split('/')[1]);
  else v = (views[hash] || views.home)();
  el('title').textContent = v.title;
  el('view').innerHTML = v.body;
  el('view').scrollTop = 0; window.scrollTo(0,0);
  const back = el('backBtn');
  const isHome = (hash === 'home');
  back.hidden = isHome;
  back.onclick = () => { if (hash.startsWith('fig/')) go('figures'); else go('home'); };
  if (v.init) v.init();
}
window.addEventListener('hashchange', render);
window.go = go;
render();
