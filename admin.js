const session = requireSession();
if (session && session.rol !== 'admin') { window.location.href = 'index.html'; }
document.getElementById('logoutBtn').addEventListener('click', () => { clearSession(); window.location.href = 'login.html'; });

function groupByUser(registros) {
  const g = {};
  registros.forEach(r => { if (!g[r.usuario]) g[r.usuario] = []; g[r.usuario].push(r); });
  return g;
}

function renderLeaderboard(usuarios, byUser) {
  const rows = usuarios.map(u => {
    const stats = weekStats(byUser[u.usuario] || [], 0);
    return { nombre: u.nombre, score: stats.score, streak: trainingStreak(byUser[u.usuario] || []), minutes: stats.minutes };
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

  const container = document.getElementById('leaderboard');
  container.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'leaderboard-row head';
  head.innerHTML = '<span></span><span>nombre</span><span>índice</span><span>racha</span><span>min/sem</span>';
  container.appendChild(head);
  rows.forEach((r, i) => {
    const row = document.createElement('div');
    row.className = 'leaderboard-row' + (i === 0 ? ' top1' : i === 1 ? ' top2' : i === 2 ? ' top3' : '');
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1);
    row.innerHTML = `<span class="rank">${medal}</span><span class="name">${r.nombre}</span><span class="val" style="color:${scoreColor(r.score)}">${r.score ?? '—'}</span><span class="val">🔥${r.streak}</span><span class="val">${r.minutes}</span>`;
    container.appendChild(row);
  });
}

let compareChartInstance = null;
function renderCompareChart(usuarios, byUser) {
  const palette = ['#8b8ffc', '#5ed9a6', '#ffc857', '#ff6b6b', '#6ec3ff', '#e388ff', '#ff9f6e'];
  const datasets = usuarios.map((u, i) => {
    const weeks = [3, 2, 1, 0].map(o => weekStats(byUser[u.usuario] || [], o).score);
    return { label: u.nombre, data: weeks, borderColor: palette[i % palette.length], tension: 0.3, spanGaps: true };
  });
  const ctx = document.getElementById('compareChart').getContext('2d');
  if (compareChartInstance) compareChartInstance.destroy();
  compareChartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels: ['Hace 4 sem', 'Hace 3 sem', 'Hace 2 sem', 'Esta semana'], datasets },
    options: { responsive: true, scales: { y: { min: 0, max: 100, ticks: { color: '#9a97a8' }, grid: { color: '#33364a' } }, x: { ticks: { color: '#9a97a8' }, grid: { display: false } } }, plugins: { legend: { labels: { color: '#f2f1ed' } } } }
  });
}

function renderHabitsCompare(usuarios, byUser) {
  const start = new Date(startOfWeekISO(0));
  const rows = usuarios.map(u => {
    const map = byDateMap(byUser[u.usuario] || []);
    let reading = 0, stretchN = 0;
    for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); const r = map[isoDate(d)]; if (r) { if (r.lectura) reading++; if (r.estiramiento) stretchN++; } }
    return { nombre: u.nombre, reading, stretchN };
  });
  const container = document.getElementById('habitsCompare');
  container.innerHTML = '';
  const head = document.createElement('div'); head.className = 'leaderboard-row head';
  head.innerHTML = '<span></span><span>nombre</span><span>lectura</span><span>estiram.</span><span></span>';
  container.appendChild(head);
  rows.forEach(r => {
    const row = document.createElement('div'); row.className = 'leaderboard-row';
    row.innerHTML = `<span></span><span class="name">${r.nombre}</span><span class="val">${r.reading}/7</span><span class="val" style="color:${r.stretchN >= 3 ? '#5ed9a6' : '#ffc857'}">${r.stretchN}/3</span><span></span>`;
    container.appendChild(row);
  });
}

document.getElementById('createUserBtn').addEventListener('click', async () => {
  const nuevoUsuario = document.getElementById('newUsuario').value.trim();
  const nuevoNombre = document.getElementById('newNombre').value.trim();
  const nuevoPassword = document.getElementById('newPassword').value;
  const feedback = document.getElementById('createUserFeedback');
  if (!nuevoUsuario || !nuevoNombre || !nuevoPassword) { feedback.textContent = 'completa los 3 campos'; feedback.className = 'feedback err'; return; }
  feedback.textContent = 'creando…'; feedback.className = 'feedback';
  const res = await fetch(CONFIG.API_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'createUser', adminUsuario: session.usuario, adminPassword: session.password, nuevoUsuario, nuevoNombre, nuevoPassword, nuevoRol: 'user' })
  });
  const data = await res.json();
  if (data.ok) { feedback.textContent = `✓ usuario "${nuevoUsuario}" creado`; feedback.className = 'feedback ok'; document.getElementById('newUsuario').value = ''; document.getElementById('newNombre').value = ''; document.getElementById('newPassword').value = ''; loadAdmin(); }
  else { feedback.textContent = '✗ ' + (data.error || 'error'); feedback.className = 'feedback err'; }
});

async function loadAdmin() {
  const res = await api('admin');
  if (!res.ok) { alert('Error: ' + res.error); return; }
  const byUser = groupByUser(res.registros);
  renderLeaderboard(res.usuarios, byUser);
  renderCompareChart(res.usuarios, byUser);
  renderHabitsCompare(res.usuarios, byUser);
}

if (session) loadAdmin();
