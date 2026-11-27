const WALLET_ADDRESS = "9K5Rox71nezpeAbbEYtt4m9t9Dvd7vH5nvJDLVwfgFLN";
const TOKEN_MINT = "4VB7vY2ozSccope2FXDhXsmxjspEgeWPHYshwXibBAGS";
const USDC_ATA = "H4GHwSjzVeSqPnQCnJ7pwqof46EwDsn4fcXrzfGQvLVA";
const USDT_ATA = "GE2vUE6jrCabQv4QPRqSVvYzwzvAzcJ37SUoBp1K1oL1";
const TARGET_USD = 500;

const RPC_ENDPOINTS = [
  { name: "publicnode", url: "https://solana-rpc.publicnode.com" }
];

const BASELINE_SNAPSHOT = {
  sol: 0.07964964,
  usdc: 26.380349,
  usdt: 0,
  spotUsd: 73.48,
  note: "Cached Mainnet Snapshot (RPC rate-limited or offline)"
};

const els = {
  rpcPill: document.getElementById("rpc-pill"),
  rpcPillText: document.getElementById("rpc-pill-text"),
  rpcEndpointLabel: document.getElementById("rpc-endpoint-label"),
  refreshBtn: document.getElementById("refresh-btn"),
  copyWalletBtn: document.getElementById("copy-wallet-btn"),
  totalUsd: document.getElementById("total-usd"),
  spotBadge: document.getElementById("spot-badge"),
  syncMeta: document.getElementById("sync-meta"),
  goalFraction: document.getElementById("goal-fraction"),
  goalTrack: document.getElementById("goal-track"),
  goalFill: document.getElementById("goal-fill"),
  goalPct: document.getElementById("goal-pct"),
  goalRemaining: document.getElementById("goal-remaining"),
  solBalance: document.getElementById("sol-balance"),
  solUsd: document.getElementById("sol-usd"),
  usdcBalance: document.getElementById("usdc-balance"),
  usdcUsd: document.getElementById("usdc-usd"),
  usdtBalance: document.getElementById("usdt-balance"),
  usdtUsd: document.getElementById("usdt-usd"),
  txList: document.getElementById("tx-list")
};

function safeNumber(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function fmtUsd(v) {
  const n = safeNumber(v, 0);
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtToken(v, digits = 4) {
  const n = safeNumber(v, 0);
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function shortSig(sig) {
  if (!sig || typeof sig !== "string") return "unknown";
  if (sig.length <= 16) return sig;
  return `${sig.slice(0, 8)}...${sig.slice(-8)}`;
}

function formatBlockTime(blockTime) {
  if (!Number.isFinite(Number(blockTime)) || Number(blockTime) <= 0) {
    return "Pending timestamp";
  }
  const d = new Date(Number(blockTime) * 1000);
  return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

async function rpcPost(url, method, params, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    if (payload.error) throw new Error(payload.error.message || "RPC error");
    return payload.result;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSolPriceUsd() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd",
      { signal: controller.signal }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const price = safeNumber(data?.solana?.usd, NaN);
    if (Number.isFinite(price) && price > 0) {
      return { price, live: true };
    }
  } catch {
    // fallback handled below
  } finally {
    clearTimeout(timer);
  }
  return { price: BASELINE_SNAPSHOT.spotUsd, live: false };
}

async function fetchMainnetState() {
  let lastError = null;
  for (const ep of RPC_ENDPOINTS) {
    try {
      const [balRes, tokRes, sigRes] = await Promise.all([
        rpcPost(ep.url, "getBalance", [WALLET_ADDRESS, { commitment: "confirmed" }]),
        rpcPost(ep.url, "getMultipleAccounts", [
          [USDC_ATA, USDT_ATA],
          { encoding: "jsonParsed", commitment: "confirmed" }
        ]),
        rpcPost(ep.url, "getSignaturesForAddress", [
          WALLET_ADDRESS,
          { limit: 8, commitment: "confirmed" }
        ])
      ]);

      const lamports = safeNumber(balRes?.value, 0);
      const sol = lamports / 1e9;
      const tokenVal = (acc) => {
        const ta = acc?.data?.parsed?.info?.tokenAmount;
        return ta ? safeNumber(ta.uiAmountString ?? ta.uiAmount, 0) : 0;
      };
      const accounts = Array.isArray(tokRes?.value) ? tokRes.value : [];
      const usdc = tokenVal(accounts[0]);
      const usdt = tokenVal(accounts[1]);

      const sigs = Array.isArray(sigRes) ? sigRes : [];
      return { live: true, endpoint: ep.name, sol, usdc, usdt, sigs };
    } catch (err) {
      lastError = err;
    }
  }
  return {
    live: false,
    endpoint: "snapshot-fallback",
    sol: BASELINE_SNAPSHOT.sol,
    usdc: BASELINE_SNAPSHOT.usdc,
    usdt: BASELINE_SNAPSHOT.usdt,
    sigs: [],
    error: lastError ? String(lastError.message || lastError) : "Unavailable"
  };
}

function renderTransactions(sigs, isLive) {
  els.txList.innerHTML = "";
  if (!Array.isArray(sigs) || sigs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "tx-empty";
    empty.textContent = isLive
      ? "No recent transactions returned for this address."
      : "Live RPC signature feed temporarily unavailable — view full transaction history on Solscan.";
    els.txList.appendChild(empty);
    return;
  }

  for (const item of sigs.slice(0, 8)) {
    const sig = String(item?.signature || "");
    const row = document.createElement("div");
    row.className = "tx-row";

    const link = document.createElement("a");
    link.className = "tx-sig";
    link.href = `https://solscan.io/tx/${encodeURIComponent(sig)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = `${shortSig(sig)} ↗`;

    const timeSpan = document.createElement("span");
    timeSpan.className = "tx-time";
    const slotText = Number.isFinite(Number(item?.slot)) ? `Slot ${Number(item.slot).toLocaleString("en-US")}` : "Slot --";
    timeSpan.textContent = `${formatBlockTime(item?.blockTime)} · ${slotText}`;

    const badge = document.createElement("span");
    const hasErr = Boolean(item?.err);
    badge.className = `tx-state${hasErr ? " is-err" : ""}`;
    badge.textContent = hasErr ? "Failed" : "Confirmed";

    row.appendChild(link);
    row.appendChild(timeSpan);
    row.appendChild(badge);
    els.txList.appendChild(row);
  }
}

async function syncTelemetry() {
  els.refreshBtn.disabled = true;
  els.rpcPill.className = "status-pill is-loading";
  els.rpcPillText.textContent = "Syncing Mainnet";

  const [chain, spot] = await Promise.all([fetchMainnetState(), fetchSolPriceUsd()]);

  const solValUsd = chain.sol * spot.price;
  const totalUsd = solValUsd + chain.usdc + chain.usdt;
  const pctRaw = Math.max(0, Math.min(100, (totalUsd / TARGET_USD) * 100));
  const remainingUsd = Math.max(0, TARGET_USD - totalUsd);

  els.totalUsd.textContent = fmtUsd(totalUsd);
  els.spotBadge.textContent = `SOL ${spot.live ? "Live" : "Cached"} ${fmtUsd(spot.price)}`;

  els.solBalance.textContent = fmtToken(chain.sol, 6);
  els.solUsd.textContent = `${fmtUsd(solValUsd)} USD`;

  els.usdcBalance.textContent = fmtToken(chain.usdc, 4);
  els.usdcUsd.textContent = `${fmtUsd(chain.usdc)} USD`;

  els.usdtBalance.textContent = fmtToken(chain.usdt, 4);
  els.usdtUsd.textContent = `${fmtUsd(chain.usdt)} USD`;

  els.goalFraction.textContent = `${fmtUsd(totalUsd)} / ${fmtUsd(TARGET_USD)} USDT Eq.`;
  els.goalFill.style.width = `${Math.max(2, pctRaw).toFixed(1)}%`;
  els.goalTrack.setAttribute("aria-valuenow", totalUsd.toFixed(2));
  els.goalPct.textContent = `${pctRaw.toFixed(1)}% complete`;
  els.goalRemaining.textContent = `${fmtUsd(remainingUsd)} remaining`;

  const stamp = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
  if (chain.live) {
    els.rpcPill.className = "status-pill is-live";
    els.rpcPillText.textContent = "Mainnet Live";
    els.rpcEndpointLabel.textContent = `Endpoint: ${chain.endpoint}`;
    els.syncMeta.textContent = `Updated ${stamp} directly from Solana mainnet JSON-RPC.`;
  } else {
    els.rpcPill.className = "status-pill is-fallback";
    els.rpcPillText.textContent = "Cached Snapshot";
    els.rpcEndpointLabel.textContent = "Endpoint: fallback snapshot";
    els.syncMeta.textContent = `${BASELINE_SNAPSHOT.note} · Checked ${stamp}`;
  }

  renderTransactions(chain.sigs, chain.live);
  els.refreshBtn.disabled = false;
}

function initLunarBackdrop() {
  const canvas = document.getElementById("lunar-canvas");
  if (!canvas) return;

  let pointerX = 0.5;
  let pointerY = 0.45;
  window.addEventListener("pointermove", (e) => {
    if (window.innerWidth > 0 && window.innerHeight > 0) {
      pointerX = e.clientX / window.innerWidth;
      pointerY = e.clientY / window.innerHeight;
    }
  });

  const gl = canvas.getContext("webgl", { antialias: true, alpha: false, powerPreference: "low-power" });
  if (gl) {
    const vertSrc = `
      attribute vec2 a_pos;
      void main() {
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;
    const fragSrc = `
      precision highp float;
      uniform vec2 u_res;
      uniform float u_time;
      uniform vec2 u_mouse;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res.xy;
        float aspect = u_res.x / max(u_res.y, 1.0);
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

        vec2 center = vec2(0.42 * aspect * 0.48, 0.16) + (u_mouse - 0.5) * vec2(0.03, -0.03);
        vec2 d = p - center;
        float r = length(d);

        // Cosmic background gradient
        vec3 col = mix(vec3(0.018, 0.028, 0.062), vec3(0.032, 0.058, 0.125), 1.0 - uv.y * 0.85);
        col += vec3(0.04, 0.12, 0.22) * exp(-r * 2.6);

        // Crescent moon via two offset circles
        float outerMoon = smoothstep(0.205, 0.197, r);
        float shadowDisk = smoothstep(0.185, 0.175, length(d - vec2(-0.075, 0.038)));
        float crescent = clamp(outerMoon - shadowDisk, 0.0, 1.0);
        vec3 moonTint = mix(vec3(0.62, 0.90, 1.00), vec3(0.98, 0.78, 0.45), clamp((d.y + 0.2) * 2.2, 0.0, 1.0));
        col += moonTint * crescent * 0.85;
        col += vec3(0.45, 0.82, 0.98) * exp(-abs(r - 0.202) * 34.0) * 0.28;

        // Precision orbital telemetry rings
        float ang = atan(d.y, d.x);
        float ring1 = smoothstep(0.0028, 0.0005, abs(r - 0.34)) * (0.45 + 0.55 * sin(ang * 2.0 + u_time * 0.35));
        float ring2 = smoothstep(0.0022, 0.0004, abs(r - 0.49)) * (0.35 + 0.65 * cos(ang * 3.0 - u_time * 0.22));
        col += vec3(0.62, 0.91, 1.00) * ring1 * 0.32;
        col += vec3(0.96, 0.72, 0.39) * ring2 * 0.22;

        // Subtle starfield
        vec2 grid = floor(uv * vec2(120.0 * aspect, 120.0));
        vec2 f = fract(uv * vec2(120.0 * aspect, 120.0)) - 0.5;
        float h = hash(grid);
        if (h > 0.988) {
          float twinkle = 0.55 + 0.45 * sin(u_time * (1.2 + h * 3.0) + h * 60.0);
          float star = smoothstep(0.28, 0.02, length(f)) * twinkle;
          col += vec3(0.78, 0.93, 1.0) * star * 0.85;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };

    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (vs && fs) {
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const aPos = gl.getAttribLocation(prog, "a_pos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        const uRes = gl.getUniformLocation(prog, "u_res");
        const uTime = gl.getUniformLocation(prog, "u_time");
        const uMouse = gl.getUniformLocation(prog, "u_mouse");

        const resize = () => {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
          canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
          gl.viewport(0, 0, canvas.width, canvas.height);
        };
        resize();
        window.addEventListener("resize", resize);

        const start = performance.now();
        const frame = (now) => {
          gl.uniform2f(uRes, canvas.width, canvas.height);
          gl.uniform1f(uTime, (now - start) * 0.001);
          gl.uniform2f(uMouse, pointerX, pointerY);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
        return;
      }
    }
  }

  // Graceful Canvas 2D fallback
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const draw2d = () => {
    const w = (canvas.width = window.innerWidth || 1280);
    const h = (canvas.height = window.innerHeight || 720);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#050811");
    g.addColorStop(1, "#0b152a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.76;
    const cy = h * 0.24;
    const r = Math.min(w, h) * 0.14;
    ctx.strokeStyle = "rgba(158, 231, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#9ee7ff";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#080f20";
    ctx.beginPath();
    ctx.arc(cx - r * 0.34, cy - r * 0.16, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
  };
  draw2d();
  window.addEventListener("resize", draw2d);
}

els.copyWalletBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(WALLET_ADDRESS);
    const prev = els.copyWalletBtn.textContent;
    els.copyWalletBtn.textContent = "Copied!";
    setTimeout(() => {
      els.copyWalletBtn.textContent = prev;
    }, 1500);
  } catch {
    els.copyWalletBtn.textContent = "Copy manually";
  }
});

const copyMintBtn = document.getElementById("copy-mint-btn");
if (copyMintBtn) {
  copyMintBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(TOKEN_MINT);
      const prev = copyMintBtn.textContent;
      copyMintBtn.textContent = "Copied!";
      setTimeout(() => {
        copyMintBtn.textContent = prev;
      }, 1500);
    } catch {
      copyMintBtn.textContent = "Copy manually";
    }
  });
}

els.refreshBtn.addEventListener("click", () => {
  syncTelemetry();
});

initLunarBackdrop();
syncTelemetry();
