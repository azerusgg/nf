const Timer = (() => {
  const STATE_KEY = 'natureflow_timer_state';
  const SETTINGS_KEY = 'natureflow_settings';

  let state = {
    sessionType: 'focus',
    remaining: 25 * 60,
    isRunning: false,
    startTime: null,
    endTime: null,
    completedSessions: 0,
    focusSessionsToday: 0,
    focusMinutesToday: 0,
    lastSessionDate: null,
  };

  let settings = {
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    longBreakFrequency: 4,
    autoStartBreaks: false,
    autoStartFocus: false,
    completionSound: true,
    notifications: true,
  };

  let listeners = [];
  let rafId = null;
  let audioCtx = null;

  const getDefaults = () => ({
    sessionType: 'focus',
    remaining: 25 * 60,
    isRunning: false,
    startTime: null,
    endTime: null,
    completedSessions: 0,
    focusSessionsToday: 0,
    focusMinutesToday: 0,
    lastSessionDate: null,
  });

  const loadState = () => {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = { ...getDefaults(), ...parsed };
      }
    } catch (e) {
      console.warn('Failed to load timer state', e);
    }
    const today = new Date().toDateString();
    if (state.lastSessionDate !== today) {
      state.focusSessionsToday = 0;
      state.focusMinutesToday = 0;
      state.lastSessionDate = today;
    }
  };

  const loadSettings = () => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        settings = { ...settings, ...JSON.parse(raw) };
      }
    } catch (e) {
      console.warn('Failed to load settings', e);
    }
  };

  const saveState = () => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Failed to save timer state', e);
    }
  };

  const saveSettings = () => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings', e);
    }
  };

  const getDurationMinutes = (type) => {
    switch (type) {
      case 'focus': return settings.focusDuration;
      case 'shortBreak': return settings.shortBreakDuration;
      case 'longBreak': return settings.longBreakDuration;
      default: return settings.focusDuration;
    }
  };

  const getDurationSeconds = (type) => getDurationMinutes(type) * 60;

  const startAudio = () => {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  };

  const playCompletionSound = () => {
    if (!settings.completionSound || !audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, t);
    osc.frequency.exponentialRampToValueAtTime(1046.5, t + 0.3);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.5);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
  };

  const requestNotification = () => {
    if (!settings.notifications || !('Notification' in window)) return;
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
  };

  const showNotification = (title, body) => {
    if (!settings.notifications || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      new Notification(title, { body, icon: undefined });
    }
  };

  const updateRemainingFromTimestamp = () => {
    if (!state.isRunning || !state.endTime) return;
    const now = Date.now();
    const remainingMs = state.endTime - now;
    if (remainingMs <= 0) {
      state.remaining = 0;
    } else {
      state.remaining = Math.ceil(remainingMs / 1000);
    }
  };

  const render = () => {
    listeners.forEach((fn) => fn(state));
  };

  const subscribe = (fn) => {
    listeners.push(fn);
    return () => {
      listeners = listeners.filter((l) => l !== fn);
    };
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const start = () => {
    if (state.isRunning) return;
    startAudio();
    state.isRunning = true;
    state.startTime = Date.now();
    state.endTime = Date.now() + state.remaining * 1000;
    saveState();
    render();
    loop();
  };

  const pause = () => {
    if (!state.isRunning) return;
    updateRemainingFromTimestamp();
    state.isRunning = false;
    state.startTime = null;
    state.endTime = null;
    saveState();
    render();
    if (rafId) cancelAnimationFrame(rafId);
  };

  const reset = () => {
    pause();
    state.remaining = getDurationSeconds(state.sessionType);
    saveState();
    render();
  };

  const skip = () => {
    pause();
    advanceSession();
  };

  const advanceSession = () => {
    const wasFocus = state.sessionType === 'focus';
    if (wasFocus) {
      state.completedSessions += 1;
      const today = new Date().toDateString();
      if (state.lastSessionDate !== today) {
        state.focusSessionsToday = 0;
        state.focusMinutesToday = 0;
        state.lastSessionDate = today;
      }
      state.focusSessionsToday += 1;
      state.focusMinutesToday += getDurationMinutes('focus');
    }

    if (wasFocus && state.completedSessions % settings.longBreakFrequency === 0) {
      state.sessionType = 'longBreak';
    } else if (wasFocus) {
      state.sessionType = 'shortBreak';
    } else {
      state.sessionType = 'focus';
    }

    state.remaining = getDurationSeconds(state.sessionType);
    state.isRunning = false;
    state.startTime = null;
    state.endTime = null;
    saveState();
    render();

    if (settings.autoStartBreaks && !wasFocus) {
      start();
    } else if (settings.autoStartFocus && wasFocus) {
      start();
    }
  };

  const tick = () => {
    if (!state.isRunning) return;
    updateRemainingFromTimestamp();
    if (state.remaining <= 0) {
      state.remaining = 0;
      state.isRunning = false;
      state.startTime = null;
      state.endTime = null;
      playCompletionSound();
      showNotification('Session complete', `${state.sessionType} session finished`);
      saveState();
      render();
      if (state.sessionType === 'focus') {
        Statistics.recordSession(getDurationMinutes('focus'));
      }
      advanceSession();
      return;
    }
    saveState();
    render();
    rafId = requestAnimationFrame(tick);
  };

  const loop = () => {
    rafId = requestAnimationFrame(tick);
  };

  const setDuration = (type, minutes) => {
    if (minutes < 1 || minutes > 120) return false;
    const key = type + 'Duration';
    settings[key] = minutes;
    if (state.sessionType === type && !state.isRunning) {
      state.remaining = minutes * 60;
    }
    saveSettings();
    saveState();
    render();
    return true;
  };

  const setLongBreakFrequency = (n) => {
    if (n < 1 || n > 10) return false;
    settings.longBreakFrequency = n;
    saveSettings();
    return true;
  };

  const setSetting = (key, value) => {
    settings[key] = value;
    saveSettings();
    render();
  };

  const getState = () => state;
  const getSettings = () => settings;

  const resumeIfRunning = () => {
    if (!state.isRunning || !state.endTime) return;

    updateRemainingFromTimestamp();

    if (state.remaining <= 0) {
      // Session expired while the page was closed or refreshed.
      // Trigger completion exactly once.
      state.isRunning = false;
      state.startTime = null;
      state.endTime = null;
      playCompletionSound();
      showNotification('Session complete', `${state.sessionType} session finished`);
      saveState();
      render();
      advanceSession();
      return;
    }

    // Restart the countdown loop without resetting the original startTime.
    if (!rafId) {
      loop();
    }
    render();
  };

  const init = () => {
    loadState();
    loadSettings();
    requestNotification();
    resumeIfRunning();

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        pause();
      }
    });

    window.addEventListener('beforeunload', () => {
      if (state.isRunning) {
        updateRemainingFromTimestamp();
        state.isRunning = false;
        saveState();
      }
    });
  };

  init();

  return {
    subscribe,
    getState,
    getSettings,
    start,
    pause,
    resume: start,
    reset,
    skip,
    setDuration,
    setLongBreakFrequency,
    setSetting,
    formatTime,
    playCompletionSound,
    startAudio,
  };
})();
