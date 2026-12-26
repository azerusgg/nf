const Statistics = (() => {
  const KEY = 'natureflow_statistics';

  let stats = {
    totalSessions: 0,
    totalMinutes: 0,
    todaySessions: 0,
    todayMinutes: 0,
    streak: 0,
    lastSessionDate: null,
    weekly: {},
  };
  let listeners = [];
  let chartCtx = null;
  let chartAnimId = null;

  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) stats = { ...stats, ...JSON.parse(raw) };
      const today = new Date().toDateString();
      if (stats.lastSessionDate !== today) {
        stats.todaySessions = 0;
        stats.todayMinutes = 0;
      }
    } catch (e) {
      console.warn('Failed to load statistics', e);
    }
  };

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(stats));
    } catch (e) {
      console.warn('Failed to save statistics', e);
    }
  };

  const subscribe = (fn) => {
    listeners.push(fn);
    return () => {
      listeners = listeners.filter((l) => l !== fn);
    };
  };

  const render = () => {
    listeners.forEach((fn) => fn(getState()));
  };

  const getState = () => stats;

  const recordSession = (minutes) => {
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    if (stats.lastSessionDate !== today) {
      if (stats.lastSessionDate === yesterday) {
        stats.streak += 1;
      } else {
        // First session ever, or a gap broke the streak
        stats.streak = 1;
      }
      stats.todaySessions = 0;
      stats.todayMinutes = 0;
    } else if (stats.streak === 0) {
      stats.streak = 1;
    }

    stats.totalSessions += 1;
    stats.totalMinutes += minutes;
    stats.todaySessions += 1;
    stats.todayMinutes += minutes;
    stats.lastSessionDate = today;

    const weekKey = getWeekKey(today);
    if (!stats.weekly[weekKey]) stats.weekly[weekKey] = 0;
    stats.weekly[weekKey] += 1;

    save();
    render();
    drawChart();
  };

  const getWeekKey = (dateStr) => {
    const d = new Date(dateStr);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d);
    monday.setDate(diff);
    return monday.toDateString();
  };

  const drawChart = () => {
    const canvas = document.getElementById('statChart');
    if (!canvas) return;
    if (chartAnimId) cancelAnimationFrame(chartAnimId);
    chartCtx = canvas.getContext('2d');

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - today.getDay() + (today.getDay() === 0 ? -6 : 1));

    const values = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = d.toDateString();
      const weekKey = getWeekKey(key);
      values.push(stats.weekly[weekKey] || 0);
    }

    const max = Math.max(...values, 1);
    const width = canvas.width;
    const height = canvas.height;
    const padding = 24;
    const chartW = width - padding * 2;
    const chartH = height - padding * 2;

    chartCtx.clearRect(0, 0, width, height);

    chartCtx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    chartCtx.lineWidth = 1;
    chartCtx.beginPath();
    for (let i = 0; i < 7; i++) {
      const x = padding + (chartW / 6) * i;
      chartCtx.moveTo(x, padding);
      chartCtx.lineTo(x, height - padding);
    }
    chartCtx.stroke();

    chartCtx.beginPath();
    for (let i = 0; i < 7; i++) {
      const x = padding + (chartW / 6) * i;
      const y = height - padding - (values[i] / max) * chartH;
      if (i === 0) chartCtx.moveTo(x, y);
      else chartCtx.lineTo(x, y);
    }
    chartCtx.strokeStyle = '#4ade80';
    chartCtx.lineWidth = 2;
    chartCtx.stroke();

    chartCtx.fillStyle = '#4ade80';
    chartCtx.font = '10px system-ui';
    chartCtx.textAlign = 'center';
    for (let i = 0; i < 7; i++) {
      const x = padding + (chartW / 6) * i;
      chartCtx.fillText(days[i], x, height - 6);
    }
  };

  const init = () => {
    load();
    render();
    const canvas = document.getElementById('statChart');
    if (canvas) drawChart();
  };

  init();

  return {
    subscribe,
    getState,
    recordSession,
  };
})();
