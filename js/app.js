const App = (() => {
  const els = {};
  let panels = {};
  let openPanel = null;
  let currentBgType = null; // 'custom' or a preset name

  const CUSTOM_BG_KEY = 'natureflow_custom_bg';
  const BG_TYPE_KEY = 'natureflow_bg_type';
  const BG_STORAGE_KEY = 'natureflow_bg_storage';
  const IDB_NAME = 'NatureFlowDB';
  const IDB_STORE = 'backgrounds';
  const IDB_KEY = 'custom-bg';
  let idbPromise = null;

  const cacheElements = () => {
    const ids = [
      'timerDisplay', 'sessionLabel', 'taskLabel', 'sessionCounter',
      'btnStart', 'btnPause', 'btnSkip', 'btnReset', 'timerProgress',
      'btnTasks', 'btnStats', 'btnBg', 'btnSettings',
      'panelOverlay', 'panelTasks', 'panelStats', 'panelBackgrounds', 'panelSettings',
      'closeTasks', 'closeStats', 'closeBackgrounds', 'closeSettings',
      'taskInput', 'btnAddTask', 'taskList',
      'bgLayer', 'bgOverlay', 'datetime',
      'btnResetAll', 'setFocus', 'setShortBreak', 'setLongBreak', 'setLongBreakFreq',
      'setAutoBreak', 'setAutoFocus', 'setSound', 'setNotifications',
      'setBgBrightness', 'setBgBlur', 'bgBrightness', 'bgBlur', 'bgEffects',
      'customBgUpload',
      'notification',
    ];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) els[id] = el;
    });
  };

  const showNotification = (msg) => {
    if (!els.notification) return;
    els.notification.textContent = msg;
    els.notification.classList.add('show');
    setTimeout(() => els.notification.classList.remove('show'), 2500);
  };

  const updateTimerUI = (state) => {
    if (!els.timerDisplay) return;
    els.timerDisplay.textContent = Timer.formatTime(state.remaining);
    if (els.sessionLabel) els.sessionLabel.textContent = state.sessionType.charAt(0).toUpperCase() + state.sessionType.slice(1).replace('Break', ' Break');
    if (els.btnStart) els.btnStart.style.display = state.isRunning ? 'none' : 'inline-block';
    if (els.btnPause) els.btnPause.style.display = state.isRunning ? 'inline-block' : 'none';
    if (els.timerProgress) {
      const total = Timer.getSettings()[state.sessionType + 'Duration'] * 60;
      const radius = parseFloat(els.timerProgress.getAttribute('r')) || 115;
      const circumference = 2 * Math.PI * radius;
      els.timerProgress.style.strokeDasharray = circumference;
      const offset = circumference - (state.remaining / total) * circumference;
      els.timerProgress.style.strokeDashoffset = Math.max(0, offset);
    }
  };

  const updateTaskUI = (state) => {
    if (!els.taskLabel) return;
    const active = state.tasks.find((t) => t.id === state.activeTaskId);
    els.taskLabel.textContent = active ? `Task: ${active.name}` : 'No task selected';
    if (els.taskList) {
      els.taskList.innerHTML = state.tasks.map((t) => `
        <li class="task-item ${t.completed ? 'completed' : ''}" data-id="${t.id}">
          <div class="task-name" contenteditable="false">${escapeHtml(t.name)}</div>
          <div class="task-actions">
            <button class="task-btn ${t.completed ? '' : 'delete'}" data-action="toggle">${t.completed ? 'Undo' : 'Delete'}</button>
            <button class="task-btn" data-action="edit">${t.completed ? 'Edit' : 'Edit'}</button>
            <button class="task-btn" data-action="select">${active && active.id === t.id ? 'Selected' : 'Select'}</button>
          </div>
        </li>
      `).join('');
    }
  };

  const escapeHtml = (str) => {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  };

  const updateSettingsUI = (settings) => {
    if (els.setFocus) els.setFocus.value = settings.focusDuration;
    if (els.setShortBreak) els.setShortBreak.value = settings.shortBreakDuration;
    if (els.setLongBreak) els.setLongBreak.value = settings.longBreakDuration;
    if (els.setLongBreakFreq) els.setLongBreakFreq.value = settings.longBreakFrequency;
    if (els.setAutoBreak) els.setAutoBreak.checked = settings.autoStartBreaks;
    if (els.setAutoFocus) els.setAutoFocus.checked = settings.autoStartFocus;
    if (els.setSound) els.setSound.checked = settings.completionSound;
    if (els.setNotifications) els.setNotifications.checked = settings.notifications;
    if (els.setBgBrightness) els.setBgBrightness.value = settings.bgBrightness;
    if (els.setBgBlur) els.setBgBlur.value = settings.bgBlur;
    if (els.bgBrightness) els.bgBrightness.value = settings.bgBrightness;
    if (els.bgBlur) els.bgBlur.value = settings.bgBlur;
    if (els.bgEffects) els.bgEffects.checked = true;
    applyBackgroundSettings(settings.bgBrightness, settings.bgBlur);
  };

  const updateBackgroundUI = (settings) => {
    if (els.bgBrightness) els.bgBrightness.value = settings.bgBrightness;
    if (els.bgBlur) els.bgBlur.value = settings.bgBlur;
    applyBackgroundSettings(settings.bgBrightness, settings.bgBlur);
  };

  const applyBackgroundSettings = (brightness, blur) => {
    if (!els.bgLayer) return;
    els.bgLayer.style.filter = `brightness(${brightness}%) blur(${blur}px)`;
  };

  const loadCustomBg = async () => {
    try {
      // Try localStorage first (fast, synchronous)
      const raw = localStorage.getItem(CUSTOM_BG_KEY);
      const type = localStorage.getItem(BG_TYPE_KEY);
      const storage = localStorage.getItem(BG_STORAGE_KEY);

      currentBgType = type || null;

      if (raw && type === 'custom' && els.bgLayer) {
        applyCustomBg(raw);
        return;
      }

      // Fall back to IndexedDB for larger images that exceeded localStorage quota
      if ((storage === 'indexedDB' || !raw) && els.bgLayer) {
        const idbData = await idbGet(IDB_KEY);
        if (idbData) {
          currentBgType = 'custom';
          applyCustomBg(idbData);
        }
      }
    } catch (e) {
      console.warn('Failed to load custom background', e);
    }
  };

  const idbOpen = () => {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB not available'));
    }
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
    });
    return idbPromise;
  };

  const idbGet = async (key) => {
    try {
      const db = await idbOpen();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB read failed', e);
      return null;
    }
  };

  const idbPut = async (key, value) => {
    try {
      const db = await idbOpen();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB write failed', e);
    }
  };

  const saveCustomBg = async (dataUrl) => {
    // Try localStorage first (small images)
    try {
      localStorage.setItem(CUSTOM_BG_KEY, dataUrl);
      localStorage.setItem(BG_TYPE_KEY, 'custom');
      localStorage.setItem(BG_STORAGE_KEY, 'localStorage');
      return;
    } catch (e) {
      // Quota exceeded or other localStorage error — fall back to IndexedDB
      console.warn('localStorage failed, falling back to IndexedDB', e);
    }

    // Fall back to IndexedDB for larger images
    try {
      await idbPut(IDB_KEY, dataUrl);
      localStorage.setItem(BG_TYPE_KEY, 'custom');
      localStorage.setItem(BG_STORAGE_KEY, 'indexedDB');
    } catch (e) {
      console.warn('Failed to save custom background to IndexedDB', e);
    }
  };

  const applyCustomBg = (dataUrl) => {
    if (!els.bgLayer) return;
    // Use backgroundImage longhand instead of the background shorthand so
    // background-size/position/repeat from the CSS class are not reset.
    els.bgLayer.style.backgroundImage = `url(${dataUrl})`;
    els.bgLayer.style.backgroundSize = 'cover';
    els.bgLayer.style.backgroundPosition = 'center';
    els.bgLayer.style.backgroundRepeat = 'no-repeat';
  };

  const setBackground = (name) => {
    const presets = {
      'misty-forest': 'linear-gradient(180deg, #e0e7ff 0%, #b4c7e7 50%, #8ea9c9 100%)',
      'rainy-cabin': 'linear-gradient(180deg, #1e293b 0%, #0f172a 50%, #020617 100%)',
      'mountain': 'linear-gradient(180deg, #f0fdf4 0%, #dcfce7 50%, #bbf7d0 100%)',
      'forest-lake': 'linear-gradient(180deg, #dbeafe 0%, #bfdbfe 50%, #93c5fd 100%)',
      'woodland-interior': 'linear-gradient(180deg, #fef3c7 0%, #fcd34d 50%, #d97706 100%)',
      'night-forest': 'linear-gradient(180deg, #020617 0%, #0f172a 50%, #1e293b 100%)',
    };
    const grad = presets[name] || presets['misty-forest'];
    if (els.bgLayer) {
      els.bgLayer.style.background = grad;
    }
    currentBgType = name;
    localStorage.setItem(BG_TYPE_KEY, name);
    document.querySelectorAll('.bg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bg === name);
    });
  };

  const openPanelHandler = (name) => {
    if (openPanel) closePanelHandler();
    const panel = document.getElementById(`panel${name.charAt(0).toUpperCase() + name.slice(1)}`);
    const overlay = els.panelOverlay;
    if (panel && overlay) {
      openPanel = name;
      overlay.style.display = 'block';
      panel.classList.add('opened');
      panel.style.display = 'flex';
    }
  };

  const closePanelHandler = () => {
    if (!openPanel) return;
    const panel = document.getElementById(`panel${openPanel.charAt(0).toUpperCase() + openPanel.slice(1)}`);
    if (panel) {
      panel.classList.remove('opened');
      panel.style.display = 'none';
    }
    if (els.panelOverlay) els.panelOverlay.style.display = 'none';
    openPanel = null;
  };

  const setupEventListeners = () => {
    if (!els.datetime) return;
    const updateDateTime = () => {
      const now = new Date();
      els.datetime.textContent = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    };
    updateDateTime();
    setInterval(updateDateTime, 1000);

    if (els.btnStart) els.btnStart.addEventListener('click', () => Timer.start());
    if (els.btnPause) els.btnPause.addEventListener('click', () => Timer.pause());
    if (els.btnSkip) els.btnSkip.addEventListener('click', () => Timer.skip());
    if (els.btnReset) els.btnReset.addEventListener('click', () => Timer.reset());

    if (els.btnTasks) els.btnTasks.addEventListener('click', () => openPanelHandler('Tasks'));
    if (els.closeTasks) els.closeTasks.addEventListener('click', closePanelHandler);
    if (els.btnStats) els.btnStats.addEventListener('click', () => openPanelHandler('Stats'));
    if (els.closeStats) els.closeStats.addEventListener('click', closePanelHandler);
    if (els.btnBg) els.btnBg.addEventListener('click', () => openPanelHandler('Backgrounds'));
    if (els.closeBackgrounds) els.closeBackgrounds.addEventListener('click', closePanelHandler);
    if (els.btnSettings) els.btnSettings.addEventListener('click', () => openPanelHandler('Settings'));
    if (els.closeSettings) els.closeSettings.addEventListener('click', closePanelHandler);
    if (els.panelOverlay) els.panelOverlay.addEventListener('click', closePanelHandler);

    if (els.btnAddTask && els.taskInput) {
      els.btnAddTask.addEventListener('click', () => {
        const id = Tasks.add(els.taskInput.value);
        if (id) els.taskInput.value = '';
      });
      els.taskInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          const id = Tasks.add(els.taskInput.value);
          if (id) els.taskInput.value = '';
        }
      });
    }

    if (els.taskList) {
      els.taskList.addEventListener('click', (e) => {
        const item = e.target.closest('.task-item');
        if (!item) return;
        const id = item.dataset.id;
        const action = e.target.dataset.action;
        if (action === 'toggle') Tasks.toggle(id);
        else if (action === 'select') Tasks.setActive(id);
        else if (action === 'edit') {
          const nameEl = item.querySelector('.task-name');
          nameEl.contentEditable = 'true';
          nameEl.focus();
        }
      });
    }

    if (els.taskList) {
      // Save on blur (when focus leaves the editable element)
      els.taskList.addEventListener('blur', (e) => {
        const nameEl = e.target.closest ? e.target.closest('.task-name') : null;
        if (!nameEl || nameEl.contentEditable !== 'true') return;
        const item = nameEl.closest('.task-item');
        if (!item) return;
        const id = item.dataset.id;
        nameEl.contentEditable = 'false';
        Tasks.edit(id, nameEl.textContent);
      }, true);

      // Enter to save, Escape to cancel
      els.taskList.addEventListener('keydown', (e) => {
        const nameEl = e.target.closest ? e.target.closest('.task-name') : null;
        if (!nameEl || nameEl.contentEditable !== 'true') return;
        const item = nameEl.closest('.task-item');
        if (!item) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          nameEl.contentEditable = 'false'; // Prevent blur handler from double-saving
          nameEl.blur();
          Tasks.edit(item.dataset.id, nameEl.textContent);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          nameEl.contentEditable = 'false';
          nameEl.blur();
        }
      });
    }

    document.querySelectorAll('.bg-btn').forEach((btn) => {
      btn.addEventListener('click', () => setBackground(btn.dataset.bg));
    });

    if (els.customBgUpload) {
      els.customBgUpload.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
          currentBgType = 'custom';
          applyCustomBg(ev.target.result);
          await saveCustomBg(ev.target.result);
          showNotification('Custom background applied');
        };
        reader.readAsDataURL(file);
      });
    }

    if (els.bgBrightness) {
      els.bgBrightness.addEventListener('input', (e) => {
        applyBackgroundSettings(e.target.value, els.bgBlur ? els.bgBlur.value : 0);
        Settings.set('bgBrightness', parseInt(e.target.value));
      });
    }
    if (els.bgBlur) {
      els.bgBlur.addEventListener('input', (e) => {
        applyBackgroundSettings(els.bgBrightness ? els.bgBrightness.value : 60, e.target.value);
        Settings.set('bgBlur', parseInt(e.target.value));
      });
    }

    [els.setFocus, els.setShortBreak, els.setLongBreak, els.setLongBreakFreq].forEach((input) => {
      if (!input) return;
      input.addEventListener('change', (e) => {
        const val = parseInt(e.target.value);
        const type = input.id.replace('set', '').toLowerCase();
        if (type === 'longbreakfreq') {
          Timer.setLongBreakFrequency(val);
        } else {
          Timer.setDuration(type, val);
        }
      });
    });

    [els.setAutoBreak, els.setAutoFocus, els.setSound, els.setNotifications].forEach((input) => {
      if (!input) return;
      input.addEventListener('change', (e) => {
        const key = input.id.replace('set', '').toLowerCase();
        Timer.setSetting(key, e.target.checked);
      });
    });

    if (els.setBgBrightness) {
      els.setBgBrightness.addEventListener('input', (e) => {
        Timer.setSetting('bgBrightness', parseInt(e.target.value));
      });
    }
    if (els.setBgBlur) {
      els.setBgBlur.addEventListener('input', (e) => {
        Timer.setSetting('bgBlur', parseInt(e.target.value));
      });
    }

    if (els.btnResetAll) {
      els.btnResetAll.addEventListener('click', () => {
        if (confirm('Reset all settings to defaults?')) {
          Settings.resetAll();
        }
      });
    }
  };

  const init = async () => {
    cacheElements();
    await loadCustomBg();
    setupEventListeners();

    Timer.subscribe(updateTimerUI);
    Tasks.subscribe(updateTaskUI);
    Settings.subscribe(updateSettingsUI);
    Settings.subscribe(updateBackgroundUI);

    if (currentBgType === 'custom') {
      // Custom background already applied by loadCustomBg()
    } else {
      setBackground('misty-forest');
    }

    const startTime = Timer.getState().remaining;
    updateTimerUI(Timer.getState());
    updateTaskUI(Tasks.getState());
    updateSettingsUI(Settings.getState());

    els.btnResetAll.disabled = false;
  };

  return { init };
})();

document.addEventListener('DOMContentLoaded', async () => {
  await App.init();
});
