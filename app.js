/* ==========================================================================
   THERMO-SENTRY Interactive Web Studio — Bilingual (ID / EN) + Spectral Rail
   ========================================================================== */

(() => {
  'use strict';

  // ------------------------------------------------------------------------
  // 0. FORCE TOP-OF-PAGE ARRIVAL & CHOREOGRAPHED LOADING ANIMATION
  // ------------------------------------------------------------------------
  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  function forceScrollTop() {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
  forceScrollTop();
  window.addEventListener('pageshow', () => {
    if (!window.location.hash) forceScrollTop();
  });

  (function initPreloader() {
    const preloader = document.getElementById('tsPreloader');
    const barFill = document.getElementById('preloaderBarFill');
    const pctEl = document.getElementById('preloaderPct');
    const statusEl = document.getElementById('preloaderStatus');
    const arcEl = document.getElementById('preloaderArc');
    if (!preloader) {
      document.documentElement.classList.remove('is-loading');
      document.body.classList.remove('is-loading');
      return;
    }

    const CIRCUMFERENCE = 301.59;
    const startTs = performance.now();
    const MIN_DURATION = 1150;
    const MAX_DURATION = 2400;
    let progress = 0;
    let dismissed = false;

    const stages = [
      [35, 'Menyiapkan antarmuka termal pasif…'],
      [72, 'Mengkalibrasi solver ODE (Δt = 1 s)…'],
      [96, 'Memuat Studio 3D Blender PBR 360°…'],
      [101, 'Siap dieksplorasi • THERMO-SENTRY']
    ];

    function setVisual(p) {
      const clamped = Math.max(0, Math.min(100, p));
      if (barFill) barFill.style.width = `${clamped.toFixed(1)}%`;
      if (pctEl) pctEl.textContent = `${Math.round(clamped)}%`;
      if (arcEl) arcEl.style.strokeDashoffset = (CIRCUMFERENCE * (1 - clamped / 100)).toFixed(2);
      if (statusEl) {
        const found = stages.find(([cap]) => clamped < cap) || stages[stages.length - 1];
        statusEl.textContent = found[1];
      }
    }

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      setVisual(100);
      forceScrollTop();
      setTimeout(() => {
        preloader.classList.add('done');
        document.documentElement.classList.remove('is-loading');
        document.body.classList.remove('is-loading');
        forceScrollTop();
        // Guarantee top-of-page lock right after layout unlock
        requestAnimationFrame(forceScrollTop);
        setTimeout(() => { preloader.style.display = 'none'; }, 600);
      }, 160);
    }

    function step(now) {
      if (dismissed) return;
      const elapsed = now - startTs;
      const pageReady = document.readyState === 'complete';
      const modelReady = Boolean(window.TS3D && typeof window.TS3D.getState === 'function' && window.TS3D.getState().loaded);
      const timeFrac = Math.min(1, elapsed / MIN_DURATION);
      const easedTarget = (pageReady && modelReady) ? 100 : Math.min(94, timeFrac * 92 + (pageReady ? 5 : 0));
      progress += (easedTarget - progress) * 0.16;
      setVisual(progress);
      forceScrollTop();

      if ((elapsed >= MIN_DURATION && pageReady && (modelReady || elapsed >= 1750)) || elapsed >= MAX_DURATION) {
        dismiss();
        return;
      }
      requestAnimationFrame(step);
    }

    requestAnimationFrame(step);
    setTimeout(dismiss, MAX_DURATION + 350);
  })();

  // ------------------------------------------------------------------------
  // 1. EXACT PHYSICAL CONSTANTS (100% Parity with simulasi_termal_colab.py)
  // ------------------------------------------------------------------------
  const PHYS = {
    C_load: 7.0 * 3600.0 + 4.0 * 500.0,
    T_init_food: 66.0,
    T_init_pcm: 67.0,
    A_box: 2.0 * (0.55 * 0.38 + 0.55 * 0.36 + 0.38 * 0.36),
    U_pp: 1.0 / (1.0 / 6.0 + 0.003 / 0.20 + 1.0 / 12.0),
    U_ins: (1.0 / (1.0 / 6.0 + 0.025 / 0.028 + 1.0 / 12.0)) * 1.35,
    U_ts: (1.0 / (1.0 / 6.0 + 0.030 / 0.025 + 1.0 / 12.0)) * 1.30,
    cp_pcm: 2100.0,
    L_pcm: 120000.0,
    Tm: 61.5,
    dT_mush: 1.0,
    R_fp: 0.08
  };

  function pcmTAndFl(Hspec) {
    const T_sol = PHYS.Tm - PHYS.dT_mush;
    const T_liq = PHYS.Tm + PHYS.dT_mush;
    const H_sol = PHYS.cp_pcm * T_sol;
    const H_liq = H_sol + PHYS.cp_pcm * (T_liq - T_sol) + PHYS.L_pcm;
    if (Hspec <= H_sol) return [Hspec / PHYS.cp_pcm, 0.0];
    if (Hspec >= H_liq) return [T_liq + (Hspec - H_liq) / PHYS.cp_pcm, 1.0];
    const frac = (Hspec - H_sol) / (H_liq - H_sol);
    return [T_sol + frac * (T_liq - T_sol), frac];
  }

  function runThermalSim(T_amb, m_pcm) {
    const tEnd = 21600, dt = 2.0, sampleEvery = 15;
    const steps = Math.round(tEnd / dt);
    const times = [], T_pp = [], T_ins = [], T_ts = [], fl_ts = [];
    let tpp = PHYS.T_init_food, tins = PHYS.T_init_food, tf = PHYS.T_init_food;
    let Hpcm = m_pcm > 0 ? m_pcm * (PHYS.cp_pcm * PHYS.T_init_pcm + PHYS.L_pcm) : 0;
    const UA_pp = PHYS.U_pp * PHYS.A_box, UA_ins = PHYS.U_ins * PHYS.A_box, UA_ts = PHYS.U_ts * PHYS.A_box;
    let safePP = 6.0, safeIns = 6.0, safeTS = 6.0;
    let foundPP = false, foundIns = false, foundTS = false;

    for (let i = 0; i <= steps; i++) {
      const hr = (i * dt) / 3600.0;
      let tp = tf, fl = 0;
      if (m_pcm > 0) [tp, fl] = pcmTAndFl(Hpcm / m_pcm);
      if (!foundPP && tpp < 60.0) { safePP = hr; foundPP = true; }
      if (!foundIns && tins < 60.0) { safeIns = hr; foundIns = true; }
      if (!foundTS && tf < 60.0) { safeTS = hr; foundTS = true; }
      if (i % sampleEvery === 0) {
        times.push(hr); T_pp.push(tpp); T_ins.push(tins); T_ts.push(tf); fl_ts.push(fl);
      }
      if (i < steps) {
        tpp += (-UA_pp * (tpp - T_amb) / PHYS.C_load) * dt;
        tins += (-UA_ins * (tins - T_amb) / PHYS.C_load) * dt;
        if (m_pcm > 0) {
          const Q_pf = (tp - tf) / PHYS.R_fp;
          const Q_lf = 0.35 * UA_ts * (tf - T_amb);
          const Q_lp = 0.65 * UA_ts * (tp - T_amb);
          tf += ((Q_pf - Q_lf) / PHYS.C_load) * dt;
          Hpcm += -(Q_pf + Q_lp) * dt;
        } else {
          tf += (-UA_ts * (tf - T_amb) / PHYS.C_load) * dt;
        }
      }
    }
    return { times, T_pp, T_ins, T_ts, fl_ts, safePP, safeIns, safeTS };
  }

  let lang = 'id';
  const fmt = (n, d = 1) => {
    const s = Number(n).toFixed(d);
    return lang === 'id' ? s.replace('.', ',') : s;
  };
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

  // ------------------------------------------------------------------------
  // 2. COMPLETE BILINGUAL DICTIONARY (ID auto-captured from DOM + EN)
  // ------------------------------------------------------------------------
  const I18N = {
    id: {
      pageTitle: 'THERMO-SENTRY — Studio Interaktif Rantai Termal Pasif Bio-PCM & Edge-CV',
      brushOn: 'Kuas: Aktif', brushOff: 'Kuas: Mati', themeToDark: 'Beralih ke Mode Gelap', themeToLight: 'Beralih ke Mode Terang',
      animStart: 'Animasi Bongkar', animStop: 'Hentikan Animasi', btnPlay: '▶ Putar', btnPause: '❚❚ Jeda'
    },
    en: {
      pageTitle: 'THERMO-SENTRY — Interactive Passive Bio-PCM & Edge-CV Thermal Chain Studio',
      brandSub: 'PASSIVE THERMAL CHAIN • IYIEC 2027',
      navParadox: 'Paradox', navLayers: 'Components', navSim: 'Thermal Lab', navCv: 'Teacher Phone Demo', navEcon: 'Cost & SDGs', navFaq: 'Q&A',
      brushOn: 'Brush: On', brushOff: 'Brush: Off', themeToDark: 'Switch to Dark Mode', themeToLight: 'Switch to Light Mode',
      heroKicker: 'IYIEC 2027 • FOOD SECURITY & AGRICULTURE',
      heroQuestion: 'Two meal boxes depart hot at 66°C. Why does one spoil before lunchtime?',
      heroP1: 'In Indonesia, <strong>30–50% of smallholder harvests spoil</strong> due to rural cold-chain deficits, while cooked meals for the National Free Nutritious Meal Program (MBG) inside ordinary plastic boxes <strong>drop into the bacterial danger zone in just 19 minutes</strong>.',
      heroP2: '<strong>THERMO-SENTRY</strong> bridges farm to school naturally: battery-free solar cold hubs in villages, <strong>100% electricity-free meal boxes</strong> lined with palm-waste heat buffers (&gt;60°C for 5+ hours), and instant offline freshness checks via a teacher’s smartphone.',
      heroCallout: '<strong>In plain words:</strong> Think of a <em>smart palm-waste thermos</em> that locks meals safely hot for 5 hours with zero batteries or wires, paired with a natural color sticker scanned by any teacher’s phone to guarantee every meal is safe to eat.',
      ctaSim: 'Try Live Thermal Lab →', ctaLayers: 'Explore 3-Layer System', ctaCv: 'Try Teacher Scanner',
      metaAuthor: 'FERRY RIZKY KURNIAWAN • COMPUTER ENGINEERING, UNIVERSITAS BRAWIJAYA', metaSim: 'VERIFIED NUMERICAL ODE MODEL (Δt = 1 s)',
      stageBadge: 'Two-Box Thermal Paradox Demo',
      tabTs28: 'THERMO-SENTRY (28°C)', tabPp: 'Plain PP Plastic Box', tabIns: '2.5 cm Foam Box', tabTs23: 'Rain Stress Test (23°C)',
      roTemp4h: 'Core Temp @ 4 Hrs', roDur60: 'Safe Hold >60°C', roRisk: 'B. cereus Risk',
      kpi1Label: 'Safe Hot-Holding (>60°C)', kpi1Val: '5.12 hrs', kpi1Desc: '16× longer than plain plastic boxes (19 min); still passes 4.32 hrs under 23°C cold rain.',
      kpi2Label: 'Protection Cost per Meal', kpi2Val: 'Rp82 / meal', kpi2Desc: '≤0.82% of meal budget (~$0.005); saves 74–89% vs. heated trucks or IoT-on-every-box.',
      kpi3Label: 'Rural Cold Hub Viability', kpi3Val: '1.46× – 1.83×', kpi3Desc: 'Bankable DSCR (2.37-yr payback) using solar thermal storage without costly Li-ion batteries.',
      kpi4Label: 'Global & SDGs Impact', kpi4Val: '5 SDG Pillars', kpi4Desc: 'SDGs 2, 7, 8, 12.3 & 13 • open-standard model for 466M schoolchildren worldwide.',
      m2Kicker: 'MODULE 02 • FARM-TO-SCHOOL 3-LAYER ARCHITECTURE',
      m2Title: 'How Does It Work From Village Farms to School Desks?',
      m2Lead: 'Instead of putting fragile electronics inside millions of meal boxes washed daily in hot water, THERMO-SENTRY splits intelligence across <strong>3 connected layers</strong>. Click each layer or drag the <em>Exploded View</em> slider to inspect every component.',
      l1Num: 'LAYER 1 • UPSTREAM (VILLAGE • 2–8°C)', l1Name: 'Battery-Free Solar Cold Hub', l1Sub: 'Pre-cools farmers’ vegetables & fish before SPPG kitchens cook them. Driven by 1 ESP32-S3 node (Rp730k).',
      l2Num: 'LAYER 2 • TRANSIT (ROAD • >60°C)', l2Name: 'Passive Palm Bio-PCM Box (0% Power)', l2Sub: '3.5 kg palm-waste plate holds meals >60°C for 5.12 hrs. Hot-washable and zero e-waste.',
      l3Num: 'LAYER 3 • DOWNSTREAM (SCHOOL • OFFLINE)', l3Name: 'Natural Color Strip & Teacher Phone Scan', l3Sub: 'Chitosan–roselle sticker changes color if spoilage gas rises. Any phone verifies offline in <350 ms.',
      explodeLabel: 'Open 3D Box Layers (Exploded View)', btnClosed: 'Closed', btnOpenLid: 'Open Lid', btnSplit: 'Split 45%', btnFull: 'Explode 100%',
      loading3d: 'Loading Blender PBR 3D Model…', hudOrbitHint: '360° INTERACTIVE • DRAG TO ORBIT • CLICK COMPONENT',
      btnAutoSpin: '⟳ Auto Spin', btnResetCam: '⌖ Reset View',
      animStart: 'Animate Explode', animStop: 'Stop Animation',
      inspectorTitle: 'Component Inspector',
      matBoxLabel: 'Full Material & Composition Breakdown',
      pinBtn0: 'Lid & Gasket', pinBtn1: 'TVB-N Strip', pinBtn2: '20 Meal Trays', pinBtn3: 'SSPCM Plate', pinBtn4: 'PU Insulation', pinBtn5: 'HDPE Shell',
      zeroElecNote: '<strong>Core Breakthrough:</strong> The delivery box contains <strong>0% electronics</strong> — safe for daily hot-water washing with zero short-circuit risk and zero battery e-waste.',
      m3Kicker: 'MODULE 03 • INTERACTIVE THERMAL LAB',
      m3Title: 'See for Yourself: Scrub Transit Time & Watch Food Temperature',
      m3Lead: 'WHO and Indonesia’s Permenkes 2/2023 mandate cooked meals stay above <strong>60°C</strong> to prevent heat-stable <em>Bacillus cereus</em> toxins. Scrub travel time or switch weather to <strong>23°C Rain</strong> to test each box.',
      simTimeLbl: 'Transit & Holding Time', simMassLbl: 'Palm SSPCM Plate Mass', simAmbLbl: 'Weather / Ambient',
      amb28: 'Tropical 28°C', amb23: 'Rain 23°C', btnPlay: '▶ Play', btnPause: '❚❚ Pause', btnCsv: 'Download CSV',
      mPpLbl: 'Plain PP Plastic Box', mInsLbl: '2.5 cm Foam Box (No PCM)', mLatLbl: 'Remaining SSPCM Latent Heat',
      m4Kicker: 'MODULE 04 • OBJECTIVE SCHOOL VERIFICATION (100% OFFLINE)',
      m4Title: 'Step Into a Teacher’s Shoes: Scan Freshness Without Internet',
      m4Lead: 'How can remote rural schools verify meal safety objectively without guessing by smell? Pick a freshness condition and switch classroom lighting below—watch the <strong>4-patch color card</strong> cancel out camera lighting bias automatically.',
      cvCard1: 'Teacher Smartphone Camera Simulator', cvBadge1: 'Latency < 350 ms • Zero Signal',
      cvStep1Lbl: '1. Select Meal Freshness Condition:', cvFreshBtn: 'Fresh & Safe (ΔE* 2.8)', cvWarnBtn: 'Borderline (ΔE* 8.4)', cvSpoiledBtn: 'Spoiled / High TVB-N (ΔE* 16.9)',
      cvStep2Lbl: '2. Switch Classroom Lighting (Anti-Bias Test):', cvLightDay: 'Bright Daylight (5500K)', cvLightWarm: 'Warm Bulb (2700K)', cvLightDim: 'Dim Rural Room',
      phoneMode: 'OFFLINE MODE • SQLITE READY', cvVerdictSub: 'INSTANT EDGE-CV DECISION', cvScoreLbl: 'ΔE* SCORE',
      cvCard2: '5-Stage On-Device Pipeline & Tamper-Evident Audit',
      p1Title: 'QR Detection & Perspective Rectification (Homography)', p1Desc: 'Reads SPPG kitchen Batch ID & flattens tilted shots up to ±35°.',
      p2Title: '4-Patch Lighting Normalization (3×3 Affine Matrix)',
      p3Title: 'Device-Independent CIELAB ΔE* Extraction', p3Desc: 'Computes Euclidean color distance relative to fresh baseline (t = 0).',
      p4Title: 'Lightweight On-Device AI Classifier (Embedded ML)',
      p5Title: 'SHA-256 Hash-Chained Audit Log (Anti-Tamper)', p5Desc: 'Stored locally offline and synced automatically to BGN/BPOM when online.',
      jsonLbl: 'Tamper-Evident Audit Record Preview (Hash-Chained JSON):',
      m5Kicker: 'MODULE 05 • UNIT ECONOMICS & SDGs IMPACT',
      m5Title: 'Affordable for Taxpayers, Profitable for Villages, Clean for Climate',
      m5Lead: 'Great engineering only scales if it is affordable. Calculate annual kitchen savings and stress-test the <strong>2.5-Ton Solar-Thermal Cold Hub</strong> even when farmer drop-offs drop by 30%.',
      econCard1: 'Protection Cost Comparison per Meal', econSaveBadge: 'Saves 74–89%',
      cost1Title: 'Active Heated / Refrigerated Truck Fleet', cost1Val: 'Rp750 / meal', cost1Desc: 'Rp500–800M truck CapEx, high fuel & emissions, cannot enter narrow 3T roads.',
      cost2Title: 'Active IoT Node on Every Box (ESP32+Battery)', cost2Val: 'Rp315 / meal', cost2Desc: 'Damaged by daily hot washing, nightly charging burden, massive battery e-waste.',
      cost3Title: 'THERMO-SENTRY (Passive Bio-PCM + Edge-CV)', cost3Val: 'Rp82 / meal', cost3Desc: 'Box & SSPCM Rp28 + QR Bio-Strip Rp54 + Teacher App Rp0 (≤0.82% of MBG budget).',
      sppgSliderLbl: 'Simulate 1 SPPG Kitchen Scale (220 school days/yr)', saveTruckLbl: 'Annual Savings vs. Trucks', saveIotLbl: 'Annual Savings vs. IoT Boxes',
      econCard2: 'Village Cold Hub Financial Resilience (2.5 Tons)', capexBadge: 'CapEx Rp185M',
      finBtnBlended: 'Blended (80% Loan + 20% Grant)', finBtnBase: 'Base (100% Green Loan)', finBtnStress: 'Stress Test (Farmers -30%)',
      finDscrLbl: 'DSCR Ratio', finPayLbl: 'Payback Period', finSurLbl: 'Village Net Surplus / Yr',
      tblCol1: 'Annual Cash-Flow Component', tblCol2: 'Amount',
      tblRow1: 'SPPG Kitchen Anchor Contract (40 crates × Rp6k × 220 d)',
      tblRow2: 'Smallholder CaaS Storage Fees (Rp6.5k/crate/day)',
      tblRow3: 'Village Operator OpEx, Maintenance & Sinking Fund',
      tblRow4: 'Green Credit Annuity (6%/yr, 4-year tenor)',
      tblRow5: 'BUMDes Net Cash Surplus (5-Yr Cumulative:',
      sdg2T: 'Zero Hunger & Safe Nutrition', sdg2D: 'Holds MBG meals >60°C for 5.12 hrs into remote regions and scales to 466M school-fed children worldwide (WFP, 2024).',
      sdg7T: 'Clean & Affordable Energy', sdg7D: 'Battery-free solar direct-drive cooling plus zero-extra-fuel SSPCM recharging using SPPG kitchen waste heat.',
      sdg8T: 'Inclusive Rural Economy', sdg8D: 'Pay-as-you-store CaaS removes CapEx barriers for 50–100 farmers per hub while generating Rp219.16M 5-yr village surplus.',
      sdg12T: 'Halve Food Loss (SDG 12.3)', sdg12D: 'Cuts 30–50% upstream spoilage and upcycles palm shell & chitin waste, tackling Rp213–551T/yr national FLW losses.',
      sdg13T: 'Climate Decarbonization', sdg13D: 'Prevents FLW methane emissions (8–10% global GHGs; UNEP, 2024) while eliminating diesel generators and Li-ion e-waste.',
      m6Kicker: 'MODULE 06 • FREQUENT QUESTIONS & EXPERT DEFENSE',
      m6Title: 'Still Curious? Straightforward Answers Behind the Engineering',
      m6Lead: 'Addressing the most common questions from everyday readers as well as rigorous critiques from thermodynamics, food safety, and economics experts.',
      q1Tag: 'Q01 • MATERIAL SAFETY', q1Q: 'Could the palm-based heat material leak and contaminate children’s meals?',
      q1A: 'No. First, palmitic acid is non-toxic and palm kernel shell biochar locks the liquid phase inside micropores via capillary action (<em>shape-stabilized</em>). Second, the plate is doubly heat-sealed inside food-grade HDPE/aluminum encapsulation that never touches the stainless steel meal trays.',
      q2Tag: 'Q02 • KITCHEN OPERATIONS', q2Q: 'How is the palm thermal plate recharged every morning? Does it need electricity?',
      q2A: 'Zero extra electricity or burners are required. The SSPCM plate melts completely at just ~67°C in 30–45 minutes by immersing it in a steam bath or residual hot cooking water already produced every dawn during SPPG mass meal preparation.',
      q3Tag: 'Q03 • REMOTE 3T REGIONS', q3Q: 'What if a rural school has no internet signal and only budget Android phones?',
      q3A: 'The <em>Edge-CV</em> app is engineered <strong>100% offline-first</strong> with a &lt;2 MB quantized AI model running in &lt;350 ms on 3–4 GB RAM Android phones with zero connectivity. The 4-patch color card cancels out low-cost camera &amp; lighting differences, syncing SHA-256 logs whenever signal returns.',
      q4Tag: 'Q04 • COMPUTER ENGINEERING', q4Q: 'Why not put IoT temperature sensors inside every single delivery box?',
      q4A: 'Putting microcontrollers and lithium batteries in millions of meal boxes is an <em>over-engineering</em> trap: cost jumps nearly 4× (Rp315/meal), electronics fail under daily hot-water washing, charging hundreds of boxes per kitchen is impractical, and battery e-waste explodes. <em>Zero-Electronics-on-Box</em> solves all four.',
      q5Tag: 'Q05 • RURAL SUSTAINABILITY', q5Q: 'Many donated village cold rooms fail and sit idle. Why is THERMO-SENTRY different?',
      q5A: 'Both historical failure modes are eliminated: (1) replacing expensive diesel/Li-ion batteries with solar thermal PCM storage; and (2) locking SPPG kitchens as a guaranteed daily anchor buyer (220 days/yr), keeping DSCR safe at 1.21× even if farmer usage drops 30% off-season.',
      q6Tag: 'Q06 • STEAM & HUMIDITY', q6Q: 'Won’t hot food steam inside the box damage the freshness indicator strip?',
      q6A: 'The strip is mounted non-contact inside the lid <em>headspace</em> behind a thin hydrophobic, gas-permeable plant-wax/starch membrane. It blocks liquid steam droplets while allowing volatile spoilage amines (TVB-N) to diffuse cleanly and trigger accurate color shifts.',
      footerDesc: 'Dual-Band Passive Thermal Chain <em>Cyber-Physical</em> Architecture Powered by Palm Bio-PCM and Offline <em>Edge-Colorimetric Vision</em> to Eliminate Postharvest Loss and <em>Time-Temperature Abuse</em>.',
      footerAuthorH: 'Author & Affiliation',
      footerAuthor: '<strong>Ferry Rizky Kurniawan</strong><br />Computer Engineering Study Program<br />Faculty of Computer Science<br />Universitas Brawijaya • 2027',
      footerDataH: 'Data Sources & Standards',
      footerData: 'ARPI (2025) • Bappenas (2021) • WHO (2006) & Permenkes 2/2023 • Perpres 83/2024 & 12/2025 • UNEP (2024) • WFP (2024) • 28 Verified APA 7th References.',
      foot3dLink: 'Interactive 360° 3D Studio ↗',
      footGhLink: 'GitHub Source Code ↗',
      scBtn1: '28°C SAFE', scBtn2: '23°C RAIN', scBtn3: 'PP DANGER'
    }
  };

  // Capture Indonesian defaults once directly from index.html (single source of truth)
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    I18N.id[el.getAttribute('data-i18n')] = el.textContent;
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    I18N.id[el.getAttribute('data-i18n-html')] = el.innerHTML;
  });

  function applyStaticI18n() {
    const dict = I18N[lang];
    document.documentElement.lang = lang;
    document.title = dict.pageTitle;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (dict[k] !== undefined) el.textContent = dict[k];
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const k = el.getAttribute('data-i18n-html');
      if (dict[k] !== undefined) el.innerHTML = dict[k];
    });
    document.getElementById('langIdSpan').className = lang === 'id' ? 'lang-active' : 'lang-dim';
    document.getElementById('langEnSpan').className = lang === 'en' ? 'lang-active' : 'lang-dim';
    syncThemeBtnA11y();
    document.getElementById('brushLabel').textContent = brushEnabled ? dict.brushOn : dict.brushOff;
    document.getElementById('autoExplodeBtn').textContent = autoExplode ? dict.animStop : dict.animStart;
    simPlayBtn.textContent = simPlaying ? dict.btnPause : dict.btnPlay;
  }

  // ------------------------------------------------------------------------
  // 3. SPECTRAL NATURE CURSOR RAIL / BRUSH TRAIL (VERIGREEN SIGNATURE)
  // ------------------------------------------------------------------------
  const trailCanvas = document.getElementById('cursorTrailCanvas');
  const tctx = trailCanvas.getContext('2d');
  const brushToggle = document.getElementById('brushToggle');
  let brushEnabled = true;
  const trailPoints = [];
  const TRAIL_LIFETIME = 920; // ms smooth fading rail
  let pointerPos = null;

  function resizeTrailCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    trailCanvas.width = Math.floor(window.innerWidth * dpr);
    trailCanvas.height = Math.floor(window.innerHeight * dpr);
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeTrailCanvas();
  window.addEventListener('resize', resizeTrailCanvas, { passive: true });

  window.addEventListener('pointermove', (e) => {
    if (!brushEnabled || e.pointerType === 'touch') return;
    const now = performance.now();
    pointerPos = { x: e.clientX, y: e.clientY, t: now };
    const last = trailPoints[trailPoints.length - 1];
    if (!last || Math.hypot(e.clientX - last.x, e.clientY - last.y) > 2.5) {
      trailPoints.push({ x: e.clientX, y: e.clientY, t: now });
      if (trailPoints.length > 68) trailPoints.shift();
    }
  }, { passive: true });

  window.addEventListener('pointerleave', () => { pointerPos = null; }, { passive: true });

  brushToggle.addEventListener('click', () => {
    brushEnabled = !brushEnabled;
    brushToggle.classList.toggle('brush-on', brushEnabled);
    document.getElementById('brushLabel').textContent = brushEnabled ? I18N[lang].brushOn : I18N[lang].brushOff;
    if (!brushEnabled) {
      trailPoints.length = 0;
      pointerPos = null;
      tctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  });

  function drawCursorTrail(now) {
    tctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (!brushEnabled) return;

    while (trailPoints.length > 0 && now - trailPoints[0].t > TRAIL_LIFETIME) {
      trailPoints.shift();
    }

    const dark = isDark();
    tctx.save();
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';

    // Smooth dual-rail spectral botanical ribbon using midpoint quadratic curves
    if (trailPoints.length >= 2) {
      for (let i = 1; i < trailPoints.length; i++) {
        const pPrev = trailPoints[Math.max(0, i - 2)];
        const p0 = trailPoints[i - 1];
        const p1 = trailPoints[i];
        const mx0 = (pPrev.x + p0.x) * 0.5;
        const my0 = (pPrev.y + p0.y) * 0.5;
        const mx1 = (p0.x + p1.x) * 0.5;
        const my1 = (p0.y + p1.y) * 0.5;

        const age = (now - p1.t) / TRAIL_LIFETIME;
        const life = Math.max(0, 1 - age);
        const frac = i / (trailPoints.length - 1);

        // Botanical spectrum sweep: lime (84) -> emerald (148) -> cyan (174)
        const hue = 82 + (1 - frac) * 92;
        const alpha = life * life * (dark ? 0.72 : 0.56);
        const width = 1.6 + frac * life * 5.6;

        // Soft botanical aura glow
        tctx.strokeStyle = `hsla(${hue}, ${dark ? '96%' : '82%'}, ${dark ? '58%' : '38%'}, ${alpha * 0.34})`;
        tctx.lineWidth = width * 2.6;
        tctx.beginPath();
        tctx.moveTo(mx0, my0);
        tctx.quadraticCurveTo(p0.x, p0.y, mx1, my1);
        tctx.stroke();

        // Crisp spectral precision rail core
        tctx.strokeStyle = `hsla(${hue}, ${dark ? '98%' : '86%'}, ${dark ? '64%' : '33%'}, ${alpha})`;
        tctx.lineWidth = width;
        tctx.beginPath();
        tctx.moveTo(mx0, my0);
        tctx.quadraticCurveTo(p0.x, p0.y, mx1, my1);
        tctx.stroke();
      }
    }

    // Precision glowing reticle at head of rail
    const head = pointerPos || trailPoints[trailPoints.length - 1];
    if (head) {
      const headLife = Math.max(0, 1 - (now - head.t) / (TRAIL_LIFETIME * 1.4));
      if (headLife > 0.08) {
        tctx.beginPath();
        tctx.arc(head.x, head.y, 4.2, 0, Math.PI * 2);
        tctx.fillStyle = dark ? `rgba(196, 255, 46, ${headLife * 0.92})` : `rgba(68, 122, 0, ${headLife * 0.85})`;
        tctx.fill();
        tctx.beginPath();
        tctx.arc(head.x, head.y, 10.5, 0, Math.PI * 2);
        tctx.strokeStyle = dark ? `rgba(0, 232, 189, ${headLife * 0.58})` : `rgba(11, 122, 104, ${headLife * 0.48})`;
        tctx.lineWidth = 1.3;
        tctx.stroke();
      }
    }
    tctx.restore();
  }

  // ------------------------------------------------------------------------
  // 4. THEME, LANGUAGE & SCROLL PROGRESS
  // ------------------------------------------------------------------------
  const themeToggle = document.getElementById('themeToggle');
  const langToggle = document.getElementById('langToggle');
  const scrollBar = document.getElementById('scrollProgress');

  function syncThemeBtnA11y() {
    const label = isDark() ? I18N[lang].themeToLight : I18N[lang].themeToDark;
    themeToggle.setAttribute('aria-label', label);
    themeToggle.setAttribute('title', label);
  }

  themeToggle.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    syncThemeBtnA11y();
    if (window.TS3D) window.TS3D.setTheme(next === 'dark');
    redrawAllCanvases();
  });

  langToggle.addEventListener('click', () => {
    lang = lang === 'id' ? 'en' : 'id';
    applyStaticI18n();
    updateHeroReadouts();
    syncLayerUI();
    updateInspector();
    updateSimUI();
    updateEdgeCv();
    updateSavings();
    updateFinUI();
    redrawAllCanvases();
  });

  const topbarEl = document.querySelector('.topbar');
  const menuToggle = document.getElementById('menuToggle');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const navLinks = Array.from(document.querySelectorAll('.nav-links a'));
  const mobileNavLinks = Array.from(document.querySelectorAll('.mobile-drawer a'));
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', () => {
      const open = mobileDrawer.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.textContent = open ? '✕' : '☰';
    });
    mobileNavLinks.forEach((a) => a.addEventListener('click', () => {
      mobileDrawer.classList.remove('open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.textContent = '☰';
    }));
  }

  window.addEventListener('scroll', () => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    scrollBar.style.width = `${maxScroll > 0 ? Math.min(100, (window.scrollY / maxScroll) * 100) : 0}%`;
    if (topbarEl) topbarEl.classList.toggle('scrolled', window.scrollY > 12);
    const y = window.scrollY + 135;
    let currentId = sections[0]?.id;
    for (const s of sections) { if (s.offsetTop <= y) currentId = s.id; }
    navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${currentId}`));
    mobileNavLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${currentId}`));
  }, { passive: true });

  // Smooth Scroll-Reveal Choreography
  const revealEls = Array.from(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in-view'));
  }

  // ------------------------------------------------------------------------
  // 5. MODULE 01: HERO PARADOX CROSS-SECTION CANVAS
  // ------------------------------------------------------------------------
  const heroCanvas = document.getElementById('paradoxCanvas');
  const hctx = heroCanvas.getContext('2d');
  let heroScene = 'ts28', animTick = 0;

  const HERO_DATA = {
    ts28: {
      id: { badge: 'LULUS WHO & PERMENKES 2/2023', temp4h: '60,5°C (Aman)', dur60: '5,12 jam (308 mnt)', risk: 'TERCEGAH • Laten 31,2%', banner: 'AMAN >60°C • PELAT SAWIT MENAHAN PANAS 5,12 JAM', ambText: 'TROPIS 28°C', leakLbl: 'INSULASI PU 3 cm', zeroTop: '0% ELEKTRONIK', zeroSub: 'Tahan cuci panas', trays: '20 OMPRENG MBG • 60,5°C @ 4 JAM', plate: 'PELAT 3,5 kg SSPCM SAWIT–BIOCHAR (Tm 61,5°C)', foot: 'KONDISI JAM KE-4 TRANSIT • BEBAN 20 OMPRENG (11 kg) • SUHU AWAL 66°C' },
      en: { badge: 'PASSES WHO & FOOD SAFETY CODE', temp4h: '60.5°C (Safe)', dur60: '5.12 hrs (308 min)', risk: 'PREVENTED • 31.2% Latent', banner: 'SAFE >60°C • PALM SSPCM HOLDS HEAT FOR 5.12 HRS', ambText: 'TROPICAL 28°C', leakLbl: '3 cm PU FOAM', zeroTop: '0% ELECTRONICS', zeroSub: 'Hot-wash safe', trays: '20 MEAL TRAYS • 60.5°C @ 4 HRS', plate: '3.5 kg PALM-BIOCHAR SSPCM PLATE (Tm 61.5°C)', foot: 'STATE AT HOUR 4 TRANSIT • 20 MEAL TRAYS (11 kg) • INITIAL TEMP 66°C' },
      valClass: 'val-safe', rain: false, hasPcm: true, insulThick: 18, tempNum: 60.5, bannerType: 'safe', uVal: '0.90'
    },
    pp: {
      id: { badge: 'GAGAL • ZONA BAHAYA BAKTERI', temp4h: '32,3°C (Bahaya!)', dur60: '0,32 jam (19 mnt)', risk: 'TINGGI • Spora B. cereus', banner: 'PANAS BOCOR CEPAT • MASUK ZONA BAHAYA DALAM 19 MENIT!', ambText: 'TROPIS 28°C', leakLbl: 'PANAS KABUR', zeroTop: 'TANPA SSPCM', zeroSub: 'Panas sensibel aja', trays: '20 OMPRENG MBG • 32,3°C @ 4 JAM', plate: '', foot: 'KONDISI JAM KE-4 TRANSIT • BEBAN 20 OMPRENG (11 kg) • SUHU AWAL 66°C' },
      en: { badge: 'FAIL • BACTERIAL DANGER ZONE', temp4h: '32.3°C (Danger!)', dur60: '0.32 hrs (19 min)', risk: 'HIGH • B. cereus Spores', banner: 'RAPID HEAT LOSS • ENTERS DANGER ZONE IN 19 MINUTES!', ambText: 'TROPICAL 28°C', leakLbl: 'HEAT ESCAPING', zeroTop: 'NO SSPCM', zeroSub: 'Sensible heat only', trays: '20 MEAL TRAYS • 32.3°C @ 4 HRS', plate: '', foot: 'STATE AT HOUR 4 TRANSIT • 20 MEAL TRAYS (11 kg) • INITIAL TEMP 66°C' },
      valClass: 'val-danger', rain: false, hasPcm: false, insulThick: 4, tempNum: 32.3, bannerType: 'danger', uVal: '3.77'
    },
    ins: {
      id: { badge: 'GAGAL TARGET TRANSIT 4 JAM', temp4h: '47,2°C (Danger Zone)', dur60: '1,01 jam (61 mnt)', risk: 'WASPADA • 3 jam di <60°C', banner: 'TANPA PENYIMPAN KALOR LATEN • HANYA TAHAN 1,01 JAM', ambText: 'TROPIS 28°C', leakLbl: 'PANAS BOCOR', zeroTop: 'TANPA SSPCM', zeroSub: 'Panas sensibel aja', trays: '20 OMPRENG MBG • 47,2°C @ 4 JAM', plate: '', foot: 'KONDISI JAM KE-4 TRANSIT • BEBAN 20 OMPRENG (11 kg) • SUHU AWAL 66°C' },
      en: { badge: 'FAILS 4-HOUR TRANSIT TARGET', temp4h: '47.2°C (Danger Zone)', dur60: '1.01 hrs (61 min)', risk: 'WARNING • 3 hrs <60°C', banner: 'NO LATENT HEAT BUFFER • LASTS ONLY 1.01 HOURS', ambText: 'TROPICAL 28°C', leakLbl: 'HEAT LEAKAGE', zeroTop: 'NO SSPCM', zeroSub: 'Sensible heat only', trays: '20 MEAL TRAYS • 47.2°C @ 4 HRS', plate: '', foot: 'STATE AT HOUR 4 TRANSIT • 20 MEAL TRAYS (11 kg) • INITIAL TEMP 66°C' },
      valClass: 'val-warn', rain: false, hasPcm: false, insulThick: 13, tempNum: 47.2, bannerType: 'warn', uVal: '1.18'
    },
    ts23: {
      id: { badge: 'LULUS STRESS TEST HUJAN 23°C', temp4h: '60,2°C (Aman)', dur60: '4,32 jam (259 mnt)', risk: 'TERCEGAH • Laten 17,9%', banner: 'STRESS TEST HUJAN 23°C • TETAP LULUS >60°C SELAMA 4,32 JAM!', ambText: 'HUJAN / DATARAN TINGGI 23°C', leakLbl: 'INSULASI PU 3 cm', zeroTop: '0% ELEKTRONIK', zeroSub: 'Tahan cuci panas', trays: '20 OMPRENG MBG • 60,2°C @ 4 JAM', plate: 'PELAT 3,5 kg SSPCM SAWIT–BIOCHAR (Tm 61,5°C)', foot: 'KONDISI JAM KE-4 TRANSIT • BEBAN 20 OMPRENG (11 kg) • SUHU AWAL 66°C' },
      en: { badge: 'PASSES 23°C RAIN STRESS TEST', temp4h: '60.2°C (Safe)', dur60: '4.32 hrs (259 min)', risk: 'PREVENTED • 17.9% Latent', banner: '23°C RAIN STRESS TEST • STILL SAFE >60°C FOR 4.32 HRS!', ambText: 'HIGHLAND RAIN 23°C', leakLbl: '3 cm PU FOAM', zeroTop: '0% ELECTRONICS', zeroSub: 'Hot-wash safe', trays: '20 MEAL TRAYS • 60.2°C @ 4 HRS', plate: '3.5 kg PALM-BIOCHAR SSPCM PLATE (Tm 61.5°C)', foot: 'STATE AT HOUR 4 TRANSIT • 20 MEAL TRAYS (11 kg) • INITIAL TEMP 66°C' },
      valClass: 'val-safe', rain: true, hasPcm: true, insulThick: 18, tempNum: 60.2, bannerType: 'safe', uVal: '0.90'
    }
  };

  function updateHeroReadouts() {
    const raw = HERO_DATA[heroScene];
    const d = raw[lang];
    const tag = document.getElementById('heroVerdictTag');
    tag.textContent = d.badge;
    tag.style.color = raw.valClass === 'val-safe' ? cssVar('--emerald') : (raw.valClass === 'val-warn' ? cssVar('--amber') : cssVar('--vermilion'));
    const elT = document.getElementById('heroTemp4h'), elD = document.getElementById('heroDur60'), elR = document.getElementById('heroRisk');
    elT.textContent = d.temp4h; elD.textContent = d.dur60; elR.textContent = d.risk;
    [elT, elD, elR].forEach((el) => { el.className = 'readout-val ' + raw.valClass; });
  }

  document.querySelectorAll('[data-hero-scene]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-hero-scene]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      heroScene = btn.getAttribute('data-hero-scene');
      updateHeroReadouts();
    });
  });

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawHeroCanvas() {
    const raw = HERO_DATA[heroScene], d = raw[lang];
    const w = heroCanvas.width, h = heroCanvas.height, dark = isDark();
    hctx.clearRect(0, 0, w, h);

    const skyGrad = hctx.createLinearGradient(0, 0, 0, h);
    if (dark) { skyGrad.addColorStop(0, raw.rain ? '#081318' : '#0a1410'); skyGrad.addColorStop(1, '#060a08'); }
    else { skyGrad.addColorStop(0, raw.rain ? '#dce6ea' : '#ede8dc'); skyGrad.addColorStop(1, '#e1dacb'); }
    hctx.fillStyle = skyGrad; hctx.fillRect(0, 0, w, h);

    // Subtle foliage silhouette
    hctx.save();
    hctx.fillStyle = dark ? 'rgba(34, 211, 123, 0.12)' : 'rgba(68, 122, 0, 0.13)';
    hctx.beginPath(); hctx.arc(44, 232, 24, 0, Math.PI * 2); hctx.fill();
    hctx.beginPath(); hctx.arc(70, 240, 18, 0, Math.PI * 2); hctx.fill();
    hctx.beginPath(); hctx.arc(542, 234, 22, 0, Math.PI * 2); hctx.fill();
    hctx.beginPath(); hctx.arc(565, 242, 16, 0, Math.PI * 2); hctx.fill();
    hctx.restore();

    hctx.fillStyle = dark ? '#16211c' : '#c9c0ad'; hctx.fillRect(0, 255, w, h - 255);
    hctx.fillStyle = dark ? '#203129' : '#b2a792'; hctx.fillRect(0, 255, w, 4);

    if (raw.rain) {
      hctx.strokeStyle = dark ? 'rgba(0, 232, 189, 0.35)' : 'rgba(11, 122, 104, 0.35)'; hctx.lineWidth = 1.4;
      for (let i = 0; i < 36; i++) {
        const rx = ((i * 37 + animTick * 1.4) % (w + 40)) - 20, ry = ((i * 53 + animTick * 4.2) % 250);
        hctx.beginPath(); hctx.moveTo(rx, ry); hctx.lineTo(rx - 4, ry + 11); hctx.stroke();
      }
    } else {
      const sunGrad = hctx.createRadialGradient(540, 42, 4, 540, 42, 44);
      sunGrad.addColorStop(0, dark ? 'rgba(196, 255, 46, 0.55)' : 'rgba(220, 152, 16, 0.5)');
      sunGrad.addColorStop(1, 'rgba(220, 152, 16, 0)');
      hctx.fillStyle = sunGrad; hctx.beginPath(); hctx.arc(540, 42, 44, 0, Math.PI * 2); hctx.fill();
    }

    const bBg = raw.bannerType === 'safe' ? (dark ? 'rgba(34, 211, 123, 0.16)' : 'rgba(23, 128, 79, 0.13)')
      : raw.bannerType === 'warn' ? (dark ? 'rgba(255, 179, 36, 0.18)' : 'rgba(176, 106, 0, 0.13)')
        : (dark ? 'rgba(255, 93, 46, 0.2)' : 'rgba(201, 59, 18, 0.14)');
    const bInk = raw.bannerType === 'safe' ? cssVar('--emerald') : (raw.bannerType === 'warn' ? cssVar('--amber') : cssVar('--vermilion'));
    hctx.fillStyle = bBg; hctx.strokeStyle = bInk; hctx.lineWidth = 1;
    roundRect(hctx, 16, 14, 396, 26, 6); hctx.fill(); hctx.stroke();
    hctx.fillStyle = bInk; hctx.font = '700 10.2px "JetBrains Mono", monospace';
    hctx.fillText(d.banner, 24, 31);

    hctx.fillStyle = dark ? '#95aba0' : '#44564d'; hctx.font = '600 9.5px "JetBrains Mono", monospace';
    hctx.textAlign = 'right'; hctx.fillText(d.ambText, w - 16, 30); hctx.textAlign = 'left';

    const bx = 135, by = 78, bw = 310, bh = 177, tWall = raw.insulThick;
    hctx.fillStyle = raw.hasPcm ? (dark ? '#1d3629' : '#3a664c') : (heroScene === 'ins' ? (dark ? '#2b323b' : '#6c7a82') : (dark ? '#3d2824' : '#a86552'));
    roundRect(hctx, bx, by, bw, bh, 10); hctx.fill();

    if (tWall >= 12) {
      hctx.fillStyle = dark ? '#2d3f35' : '#dfd7c3';
      roundRect(hctx, bx + 5, by + 5, bw - 10, bh - 10, 7); hctx.fill();
    }

    const ix = bx + tWall, iy = by + tWall + 14, iw = bw - tWall * 2, ih = bh - tWall * 2 - 14;
    hctx.fillStyle = dark ? '#0b1310' : '#faf7f0';
    roundRect(hctx, ix, iy, iw, ih, 5); hctx.fill();

    hctx.strokeStyle = dark ? 'rgba(255,255,255,0.2)' : 'rgba(17,25,21,0.22)'; hctx.lineWidth = 1.5;
    hctx.beginPath(); hctx.moveTo(bx, by + 24); hctx.lineTo(bx + bw, by + 24); hctx.stroke();

    if (raw.hasPcm) {
      hctx.fillStyle = dark ? '#00e8bd' : '#0b7a68';
      roundRect(hctx, ix + iw / 2 - 38, by + 26, 76, 12, 3); hctx.fill();
      hctx.fillStyle = dark ? '#04140e' : '#ffffff'; hctx.font = '700 8px "JetBrains Mono", monospace';
      hctx.fillText('STRIP TVB-N', ix + iw / 2 - 28, by + 35);

      const pulse = 0.65 + 0.35 * Math.sin(animTick * 0.06);
      const pcmGrad = hctx.createLinearGradient(ix, iy + ih - 24, ix + iw, iy + ih - 24);
      pcmGrad.addColorStop(0, `rgba(196, 155, 22, ${0.75 + 0.2 * pulse})`);
      pcmGrad.addColorStop(0.5, 'rgba(82, 165, 36, 0.85)');
      pcmGrad.addColorStop(1, `rgba(196, 155, 22, ${0.75 + 0.2 * pulse})`);
      hctx.fillStyle = pcmGrad;
      roundRect(hctx, ix + 4, iy + ih - 22, iw - 8, 18, 4); hctx.fill();
      hctx.fillStyle = '#07110a'; hctx.font = '700 8.5px "JetBrains Mono", monospace';
      hctx.fillText(d.plate, ix + 12, iy + ih - 10);

      hctx.strokeStyle = dark ? `rgba(196, 255, 46, ${0.4 + 0.4 * pulse})` : `rgba(68, 122, 0, ${0.45 + 0.4 * pulse})`;
      hctx.lineWidth = 1.6;
      for (let k = 0; k < 4; k++) {
        const ax = ix + 44 + k * 60, ayOffset = (animTick * 0.45 + k * 7) % 14;
        hctx.beginPath(); hctx.moveTo(ax, iy + ih - 26 - ayOffset); hctx.lineTo(ax, iy + ih - 36 - ayOffset); hctx.stroke();
      }
    }

    const trayBottom = raw.hasPcm ? iy + ih - 29 : iy + ih - 8, trayH = 18;
    for (let t = 0; t < 4; t++) {
      const ty = trayBottom - (t + 1) * (trayH + 4);
      hctx.fillStyle = raw.tempNum >= 60 ? (dark ? '#28543d' : '#74a87d') : raw.tempNum >= 45 ? (dark ? '#694e22' : '#d6a354') : (dark ? '#692a22' : '#d67460');
      hctx.strokeStyle = dark ? '#b8cfc2' : '#3a4a42'; hctx.lineWidth = 1.2;
      roundRect(hctx, ix + 14, ty, iw - 28, trayH, 4); hctx.fill(); hctx.stroke();
      if (t === 3) {
        hctx.fillStyle = dark ? '#eef5f1' : '#111915'; hctx.font = '700 9.5px "JetBrains Mono", monospace';
        hctx.fillText(d.trays, ix + 28, ty + 12.5);
      }
    }

    const leakStrength = heroScene === 'pp' ? 4 : (heroScene === 'ins' ? 2 : 1);
    const leakColor = heroScene === 'pp' ? cssVar('--vermilion') : (heroScene === 'ins' ? cssVar('--amber') : cssVar('--cyan'));
    hctx.strokeStyle = leakColor; hctx.lineWidth = heroScene === 'pp' ? 2.2 : 1.5;
    for (let i = 0; i < leakStrength; i++) {
      const yPos = by + 76 + i * (90 / Math.max(1, leakStrength));
      const shift = (animTick * (heroScene === 'pp' ? 1.5 : 0.7) + i * 12) % 24;
      hctx.beginPath(); hctx.moveTo(bx + bw + 6 + shift, yPos); hctx.lineTo(bx + bw + 26 + shift, yPos); hctx.stroke();
      hctx.beginPath(); hctx.moveTo(bx - 6 - shift, yPos); hctx.lineTo(bx - 26 - shift, yPos); hctx.stroke();
    }

    hctx.fillStyle = dark ? '#eef5f1' : '#111915'; hctx.font = '700 9.5px "JetBrains Mono", monospace';
    hctx.fillText(d.leakLbl, bx + bw + 14, by + 34);
    hctx.fillStyle = leakColor; hctx.font = '600 9px "JetBrains Mono", monospace';
    hctx.fillText(`U = ${lang === 'id' ? raw.uVal.replace('.', ',') : raw.uVal} W/m²K`, bx + bw + 14, by + 48);

    hctx.fillStyle = dark ? 'rgba(196,255,46,0.14)' : 'rgba(68,122,0,0.12)';
    hctx.strokeStyle = cssVar('--lime'); hctx.lineWidth = 1;
    roundRect(hctx, 14, 96, 108, 42, 6); hctx.fill(); hctx.stroke();
    hctx.fillStyle = cssVar('--lime'); hctx.font = '700 8.5px "JetBrains Mono", monospace';
    hctx.fillText(d.zeroTop, 20, 113);
    hctx.fillStyle = dark ? '#95aba0' : '#44564d'; hctx.font = '600 8px "JetBrains Mono", monospace';
    hctx.fillText(d.zeroSub, 20, 128);

    hctx.fillStyle = dark ? '#95aba0' : '#44564d'; hctx.font = '600 9.2px "JetBrains Mono", monospace';
    hctx.fillText(d.foot, 18, 286);
  }

  // ------------------------------------------------------------------------
  // 6. MODULE 02: 3-LAYER STUDIO & EXPLODED ISOMETRIC BOX ANATOMY
  // ------------------------------------------------------------------------
  const studioCanvas = document.getElementById('studioCanvas');
  const sctx = studioCanvas.getContext('2d');
  const threeViewport = document.getElementById('threeViewport');
  const explodeSlider = document.getElementById('explodeSlider');
  const explodeVal = document.getElementById('explodeVal');
  const explodeToolbar = document.getElementById('explodeToolbar');
  let activeLayer = 2, activePin = 1, explodePct = 0, lidOpen = true, autoExplode = false;

  const PINS = [
    {
      num: '01',
      code: { id: 'KOMPONEN 01 / 06', en: 'COMPONENT 01 / 06' },
      id: {
        shortTitle: 'Tutup Insulasi & Gasket',
        matTag: 'HDPE Food-Grade + PU 3 cm + Silikon',
        role: 'SEGEL PENAHAN PANAS & UAP',
        title: 'Tutup Insulasi Berengsel + Gasket Silikon Food-Grade',
        desc: 'Berfungsi seperti tutup termos rapat untuk memblokir kebocoran panas konveksi dan uap dari bibir kotak saat distribusi memakai motor, mobil boks, maupun perahu di wilayah 3T.',
        materials: 'Cangkang <strong>HDPE Food-Grade</strong> berinti <strong>busa Poliuretan (PU) kaku 30 mm</strong>, dilengkapi cincin <strong>gasket karet silikon food-grade</strong> (tahan −40°C s.d. +200°C, standar FDA/SNI) serta <strong>engsel belakang &amp; 2 pengait tekan Stainless Steel 304</strong> tahan karat.',
        specs: [
          ['Cangkang & Inti', 'HDPE Food-Grade + Busa PU 30 mm'],
          ['Segel Bibir', 'Karet Silikon Food-Grade (−40 s.d. 200°C)'],
          ['Engsel & Pengait', 'Stainless Steel 304 Tahan Karat'],
          ['Faktor Termal', 'Jembatan Termal Dimodelkan 1,30×'],
          ['Sanitasi', 'Tahan Cuci Air Panas 70–80°C']
        ]
      },
      en: {
        shortTitle: 'Insulated Lid & Gasket',
        matTag: 'Food-Grade HDPE + 3 cm PU + Silicone',
        role: 'HEAT & VAPOR SEAL',
        title: 'Hinged Insulated Lid + Food-Grade Silicone Gasket',
        desc: 'Seals like a vacuum flask lid to stop convective heat and steam leakage through lid gaps during motorbike, van, or rural boat delivery.',
        materials: 'Molded <strong>food-grade HDPE shell</strong> filled with <strong>30 mm rigid polyurethane (PU) foam</strong>, paired with a continuous <strong>food-grade silicone rubber gasket</strong> (−40°C to +200°C, FDA/SNI compliant) plus corrosion-proof <strong>Stainless Steel 304 hinges &amp; dual draw latches</strong>.',
        specs: [
          ['Shell & Core', 'Food-Grade HDPE + 30 mm PU Foam'],
          ['Perimeter Seal', 'Food-Grade Silicone (−40 to 200°C)'],
          ['Hardware', 'Rust-Proof Stainless Steel 304'],
          ['Thermal Model', 'Conservative 1.30× Thermal Bridge'],
          ['Sanitation', '70–80°C Hot-Water Washable']
        ]
      }
    },
    {
      num: '02',
      code: { id: 'KOMPONEN 02 / 06', en: 'COMPONENT 02 / 06' },
      id: {
        shortTitle: 'Strip TVB-N & QR 4-Patch',
        matTag: 'Kitosan + PVA + Antosianin Rosela',
        role: 'DETEKTOR KESEGARAN ALAMI',
        title: 'Strip Bio-Indikator TVB-N + Kartu Kalibrasi 4-Patch QR',
        desc: 'Stiker bio-sensor alami di sisi dalam tutup (non-kontak makanan) yang otomatis berubah warna saat gas amina pembusukan protein (TVB-N) meningkat, lalu dipindai kamera HP guru secara luring.',
        materials: 'Film biopolimer <strong>Kitosan (limbah kulit udang) + PVA food-grade</strong> yang diimpregnasi <strong>pigmen antosianin alami bunga rosela (<em>Hibiscus sabdariffa</em>)</strong>, dilapisi <strong>membran hidrofobik permeabel-gas lilin nabati/pati</strong> (tahan uap air, lolos gas amina), serta <strong>kartu QR + 4 patch kalibrasi warna</strong> (Merah, Hijau, Biru, Hitam).',
        specs: [
          ['Matriks Sensor', 'Kitosan + PVA + Antosianin Rosela'],
          ['Pelindung Uap', 'Membran Hidrofobik Lilin Nabati/Pati'],
          ['Kalibrasi Optik', 'Kartu QR Batch + 4-Patch Affine 3×3'],
          ['Kontak Pangan', '100% Non-Kontak (Headspace Tutup)'],
          ['Biaya & Limbah', 'Rp1.080/boks (Rp54/porsi) • Organik']
        ]
      },
      en: {
        shortTitle: 'TVB-N Strip & 4-Patch QR',
        matTag: 'Chitosan + PVA + Roselle Anthocyanin',
        role: 'NATURAL FRESHNESS DETECTOR',
        title: 'TVB-N Bio-Indicator Strip + 4-Patch QR Calibration Card',
        desc: 'Natural bio-sensor sticker mounted non-contact inside the lid headspace that shifts color irreversibly when spoilage amines (TVB-N) rise, scanned offline by a teacher’s smartphone.',
        materials: 'Biopolymer matrix of <strong>Chitosan (upcycled shrimp shells) + food-grade PVA</strong> infused with <strong>natural roselle anthocyanin pigment (<em>Hibiscus sabdariffa</em>)</strong>, shielded by a <strong>hydrophobic gas-permeable plant-wax/starch membrane</strong> (blocks steam, passes amines), mounted on a <strong>Batch QR + 4-patch calibration card</strong> (Red, Green, Blue, Black).',
        specs: [
          ['Sensor Film', 'Chitosan + PVA + Roselle Anthocyanin'],
          ['Steam Shield', 'Hydrophobic Plant-Wax/Starch Membrane'],
          ['Optical Ref', 'Batch QR + 4-Patch 3×3 Affine Card'],
          ['Food Contact', '100% Non-Contact (Lid Headspace)'],
          ['Cost & Waste', 'Rp1,080/box (Rp54/meal) • Biodegradable']
        ]
      }
    },
    {
      num: '03',
      code: { id: 'KOMPONEN 03 / 06', en: 'COMPONENT 03 / 06' },
      id: {
        shortTitle: '20 Ompreng SS 304',
        matTag: 'Baja Tahan Karat AISI 304 Food-Grade',
        role: 'MUATAN GIZI HARIAN SPPG',
        title: '20 Ompreng Stainless Steel 304 (Beban 7 kg Pangan)',
        desc: 'Tumpukan 20 wadah makan bergizi anak sekolah (susunan 4 kolom × 5 tingkat) yang dimuat panas langsung setelah pemorsian dapur SPPG pada suhu 66°C dan dijaga >60°C hingga tiba di kelas.',
        materials: '<strong>Baja tahan karat austenitik AISI 304 Food-Grade</strong> (18% Kromium, 8% Nikel, bebas BPA &amp; timbal, non-reaktif terhadap kuah/masakan asam) dengan tutup individual rapat; total massa wadah 4,0 kg + 7,0 kg pangan matang (kapasitas termal C_load = 27,2 kJ/K).',
        specs: [
          ['Material Wadah', 'Stainless Steel AISI 304 (18Cr-8Ni)'],
          ['Kapasitas', '20 Porsi @ 350 g (7 kg Pangan + 4 kg Tray)'],
          ['Susunan Fisik', '4 Kolom × 5 Tingkat Rapat Konduktif'],
          ['Suhu Muat → Tiba', '66,0°C → 60,5°C @ 4 Jam (Aman WHO)'],
          ['Keamanan Pangan', 'Food-Grade, Bebas BPA, Tahan Sterilisasi']
        ]
      },
      en: {
        shortTitle: '20 SS 304 Meal Trays',
        matTag: 'Food-Grade AISI 304 Stainless Steel',
        role: 'DAILY SCHOOL MEAL PAYLOAD',
        title: '20 Stainless Steel 304 Trays (7 kg Hot Meals)',
        desc: 'Compact 4×5 stack of 20 school lunch trays loaded hot immediately after SPPG portioning at 66°C and held safely above 60°C until served in classrooms.',
        materials: '<strong>Food-grade AISI 304 austenitic stainless steel</strong> (18% Chromium, 8% Nickel, BPA-free, non-reactive with acidic dishes) with fitted lids; combined mass of 4.0 kg trays + 7.0 kg cooked food (total thermal mass C_load = 27.2 kJ/K).',
        specs: [
          ['Tray Material', 'AISI 304 Stainless Steel (18Cr-8Ni)'],
          ['Payload Mass', '20 Meals @ 350 g (7 kg Food + 4 kg Trays)'],
          ['Layout', '4 Columns × 5 Tiers Thermal Stack'],
          ['Load → Arrival', '66.0°C → 60.5°C @ 4 Hrs (WHO Safe)'],
          ['Hygiene Grade', 'Food-Grade, BPA-Free, Autoclave Safe']
        ]
      }
    },
    {
      num: '04',
      code: { id: 'KOMPONEN 04 / 06', en: 'COMPONENT 04 / 06' },
      id: {
        shortTitle: 'Pelat SSPCM Sawit 3,5 kg',
        matTag: '70% Asam Palmitat + 30% Biochar PKS',
        role: 'JANTUNG PENYIMPAN PANAS ALAMI',
        title: 'Pelat 3,5 kg Bio-PCM Sawit (Shape-Stabilized PCM)',
        desc: 'Menyimpan panas laten besar saat direndam air panas sisa dapur SPPG (±67°C) selama 30–45 menit di pagi hari, lalu melepaskan panas stabil di kisaran 61,5°C selama >5 jam tanpa listrik.',
        materials: '<strong>Komposit 70% Asam Palmitat (<em>Palmitic Acid</em>)</strong> turunan oleokimia limbah sawit lokal (titik leleh 61,5°C) yang terkunci kapiler dalam <strong>30% Biochar Cangkang Kelapa Sawit (PKS)</strong> berpori mikro agar tetap padat &amp; anti-bocor, dibungkus ganda <strong>selubung HDPE + aluminium food-grade tersegel panas</strong>.',
        specs: [
          ['Komposisi Inti', '70% Asam Palmitat + 30% Biochar PKS'],
          ['Enkapsulasi Ganda', 'HDPE + Aluminium Food-Grade Heat-Sealed'],
          ['Kalor Laten & Tm', 'L_eff 120 kJ/kg • Titik Leleh 61,5°C'],
          ['Cara Isi Ulang', 'Air/Uap Panas Sisa SPPG (±67°C, 30–45 mnt)'],
          ['Umur & Biaya', '1.000 Siklus (4–5 Thn) • Rp28/porsi']
        ]
      },
      en: {
        shortTitle: '3.5 kg Palm SSPCM Plate',
        matTag: '70% Palmitic Acid + 30% PKS Biochar',
        role: 'NATURAL LATENT HEAT CORE',
        title: '3.5 kg Palm Bio-PCM Plate (Shape-Stabilized PCM)',
        desc: 'Absorbs dense latent heat during a 30–45 min dawn bath in residual SPPG kitchen hot water (~67°C), then releases steady ~61.5°C warmth for 5+ hours with zero electricity.',
        materials: '<strong>Composite of 70% Palmitic Acid</strong> derived from local palm oleochemical waste (Tm 61.5°C) locked via capillary action inside <strong>30% micro-porous Palm Kernel Shell (PKS) Biochar</strong> (leak-proof shape-stabilized), double-encapsulated inside a <strong>heat-sealed food-grade HDPE + aluminum casing</strong>.',
        specs: [
          ['Core Formula', '70% Palmitic Acid + 30% PKS Biochar'],
          ['Double Encap', 'Heat-Sealed Food-Grade HDPE + Aluminum'],
          ['Latent & Melt', 'L_eff 120 kJ/kg • Melt Point 61.5°C'],
          ['Recharging', 'SPPG Residual Hot Water (~67°C, 30–45m)'],
          ['Lifespan & Cost', '1,000 Cycles (4–5 Yrs) • Rp28/meal']
        ]
      }
    },
    {
      num: '05',
      code: { id: 'KOMPONEN 05 / 06', en: 'COMPONENT 05 / 06' },
      id: {
        shortTitle: 'Insulasi Busa PU 3 cm',
        matTag: 'Closed-Cell Rigid Polyurethane Foam',
        role: 'SELIMUT PENAHAN DINGIN LUAR',
        title: 'Dinding Insulasi Busa Poliuretan (PU) Kaku 3 cm',
        desc: 'Lapisan selimut termal berpori tertutup yang memangkas kebocoran panas 4,2× lebih rendah dibanding boks plastik PP biasa, menjaga pangan tetap lulus >60°C meski hujan deras 23°C.',
        materials: '<strong>Busa Poliuretan kaku sel tertutup (<em>Closed-Cell Rigid Polyurethane Foam</em>) bebas CFC/HCFC</strong> berdensitas tinggi (~40 kg/m³) setebal <strong>30 mm</strong> yang diinjeksikan penuh tanpa celah di seluruh dinding samping dan dasar boks (konduktivitas k = 0,025 W/m·K).',
        specs: [
          ['Komposisi Bahan', 'Rigid Closed-Cell PU Foam (Bebas CFC)'],
          ['Ketebalan & Densitas', '3,0 cm (30 mm) • ~40 kg/m³'],
          ['Konduktivitas (k)', '0,025 W/(m·K) • U_ef = 0,897 W/(m²·K)'],
          ['Luas Permukaan', '1,0876 m² (Geometri 55×38×36 cm)'],
          ['Uji Hujan 23°C', 'Lulus >60°C Selama 4,32 Jam (259 mnt)']
        ]
      },
      en: {
        shortTitle: '3 cm PU Foam Insulation',
        matTag: 'Closed-Cell Rigid Polyurethane Foam',
        role: 'THERMAL BARRIER BLANKET',
        title: '3 cm Rigid Polyurethane (PU) Foam Insulation Liner',
        desc: 'Closed-cell thermal barrier that slashes heat loss 4.2× compared to plain PP plastic boxes, keeping meals safely >60°C even during cold 23°C tropical rainstorms.',
        materials: 'High-density (~40 kg/m³) <strong>CFC/HCFC-free closed-cell rigid Polyurethane (PU) foam</strong> injected seamlessly at <strong>30 mm thickness</strong> across all side walls and floor cavity (low thermal conductivity k = 0.025 W/m·K).',
        specs: [
          ['Material Grade', 'CFC-Free Closed-Cell Rigid PU Foam'],
          ['Thickness & Density', '3.0 cm (30 mm) • ~40 kg/m³'],
          ['Conductivity (k)', '0.025 W/(m·K) • U_ef = 0.897 W/(m²·K)'],
          ['Surface Area', '1.0876 m² (55×38×36 cm Envelope)'],
          ['23°C Rain Test', 'Passes >60°C for 4.32 Hrs (259 min)']
        ]
      }
    },
    {
      num: '06',
      code: { id: 'KOMPONEN 06 / 06', en: 'COMPONENT 06 / 06' },
      id: {
        shortTitle: 'Boks Luar HDPE Food-Grade',
        matTag: 'HDPE #2 Food-Grade • 0% Elektronik',
        role: 'CANGKANG TAHAN BANTING & CUCI',
        title: 'Boks Luar HDPE Food-Grade — 0% Elektronik',
        desc: 'Cangkang pelindung kokoh yang sengaja didesain 100% pasif tanpa kabel, PCB, maupun baterai agar bebas korsleting saat dicuci air panas setiap hari dan tidak menimbulkan sampah baterai.',
        materials: '<strong>Polietilena Densitas Tinggi (HDPE #2 Food-Grade, BPA-free, UV-stabilized)</strong> dinding struktural tahan benturan &amp; tumpukan, dengan <strong>pegangan ergonomis terintegrasi, rusuk pengaku samping, dan pelat kode batch tahan air</strong> — <strong>0% komponen elektronik</strong>.',
        specs: [
          ['Material Cangkang', 'HDPE #2 Food-Grade, BPA-Free, UV-Stabil'],
          ['Komponen Elektronik', '0% (Nol Baterai / Nol Sensor / Nol Kabel)'],
          ['Dimensi Eksternal', '55 × 38 × 36 cm (Tahan Tumpuk & 3T)'],
          ['Sanitasi Harian', 'Aman Cuci Air Panas 70–80°C + Sabun'],
          ['Total CapEx Unit', 'Rp560.000 / Boks Lengkap (20 Porsi)']
        ]
      },
      en: {
        shortTitle: 'Food-Grade HDPE Shell',
        matTag: 'HDPE #2 Food-Grade • 0% Electronics',
        role: 'RUGGED HOT-WASH SHELL',
        title: 'Food-Grade HDPE Outer Shell — 0% Electronics',
        desc: 'Impact-resistant outer shell intentionally built 100% passive with zero wires, PCBs, or batteries so kitchen staff can wash it daily in hot water with zero e-waste.',
        materials: 'Thick-walled <strong>Food-Grade High-Density Polyethylene (HDPE #2, BPA-free, UV-stabilized)</strong> engineered for rural/3T transport impact, featuring <strong>molded side carry handles, structural stiffening ribs, and waterproof ID badge</strong> — strictly <strong>0% electronics</strong>.',
        specs: [
          ['Shell Material', 'HDPE #2 Food-Grade, BPA-Free, UV-Stable'],
          ['Electronics Inside', '0% (Zero Battery / Zero PCB / Zero Wires)'],
          ['Dimensions', '55 × 38 × 36 cm (Stackable Rural-Ready)'],
          ['Daily Sanitation', '70–80°C Hot-Water & Detergent Safe'],
          ['Complete Box CapEx', 'Rp560,000 / Complete Box (20 Meals)']
        ]
      }
    }
  ];

  function sync3DCallout(triggerPulse = false) {
    const raw = PINS[activePin], p = raw[lang];
    const elNum = document.getElementById('calloutNum');
    const elName = document.getElementById('calloutName');
    const elMat = document.getElementById('calloutMat');
    if (elNum) elNum.textContent = raw.num;
    if (elName) elName.textContent = p.shortTitle;
    if (elMat) elMat.textContent = p.matTag;
    if (window.TS3D && typeof window.TS3D.setActivePin === 'function') {
      window.TS3D.setActivePin(activePin, { num: raw.num, title: p.shortTitle, matTag: p.matTag }, triggerPulse);
    }
  }

  function updateInspector(flash = false) {
    const raw = PINS[activePin], p = raw[lang];
    document.getElementById('inspectorCode').textContent = raw.code[lang];
    document.getElementById('pinRole').textContent = p.role;
    document.getElementById('pinTitle').textContent = p.title;
    document.getElementById('pinDesc').textContent = p.desc;
    const matEl = document.getElementById('pinMaterials');
    if (matEl) matEl.innerHTML = p.materials;
    document.getElementById('pinSpecs').innerHTML = p.specs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    document.querySelectorAll('#pinGrid .pin-btn').forEach((b) => b.classList.toggle('active', Number(b.getAttribute('data-pin')) === activePin));
    sync3DCallout(flash);
    if (flash) {
      const box = document.getElementById('inspectorDetail');
      if (box) {
        box.classList.remove('flash');
        void box.offsetWidth;
        box.classList.add('flash');
      }
    }
  }

  function selectComponentPin(pinIdx) {
    activePin = Math.max(0, Math.min(PINS.length - 1, Number(pinIdx)));
    activeLayer = 2;
    syncLayerUI();
    // Auto-reveal internal layers so the clicked component & its 3D callout line are ALWAYS unobstructed
    if (activePin === 3 || activePin === 4) {
      if (explodePct < 65) setExplode(85);
    } else if (activePin === 0 || activePin === 1 || activePin === 2) {
      if (explodePct === 0 && !lidOpen) setOpenLidState(true);
    }
    updateInspector(true);
    drawStudioCanvas();
  }

  window.onTS3DPinSelect = (pinIdx) => selectComponentPin(pinIdx);

  document.querySelectorAll('#pinGrid .pin-btn').forEach((btn) => {
    btn.addEventListener('click', () => selectComponentPin(Number(btn.getAttribute('data-pin'))));
  });

  function syncLayerUI() {
    document.querySelectorAll('#layerSelector .layer-tab').forEach((t) => t.classList.toggle('active', Number(t.getAttribute('data-layer')) === activeLayer));
    const badge = document.getElementById('studioLayerBadge'), title = document.getElementById('studioCanvasTitle');
    const is3D = activeLayer === 2;
    if (threeViewport) threeViewport.style.display = is3D ? 'block' : 'none';
    studioCanvas.style.display = is3D ? 'none' : 'block';
    if (window.TS3D) window.TS3D.setVisible(is3D);

    if (activeLayer === 1) {
      badge.textContent = lang === 'id' ? 'Lapisan 1 • Hulu Desa (2–8°C)' : 'Layer 1 • Village Upstream (2–8°C)';
      title.textContent = lang === 'id' ? 'Solar-Thermal Cold Hub Desa & Kendali ESP32-S3' : 'Village Solar-Thermal Cold Hub & ESP32-S3 Control';
      explodeToolbar.style.opacity = '0.45';
    } else if (activeLayer === 2) {
      badge.textContent = lang === 'id' ? 'Lapisan 2 • Studio 3D Blender PBR (360°)' : 'Layer 2 • Blender 3D PBR Studio (360°)';
      title.textContent = lang === 'id' ? 'Model 3D Interaktif Kotak THERMO-SENTRY (20 Ompreng)' : 'Interactive 3D THERMO-SENTRY Box (20 Meal Trays)';
      explodeToolbar.style.opacity = '1';
    } else {
      badge.textContent = lang === 'id' ? 'Lapisan 3 • Hilir Sekolah (Offline)' : 'Layer 3 • School Downstream (Offline)';
      title.textContent = lang === 'id' ? 'Ekosistem Pindai Edge-CV & Umpan Balik BGN' : 'Offline Edge-CV Verification & Closed-Loop Audit';
      explodeToolbar.style.opacity = '0.45';
    }
  }

  document.querySelectorAll('#layerSelector .layer-tab').forEach((tab) => {
    tab.addEventListener('click', () => { activeLayer = Number(tab.getAttribute('data-layer')); syncLayerUI(); drawStudioCanvas(); });
  });

  function updateExplodePresetBtns(v) {
    document.getElementById('presetClosed').classList.toggle('active', v === 0 && !lidOpen);
    document.getElementById('presetOpenLid').classList.toggle('active', v === 0 && lidOpen);
    document.getElementById('presetSplit').classList.toggle('active', v === 45 && !lidOpen);
    document.getElementById('presetFull').classList.toggle('active', v === 100 && !lidOpen);
  }

  explodeSlider.addEventListener('input', () => {
    autoExplode = false; lidOpen = false; activeLayer = 2; syncLayerUI();
    explodePct = Number(explodeSlider.value); explodeVal.textContent = `${explodePct}%`;
    updateExplodePresetBtns(explodePct);
    if (window.TS3D) window.TS3D.setExplode(explodePct);
    drawStudioCanvas();
  });

  document.getElementById('presetClosed').addEventListener('click', () => setOpenLidState(false));
  document.getElementById('presetOpenLid').addEventListener('click', () => setOpenLidState(true));
  document.getElementById('presetSplit').addEventListener('click', () => setExplode(45));
  document.getElementById('presetFull').addEventListener('click', () => setExplode(100));
  document.getElementById('autoExplodeBtn').addEventListener('click', () => {
    activeLayer = 2; lidOpen = false; syncLayerUI(); autoExplode = !autoExplode;
    document.getElementById('autoExplodeBtn').textContent = autoExplode ? I18N[lang].animStop : I18N[lang].animStart;
  });

  function setOpenLidState(open) {
    autoExplode = false; document.getElementById('autoExplodeBtn').textContent = I18N[lang].animStart;
    activeLayer = 2; lidOpen = open; explodePct = 0; explodeSlider.value = '0'; explodeVal.textContent = '0%';
    syncLayerUI(); updateExplodePresetBtns(0);
    if (window.TS3D) window.TS3D.setOpenLid(open);
    drawStudioCanvas();
  }

  function setExplode(v) {
    autoExplode = false; document.getElementById('autoExplodeBtn').textContent = I18N[lang].animStart;
    activeLayer = 2; lidOpen = false; syncLayerUI(); explodePct = v; explodeSlider.value = String(v);
    explodeVal.textContent = `${v}%`; updateExplodePresetBtns(v);
    if (window.TS3D) window.TS3D.setExplode(v);
    drawStudioCanvas();
  }

  function drawIsoSlab(ctx, cx, cy, rx, ry, h, topCol, leftCol, rightCol, strokeCol) {
    ctx.beginPath(); ctx.moveTo(cx, cy - ry); ctx.lineTo(cx + rx, cy); ctx.lineTo(cx, cy + ry); ctx.lineTo(cx - rx, cy); ctx.closePath();
    ctx.fillStyle = topCol; ctx.fill(); ctx.strokeStyle = strokeCol; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - rx, cy); ctx.lineTo(cx, cy + ry); ctx.lineTo(cx, cy + ry + h); ctx.lineTo(cx - rx, cy + h); ctx.closePath();
    ctx.fillStyle = leftCol; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + rx, cy); ctx.lineTo(cx, cy + ry); ctx.lineTo(cx, cy + ry + h); ctx.lineTo(cx + rx, cy + h); ctx.closePath();
    ctx.fillStyle = rightCol; ctx.fill(); ctx.stroke();
  }

  function drawPinMarker(ctx, x, y, num, isActive, label, side) {
    const dark = isDark(); ctx.save();
    ctx.strokeStyle = isActive ? cssVar('--lime') : (dark ? 'rgba(164,212,190,0.45)' : 'rgba(17,36,26,0.35)');
    ctx.lineWidth = isActive ? 2 : 1.1;
    const tx = side === 'left' ? x - 64 : x + 64;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, y); ctx.stroke();
    ctx.beginPath(); ctx.arc(tx, y, 12, 0, Math.PI * 2);
    ctx.fillStyle = isActive ? cssVar('--lime') : cssVar('--bg-card-solid'); ctx.fill(); ctx.stroke();
    ctx.fillStyle = isActive ? cssVar('--lime-ink') : cssVar('--ink');
    ctx.font = '700 9.5px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(num, tx, y + 3.5);
    ctx.textAlign = side === 'left' ? 'right' : 'left';
    ctx.fillStyle = isActive ? cssVar('--ink') : cssVar('--ink-dim');
    ctx.font = `${isActive ? '700' : '600'} 10.5px "Space Grotesk", sans-serif`;
    ctx.fillText(label, side === 'left' ? tx - 18 : tx + 18, y + 4); ctx.restore();
  }

  function drawStudioCanvas() {
    const w = studioCanvas.width, h = studioCanvas.height, dark = isDark();
    sctx.clearRect(0, 0, w, h);
    sctx.fillStyle = dark ? '#08100d' : '#eae4d6'; sctx.fillRect(0, 0, w, h);
    sctx.strokeStyle = dark ? 'rgba(0,232,189,0.06)' : 'rgba(11,122,104,0.08)'; sctx.lineWidth = 1;
    for (let x = 0; x < w; x += 28) { sctx.beginPath(); sctx.moveTo(x, 0); sctx.lineTo(x, h); sctx.stroke(); }
    for (let y = 0; y < h; y += 28) { sctx.beginPath(); sctx.moveTo(0, y); sctx.lineTo(w, y); sctx.stroke(); }

    if (activeLayer === 2) {
      const cx = w / 2, e = explodePct / 100, stroke = dark ? 'rgba(220, 245, 232, 0.32)' : 'rgba(17, 36, 26, 0.32)';
      const baseY = 276 + e * 34, gap = 12 + e * 29;
      const lbls = lang === 'id'
        ? ['Tutup + Gasket Silikon', 'Strip TVB-N + 4-Patch QR', '20 Ompreng SS 304 (66°C)', 'Pelat 3,5 kg SSPCM Sawit', 'Insulasi Busa PU 3 cm', 'Boks HDPE (0% Listrik)']
        : ['Lid + Silicone Gasket', 'TVB-N Strip + 4-Patch QR', '20 SS 304 Trays (66°C)', '3.5 kg Palm SSPCM Plate', '3 cm PU Foam Insulation', 'HDPE Shell (0% Power)'];

      drawIsoSlab(sctx, cx, baseY, 138, 48, 28, dark ? '#1f3d2d' : '#4a7a5c', dark ? '#152b1f' : '#355c44', dark ? '#102218' : '#294a36', activePin === 5 ? cssVar('--lime') : stroke);
      drawPinMarker(sctx, cx + 115, baseY + 14, '06', activePin === 5, lbls[5], 'right');
      const y5 = baseY - 12 - gap * 0.78;
      drawIsoSlab(sctx, cx, y5, 128, 44, 18, dark ? '#384d41' : '#e0d6be', dark ? '#28382f' : '#c8bc9f', dark ? '#1f2d25' : '#b3a585', activePin === 4 ? cssVar('--lime') : stroke);
      drawPinMarker(sctx, cx - 108, y5 + 8, '05', activePin === 4, lbls[4], 'left');
      const y4 = y5 - 12 - gap * 0.85;
      drawIsoSlab(sctx, cx, y4, 118, 40, 14, dark ? '#a5d628' : '#73a614', dark ? '#739919' : '#57800d', dark ? '#54730f' : '#426308', activePin === 3 ? cssVar('--lime') : stroke);
      drawPinMarker(sctx, cx + 102, y4 + 6, '04', activePin === 3, lbls[3], 'right');
      const y3 = y4 - 16 - gap * 0.92;
      drawIsoSlab(sctx, cx, y3, 110, 36, 26, dark ? '#7a948a' : '#bcc7c2', dark ? '#526960' : '#96a49e', dark ? '#3c5048' : '#7d8c86', activePin === 2 ? cssVar('--lime') : stroke);
      drawPinMarker(sctx, cx - 96, y3 + 10, '03', activePin === 2, lbls[2], 'left');
      const y2 = y3 - 14 - gap * 0.82;
      drawIsoSlab(sctx, cx, y2, 62, 20, 6, dark ? '#00e8bd' : '#0f947c', dark ? '#00a888' : '#0b6e5c', dark ? '#007a62' : '#085245', activePin === 1 ? cssVar('--lime') : stroke);
      drawPinMarker(sctx, cx + 66, y2 + 2, '02', activePin === 1, lbls[1], 'right');
      const y1 = y2 - 14 - gap * 0.85;
      drawIsoSlab(sctx, cx, y1, 138, 48, 12, dark ? '#28523c' : '#5b8c6d', dark ? '#1c3b2b' : '#426b51', dark ? '#142b1f' : '#31543e', activePin === 0 ? cssVar('--lime') : stroke);
      drawPinMarker(sctx, cx - 115, y1 + 4, '01', activePin === 0, lbls[0], 'left');

      sctx.fillStyle = dark ? '#95aba0' : '#44564d'; sctx.font = '600 10px "JetBrains Mono", monospace';
      sctx.fillText(
        lang === 'id'
          ? `ANATOMI ISOMETRIK • EXPLODED ${explodePct}% • KLIK PIN 01–06 DI KANAN`
          : `ISOMETRIC ANATOMY • EXPLODED ${explodePct}% • CLICK PINS 01–06 ON RIGHT`,
        18, h - 14
      );
    } else if (activeLayer === 1) {
      drawLayer1Schematic(sctx, w, h, dark);
    } else {
      drawLayer3Schematic(sctx, w, h, dark);
    }
  }

  function drawLayer1Schematic(ctx, w, h, dark) {
    const id = lang === 'id';
    const box = (x, y, bw, bh, title, sub, accent) => {
      ctx.fillStyle = dark ? '#101d17' : '#faf8f2'; ctx.strokeStyle = accent; ctx.lineWidth = 1.8;
      roundRect(ctx, x, y, bw, bh, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = accent; ctx.font = '700 10.5px "JetBrains Mono", monospace'; ctx.fillText(title, x + 14, y + 24);
      ctx.fillStyle = dark ? '#95aba0' : '#44564d'; ctx.font = '500 11px "Space Grotesk", sans-serif';
      sub.forEach((line, idx) => ctx.fillText(line, x + 14, y + 44 + idx * 16));
    };
    const arrow = (x1, y1, x2, y2, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x2, y2, 4, 0, Math.PI * 2); ctx.fill();
    };
    const lime = cssVar('--lime'), cyan = cssVar('--cyan'), amber = cssVar('--amber');
    box(34, 42, 195, 96, id ? '1. PANEL SURYA 3 kWp' : '1. 3 kWp SOLAR PV', id ? ['Direct-drive siang hari', '0% Baterai Lithium-ion', 'Hemat CapEx 25–35%'] : ['Daytime direct-drive', '0% Lithium-ion batteries', 'Saves 25–35% CapEx'], amber);
    box(264, 42, 200, 96, id ? '2. NODE ESP32-S3 (Rp730rb)' : '2. ESP32-S3 NODE (Rp730k)', id ? ['Kendali Thermal SoC 3-Mode', '4× DS18B20 + INA219 + SSR', 'NFC tagihan CaaS otomatis'] : ['3-Mode Thermal SoC control', '4× DS18B20 + INA219 + SSR', 'Automated NFC CaaS billing'], cyan);
    box(498, 42, 190, 96, id ? '3. KOMPRESOR DC + PCM' : '3. DC COMPRESSOR + PCM', id ? ['Bekukan pelat PCM 2–6°C', 'Otonomi dingin 12–24 jam', 'Anti-chattering hysteresis'] : ['Freezes 2–6°C PCM plates', '12–24 hr night autonomy', 'Anti-chattering hysteresis'], lime);
    arrow(229, 90, 264, 90, amber); arrow(464, 90, 498, 90, cyan);
    box(66, 194, 274, 132, id ? 'RUANG DINGIN DESA (2,5 TON / 125 PETI)' : 'VILLAGE COLD ROOM (2.5 TONS / 125 CRATES)', id
      ? ['• Suhu stabil 2–8°C untuk sayur & ikan', '• 50–100 petani bayar Rp6,5rb/peti/hari', '• Pangkas susut pascapanen 30–50%', '• Dikelola BUMDes (Surplus Rp219 jt/5 thn)']
      : ['• Steady 2–8°C for vegetables & fish', '• 50–100 farmers pay Rp6.5k/crate/day', '• Cuts postharvest loss by 30–50%', '• Village-run (Rp219M 5-yr surplus)'], lime);
    box(386, 194, 274, 132, id ? 'PEMBELI JANGKAR: DAPUR SPPG MBG' : 'ANCHOR OFF-TAKER: SPPG KITCHENS', id
      ? ['• Kontrak tetap 40 peti/hari (220 hr/thn)', '• Bahan baku segar → beban mikroba rendah', '• Menutup risiko gudang desa mangkrak', '• DSCR aman 1,46×–1,83× (Payback 2,37 thn)']
      : ['• Guaranteed 40 crates/day (220 days/yr)', '• Pre-cooled inputs → lower microbial load', '• Eliminates idle rural cold-room risk', '• Safe 1.46×–1.83× DSCR (2.37-yr payback)'], cyan);
    arrow(590, 138, 590, 168, lime); arrow(590, 168, 203, 168, lime); arrow(203, 168, 203, 194, lime); arrow(340, 260, 386, 260, cyan);
    ctx.fillStyle = dark ? '#95aba0' : '#44564d'; ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(id ? 'LAPISAN 1 HULU • MEMUTUS KETIMPANGAN COLD CHAIN HORTIKULTURA (11,4% ARPI 2025)' : 'LAYER 1 UPSTREAM • CLOSING THE 11.4% HORTICULTURE COLD-CHAIN GAP (ARPI 2025)', 18, h - 14);
  }

  function drawLayer3Schematic(ctx, w, h, dark) {
    const id = lang === 'id', cyan = cssVar('--cyan'), lime = cssVar('--lime'), verm = cssVar('--vermilion');
    const step = (x, y, bw, bh, tag, title, lines, col) => {
      ctx.fillStyle = dark ? '#101d17' : '#faf8f2'; ctx.strokeStyle = col; ctx.lineWidth = 1.8;
      roundRect(ctx, x, y, bw, bh, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col; ctx.font = '700 10px "JetBrains Mono", monospace'; ctx.fillText(tag, x + 12, y + 22);
      ctx.fillStyle = dark ? '#eef5f1' : '#111915'; ctx.font = '700 12px "Syne", sans-serif'; ctx.fillText(title, x + 12, y + 40);
      ctx.fillStyle = dark ? '#95aba0' : '#44564d'; ctx.font = '500 11px "Space Grotesk", sans-serif';
      lines.forEach((l, i) => ctx.fillText(l, x + 12, y + 58 + i * 16));
    };
    step(28, 48, 204, 130, id ? 'CHECKPOINT SEKOLAH' : 'SCHOOL CHECKPOINT', id ? 'Foto Tutup Kotak' : 'Snap Box Lid Strip', id
      ? ['HP Android biasa guru/UKS', '100% Luring (siap zona 3T)', 'Baca QR + 4 Patch Kalibrasi', 'Total proses < 350 ms']
      : ['Standard teacher Android phone', '100% Offline (remote 3T ready)', 'Reads QR + 4 Color Patches', 'Total runtime < 350 ms'], cyan);
    step(258, 48, 204, 130, id ? 'KEPUTUSAN CIELAB ΔE*' : 'CIELAB ΔE* VERDICT', id ? '3 Status Aksi Instan' : '3 Instant Action States', id
      ? ['• AMAN (<5) → Sajikan segera', '• WASPADA (5–12) → Cek ulang', '• TOLAK (>12) → Blokir batch', 'Bebas bias cahaya & kamera']
      : ['• SAFE (<5) → Serve now', '• CAUTION (5–12) → Re-check', '• REJECT (>12) → Block batch', 'Lighting & camera invariant'], lime);
    step(488, 48, 204, 130, id ? 'AUDIT BGN & BPOM' : 'NATIONAL AUDIT', id ? 'Log Berantai SHA-256' : 'SHA-256 Hash-Chain', id
      ? ['Anti-edit & anti-hapus', 'Sinkron otomatis saat online', 'Tautkan ke log Cold Hub hulu', 'Turunkan IPMS < 0,1/juta']
      : ['Tamper-evident local log', 'Store-and-forward cloud sync', 'Links back to upstream Cold Hub', 'Drives IPMS < 0.1/million'], verm);
    ctx.strokeStyle = cyan; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(232, 113); ctx.lineTo(258, 113); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(462, 113); ctx.lineTo(488, 113); ctx.stroke();
    ctx.fillStyle = dark ? 'rgba(0,232,189,0.1)' : 'rgba(11,122,104,0.1)'; ctx.strokeStyle = cyan; ctx.lineWidth = 1.4;
    roundRect(ctx, 28, 224, 664, 118, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = cyan; ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(id ? 'UMPAN BALIK TERTUTUP (CLOSED-LOOP SAFETY-BY-DESIGN)' : 'CLOSED-LOOP SAFETY-BY-DESIGN FEEDBACK', 46, 250);
    ctx.fillStyle = dark ? '#eef5f1' : '#111915'; ctx.font = '500 12px "Space Grotesk", sans-serif';
    ctx.fillText(id ? 'Jika sekolah mendeteksi status TOLAK (ΔE* > 12), dasbor BGN langsung menelusuri Batch ID:' : 'Whenever a school flags REJECT (ΔE* > 12), BGN traces the Batch ID automatically:', 46, 274);
    ctx.fillStyle = dark ? '#95aba0' : '#44564d';
    ctx.fillText(id ? '1) Apakah bahan baku bermasalah di Cold Hub desa (Lapisan 1)?' : '1) Did raw ingredients degrade at the village Cold Hub (Layer 1)?', 46, 296);
    ctx.fillText(id ? '2) Apakah pelat SSPCM kurang panas saat aktivasi atau kurir terlambat >5 jam (Lapisan 2)?' : '2) Was the SSPCM plate under-recharged or delayed >5 hours in transit (Layer 2)?', 46, 316);
    ctx.fillStyle = dark ? '#95aba0' : '#44564d'; ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(id ? 'LAPISAN 3 HILIR • VERIFIKASI OBJEKTIF TANPA BIAYA PERANGKAT TAMBAHAN (Rp0 APLIKASI)' : 'LAYER 3 DOWNSTREAM • OBJECTIVE VERIFICATION WITH ZERO NEW SCHOOL HARDWARE (Rp0 APP)', 18, h - 14);
  }

  // ------------------------------------------------------------------------
  // 7. MODULE 03: REAL-TIME THERMAL SIMULATOR
  // ------------------------------------------------------------------------
  const simCanvas = document.getElementById('simChartCanvas'), cctx = simCanvas.getContext('2d');
  const simTimeSlider = document.getElementById('simTimeSlider'), simMassSlider = document.getElementById('simMassSlider'), simPlayBtn = document.getElementById('simPlayBtn');
  let simAmb = 28.0, simMass = 3.5, simTime = 4.0, simPlaying = false;
  let simResult = runThermalSim(simAmb, simMass);

  function recomputeSim() { simResult = runThermalSim(simAmb, simMass); updateSimUI(); drawSimChart(); }
  function sampleAt(arr, hr) { return arr[Math.min(arr.length - 1, Math.max(0, Math.round((hr / 6.0) * (arr.length - 1))))]; }

  function updateSimUI() {
    const id = lang === 'id';
    document.getElementById('simTimeVal').textContent = id
      ? `${fmt(simTime, 1)} jam (${Math.round(simTime * 60)} mnt)`
      : `${fmt(simTime, 1)} hrs (${Math.round(simTime * 60)} min)`;
    document.getElementById('simMassVal').textContent = simMass === 3.5
      ? (id ? '3,5 kg (Desain)' : '3.5 kg (Design)')
      : `${fmt(simMass, 1)} kg`;

    const tpp = sampleAt(simResult.T_pp, simTime), tins = sampleAt(simResult.T_ins, simTime), tts = sampleAt(simResult.T_ts, simTime), fl = sampleAt(simResult.fl_ts, simTime) * 100;
    const elPP = document.getElementById('mPP'), elIns = document.getElementById('mIns'), elTS = document.getElementById('mTS'), elLat = document.getElementById('mLatent');

    elPP.textContent = `${fmt(tpp, 1)}°C`; elPP.className = 'readout-val ' + (tpp >= 60 ? 'val-safe' : 'val-danger');
    document.getElementById('mPPNote').textContent = id ? `Aman >60°C hanya ${fmt(simResult.safePP * 60, 0)} menit` : `Safe >60°C for only ${fmt(simResult.safePP * 60, 0)} min`;

    elIns.textContent = `${fmt(tins, 1)}°C`; elIns.className = 'readout-val ' + (tins >= 60 ? 'val-safe' : 'val-warn');
    document.getElementById('mInsNote').textContent = id ? `Aman >60°C hanya ${fmt(simResult.safeIns, 2)} jam` : `Safe >60°C for only ${fmt(simResult.safeIns, 2)} hrs`;

    elTS.textContent = `${fmt(tts, 1)}°C`; elTS.className = 'readout-val ' + (tts >= 60 ? 'val-safe' : (tts >= 55 ? 'val-warn' : 'val-danger'));
    document.getElementById('mTSNote').textContent = id ? `Aman >60°C selama ${fmt(simResult.safeTS, 2)} jam` : `Safe >60°C for ${fmt(simResult.safeTS, 2)} hrs`;

    elLat.textContent = simMass === 0
      ? (id ? '0,0% (Tanpa SSPCM)' : '0.0% (No SSPCM)')
      : (id ? `${fmt(fl, 1)}% tersisa` : `${fmt(fl, 1)}% remaining`);
    document.getElementById('latentBar').style.width = `${Math.max(0, Math.min(100, fl))}%`;
  }

  function drawSimChart() {
    const w = simCanvas.width, h = simCanvas.height, dark = isDark(), id = lang === 'id';
    cctx.clearRect(0, 0, w, h);
    cctx.fillStyle = dark ? '#08100d' : '#faf7f0'; cctx.fillRect(0, 0, w, h);
    const pad = { l: 64, r: 28, t: 34, b: 48 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const minT = 20, maxT = 70, xOf = (hr) => pad.l + (hr / 6.0) * pw, yOf = (temp) => pad.t + (1 - (temp - minT) / (maxT - minT)) * ph;

    cctx.fillStyle = dark ? 'rgba(34, 211, 123, 0.11)' : 'rgba(23, 128, 79, 0.10)';
    cctx.fillRect(pad.l, yOf(70), pw, yOf(60) - yOf(70));
    cctx.fillStyle = dark ? 'rgba(255, 93, 46, 0.08)' : 'rgba(201, 59, 18, 0.06)';
    cctx.fillRect(pad.l, yOf(60), pw, yOf(20) - yOf(60));
    cctx.fillStyle = dark ? 'rgba(255, 93, 46, 0.09)' : 'rgba(201, 59, 18, 0.07)';
    cctx.fillRect(pad.l, yOf(50), pw, yOf(30) - yOf(50));

    cctx.strokeStyle = dark ? 'rgba(164, 212, 190, 0.12)' : 'rgba(17, 36, 26, 0.11)'; cctx.lineWidth = 1;
    cctx.font = '600 11px "JetBrains Mono", monospace'; cctx.fillStyle = dark ? '#95aba0' : '#44564d';
    for (let temp = 20; temp <= 70; temp += 10) {
      const y = yOf(temp); cctx.beginPath(); cctx.moveTo(pad.l, y); cctx.lineTo(w - pad.r, y); cctx.stroke();
      cctx.textAlign = 'right'; cctx.fillText(`${temp}°C`, pad.l - 10, y + 4);
    }
    for (let hr = 0; hr <= 6; hr++) {
      const x = xOf(hr); cctx.beginPath(); cctx.moveTo(x, pad.t); cctx.lineTo(x, h - pad.b); cctx.stroke();
      cctx.textAlign = 'center'; cctx.fillText(id ? `Jam ${hr}` : `Hr ${hr}`, x, h - pad.b + 20);
    }

    cctx.save(); cctx.setLineDash([7, 5]); cctx.strokeStyle = cssVar('--vermilion'); cctx.lineWidth = 2;
    cctx.beginPath(); cctx.moveTo(pad.l, yOf(60)); cctx.lineTo(w - pad.r, yOf(60)); cctx.stroke(); cctx.restore();

    cctx.textAlign = 'left'; cctx.fillStyle = cssVar('--emerald'); cctx.font = '700 11px "JetBrains Mono", monospace';
    cctx.fillText(id ? 'ZONA AMAN HOT-HOLDING (> 60°C) — STANDAR WHO & PERMENKES 2/2023' : 'SAFE HOT-HOLDING ZONE (> 60°C) — WHO & FOOD CODE STANDARD', pad.l + 10, yOf(66.8));
    cctx.fillStyle = cssVar('--vermilion'); cctx.font = '600 10.5px "JetBrains Mono", monospace';
    cctx.fillText(id ? 'ZONA BAHAYA PERTUMBUHAN CEPAT PATOGEN (B. cereus, Salmonella: 30–50°C)' : 'RAPID PATHOGEN GROWTH DANGER ZONE (B. cereus, Salmonella: 30–50°C)', pad.l + 10, yOf(32.5));

    const plotCurve = (arr, color, width, dash = []) => {
      cctx.save(); cctx.setLineDash(dash); cctx.strokeStyle = color; cctx.lineWidth = width; cctx.beginPath();
      for (let i = 0; i < simResult.times.length; i++) {
        const x = xOf(simResult.times[i]), y = yOf(arr[i]);
        if (i === 0) cctx.moveTo(x, y); else cctx.lineTo(x, y);
      }
      cctx.stroke(); cctx.restore();
    };
    plotCurve(simResult.T_pp, cssVar('--vermilion'), 2.4, [4, 4]);
    plotCurve(simResult.T_ins, cssVar('--amber'), 2.6, [8, 4]);
    plotCurve(simResult.T_ts, cssVar('--emerald'), 3.6, []);

    const cx = xOf(simTime);
    cctx.save(); cctx.strokeStyle = dark ? 'rgba(196, 255, 46, 0.7)' : 'rgba(17, 25, 21, 0.55)'; cctx.lineWidth = 1.6;
    cctx.beginPath(); cctx.moveTo(cx, pad.t); cctx.lineTo(cx, h - pad.b); cctx.stroke(); cctx.restore();

    const dot = (val, col) => {
      cctx.beginPath(); cctx.arc(cx, yOf(val), 6, 0, Math.PI * 2); cctx.fillStyle = col; cctx.fill();
      cctx.strokeStyle = dark ? '#08100d' : '#ffffff'; cctx.lineWidth = 2; cctx.stroke();
    };
    dot(sampleAt(simResult.T_pp, simTime), cssVar('--vermilion'));
    dot(sampleAt(simResult.T_ins, simTime), cssVar('--amber'));
    dot(sampleAt(simResult.T_ts, simTime), cssVar('--emerald'));

    const lgX = w - pad.r - 292, lgY = pad.t + 8;
    cctx.fillStyle = dark ? 'rgba(10, 18, 14, 0.88)' : 'rgba(252, 250, 244, 0.92)';
    cctx.strokeStyle = cssVar('--line'); cctx.lineWidth = 1;
    roundRect(cctx, lgX, lgY, 282, 68, 8); cctx.fill(); cctx.stroke();
    const legRow = (dy, col, txt) => {
      cctx.fillStyle = col; cctx.fillRect(lgX + 12, lgY + dy - 5, 16, 4);
      cctx.fillStyle = dark ? '#eef5f1' : '#111915'; cctx.font = '600 10.5px "JetBrains Mono", monospace';
      cctx.textAlign = 'left'; cctx.fillText(txt, lgX + 36, lgY + dy);
    };
    legRow(19, cssVar('--emerald'), `THERMO-SENTRY (${fmt(simMass, 1)} kg SSPCM)`);
    legRow(38, cssVar('--amber'), id ? 'Insulasi Busa 2,5 cm (Tanpa PCM)' : '2.5 cm Foam Box (No PCM)');
    legRow(57, cssVar('--vermilion'), id ? 'Kotak Plastik PP Biasa' : 'Plain PP Plastic Box');
  }

  simTimeSlider.addEventListener('input', () => { simPlaying = false; simPlayBtn.textContent = I18N[lang].btnPlay; simTime = Number(simTimeSlider.value); updateSimUI(); drawSimChart(); });
  simMassSlider.addEventListener('input', () => { simMass = Number(simMassSlider.value); recomputeSim(); });
  document.getElementById('amb28Btn').addEventListener('click', (e) => { simAmb = 28.0; e.target.classList.add('active'); document.getElementById('amb23Btn').classList.remove('active'); recomputeSim(); });
  document.getElementById('amb23Btn').addEventListener('click', (e) => { simAmb = 23.0; e.target.classList.add('active'); document.getElementById('amb28Btn').classList.remove('active'); recomputeSim(); });
  simPlayBtn.addEventListener('click', () => { simPlaying = !simPlaying; if (simPlaying && simTime >= 5.95) simTime = 0; simPlayBtn.textContent = simPlaying ? I18N[lang].btnPause : I18N[lang].btnPlay; });
  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    let csv = lang === 'id' ? 'Jam,PP_Biasa_C,Insulasi_2_5cm_C,THERMO_SENTRY_C,Fasa_Cair_SSPCM_Pct\n' : 'Hour,Plain_PP_C,Foam_2_5cm_C,THERMO_SENTRY_C,SSPCM_Liquid_Frac_Pct\n';
    for (let i = 0; i < simResult.times.length; i += 20) csv += `${simResult.times[i].toFixed(2)},${simResult.T_pp[i].toFixed(2)},${simResult.T_ins[i].toFixed(2)},${simResult.T_ts[i].toFixed(2)},${(simResult.fl_ts[i] * 100).toFixed(1)}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `THERMO-SENTRY_Sim_${simAmb}C_${simMass}kg.csv`; a.click(); URL.revokeObjectURL(url);
  });

  // ------------------------------------------------------------------------
  // 8. MODULE 04: OFFLINE EDGE-CV SMARTPHONE DEMO
  // ------------------------------------------------------------------------
  const cvCanvas = document.getElementById('edgeCvCanvas'), cvCtx = cvCanvas.getContext('2d');
  let cvState = 'fresh', cvLight = 'day';

  const CV_STATES = {
    fresh: {
      deltaNum: 2.84, lab: '[58.4, 12.1, -4.6]', verdictClass: 'safe', trueStrip: '#9b2c4e', pipeClass: '', badgeClass: 'lime', latency: '248 ms', hash: 'e49c8b...71a2',
      id: { decision: 'AMAN', title: 'AMAN — SIAP DIBAGIKAN', action: 'Strip antosianin stabil. Tidak ada indikasi gas pembusukan protein (TVB-N rendah).', pipe4Desc: 'Status AMAN (ΔE* < 5) • makanan layak dibagikan kepada siswa.' },
      en: { decision: 'SAFE', title: 'SAFE — READY TO SERVE', action: 'Anthocyanin strip is stable. No volatile protein spoilage gas (low TVB-N).', pipe4Desc: 'SAFE status (ΔE* < 5) • meal batch cleared for student serving.' }
    },
    warn: {
      deltaNum: 8.42, lab: '[54.1, 2.3, 1.8]', verdictClass: 'warn', trueStrip: '#6e5e7a', pipeClass: 'warn', badgeClass: 'amber', latency: '261 ms', hash: '7b3f19...d40c',
      id: { decision: 'WASPADA', title: 'WASPADA — CEK SUHU & BAU KETAT', action: 'Pergeseran pH awal terdeteksi. Lakukan verifikasi suhu inti & organoleptik sebelum sajian.', pipe4Desc: 'Status WASPADA (5 ≤ ΔE* ≤ 12) • wajib cek suhu & bau manual petugas UKS.' },
      en: { decision: 'CAUTION', title: 'CAUTION — VERIFY TEMP & ODOR', action: 'Early pH shift detected. Require core temperature & organoleptic check before serving.', pipe4Desc: 'CAUTION status (5 ≤ ΔE* ≤ 12) • manual temperature & odor check required.' }
    },
    spoiled: {
      deltaNum: 16.90, lab: '[49.8, -9.4, 8.7]', verdictClass: 'danger', trueStrip: '#5c7c52', pipeClass: 'danger', badgeClass: 'warn', latency: '274 ms', hash: '9c11ae...f82b',
      id: { decision: 'TOLAK', title: 'TOLAK — BLOKIR SAJIAN & ESKALASI', action: 'Indikasi gas amina TVB-N tinggi! Tahan 20 ompreng, simpan sampel, hubungi SPPG.', pipe4Desc: 'Status TOLAK (ΔE* > 12) • blokir batch & kirim peringatan berantai ke BGN.' },
      en: { decision: 'REJECT', title: 'REJECT — BLOCK SERVING & ESCALATE', action: 'High TVB-N spoilage gas detected! Hold all 20 trays, retain sample, alert kitchen.', pipe4Desc: 'REJECT status (ΔE* > 12) • batch locked & hash-signed alert queued for BGN.' }
    }
  };

  const CV_LIGHTS = {
    day: { tint: 'rgba(255, 255, 255, 0)', id: { name: 'Siang Terang (5500K)', raw: 'Foto Mentah (5500K)' }, en: { name: 'Bright Daylight (5500K)', raw: 'Raw Capture (5500K)' } },
    warm: { tint: 'rgba(255, 175, 45, 0.38)', id: { name: 'Lampu Kuning (2700K)', raw: 'Foto Mentah (Bias Kuning!)' }, en: { name: 'Warm Bulb (2700K)', raw: 'Raw Photo (Yellow Bias!)' } },
    dim: { tint: 'rgba(10, 18, 28, 0.52)', id: { name: 'Kelas Redup 3T', raw: 'Foto Mentah (Sangat Gelap!)' }, en: { name: 'Dim Rural Room', raw: 'Raw Photo (Very Dim!)' } }
  };

  function updateEdgeCv() {
    const raw = CV_STATES[cvState], st = raw[lang], lt = CV_LIGHTS[cvLight][lang];
    const deStr = fmt(raw.deltaNum, 2);
    document.getElementById('cvLatency').textContent = (lang === 'id' ? 'LATENSI: ' : 'LATENCY: ') + raw.latency;
    document.getElementById('cvVerdictBox').className = `phone-verdict ${raw.verdictClass}`;
    document.getElementById('cvVerdictTitle').textContent = st.title;
    document.getElementById('cvVerdictAction').textContent = st.action;
    document.getElementById('cvDeltaE').textContent = deStr;
    document.getElementById('pipe4').className = `pipe-step ${raw.pipeClass}`;
    document.getElementById('pipe4Desc').textContent = st.pipe4Desc;
    const p4b = document.getElementById('pipe4Badge'); p4b.className = `badge ${raw.badgeClass}`; p4b.textContent = st.decision;
    document.getElementById('pipe2Desc').textContent = lang === 'id'
      ? `Cahaya "${lt.name}" dinetralkan via 4-patch referensi (galat residu < 2,0 ΔE*).`
      : `"${lt.name}" neutralized via 4 reference patches (residual error < 2.0 ΔE*).`;
    document.getElementById('cvJsonLog').innerHTML = `{
  <span class="jk">"batch_id"</span>: <span class="js">"SPPG-MLG04-20270817-B012"</span>,
  <span class="jk">"school_npsn"</span>: <span class="js">"20533814"</span>,
  <span class="jk">"lighting_calibrated"</span>: <span class="js">"${lt.name}"</span>,
  <span class="jk">"cie_lab"</span>: <span class="jn">${raw.lab}</span>,
  <span class="jk">"delta_e"</span>: <span class="jn">${raw.deltaNum.toFixed(2)}</span>,
  <span class="jk">"decision"</span>: <span class="js">"${st.decision}"</span>,
  <span class="jk">"prev_hash"</span>: <span class="js">"a94f82...c81e"</span>,
  <span class="jk">"entry_hash"</span>: <span class="js">"${raw.hash}"</span>
}`;
    drawEdgeCvCanvas();
  }

  function drawEdgeCvCanvas() {
    const w = cvCanvas.width, h = cvCanvas.height, raw = CV_STATES[cvState], ltRaw = CV_LIGHTS[cvLight], lt = ltRaw[lang];
    const id = lang === 'id', deStr = fmt(raw.deltaNum, 2);
    cvCtx.clearRect(0, 0, w, h); cvCtx.fillStyle = '#07110d'; cvCtx.fillRect(0, 0, w, h);

    const drawCard = (ox, title, applyTint) => {
      cvCtx.fillStyle = '#13201b'; cvCtx.strokeStyle = applyTint ? 'rgba(255, 179, 36, 0.35)' : 'rgba(0, 232, 189, 0.55)'; cvCtx.lineWidth = 1.4;
      roundRect(cvCtx, ox, 14, 232, 200, 10); cvCtx.fill(); cvCtx.stroke();
      cvCtx.fillStyle = applyTint ? '#ffb324' : '#00e8bd'; cvCtx.font = '700 10px "JetBrains Mono", monospace'; cvCtx.fillText(title, ox + 12, 34);
      const cx = ox + 16, cy = 46, cw = 200, ch = 128;
      cvCtx.fillStyle = '#f4f2ec'; roundRect(cvCtx, cx, cy, cw, ch, 6); cvCtx.fill();
      cvCtx.fillStyle = '#111915';
      for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2 === 0 || (r === 0 && c < 3) || (c === 0 && r < 3)) cvCtx.fillRect(cx + 12 + c * 9, cy + 16 + r * 9, 7, 7);
      cvCtx.fillStyle = '#44564d'; cvCtx.font = '700 8px "JetBrains Mono", monospace'; cvCtx.fillText('BATCH B012', cx + 10, cy + 76);
      ['#e53935', '#2e7d32', '#1e88e5', '#212121'].forEach((col, i) => { cvCtx.fillStyle = col; cvCtx.fillRect(cx + 12 + i * 24, cy + 90, 19, 19); });
      cvCtx.fillStyle = '#44564d'; cvCtx.font = '600 7.5px "JetBrains Mono", monospace'; cvCtx.fillText(id ? '4-PATCH KALIBRASI' : '4-PATCH CALIBRATION', cx + 12, cy + 121);
      cvCtx.fillStyle = raw.trueStrip; roundRect(cvCtx, cx + 114, cy + 18, 72, 70, 6); cvCtx.fill();
      cvCtx.strokeStyle = applyTint ? '#ffb324' : '#00e8bd'; cvCtx.lineWidth = 2; cvCtx.stroke();
      cvCtx.fillStyle = '#ffffff'; cvCtx.font = '700 8.5px "JetBrains Mono", monospace'; cvCtx.fillText('ROI STRIP', cx + 124, cy + 56);
      if (applyTint && cvLight !== 'day') { cvCtx.fillStyle = ltRaw.tint; roundRect(cvCtx, cx, cy, cw, ch, 6); cvCtx.fill(); }
      cvCtx.fillStyle = '#95aba0'; cvCtx.font = '600 9px "JetBrains Mono", monospace';
      cvCtx.fillText(applyTint ? (id ? 'Sebelum koreksi affine' : 'Before affine correction') : (id ? `Terkalibrasi • ΔE* = ${deStr}` : `Calibrated • ΔE* = ${deStr}`), ox + 14, 196);
    };
    drawCard(14, lt.raw, true);
    drawCard(274, id ? 'Hasil Koreksi 4-Patch' : '4-Patch Calibrated Result', false);
    cvCtx.fillStyle = '#c4ff2e'; cvCtx.font = '700 18px "JetBrains Mono", monospace'; cvCtx.fillText('→', 250, 120);
  }

  document.querySelectorAll('[data-cv-state]').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-cv-state]').forEach((b) => b.classList.remove('active')); btn.classList.add('active');
    cvState = btn.getAttribute('data-cv-state'); updateEdgeCv();
  }));
  document.querySelectorAll('[data-cv-light]').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-cv-light]').forEach((b) => b.classList.remove('active')); btn.classList.add('active');
    cvLight = btn.getAttribute('data-cv-light'); updateEdgeCv();
  }));

  // ------------------------------------------------------------------------
  // 9. MODULE 05: ECONOMICS & COLD HUB FINANCIAL SIMULATOR
  // ------------------------------------------------------------------------
  const sppgSlider = document.getElementById('sppgPorsiSlider');
  let activeFin = 'blended';

  function updateSavings() {
    const porsi = Number(sppgSlider.value);
    const id = lang === 'id';
    document.getElementById('sppgPorsiVal').textContent = id
      ? `${porsi.toLocaleString('id-ID')} porsi / hari`
      : `${porsi.toLocaleString('en-US')} meals / day`;
    const ann = porsi * 220;
    document.getElementById('saveTruck').textContent = id ? `Rp${fmt((ann * 668) / 1e6, 1)} juta` : `Rp${fmt((ann * 668) / 1e6, 1)}M`;
    document.getElementById('saveIot').textContent = id ? `Rp${fmt((ann * 233) / 1e6, 1)} juta` : `Rp${fmt((ann * 233) / 1e6, 1)}M`;
  }
  sppgSlider.addEventListener('input', updateSavings);

  const FIN_SCENARIOS = {
    blended: {
      dscrClass: 'val-safe', farmer: 'Rp87.750.000', debt: '(Rp42.710.000)', net: 'Rp35.290.000',
      id: { dscr: '1,83× (Sangat Layak)', payback: '2,37 tahun', surplus: 'Rp35,29 juta', fiveYr: 'Rp219,16 jt' },
      en: { dscr: '1.83× (Highly Viable)', payback: '2.37 yrs', surplus: 'Rp35.29M', fiveYr: 'Rp219.16M' }
    },
    base: {
      dscrClass: 'val-safe', farmer: 'Rp87.750.000', debt: '(Rp53.390.000)', net: 'Rp24.610.000',
      id: { dscr: '1,46× (Layak)', payback: '2,37 tahun', surplus: 'Rp24,61 juta', fiveYr: 'Rp176,44 jt' },
      en: { dscr: '1.46× (Bankable)', payback: '2.37 yrs', surplus: 'Rp24.61M', fiveYr: 'Rp176.44M' }
    },
    stress: {
      dscrClass: 'val-warn', farmer: 'Rp61.425.000', debt: '(Rp42.710.000)', net: 'Rp8.965.000',
      id: { dscr: '1,21× (Tahan Guncangan)', payback: '3,58 tahun (<4 thn)', surplus: 'Rp8,97 juta', fiveYr: 'Rp87,54 jt' },
      en: { dscr: '1.21× (Resilient)', payback: '3.58 yrs (<4 yrs)', surplus: 'Rp8.97M', fiveYr: 'Rp87.54M' }
    }
  };

  function updateFinUI() {
    const raw = FIN_SCENARIOS[activeFin], f = raw[lang];
    const dEl = document.getElementById('finDscr');
    dEl.textContent = f.dscr; dEl.className = 'readout-val ' + raw.dscrClass;
    document.getElementById('finPayback').textContent = f.payback;
    document.getElementById('finSurplus').textContent = f.surplus;
    document.getElementById('finFarmer').textContent = raw.farmer;
    document.getElementById('finDebt').textContent = raw.debt;
    document.getElementById('finNet').textContent = raw.net;
    document.getElementById('fin5y').textContent = f.fiveYr;
  }

  document.querySelectorAll('[data-fin]').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-fin]').forEach((b) => b.classList.remove('active')); btn.classList.add('active');
    activeFin = btn.getAttribute('data-fin'); updateFinUI();
  }));

  // ------------------------------------------------------------------------
  // 10. MODULE 06: FAQ & FLOATING THERMO-SCOPE
  // ------------------------------------------------------------------------
  document.querySelectorAll('#faqGrid .faq-btn').forEach((btn) => btn.addEventListener('click', () => btn.closest('.faq-item').classList.toggle('open')));

  const scopeDock = document.getElementById('scopeDock'), scopeCanvas = document.getElementById('scopeCanvas'), scCtx = scopeCanvas.getContext('2d');
  let scopeMode = 'ts28';
  document.getElementById('scopeToggle').addEventListener('click', () => {
    scopeDock.classList.toggle('collapsed');
    document.getElementById('scopeCollapseIcon').textContent = scopeDock.classList.contains('collapsed') ? '+' : '−';
  });
  document.querySelectorAll('[data-scope]').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-scope]').forEach((b) => b.classList.remove('active')); btn.classList.add('active');
    scopeMode = btn.getAttribute('data-scope');
  }));

  function drawScope() {
    if (scopeDock.classList.contains('collapsed')) return;
    const w = scopeCanvas.width, h = scopeCanvas.height, id = lang === 'id';
    scCtx.fillStyle = '#030907'; scCtx.fillRect(0, 0, w, h);
    scCtx.strokeStyle = 'rgba(0, 232, 189, 0.12)'; scCtx.lineWidth = 1;
    scCtx.beginPath(); scCtx.moveTo(0, h * 0.42); scCtx.lineTo(w, h * 0.42); scCtx.stroke();
    scCtx.fillStyle = 'rgba(255, 93, 46, 0.75)'; scCtx.font = '700 8px "JetBrains Mono", monospace'; scCtx.fillText('60°C', 4, h * 0.42 - 3);
    scCtx.strokeStyle = scopeMode === 'pp' ? '#ff5d2e' : (scopeMode === 'ts23' ? '#00e8bd' : '#c4ff2e'); scCtx.lineWidth = 2; scCtx.beginPath();
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const yNorm = scopeMode === 'pp' ? 0.25 + 0.6 * (1 - Math.exp(-t * 4.2)) + 0.02 * Math.sin(x * 0.25 + animTick * 0.15)
        : scopeMode === 'ts23' ? 0.25 + 0.13 * t + (t > 0.72 ? (t - 0.72) * 0.65 : 0) + 0.015 * Math.sin(x * 0.16 + animTick * 0.1)
          : 0.25 + 0.1 * t + (t > 0.85 ? (t - 0.85) * 0.4 : 0) + 0.015 * Math.sin(x * 0.14 + animTick * 0.08);
      const y = Math.min(h - 6, Math.max(8, yNorm * h));
      if (x === 0) scCtx.moveTo(x, y); else scCtx.lineTo(x, y);
    }
    scCtx.stroke();
    scCtx.fillStyle = '#eef5f1'; scCtx.font = '700 8.5px "JetBrains Mono", monospace'; scCtx.textAlign = 'right';
    const txt = scopeMode === 'pp' ? (id ? '32,3°C • BAHAYA' : '32.3°C • DANGER')
      : (scopeMode === 'ts23' ? (id ? '60,2°C • 4,32j' : '60.2°C • 4.32h') : (id ? '60,5°C • 5,12j' : '60.5°C • 5.12h'));
    scCtx.fillText(txt, w - 5, 13);
    scCtx.textAlign = 'left';
  }

  // ------------------------------------------------------------------------
  // 11. ANIMATION LOOP & BOOTSTRAP
  // ------------------------------------------------------------------------
  function redrawAllCanvases() { updateHeroReadouts(); drawHeroCanvas(); drawStudioCanvas(); drawSimChart(); drawEdgeCvCanvas(); }
  function frame(now) {
    animTick += 1;
    drawCursorTrail(now);
    drawHeroCanvas();
    drawScope();
    if (autoExplode && activeLayer === 2) {
      explodePct = Math.round(50 + 50 * Math.sin(animTick * 0.035));
      explodeSlider.value = String(explodePct); explodeVal.textContent = `${explodePct}%`;
      updateExplodePresetBtns(explodePct);
      if (window.TS3D) window.TS3D.setExplode(explodePct);
      drawStudioCanvas();
    }
    if (simPlaying) {
      simTime += 0.025;
      if (simTime >= 6.0) { simTime = 6.0; simPlaying = false; simPlayBtn.textContent = I18N[lang].btnPlay; }
      simTimeSlider.value = simTime.toFixed(1); updateSimUI(); drawSimChart();
    }
    requestAnimationFrame(frame);
  }

  applyStaticI18n();
  updateHeroReadouts();
  updateInspector();
  syncLayerUI();
  updateSimUI();
  updateEdgeCv();
  updateSavings();
  updateFinUI();
  redrawAllCanvases();
  requestAnimationFrame(frame);
})();
