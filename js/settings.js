const Settings = (() => {
  const KEY = 'natureflow_settings';

  let settings = {
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    longBreakFrequency: 4,
    autoStartBreaks: false,
    autoStartFocus: false,
    completionSound: true,
    notifications: true,
    bgBrightness: 60,
    bgBlur: 0,
  };
  let listeners = [];

  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) settings = { ...settings, ...JSON.parse(raw) };
    } catch (e) {
      console.warn('Failed to load settings', e);
    }
  };

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings', e);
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

  const getState = () => settings;

  const set = (key, value) => {
    settings[key] = value;
    save();
    render();
  };

  const resetAll = () => {
    settings = {
      focusDuration: 25,
      shortBreakDuration: 5,
      longBreakDuration: 15,
      longBreakFrequency: 4,
      autoStartBreaks: false,
      autoStartFocus: false,
      completionSound: true,
      notifications: true,
      bgBrightness: 60,
      bgBlur: 0,
    };
    save();
    render();
  };

  load();

  return {
    subscribe,
    getState,
    set,
    resetAll,
  };
})();
