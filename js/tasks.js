const Tasks = (() => {
  const KEY = 'natureflow_tasks';
  const ACTIVE_KEY = 'natureflow_active_task';

  let tasks = [];
  let activeTaskId = null;
  let listeners = [];

  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      tasks = raw ? JSON.parse(raw) : [];
      activeTaskId = localStorage.getItem(ACTIVE_KEY);
    } catch (e) {
      console.warn('Failed to load tasks', e);
      tasks = [];
    }
  };

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(tasks));
      localStorage.setItem(ACTIVE_KEY, activeTaskId);
    } catch (e) {
      console.warn('Failed to save tasks', e);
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

  const getState = () => ({
    tasks,
    activeTaskId,
    pending: tasks.filter((t) => !t.completed).length,
    completed: tasks.filter((t) => t.completed).length,
  });

  const add = (name) => {
    if (!name || !name.trim()) return;
    const task = {
      id: Date.now().toString(),
      name: name.trim(),
      completed: false,
      createdAt: Date.now(),
    };
    tasks.push(task);
    save();
    render();
    return task.id;
  };

  const remove = (id) => {
    tasks = tasks.filter((t) => t.id !== id);
    if (activeTaskId === id) activeTaskId = null;
    save();
    render();
  };

  const toggle = (id) => {
    const task = tasks.find((t) => t.id === id);
    if (task) {
      task.completed = !task.completed;
      save();
      render();
    }
  };

  const edit = (id, name) => {
    const task = tasks.find((t) => t.id === id);
    if (task && name.trim()) {
      task.name = name.trim();
      save();
      render();
    }
  };

  const setActive = (id) => {
    activeTaskId = id;
    save();
    render();
  };

  const clearCompleted = () => {
    tasks = tasks.filter((t) => !t.completed);
    if (activeTaskId && !tasks.find((t) => t.id === activeTaskId)) {
      activeTaskId = null;
    }
    save();
    render();
  };

  load();

  return {
    subscribe,
    getState,
    add,
    remove,
    toggle,
    edit,
    setActive,
    clearCompleted,
  };
})();
