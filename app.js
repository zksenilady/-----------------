"use strict";

const STORAGE_KEY = "teamWeeklyPlannerData";

const DEFAULT_DATA = Object.freeze({
  version: 1,
  appState: {
    currentUserId: "employee-director",
    selectedWeekStart: getWeekStartIso(new Date())
  },
  employees: [
    {
      id: "employee-director",
      name: "Анна Смирнова",
      roleId: "role-manager",
      isActive: true
    },
    {
      id: "employee-analyst",
      name: "Иван Петров",
      roleId: "role-analyst",
      isActive: true
    },
    {
      id: "employee-accountant",
      name: "Мария Кузнецова",
      roleId: "role-accountant",
      isActive: true
    }
  ],
  clients: [
    {
      id: "client-alpha",
      name: "Альфа",
      status: "active"
    },
    {
      id: "client-vector",
      name: "Вектор",
      status: "active"
    },
    {
      id: "client-orion",
      name: "Орион",
      status: "active"
    }
  ],
  roles: [
    {
      id: "role-manager",
      name: "Руководитель"
    },
    {
      id: "role-analyst",
      name: "Финансовый аналитик"
    },
    {
      id: "role-accountant",
      name: "Бухгалтер"
    }
  ],
  taskTypes: [
    {
      id: "task-report",
      name: "Отчетность",
      color: "#2ee6a6"
    },
    {
      id: "task-payment",
      name: "Платежи",
      color: "#72a7ff"
    },
    {
      id: "task-call",
      name: "Клиентский созвон",
      color: "#ffd166"
    },
    {
      id: "task-audit",
      name: "Аудит",
      color: "#ff6b7a"
    }
  ],
  tasks: []
});

let plannerData = null;
let appState = null;
let controlsBound = false;

document.addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const loadResult = loadPlannerData();

  if (!loadResult.ok) {
    showStorageError(loadResult.error);
    root.dataset.appReady = "error";
    return;
  }

  setPlannerData(loadResult.data);
  bindControls();
  renderAppState(plannerData);
  root.dataset.appReady = "true";
});

function loadPlannerData() {
  const storedValue = safeReadStorage();

  if (storedValue.error) {
    return {
      ok: false,
      error: storedValue.error
    };
  }

  if (!storedValue.value) {
    const initialData = cloneDefaultData();
    return persistAndReturn(initialData);
  }

  try {
    const parsedData = JSON.parse(storedValue.value);
    const normalizedData = normalizePlannerData(parsedData);
    return persistAndReturn(normalizedData);
  } catch (error) {
    return {
      ok: false,
      error
    };
  }
}

function persistAndReturn(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return {
      ok: true,
      data
    };
  } catch (error) {
    return {
      ok: false,
      error
    };
  }
}

function safeReadStorage() {
  try {
    return {
      value: localStorage.getItem(STORAGE_KEY),
      error: null
    };
  } catch (error) {
    return {
      value: null,
      error
    };
  }
}

function normalizePlannerData(data) {
  const fallbackData = cloneDefaultData();
  const safeData = isPlainObject(data) ? data : {};
  const appStateData = isPlainObject(safeData.appState) ? safeData.appState : {};
  const employees = mergeById(fallbackData.employees, safeData.employees);

  return {
    version: Number.isInteger(safeData.version) ? safeData.version : fallbackData.version,
    appState: {
      currentUserId: getValidCurrentUserId(appStateData.currentUserId, employees),
      selectedWeekStart: getValidWeekStart(appStateData.selectedWeekStart)
    },
    employees,
    clients: mergeById(fallbackData.clients, safeData.clients),
    roles: mergeById(fallbackData.roles, safeData.roles),
    taskTypes: mergeById(fallbackData.taskTypes, safeData.taskTypes),
    tasks: Array.isArray(safeData.tasks) ? safeData.tasks.filter(isPlainObject) : []
  };
}

function cloneDefaultData() {
  return JSON.parse(JSON.stringify(DEFAULT_DATA));
}

function mergeById(defaultItems, storedItems) {
  const itemsById = new Map();

  defaultItems.forEach((item) => {
    itemsById.set(item.id, item);
  });

  if (Array.isArray(storedItems)) {
    storedItems.forEach((item) => {
      if (isPlainObject(item) && typeof item.id === "string" && item.id.trim()) {
        itemsById.set(item.id, item);
      }
    });
  }

  return Array.from(itemsById.values());
}

function getValidCurrentUserId(currentUserId, employees) {
  const hasStoredUser = Array.isArray(employees)
    && employees.some((employee) => employee.id === currentUserId);

  return hasStoredUser ? currentUserId : DEFAULT_DATA.appState.currentUserId;
}

function getValidWeekStart(value) {
  if (!isIsoDate(value)) {
    return getWeekStartIso(new Date());
  }

  return getWeekStartIso(parseIsoDate(value));
}

function getWeekStartIso(date) {
  const weekStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayIndex = weekStart.getDay() || 7;
  weekStart.setDate(weekStart.getDate() - dayIndex + 1);
  return toIsoDate(weekStart);
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseIsoDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addDaysIso(isoDate, days) {
  const date = parseIsoDate(isoDate);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

function setPlannerData(data) {
  plannerData = data;
  appState = plannerData.appState;
  window.appState = appState;
}

function savePlannerData() {
  if (!plannerData) {
    return false;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plannerData));
    return true;
  } catch (error) {
    showStorageError(error);
    return false;
  }
}

function bindControls() {
  if (controlsBound) {
    return;
  }

  const employeeSelect = document.getElementById("employee-select");

  if (employeeSelect) {
    employeeSelect.addEventListener("change", () => {
      const employeeExists = plannerData.employees.some((employee) => employee.id === employeeSelect.value);

      if (!employeeExists) {
        renderAppState(plannerData);
        return;
      }

      appState.currentUserId = employeeSelect.value;
      savePlannerData();
      renderAppState(plannerData);
    });
  }

  document.querySelectorAll("[data-week-action]").forEach((button) => {
    button.addEventListener("click", () => {
      updateSelectedWeek(button.dataset.weekAction);
    });
  });

  controlsBound = true;
}

function updateSelectedWeek(action) {
  if (!appState) {
    return;
  }

  if (action === "prev") {
    appState.selectedWeekStart = addDaysIso(appState.selectedWeekStart, -7);
  }

  if (action === "next") {
    appState.selectedWeekStart = addDaysIso(appState.selectedWeekStart, 7);
  }

  if (action === "today") {
    appState.selectedWeekStart = getWeekStartIso(new Date());
  }

  appState.selectedWeekStart = getWeekStartIso(parseIsoDate(appState.selectedWeekStart));
  savePlannerData();
  renderAppState(plannerData);
}

function renderAppState(data) {
  const weekTitle = document.getElementById("week-title");
  const weekRange = document.getElementById("week-range");
  const employeeSelect = document.getElementById("employee-select");
  const analyticsTitle = document.getElementById("analytics-title");
  const currentUser = data.employees.find((employee) => employee.id === data.appState.currentUserId);
  const weekEnd = addDaysIso(data.appState.selectedWeekStart, 6);

  renderEmployeeSelect(employeeSelect, data);

  if (weekTitle) {
    weekTitle.textContent = "Выбранная неделя";
  }

  if (weekRange) {
    weekRange.textContent = `${formatRuDate(data.appState.selectedWeekStart)} - ${formatRuDate(weekEnd)}`;
  }

  if (analyticsTitle && currentUser) {
    analyticsTitle.textContent = `Показатели: ${currentUser.name}`;
  }
}

function renderEmployeeSelect(employeeSelect, data) {
  if (!employeeSelect) {
    return;
  }

  const activeElement = document.activeElement;
  const currentOptions = Array.from(employeeSelect.options).map((option) => option.value).join("|");
  const nextOptions = data.employees.map((employee) => employee.id).join("|");

  if (currentOptions !== nextOptions) {
    employeeSelect.textContent = "";

    data.employees.forEach((employee) => {
      const option = document.createElement("option");
      option.value = employee.id;
      option.textContent = employee.name;
      employeeSelect.append(option);
    });
  }

  employeeSelect.value = data.appState.currentUserId;

  if (activeElement === employeeSelect) {
    employeeSelect.focus();
  }
}

function formatRuDate(isoDate) {
  const date = parseIsoDate(isoDate);

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  }).format(date);
}

function showStorageError(error) {
  const modalRoot = document.getElementById("modal-root");

  if (!modalRoot) {
    return;
  }

  modalRoot.classList.add("is-open");
  modalRoot.textContent = "";

  const panel = document.createElement("section");
  panel.className = "storage-error";
  panel.setAttribute("role", "alert");

  const title = document.createElement("h2");
  title.textContent = "Хранилище повреждено";

  const text = document.createElement("p");
  text.textContent = "Данные планировщика не удалось прочитать. Можно сбросить локальное хранилище и создать справочники заново.";

  const details = document.createElement("p");
  details.className = "storage-error-details";
  details.textContent = error instanceof Error ? error.message : "Неизвестная ошибка localStorage.";

  const resetButton = document.createElement("button");
  resetButton.className = "button button-primary";
  resetButton.type = "button";
  resetButton.textContent = "Сбросить хранилище";
  resetButton.addEventListener("click", resetPlannerStorage);

  panel.append(title, text, details, resetButton);
  modalRoot.append(panel);
}

function resetPlannerStorage() {
  const initialData = cloneDefaultData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
  setPlannerData(initialData);
  bindControls();
  renderAppState(plannerData);

  const modalRoot = document.getElementById("modal-root");

  if (modalRoot) {
    modalRoot.classList.remove("is-open");
    modalRoot.textContent = "";
  }

  document.documentElement.dataset.appReady = "true";
}
