const session = requireSession();
if (session) {
  document.getElementById('greeting').textContent = 'Hola, ' + session.nombre;
  if (session.rol === 'admin') document.getElementById('adminLink').classList.remove('hidden');
}
document.getElementById('logoutBtn').addEventListener('click', () => { clearSession(); window.location.href = 'login.html'; });
document.getElementById('dateLine').textContent = new Date().toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' });

const entryDateInput = document.getElementById('entryDate');
entryDateInput.value = todayISO();
document.getElementById('setTodayBtn').addEventListener('click', () => { entryDateInput.value = todayISO(); });

function buildScale(container) {
  const max = parseInt(container.dataset.max, 10);
  const hiddenInput = document.getElementById(container.dataset.target);
  for (let i = 1; i <= max; i++) {
    const btn = document.createElement('button');
    btn.className = 'scale-btn'; btn.type = 'button'; btn.textContent = i;
    btn.addEventListener('click', () => {
      container.querySelectorAll('.scale-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); hiddenInput.value = i;
    });
    container.appendChild(btn);
  }
}
document.querySelectorAll('.scale').forEach(buildScale);

function wireToggle(id, onSelect) {
  const group = document.getElementById(id);
  let value = null;
  group.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      group.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); value = btn.dataset.value;
      if (onSelect) onSelect(value);
    });
  });
  return { get: () => value };
}

const trainingDetails = document.getElementById('trainingDetails');
const trained = wireToggle('trainedToggle', v => trainingDetails.classList.toggle('hidden', v !== 'si'));
const reading = wireToggle('readingToggle');
const stretch = wireToggle('stretchToggle');

let trainingType = null;
document.getElementById('typeChips').querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#typeChips .chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active'); trainingType = chip.dataset.value;
  });
});

document.getElementById('submitCheckin').addEventListener('click', async () => {
  const sleep = parseInt(document.getElementById('sleepValue').value, 10);
  const feedback = document.getElementById('checkinFeedback');
  if (!sleep) { feedback.textContent = 'selecciona tu calidad de sueño'; feedback.className = 'feedback err'; return; }
  feedback.textContent = 'guardando…'; feedback.className = 'feedback';
  const res = await api('checkin', { date: entryDateInput.value, sleep });
  if (res.ok) { feedback.textContent = '✓ registrado para ' + entryDateInput.value; feedback.className = 'feedback ok'; loadDashboard(); }
  else { feedback.textContent = '✗ ' + (res.error || 'error'); feedback.className = 'feedback err'; }
});

document.getElementById('submitCheckout').addEventListener('click', async () => {
  const feedback = document.getElementById('checkoutFeedback');
  const fatigue = document.getElementById('fatigueValue').value;
  const minutes = document.getElementById('minutesInput').value;
  const feeling = document.getElementById('feelingValue').value;
  const trainedValue = trained.get(); const readingValue = reading.get(); const stretchValue = stretch.get();
  if (trainedValue === null) { feedback.textContent = 'indica si entrenaste hoy'; feedback.className = 'feedback err'; return; }
  if (trainedValue === 'si' && (!trainingType || !minutes)) { feedback.textContent = 'completa tipo de entreno y minutos'; feedback.className = 'feedback err'; return; }
  if (!fatigue || fatigue === '0') { feedback.textContent = 'selecciona tu nivel de fatiga'; feedback.className = 'feedback err'; return; }
  if (readingValue === null) { feedback.textContent = 'indica si cumpliste la lectura'; feedback.className = 'feedback err'; return; }
  if (stretchValue === null) { feedback.textContent = 'indica si hiciste estiramientos'; feedback.className = 'feedback err'; return; }
  feedback.textContent = 'guardando…'; feedback.className = 'feedback';
  const res = await api('checkout', {
    date: entryDateInput.value,
    trained: trainedValue === 'si',
    trainingType: trainedValue === 'si' ? trainingType : '',
    minutes: trainedValue === 'si' ? Number(minutes) : 0,
    feeling: trainedValue === 'si' ? Number(feeling) : null,
    fatigue: Number(fatigue),
    reading: readingValue === 'si',
    stretch: stretchValue === 'si'
  });
  if (res.ok) { feedback.textContent = '✓ registrado para ' + entryDateInput.value; feedback.className = 'feedback ok'; loadDashboard(); }
  else { feedback.textContent = '✗ ' + (res.error || 'error'); feedback.className = 'feedback err'; }
});

function renderGauge(records) {
  const last7 = []; for (let i = 0; i < 7; i++) { const r = byDateMap(records)[daysAgoISO(i)]; if (r) last7.push(dayScore(r)); }
  const valid = last7.filter(s => s !== null);
  const avgScore = valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : null;
  const circumference = 2 * Math.PI * 64;
  const arc = document.getElementById('gaugeArc');
  arc.setAttribute('stroke-dasharray', `${circumference * (avgScore !== null ? avgScore / 100 : 0)} ${circumference}`);
  arc.setAttribute('stroke', scoreColor(avgScore));
  document.getElementById('scoreValue').textContent = avgScore ?? '—';
  const badge = document.getElementById('scoreBadge');
  badge.textContent = scoreLabel(avgScore); badge.style.background = scoreColor(avgScore) + '26'; badge.style.color = scoreColor(avgScore);
}

function renderMonthIndicator(records) {
  const now = new Date();
  const monthKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const monthScores = records.filter(r => r.fecha.startsWith(monthKey)).map(dayScore).filter(s => s !== null);
  const avg = monthScores.length ? Math.round(monthScores.reduce((a, b) => a + b, 0) / monthScores.length) : null;
  document.getElementById('monthValue').textContent = avg ?? '—';
  document.getElementById('monthValue').style.color = scoreColor(avg);
  document.getElementById('monthLabel').textContent = avg !== null ? scoreLabel(avg) + ' este mes' : 'indicador del mes';
}

function deltaHTML(curr, prev, higherIsBetter = true, decimals = 0) {
  if (curr === null || prev === null) return '<span class="delta flat">sin datos previos</span>';
  const diff = curr - prev; const good = higherIsBetter ? diff > 0 : diff < 0; const flat = Math.abs(diff) < 0.05;
  const cls = flat ? 'flat' : (good ? 'up' : 'down'); const arrow = flat ? '·' : (diff > 0 ? '↑' : '↓');
  return `<span class="delta ${cls}">${arrow} ${Math.abs(diff).toFixed(decimals)} vs. semana anterior</span>`;
}

function renderCompare(records) {
  const thisWeek = weekStats(records, 0); const lastWeek = weekStats(records, 1);
  document.getElementById('compareGrid').innerHTML = `
    <div class="compare-item"><div class="l">Índice</div><div class="v">${thisWeek.score ?? '—'}</div>${deltaHTML(thisWeek.score, lastWeek.score, true)}</div>
    <div class="compare-item"><div class="l">Sueño prom.</div><div class="v">${thisWeek.sleep !== null ? thisWeek.sleep.toFixed(1) : '—'}</div>${deltaHTML(thisWeek.sleep, lastWeek.sleep, true, 1)}</div>
    <div class="compare-item"><div class="l">Fatiga prom.</div><div class="v">${thisWeek.fatigue !== null ? thisWeek.fatigue.toFixed(1) : '—'}</div>${deltaHTML(thisWeek.fatigue, lastWeek.fatigue, false, 1)}</div>
    <div class="compare-item"><div class="l">Minutos</div><div class="v">${thisWeek.minutes}</div>${deltaHTML(thisWeek.minutes, lastWeek.minutes, true)}</div>`;
}

let weekChartInstance = null;
function render4WeekTrend(records) {
  const weeks = [3, 2, 1, 0].map(o => weekStats(records, o));
  const ctx = document.getElementById('weekTrendChart').getContext('2d');
  if (weekChartInstance) weekChartInstance.destroy();
  weekChartInstance = new Chart(ctx, { type: 'bar', data: { labels: ['Hace 4 sem', 'Hace 3 sem', 'Hace 2 sem', 'Esta semana'], datasets: [{ label: 'Índice semanal', data: weeks.map(w => w.score), backgroundColor: weeks.map(w => scoreColor(w.score)), borderRadius: 6 }] },
    options: { responsive: true, scales: { y: { min: 0, max: 100, ticks: { color: '#9a97a8' }, grid: { color: '#33364a' } }, x: { ticks: { color: '#9a97a8' }, grid: { display: false } } }, plugins: { legend: { display: false } } } });
}

function renderHeatmap(records) {
  const now = new Date(); const year = now.getFullYear(), month = now.getMonth();
  document.getElementById('heatmapMonthTag').textContent = now.toLocaleDateString('es-CR', { month: 'long' }).toUpperCase();
  const map = byDateMap(records);
  document.getElementById('heatmapDow').innerHTML = ['L','M','M','J','V','S','D'].map(d => `<div class="heat-dow">${d}</div>`).join('');
  const grid = document.getElementById('heatmapGrid'); grid.innerHTML = '';
  let startOffset = new Date(year, month, 1).getDay() - 1; if (startOffset < 0) startOffset = 6;
  for (let i = 0; i < startOffset; i++) { const c = document.createElement('div'); c.className = 'heat-cell empty'; grid.appendChild(c); }
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    const score = dayScore(map[iso]);
    const cell = document.createElement('div');
    cell.className = 'heat-cell' + (score === null ? ' no-data' : '');
    cell.style.background = score !== null ? scoreColor(score) : '';
    cell.title = iso + (score !== null ? ` — índice ${score}` : ' — sin datos');
    cell.textContent = day; grid.appendChild(cell);
  }
}

function renderHabits(records) {
  const map = byDateMap(records);
  const start = new Date(startOfWeekISO(0));
  const readingCells = document.getElementById('readingCells'); readingCells.innerHTML = '';
  let readingDone = 0; const dowLabels = ['L','M','M','J','V','S','D'];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i); const iso = isoDate(d); const r = map[iso];
    const done = r && r.lectura === true; if (done) readingDone++;
    const cell = document.createElement('div');
    cell.className = 'dow-cell' + (done ? ' done' : '') + (iso === todayISO() ? ' today' : '');
    cell.textContent = done ? '✓' : dowLabels[i]; cell.title = iso; readingCells.appendChild(cell);
  }
  document.getElementById('readingCount').textContent = `${readingDone}/7`;

  let stretchDone = 0;
  for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); const r = map[isoDate(d)]; if (r && r.estiramiento === true) stretchDone++; }
  document.getElementById('stretchCount').textContent = `${stretchDone}/3`;
  const fill = document.getElementById('stretchFill');
  fill.style.width = Math.min(100, (stretchDone / 3) * 100) + '%';
  fill.style.background = stretchDone >= 3 ? '#5ed9a6' : (stretchDone >= 1 ? '#ffc857' : '#ff6b6b');
  const dowToday = (new Date().getDay() + 6) % 7;
  const note = document.getElementById('stretchNote');
  if (stretchDone >= 3) note.textContent = '✓ meta cumplida esta semana.';
  else if (dowToday >= 4 && stretchDone < 2) note.textContent = `vas ${stretchDone}/3 y ya vamos avanzados en la semana — te faltan ${3 - stretchDone} antes del domingo.`;
  else note.textContent = 'no importa qué día — solo que sumes 3 esta semana.';
}

function renderInsights(records) {
  const thisWeek = weekStats(records, 0); const lastWeek = weekStats(records, 1);
  const streak = trainingStreak(records);
  const map = byDateMap(records); const start = new Date(startOfWeekISO(0));
  let stretchDone = 0; for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); const r = map[isoDate(d)]; if (r && r.estiramiento === true) stretchDone++; }
  const dowToday = (new Date().getDay() + 6) % 7;
  const insights = [];
  if (thisWeek.fatigue !== null && lastWeek.fatigue !== null && thisWeek.fatigue > lastWeek.fatigue + 0.8 && thisWeek.minutes >= lastWeek.minutes)
    insights.push({ level: 'low', text: 'Tu fatiga subió esta semana mientras el volumen de entreno se mantuvo o creció. Considera un día de descanso activo.' });
  if (thisWeek.sleep !== null && thisWeek.sleep < 6)
    insights.push({ level: 'low', text: `Tu sueño promedio esta semana es ${thisWeek.sleep.toFixed(1)}/10 — por debajo del umbral saludable.` });
  if (dowToday >= 4 && stretchDone < 3)
    insights.push({ level: 'mid', text: `Llevas ${stretchDone}/3 estiramientos esta semana — agenda los que faltan antes del domingo.` });
  if (streak >= 6)
    insights.push({ level: 'mid', text: `Llevas ${streak} días seguidos entrenando. Asegúrate de 1 día de recuperación real cada 7.` });
  if (thisWeek.score !== null && lastWeek.score !== null && thisWeek.score > lastWeek.score + 5)
    insights.push({ level: 'good', text: `Tu índice subió de ${lastWeek.score} a ${thisWeek.score} vs. la semana pasada. Sigue así.` });
  if (!insights.length && thisWeek.score !== null) insights.push({ level: 'good', text: 'Tus métricas están estables. Sigue registrando a diario.' });
  if (!records.length) insights.push({ level: 'mid', text: 'Aún no hay registros. Completa tu primer check-in.' });
  const colorMap = { good: '#5ed9a6', mid: '#ffc857', low: '#ff6b6b' };
  document.getElementById('insightsList').innerHTML = insights.slice(0, 3).map(i => `<div class="insight"><div class="dot" style="background:${colorMap[i.level]}"></div><p>${i.text}</p></div>`).join('');
}

let chartInstance = null;
function render30DayLine(records) {
  const sorted = [...records].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-30);
  const ctx = document.getElementById('trendChart').getContext('2d');
  if (chartInstance) chartInstance.destroy();
  chartInstance = new Chart(ctx, { type: 'line', data: { labels: sorted.map(r => r.fecha.slice(5)), datasets: [
    { label: 'Sueño', data: sorted.map(r => r.sueno ?? null), borderColor: '#8b8ffc', tension: 0.3, spanGaps: true },
    { label: 'Sensación', data: sorted.map(r => r.sensacion ?? null), borderColor: '#ffc857', tension: 0.3, spanGaps: true },
    { label: 'Fatiga', data: sorted.map(r => r.fatiga ?? null), borderColor: '#ff6b6b', tension: 0.3, spanGaps: true }
  ] }, options: { responsive: true, scales: { y: { min: 0, max: 10, ticks: { color: '#9a97a8' }, grid: { color: '#33364a' } }, x: { ticks: { color: '#9a97a8' }, grid: { display: false } } }, plugins: { legend: { labels: { color: '#f2f1ed' } } } } });
}

function renderLog(records) {
  const sorted = [...records].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 14);
  const container = document.getElementById('logTable'); container.innerHTML = '';
  if (!sorted.length) { container.innerHTML = '<div class="empty-note">todavía no hay registros — completa tu primer check-in.</div>'; return; }
  const head = document.createElement('div'); head.className = 'log-row head';
  head.innerHTML = '<span>fecha</span><span>sueño</span><span>entrenó</span><span>tipo</span><span>min</span><span>sensación</span><span>fatiga</span><span>lectura</span><span>estiram.</span>';
  container.appendChild(head);
  sorted.forEach(r => {
    const row = document.createElement('div'); row.className = 'log-row';
    row.innerHTML = `<span>${r.fecha}</span><span>${r.sueno ?? '-'}</span><span>${r.entreno ?? '-'}</span><span>${r.tipoEntreno ?? '-'}</span><span>${r.minutos ?? '-'}</span><span>${r.sensacion ?? '-'}</span><span>${r.fatiga ?? '-'}</span><span>${r.lectura ? 'Sí' : 'No'}</span><span>${r.estiramiento ? 'Sí' : 'No'}</span>`;
    container.appendChild(row);
  });
}

async function loadDashboard() {
  const res = await api('misDatos');
  if (!res.ok) { alert('Error cargando datos: ' + res.error); return; }
  const registros = res.registros;
  renderGauge(registros); document.getElementById('streakValue').textContent = trainingStreak(registros);
  renderMonthIndicator(registros); renderHabits(registros); renderCompare(registros);
  render4WeekTrend(registros); renderHeatmap(registros); renderInsights(registros);
  render30DayLine(registros); renderLog(registros);
}

if (session) loadDashboard();
