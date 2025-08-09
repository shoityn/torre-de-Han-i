// script.js — versão simplificada sem navegação por tempo, mensagens ajustadas,
// discos alternando entre #24c8ff (topo/menores) e #3200fc (baixo/maiores).

const inputN = document.getElementById('n-discs');
const inputSpeed = document.getElementById('speed');
const btnCalc = document.getElementById('btn-calc');
const btnSolve = document.getElementById('btn-solve');

const minMovesEl = document.getElementById('min-moves');
const currMoveEl = document.getElementById('current-move');
const estTimeEl = document.getElementById('est-time');
const noteEl = document.getElementById('note');

const towers = [
  document.getElementById('tower-0'),
  document.getElementById('tower-1'),
  document.getElementById('tower-2'),
];
const towersContainer = document.getElementById('towers-container');

let nDisks = 0;
let totalMovesBI = 0n;

// animação baseada em tempo (requestAnimationFrame)
let rafId = null;
let startMs = 0;
let lastRenderedMovesBI = -1n;
let animating = false;


const DISK_HEIGHT = 24;
const DISK_MARGIN = 6;
const DISK_WIDTH_UNIT = 18;
const MIN_TOWER_HEIGHT = 120;

const TOP_COLOR = '#24c8ff';   
const BOTTOM_COLOR = '#3200fc'; 

/* utilidades */
function formatNumberForBR(x){
  const s = (typeof x === 'bigint') ? x.toString() : String(x);
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}


function parseAndClampSpeed(s){
  let v = parseFloat(s);
  if (isNaN(v) || v <= 0) v = 1;
  if (v > 100) {
    noteEl.textContent = 'Velocidade muito alta — limitando a 100x.';
    return 100;
  } else {
    noteEl.textContent = '';
    return v;
  }
}

function speedToFraction(speedStr){
  if (typeof speedStr !== 'string') speedStr = String(speedStr);
  if (speedStr.indexOf('e') !== -1 || speedStr.indexOf('E') !== -1) {
    const f = parseFloat(speedStr) || 1;
    return { p: BigInt(Math.round(f * 1000)), q: 1000n };
  }
  const parts = speedStr.split('.');
  if (parts.length === 1) {
    return { p: BigInt(parts[0]), q: 1n };
  }
  const intPart = parts[0] || '0';
  const fracPart = parts[1] || '0';
  const q = 10n ** BigInt(fracPart.length);
  const p = BigInt(intPart) * q + BigInt(fracPart);
  const gg = gcdBigInt(p,q);
  return { p: p/gg, q: q/gg };
}
function gcdBigInt(a,b){ a = (a>=0n)?a:-a; b = (b>=0n)?b:-b; while (b!==0n){ const r=a%b; a=b; b=r; } return a; }

function estimateSecondsBigInt(totalMovesBI, speedStr){
  const { p, q } = speedToFraction(speedStr);
  if (p === 0n) return 0n;
  return (totalMovesBI * q + (p - 1n)) / p;
}

function formatSecondsBigInt(secBI){
  const secInMinute = 60n;
  const secInHour = 3600n;
  const secInDay = 86400n;
  const secInMonth = 2592000n;
  const secInYear = 31536000n;

  let rem = secBI;
  const years = rem / secInYear; rem %= secInYear;
  const months = rem / secInMonth; rem %= secInMonth;
  const days = rem / secInDay; rem %= secInDay;
  const hours = rem / secInHour; rem %= secInHour;
  const minutes = rem / secInMinute; rem %= secInMinute;
  const seconds = rem;

  const parts = [];
  if (years > 0n) parts.push(`${years.toString()}a`);
  if (months > 0n) parts.push(`${months.toString()}mês`);
  if (days > 0n) parts.push(`${days.toString()}d`);
  if (hours > 0n) parts.push(`${hours.toString()}h`);
  if (minutes > 0n) parts.push(`${minutes.toString()}m`);
  if (seconds > 0n || parts.length === 0) parts.push(`${seconds.toString()}s`);
  return parts.join(' ');
}

function computePositions(n, mBI, from, to, aux, positions){
  if (n === 0) return;
  const one = 1n;
  const L = (1n << BigInt(n - 1)) - 1n;
  if (mBI === 0n) {
    for (let i=1;i<=n;i++) positions[i]=from;
    return;
  }
  if (mBI <= L) {
    positions[n] = from;
    computePositions(n-1, mBI, from, aux, to, positions);
    return;
  }
  if (mBI === L + one) {
    positions[n] = to;
    computePositions(n-1, L, from, aux, to, positions);
    return;
  }
  positions[n] = to;
  computePositions(n-1, mBI - (L + one), aux, to, from, positions);
}

function renderPositions(n, positions){
  for (let i=n;i>=1;i--) {
    let el = document.querySelector(`.disk[data-size="${i}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'disk';
      el.dataset.size = i;
      el.style.width = `${30 + i * DISK_WIDTH_UNIT}px`;
      el.style.height = `${DISK_HEIGHT}px`;
      el.style.marginBottom = `${DISK_MARGIN}px`;
      el.style.backgroundColor = (i % 2 === 1) ? TOP_COLOR : BOTTOM_COLOR;
      towers[0].appendChild(el);
    } else {
      el.style.width = `${30 + i * DISK_WIDTH_UNIT}px`;
      el.style.backgroundColor = (i % 2 === 1) ? TOP_COLOR : BOTTOM_COLOR;
    }
  }

  for (let i=n;i>=1;i--) {
    const dest = towers[positions[i]];
    const el = document.querySelector(`.disk[data-size="${i}"]`);
    if (!el) continue;
    if (el.parentElement !== dest) dest.appendChild(el);
  }
}

function startAnimation(speedFloat){
  if (animating) return;
  let speed = parseAndClampSpeed(String(speedFloat));
  startMs = performance.now();
  lastRenderedMovesBI = -1n;
  animating = true;
  btnSolve.disabled = true;
  noteEl.textContent = 'Executando...';

  function frame(now){
    if (!animating) return;
    const elapsedSec = (now - startMs) / 1000.0;
    let desiredMovesFloat = Math.floor(elapsedSec * speed);
    let desiredMovesBI = BigInt(desiredMovesFloat);
    if (desiredMovesBI > totalMovesBI) desiredMovesBI = totalMovesBI;

    if (desiredMovesBI !== lastRenderedMovesBI) {
      const positions = new Array(nDisks+1);
      computePositions(nDisks, desiredMovesBI, 0, 2, 1, positions);
      renderPositions(nDisks, positions);
      currMoveEl.textContent = formatNumberForBR(desiredMovesBI);
      lastRenderedMovesBI = desiredMovesBI;
    }

    if (desiredMovesBI >= totalMovesBI) {
      animating = false;
      noteEl.textContent = 'Concluído';
      btnSolve.disabled = false;
      return;
    }
    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);
}

function stopAnimation(){
  if (!animating) return;
  animating = false;
  if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  noteEl.textContent = 'Pausado';
  btnSolve.disabled = false;
}

btnCalc.addEventListener('click', () => {
  stopAnimation();

  const n = parseInt(inputN.value, 10);
  if (isNaN(n) || n < 1 || n > 64) {
    alert('Escolha um número válido de discos entre 1 e 64.');
    return;
  }
  nDisks = n;
  totalMovesBI = (1n << BigInt(n)) - 1n;

  const blockHeight = DISK_HEIGHT + DISK_MARGIN;
  const requiredTowerHeight = Math.max(MIN_TOWER_HEIGHT, n * blockHeight + 12);
  towers.forEach(t => { t.style.height = `${requiredTowerHeight}px`; });
  towersContainer.style.height = `${Math.max(requiredTowerHeight + 100, 300)}px`;

  towers.forEach(t => t.innerHTML = '');
  for (let i=n;i>=1;i--) {
    const disk = document.createElement('div');
    disk.className = 'disk';
    disk.dataset.size = i;
    disk.style.width = `${30 + i * DISK_WIDTH_UNIT}px`;
    disk.style.height = `${DISK_HEIGHT}px`;
    disk.style.marginBottom = `${DISK_MARGIN}px`;
    disk.style.backgroundColor = (i % 2 === 1) ? TOP_COLOR : BOTTOM_COLOR;
    towers[0].appendChild(disk);
  }

  minMovesEl.textContent = formatNumberForBR(totalMovesBI);
  currMoveEl.textContent = formatNumberForBR(0);

  // estimativa baseada na velocidade atual
  const speedVal = parseAndClampSpeed(inputSpeed.value);
  const secsBI = estimateSecondsBigInt(totalMovesBI, String(speedVal));
  estTimeEl.textContent = formatSecondsBigInt(secsBI);

  noteEl.textContent = totalMovesBI > (1n << 40n) ? 'Observação: número muito grande — a animação mostra estado por tempo para evitar travamentos.' : '';
  btnSolve.disabled = false;
});

btnSolve.addEventListener('click', () => {
  if (nDisks <= 0) return;
  const sp = parseAndClampSpeed(inputSpeed.value);
  startAnimation(sp);
});

inputSpeed.addEventListener('input', () => {
  const newSpeed = parseAndClampSpeed(inputSpeed.value);
  if (!animating && totalMovesBI > 0n) {
    const secsBI = estimateSecondsBigInt(totalMovesBI, String(newSpeed));
    estTimeEl.textContent = formatSecondsBigInt(secsBI);
  } else if (animating) {
    // rebase startMs to preserve continuity: moves_done / newSpeed = elapsed
    const doneBI = lastRenderedMovesBI >= 0n ? lastRenderedMovesBI : 0n;
    const doneNum = Number(doneBI.toString()); // approximate timeline
    const now = performance.now();
    const newStartMs = now - (doneNum / newSpeed) * 1000;
    startMs = newStartMs;
  }
});
