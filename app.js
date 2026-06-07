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

const DICTIONARY_CONFIG = Object.freeze({
  client: {
    title: "Новый клиент",
    label: "Название клиента",
    collection: "clients",
    duplicateMessage: "Клиент с таким названием уже есть.",
    createItem(name) {
      return {
        id: createId("client"),
        name,
        status: "active"
      };
    }
  },
  role: {
    title: "Новая роль",
    label: "Название роли",
    collection: "roles",
    duplicateMessage: "Роль с таким названием уже есть.",
    createItem(name) {
      return {
        id: createId("role"),
        name
      };
    }
  },
  taskType: {
    title: "Новый тип задачи",
    label: "Название типа задачи",
    collection: "taskTypes",
    duplicateMessage: "Тип задачи с таким названием уже есть.",
    createItem(name, color) {
      return {
        id: createId("task"),
        name,
        color
      };
    }
  }
});

const WEEK_DAYS = Object.freeze([
  {
    shortName: "Пн",
    fullName: "Понедельник"
  },
  {
    shortName: "Вт",
    fullName: "Вторник"
  },
  {
    shortName: "Ср",
    fullName: "Среда"
  },
  {
    shortName: "Чт",
    fullName: "Четверг"
  },
  {
    shortName: "Пт",
    fullName: "Пятница"
  },
  {
    shortName: "Сб",
    fullName: "Суббота"
  },
  {
    shortName: "Вс",
    fullName: "Воскресенье"
  }
]);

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
  updateOverdueTasks();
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
  const newTaskButton = document.getElementById("new-task-button");
  const goPreviousWeekButton = document.getElementById("go-previous-week-button");

  if (employeeSelect) {
    employeeSelect.addEventListener("change", () => {
      const employeeExists = plannerData.employees.some((employee) => employee.id === employeeSelect.value);

      if (!employeeExists) {
        renderAppState(plannerData);
        return;
      }

      appState.currentUserId = employeeSelect.value;
      updateOverdueTasks();
      savePlannerData();
      renderAppState(plannerData);
    });
  }

  if (newTaskButton) {
    newTaskButton.addEventListener("click", () => {
      if (!getPlanningLockInfo(plannerData).isLocked) {
        openTaskModal();
      }
    });
  }

  if (goPreviousWeekButton) {
    goPreviousWeekButton.addEventListener("click", () => {
      appState.selectedWeekStart = addDaysIso(appState.selectedWeekStart, -7);
      updateOverdueTasks();
      savePlannerData();
      renderAppState(plannerData);
    });
  }

  document.querySelectorAll("[data-week-action]").forEach((button) => {
    button.addEventListener("click", () => {
      updateSelectedWeek(button.dataset.weekAction);
    });
  });

  document.querySelectorAll("[data-directory-action]").forEach((button) => {
    button.addEventListener("click", () => {
      openDictionaryModal(button.dataset.directoryAction);
    });
  });

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const archiveButton = event.target.closest("[data-archive-client]");

    if (archiveButton) {
      archiveClient(archiveButton.dataset.archiveClient);
      return;
    }

    const taskCard = event.target.closest("[data-task-id]");

    if (taskCard) {
      openTaskModal(taskCard.dataset.taskId);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (
      (event.key === "Enter" || event.key === " ")
      && event.target instanceof Element
      && event.target.matches("[data-task-id]")
    ) {
      event.preventDefault();
      openTaskModal(event.target.dataset.taskId);
      return;
    }

    if (event.key === "Escape") {
      closeModal();
    }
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
  updateOverdueTasks();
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
  renderDictionaries(data);
  renderWeekGrid(data);
  renderPlanningLock(data);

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

function getPlanningLockInfo(data) {
  const previousWeekStart = addDaysIso(data.appState.selectedWeekStart, -7);
  const problemTasks = data.tasks.filter((task) => {
    return task.userId === data.appState.currentUserId
      && task.weekStart === previousWeekStart
      && (task.status === "pending" || task.status === "overdue");
  });

  return {
    isLocked: problemTasks.length > 0,
    problemCount: problemTasks.length,
    previousWeekStart
  };
}

function renderPlanningLock(data) {
  const banner = document.getElementById("planning-lock-banner");
  const title = document.getElementById("planning-lock-title");
  const text = document.getElementById("planning-lock-text");
  const newTaskButton = document.getElementById("new-task-button");

  if (!banner || !title || !text || !newTaskButton) {
    return;
  }

  const lockInfo = getPlanningLockInfo(data);
  document.body.classList.toggle("is-planning-locked", lockInfo.isLocked);
  newTaskButton.disabled = lockInfo.isLocked;
  banner.hidden = !lockInfo.isLocked;

  if (!lockInfo.isLocked) {
    title.textContent = "Есть незакрытые задачи прошлой недели";
    text.textContent = "";
    return;
  }

  const previousWeekEnd = addDaysIso(lockInfo.previousWeekStart, 6);
  title.textContent = `Незакрытых задач: ${lockInfo.problemCount}`;
  text.textContent = `Закройте pending/overdue задачи за ${formatRuDate(lockInfo.previousWeekStart)} - ${formatRuDate(previousWeekEnd)}, чтобы снова создавать новые задачи.`;
}

function renderWeekGrid(data) {
  const gridRoot = document.getElementById("days-grid");

  if (!gridRoot) {
    return;
  }

  gridRoot.textContent = "";

  WEEK_DAYS.forEach((day, index) => {
    const isoDate = addDaysIso(data.appState.selectedWeekStart, index);
    const column = document.createElement("article");
    column.className = "day-column";
    column.setAttribute("aria-label", day.fullName);

    const heading = document.createElement("div");
    heading.className = "day-heading";

    const title = document.createElement("h3");
    title.textContent = day.shortName;

    const dateText = document.createElement("span");
    dateText.className = "day-date";
    dateText.textContent = formatDayMonth(isoDate);

    heading.append(title, dateText);
    column.append(heading, renderDayTasks(data, isoDate));
    gridRoot.append(column);
  });
}

function renderDayTasks(data, isoDate) {
  const tasks = getTasksForDay(data, isoDate);

  if (!tasks.length) {
    const emptySlot = document.createElement("div");
    emptySlot.className = "empty-slot";
    emptySlot.textContent = "Задач нет";
    return emptySlot;
  }

  const taskList = document.createElement("div");
  taskList.className = "task-list";

  tasks.forEach((task) => {
    taskList.append(createTaskCard(data, task));
  });

  return taskList;
}

function getTasksForDay(data, isoDate) {
  return data.tasks
    .filter((task) => {
      return task.userId === data.appState.currentUserId
        && task.weekStart === data.appState.selectedWeekStart
        && task.date === isoDate;
    })
    .sort(compareTasksByTime);
}

function compareTasksByTime(firstTask, secondTask) {
  const firstHasTime = Boolean(firstTask.time);
  const secondHasTime = Boolean(secondTask.time);

  if (firstHasTime !== secondHasTime) {
    return firstHasTime ? -1 : 1;
  }

  if (firstHasTime && secondHasTime && firstTask.time !== secondTask.time) {
    return firstTask.time.localeCompare(secondTask.time);
  }

  return String(firstTask.createdAt || "").localeCompare(String(secondTask.createdAt || ""));
}

function createTaskCard(data, task) {
  const client = data.clients.find((item) => item.id === task.clientId);
  const taskType = data.taskTypes.find((item) => item.id === task.taskTypeId);
  const card = document.createElement("article");
  card.className = `task-card task-card-${task.status || "pending"}`;
  card.dataset.taskId = task.id;
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `Открыть задачу ${task.title}`);
  card.style.borderLeftColor = taskType && taskType.color ? taskType.color : "var(--accent)";

  const title = document.createElement("h4");
  title.textContent = task.title;

  const meta = document.createElement("div");
  meta.className = "task-meta";
  meta.append(
    createTaskPill(client ? client.name : "Клиент не найден"),
    createTaskPill(taskType ? taskType.name : "Тип не найден")
  );

  if (task.time) {
    meta.append(createTaskPill(task.time, "task-time"));
  }

  meta.append(createTaskPill(`${formatHours(task.plannedHours)} ч`));

  if (task.status === "done" && typeof task.actualHours === "number") {
    meta.append(createTaskPill(`Факт ${formatHours(task.actualHours)} ч`, "task-done"));
  }

  if (task.status === "cancelled") {
    meta.append(createTaskPill("Отменена", "task-cancelled"));
  }

  if (task.status === "overdue") {
    meta.append(createTaskPill("Просрочена", "task-overdue"));
  }

  if (task.status === "postponed") {
    meta.append(createTaskPill("Перенесена", "task-postponed"));
  }

  card.append(title, meta);

  if (task.description) {
    const description = document.createElement("p");
    description.className = "directory-item-meta";
    description.textContent = task.description;
    card.append(description);
  }

  if (task.cancelReason) {
    const cancelReason = document.createElement("p");
    cancelReason.className = "directory-item-meta";
    cancelReason.textContent = `Причина: ${task.cancelReason}`;
    card.append(cancelReason);
  }

  return card;
}

function createTaskPill(text, extraClassName) {
  const pill = document.createElement("span");
  pill.className = extraClassName ? `task-pill ${extraClassName}` : "task-pill";
  pill.textContent = text;
  return pill;
}

function renderDictionaries(data) {
  renderClientsList(data.clients);
  renderPlainDictionary("roles-list", data.roles);
  renderPlainDictionary("task-types-list", data.taskTypes);
}

function renderClientsList(clients) {
  const listRoot = document.getElementById("clients-list");

  if (!listRoot) {
    return;
  }

  listRoot.textContent = "";
  const items = document.createElement("div");
  items.className = "directory-items";

  clients.forEach((client) => {
    const item = document.createElement("div");
    item.className = "directory-item";

    const text = document.createElement("div");
    text.className = "directory-item-name";
    text.textContent = client.name;

    const meta = document.createElement("span");
    meta.className = "directory-item-meta";
    meta.textContent = client.status === "archived" ? "В архиве" : "Активен";
    text.append(document.createElement("br"), meta);

    item.append(text);

    if (client.status !== "archived") {
      const archiveButton = document.createElement("button");
      archiveButton.className = "archive-button";
      archiveButton.type = "button";
      archiveButton.dataset.archiveClient = client.id;
      archiveButton.textContent = "Архивировать";
      item.append(archiveButton);
    }

    items.append(item);
  });

  listRoot.append(items);
}

function renderPlainDictionary(rootId, items) {
  const listRoot = document.getElementById(rootId);

  if (!listRoot) {
    return;
  }

  listRoot.textContent = "";

  if (!items.length) {
    const emptyText = document.createElement("p");
    emptyText.className = "directory-empty";
    emptyText.textContent = "Пока пусто";
    listRoot.append(emptyText);
    return;
  }

  const list = document.createElement("div");
  list.className = "directory-items";

  items.forEach((dictionaryItem) => {
    const item = document.createElement("div");
    item.className = "directory-item";

    const name = document.createElement("div");
    name.className = "directory-item-name";
    name.textContent = dictionaryItem.name;

    item.append(name);
    list.append(item);
  });

  listRoot.append(list);
}

function openDictionaryModal(type) {
  const config = DICTIONARY_CONFIG[type];
  const modalRoot = document.getElementById("modal-root");

  if (!config || !modalRoot) {
    return;
  }

  modalRoot.classList.add("is-open");
  modalRoot.textContent = "";

  const panel = document.createElement("section");
  panel.className = "modal-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "dictionary-modal-title");

  const title = document.createElement("h2");
  title.id = "dictionary-modal-title";
  title.textContent = config.title;

  const form = document.createElement("form");
  form.className = "modal-form";
  form.noValidate = true;

  const nameField = document.createElement("label");
  nameField.className = "form-field";
  nameField.textContent = config.label;

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.name = "name";
  nameInput.maxLength = 80;
  nameInput.autocomplete = "off";
  nameInput.required = true;
  nameField.append(nameInput);

  let colorInput = null;

  if (type === "taskType") {
    const colorField = document.createElement("label");
    colorField.className = "form-field";
    colorField.textContent = "Цвет типа задачи";

    colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.name = "color";
    colorInput.value = "#2ee6a6";
    colorField.append(colorInput);
    form.append(nameField, colorField);
  } else {
    form.append(nameField);
  }

  const errorText = document.createElement("p");
  errorText.className = "form-error";
  errorText.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelButton = document.createElement("button");
  cancelButton.className = "button button-secondary";
  cancelButton.type = "button";
  cancelButton.textContent = "Отмена";
  cancelButton.addEventListener("click", closeModal);

  const saveButton = document.createElement("button");
  saveButton.className = "button button-primary";
  saveButton.type = "submit";
  saveButton.textContent = "Сохранить";

  actions.append(cancelButton, saveButton);
  form.append(errorText, actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveDictionaryItem(type, nameInput.value, colorInput ? colorInput.value : null, errorText);
  });

  panel.append(title, form);
  modalRoot.append(panel);
  nameInput.focus();
}

function openTaskModal(taskId) {
  const modalRoot = document.getElementById("modal-root");

  if (!modalRoot || !plannerData) {
    return;
  }

  const task = taskId ? plannerData.tasks.find((item) => item.id === taskId) : null;
  const isEditMode = Boolean(task);
  const isEditable = !isEditMode || task.status === "pending" || task.status === "overdue";
  const activeClients = getClientsForTaskCreation();

  modalRoot.classList.add("is-open");
  modalRoot.textContent = "";

  const panel = document.createElement("section");
  panel.className = "modal-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "task-modal-title");

  const title = document.createElement("h2");
  title.id = "task-modal-title";
  title.textContent = isEditMode ? "Задача" : "Новая задача";

  const form = document.createElement("form");
  form.className = "modal-form";
  form.noValidate = true;

  const taskTitleInput = createInputField("Название задачи", "text", {
    name: "title",
    maxLength: 120,
    value: task ? task.title : "",
    required: true
  });

  const dateInput = createInputField("Дата", "date", {
    name: "date",
    min: plannerData.appState.selectedWeekStart,
    max: addDaysIso(plannerData.appState.selectedWeekStart, 6),
    value: task ? task.date : plannerData.appState.selectedWeekStart,
    required: true
  });

  const timeInput = createInputField("Время", "time", {
    name: "time",
    value: task ? task.time : ""
  });

  const hoursInput = createInputField("План, часов", "number", {
    name: "plannedHours",
    min: "0.1",
    max: "24",
    step: "0.1",
    value: task ? String(task.plannedHours) : "",
    required: true
  });

  const clientSelect = createSelectField("Клиент", "clientId", activeClients, "Нет активных клиентов");
  const taskTypeSelect = createSelectField("Тип задачи", "taskTypeId", plannerData.taskTypes, "Нет типов задач");
  const descriptionField = createTextareaField("Описание", "description");

  if (task) {
    ensureTaskClientOption(clientSelect.control, task.clientId);
    clientSelect.control.value = task.clientId;
    taskTypeSelect.control.value = task.taskTypeId;
    descriptionField.control.value = task.description || "";
  }

  if (!isEditable) {
    [
      taskTitleInput.control,
      clientSelect.control,
      taskTypeSelect.control,
      dateInput.control,
      timeInput.control,
      hoursInput.control,
      descriptionField.control
    ].forEach((control) => {
      control.disabled = true;
    });
  }

  const errorText = document.createElement("p");
  errorText.className = "form-error";
  errorText.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelButton = document.createElement("button");
  cancelButton.className = "button button-secondary";
  cancelButton.type = "button";
  cancelButton.textContent = isEditable ? "Отмена" : "Закрыть";
  cancelButton.addEventListener("click", closeModal);

  const saveButton = document.createElement("button");
  saveButton.className = "button button-primary";
  saveButton.type = "submit";
  saveButton.textContent = isEditMode ? "Сохранить" : "Создать";

  if (isEditMode && task.status === "pending") {
    const deleteButton = document.createElement("button");
    deleteButton.className = "button button-danger";
    deleteButton.type = "button";
    deleteButton.textContent = "Удалить";
    deleteButton.addEventListener("click", () => {
      openDeleteTaskConfirmation(task.id);
    });
    actions.append(deleteButton);
  }

  if (isEditMode && (task.status === "pending" || task.status === "overdue")) {
    const postponeButton = document.createElement("button");
    postponeButton.className = "button button-warning";
    postponeButton.type = "button";
    postponeButton.textContent = "Перенести";
    postponeButton.addEventListener("click", () => {
      openPostponeTaskModal(task.id);
    });

    const doneButton = document.createElement("button");
    doneButton.className = "button button-success";
    doneButton.type = "button";
    doneButton.textContent = "Выполнить";
    doneButton.addEventListener("click", () => {
      openCompleteTaskModal(task.id);
    });

    const cancelTaskButton = document.createElement("button");
    cancelTaskButton.className = "button button-secondary";
    cancelTaskButton.type = "button";
    cancelTaskButton.textContent = "Отменить задачу";
    cancelTaskButton.addEventListener("click", () => {
      openCancelTaskModal(task.id);
    });

    actions.append(postponeButton, cancelTaskButton, doneButton);
  }

  actions.append(cancelButton);

  if (isEditable) {
    actions.append(saveButton);
  }

  form.append(
    taskTitleInput.field,
    clientSelect.field,
    taskTypeSelect.field,
    dateInput.field,
    timeInput.field,
    hoursInput.field,
    descriptionField.field,
    errorText,
    actions
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!isEditable) {
      return;
    }

    saveTask(
      {
        id: task ? task.id : "",
        title: taskTitleInput.control.value,
        clientId: clientSelect.control.value,
        taskTypeId: taskTypeSelect.control.value,
        date: dateInput.control.value,
        time: timeInput.control.value,
        plannedHours: hoursInput.control.value,
        description: descriptionField.control.value
      },
      errorText
    );
  });

  panel.append(title, form);
  modalRoot.append(panel);
  if (isEditable) {
    taskTitleInput.control.focus();
  } else {
    cancelButton.focus();
  }
}

function createInputField(labelText, type, attributes) {
  const field = document.createElement("label");
  field.className = "form-field";
  field.textContent = labelText;

  const control = document.createElement("input");
  control.type = type;

  Object.entries(attributes).forEach(([key, value]) => {
    if (value === true) {
      control.setAttribute(key, "");
    } else if (value !== false && value !== null && value !== undefined) {
      control.setAttribute(key, value);
    }
  });

  field.append(control);
  return {
    field,
    control
  };
}

function createSelectField(labelText, name, items, emptyText) {
  const field = document.createElement("label");
  field.className = "form-field";
  field.textContent = labelText;

  const control = document.createElement("select");
  control.name = name;
  control.required = true;

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = items.length ? "Выберите значение" : emptyText;
  control.append(placeholder);

  items.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.name;
    control.append(option);
  });

  field.append(control);
  return {
    field,
    control
  };
}

function ensureTaskClientOption(select, clientId) {
  if (!clientId || Array.from(select.options).some((option) => option.value === clientId)) {
    return;
  }

  const client = plannerData.clients.find((item) => item.id === clientId);

  if (!client) {
    return;
  }

  const option = document.createElement("option");
  option.value = client.id;
  option.textContent = client.status === "archived" ? `${client.name} (архив)` : client.name;
  select.append(option);
}

function createTextareaField(labelText, name) {
  const field = document.createElement("label");
  field.className = "form-field";
  field.textContent = labelText;

  const control = document.createElement("textarea");
  control.name = name;
  control.maxLength = 400;

  field.append(control);
  return {
    field,
    control
  };
}

function saveTask(formData, errorText) {
  const existingTask = formData.id
    ? plannerData.tasks.find((task) => task.id === formData.id)
    : null;
  const title = formData.title.trim();
  const description = formData.description.trim();
  const plannedHours = Number(formData.plannedHours);

  if (!title || !formData.clientId || !formData.taskTypeId || !formData.date || !formData.plannedHours) {
    errorText.textContent = "Заполните все обязательные поля.";
    return;
  }

  const clientAllowed = getClientsForTaskCreation().some((client) => client.id === formData.clientId)
    || (existingTask && existingTask.clientId === formData.clientId);

  if (!clientAllowed) {
    errorText.textContent = "Выберите активного клиента.";
    return;
  }

  if (!plannerData.taskTypes.some((taskType) => taskType.id === formData.taskTypeId)) {
    errorText.textContent = "Выберите тип задачи.";
    return;
  }

  if (!isDateInSelectedWeek(formData.date)) {
    errorText.textContent = "Дата должна входить в выбранную неделю.";
    return;
  }

  if (!Number.isFinite(plannedHours) || plannedHours < 0.1 || plannedHours > 24) {
    errorText.textContent = "Плановое время должно быть от 0.1 до 24 часов.";
    return;
  }

  if (existingTask) {
    updateTask(existingTask, {
      title,
      description,
      clientId: formData.clientId,
      taskTypeId: formData.taskTypeId,
      date: formData.date,
      time: formData.time || "",
      plannedHours,
      weekStart: getWeekStartIso(parseIsoDate(formData.date))
    }, errorText);
    return;
  }

  const nextTask = {
    id: createId("task"),
    title,
    description,
    userId: plannerData.appState.currentUserId,
    clientId: formData.clientId,
    taskTypeId: formData.taskTypeId,
    date: formData.date,
    time: formData.time || "",
    plannedHours,
    weekStart: getWeekStartIso(parseIsoDate(formData.date)),
    status: "pending",
    createdAt: new Date().toISOString(),
    history: [
      createTaskHistoryEntry("created")
    ]
  };

  plannerData.tasks.push(nextTask);

  if (!savePlannerData()) {
    plannerData.tasks = plannerData.tasks.filter((task) => task.id !== nextTask.id);
    errorText.textContent = "Не удалось сохранить задачу. Проверьте доступность localStorage.";
    return;
  }

  renderAppState(plannerData);
  closeModal();
}

function updateTask(task, nextValues, errorText) {
  if (task.status !== "pending" && task.status !== "overdue") {
    errorText.textContent = "Эту задачу нельзя редактировать.";
    return;
  }

  const previousTask = { ...task };
  const changes = getTaskChanges(previousTask, nextValues);

  if (!Object.keys(changes).length) {
    closeModal();
    return;
  }

  Object.assign(task, nextValues);
  task.history = Array.isArray(task.history) ? task.history : [];
  task.history.push(createTaskHistoryEntry("updated", changes));
  task.updatedAt = new Date().toISOString();

  if (!savePlannerData()) {
    Object.assign(task, previousTask);
    errorText.textContent = "Не удалось сохранить изменения. Проверьте доступность localStorage.";
    return;
  }

  renderAppState(plannerData);
  closeModal();
}

function getTaskChanges(previousTask, nextValues) {
  return Object.keys(nextValues).reduce((changes, key) => {
    if (previousTask[key] !== nextValues[key]) {
      changes[key] = {
        from: previousTask[key],
        to: nextValues[key]
      };
    }

    return changes;
  }, {});
}

function createTaskHistoryEntry(type, changes) {
  return {
    date: new Date().toISOString(),
    userId: plannerData.appState.currentUserId,
    type,
    changes: changes || {}
  };
}

function openDeleteTaskConfirmation(taskId) {
  const task = plannerData.tasks.find((item) => item.id === taskId);
  const modalRoot = document.getElementById("modal-root");

  if (!task || task.status !== "pending" || !modalRoot) {
    return;
  }

  modalRoot.classList.add("is-open");
  modalRoot.textContent = "";

  const panel = document.createElement("section");
  panel.className = "modal-panel";
  panel.setAttribute("role", "alertdialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "delete-task-title");

  const title = document.createElement("h2");
  title.id = "delete-task-title";
  title.textContent = "Удалить задачу?";

  const text = document.createElement("p");
  text.className = "modal-copy";
  text.textContent = "После подтверждения задача полностью исчезнет из хранилища.";

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const cancelButton = document.createElement("button");
  cancelButton.className = "button button-secondary";
  cancelButton.type = "button";
  cancelButton.textContent = "Отмена";
  cancelButton.addEventListener("click", () => {
    openTaskModal(taskId);
  });

  const deleteButton = document.createElement("button");
  deleteButton.className = "button button-danger";
  deleteButton.type = "button";
  deleteButton.textContent = "Удалить";
  deleteButton.addEventListener("click", () => {
    deletePendingTask(taskId);
  });

  actions.append(cancelButton, deleteButton);
  panel.append(title, text, actions);
  modalRoot.append(panel);
  deleteButton.focus();
}

function deletePendingTask(taskId) {
  const taskIndex = plannerData.tasks.findIndex((task) => task.id === taskId && task.status === "pending");

  if (taskIndex === -1) {
    return;
  }

  const removedTask = plannerData.tasks[taskIndex];
  removedTask.history = Array.isArray(removedTask.history) ? removedTask.history : [];
  removedTask.history.push(createTaskHistoryEntry("deleted"));
  plannerData.tasks.splice(taskIndex, 1);

  if (!savePlannerData()) {
    plannerData.tasks.splice(taskIndex, 0, removedTask);
    return;
  }

  renderAppState(plannerData);
  closeModal();
}

function openCompleteTaskModal(taskId) {
  const task = plannerData.tasks.find((item) => item.id === taskId);
  const modalRoot = document.getElementById("modal-root");

  if (!task || !canCloseTask(task) || !modalRoot) {
    return;
  }

  modalRoot.classList.add("is-open");
  modalRoot.textContent = "";

  const panel = document.createElement("section");
  panel.className = "modal-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "complete-task-title");

  const title = document.createElement("h2");
  title.id = "complete-task-title";
  title.textContent = "Выполнить задачу";

  const form = document.createElement("form");
  form.className = "modal-form";
  form.noValidate = true;

  const hoursInput = createInputField("Фактическое время, часов", "number", {
    name: "actualHours",
    min: "0.1",
    max: "24",
    step: "0.1",
    required: true
  });

  const errorText = document.createElement("p");
  errorText.className = "form-error";
  errorText.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const backButton = document.createElement("button");
  backButton.className = "button button-secondary";
  backButton.type = "button";
  backButton.textContent = "Назад";
  backButton.addEventListener("click", () => {
    openTaskModal(taskId);
  });

  const saveButton = document.createElement("button");
  saveButton.className = "button button-success";
  saveButton.type = "submit";
  saveButton.textContent = "Выполнить";

  actions.append(backButton, saveButton);
  form.append(hoursInput.field, errorText, actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    completeTask(taskId, hoursInput.control.value, errorText);
  });

  panel.append(title, form);
  modalRoot.append(panel);
  hoursInput.control.focus();
}

function completeTask(taskId, rawActualHours, errorText) {
  const task = plannerData.tasks.find((item) => item.id === taskId);
  const actualHours = Number(rawActualHours);

  if (!task || !canCloseTask(task)) {
    errorText.textContent = "Эту задачу уже нельзя выполнить.";
    return;
  }

  if (!rawActualHours || !Number.isFinite(actualHours) || actualHours < 0.1 || actualHours > 24) {
    errorText.textContent = "Фактическое время должно быть от 0.1 до 24 часов.";
    return;
  }

  const previousTask = { ...task };
  task.status = "done";
  task.actualHours = actualHours;
  task.completedAt = new Date().toISOString();
  task.history = Array.isArray(task.history) ? task.history : [];
  task.history.push(createTaskHistoryEntry("done", {
    status: {
      from: previousTask.status,
      to: "done"
    },
    actualHours: {
      from: previousTask.actualHours,
      to: actualHours
    }
  }));

  if (!savePlannerData()) {
    Object.assign(task, previousTask);
    errorText.textContent = "Не удалось сохранить выполнение. Проверьте доступность localStorage.";
    return;
  }

  renderAppState(plannerData);
  closeModal();
}

function openCancelTaskModal(taskId) {
  const task = plannerData.tasks.find((item) => item.id === taskId);
  const modalRoot = document.getElementById("modal-root");

  if (!task || !canCloseTask(task) || !modalRoot) {
    return;
  }

  modalRoot.classList.add("is-open");
  modalRoot.textContent = "";

  const panel = document.createElement("section");
  panel.className = "modal-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "cancel-task-title");

  const title = document.createElement("h2");
  title.id = "cancel-task-title";
  title.textContent = "Отменить задачу";

  const form = document.createElement("form");
  form.className = "modal-form";
  form.noValidate = true;

  const reasonField = createTextareaField("Причина отмены", "cancelReason");
  reasonField.control.required = true;

  const errorText = document.createElement("p");
  errorText.className = "form-error";
  errorText.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const backButton = document.createElement("button");
  backButton.className = "button button-secondary";
  backButton.type = "button";
  backButton.textContent = "Назад";
  backButton.addEventListener("click", () => {
    openTaskModal(taskId);
  });

  const saveButton = document.createElement("button");
  saveButton.className = "button button-danger";
  saveButton.type = "submit";
  saveButton.textContent = "Отменить";

  actions.append(backButton, saveButton);
  form.append(reasonField.field, errorText, actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    cancelTask(taskId, reasonField.control.value, errorText);
  });

  panel.append(title, form);
  modalRoot.append(panel);
  reasonField.control.focus();
}

function cancelTask(taskId, rawReason, errorText) {
  const task = plannerData.tasks.find((item) => item.id === taskId);
  const reason = rawReason.trim();

  if (!task || !canCloseTask(task)) {
    errorText.textContent = "Эту задачу уже нельзя отменить.";
    return;
  }

  if (!reason) {
    errorText.textContent = "Укажите причину отмены.";
    return;
  }

  const previousTask = { ...task };
  task.status = "cancelled";
  task.cancelReason = reason;
  task.cancelledAt = new Date().toISOString();
  task.history = Array.isArray(task.history) ? task.history : [];
  task.history.push(createTaskHistoryEntry("cancelled", {
    status: {
      from: previousTask.status,
      to: "cancelled"
    },
    cancelReason: {
      from: previousTask.cancelReason,
      to: reason
    }
  }));

  if (!savePlannerData()) {
    Object.assign(task, previousTask);
    errorText.textContent = "Не удалось сохранить отмену. Проверьте доступность localStorage.";
    return;
  }

  renderAppState(plannerData);
  closeModal();
}

function canCloseTask(task) {
  return task.status === "pending" || task.status === "overdue";
}

function openPostponeTaskModal(taskId) {
  const task = plannerData.tasks.find((item) => item.id === taskId);
  const modalRoot = document.getElementById("modal-root");

  if (!task || !canCloseTask(task) || !modalRoot) {
    return;
  }

  const today = getTodayIso();
  const defaultDate = task.date >= today ? addDaysIso(task.date, 1) : today;

  modalRoot.classList.add("is-open");
  modalRoot.textContent = "";

  const panel = document.createElement("section");
  panel.className = "modal-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "postpone-task-title");

  const title = document.createElement("h2");
  title.id = "postpone-task-title";
  title.textContent = "Перенести задачу";

  const form = document.createElement("form");
  form.className = "modal-form";
  form.noValidate = true;

  const dateInput = createInputField("Новая дата", "date", {
    name: "postponeDate",
    min: today,
    value: defaultDate,
    required: true
  });

  const errorText = document.createElement("p");
  errorText.className = "form-error";
  errorText.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const backButton = document.createElement("button");
  backButton.className = "button button-secondary";
  backButton.type = "button";
  backButton.textContent = "Назад";
  backButton.addEventListener("click", () => {
    openTaskModal(taskId);
  });

  const saveButton = document.createElement("button");
  saveButton.className = "button button-warning";
  saveButton.type = "submit";
  saveButton.textContent = "Перенести";

  actions.append(backButton, saveButton);
  form.append(dateInput.field, errorText, actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    postponeTask(taskId, dateInput.control.value, errorText);
  });

  panel.append(title, form);
  modalRoot.append(panel);
  dateInput.control.focus();
}

function postponeTask(taskId, newDate, errorText) {
  const task = plannerData.tasks.find((item) => item.id === taskId);
  const today = getTodayIso();

  if (!task || !canCloseTask(task)) {
    errorText.textContent = "Эту задачу нельзя перенести.";
    return;
  }

  if (!isIsoDate(newDate)) {
    errorText.textContent = "Выберите новую дату.";
    return;
  }

  if (newDate < today) {
    errorText.textContent = "Нельзя перенести задачу в прошлое.";
    return;
  }

  const previousTask = { ...task };
  const nextTaskId = createId("task");
  const nextTask = {
    ...task,
    id: nextTaskId,
    date: newDate,
    weekStart: getWeekStartIso(parseIsoDate(newDate)),
    status: "pending",
    sourceTaskId: task.id,
    postponedToTaskId: "",
    actualHours: undefined,
    cancelReason: "",
    completedAt: "",
    cancelledAt: "",
    createdAt: new Date().toISOString(),
    updatedAt: "",
    history: [
      createTaskHistoryEntry("created_from_postponed", {
        sourceTaskId: {
          from: "",
          to: task.id
        },
        date: {
          from: task.date,
          to: newDate
        }
      })
    ]
  };

  task.status = "postponed";
  task.postponedToTaskId = nextTaskId;
  task.history = Array.isArray(task.history) ? task.history : [];
  task.history.push(createTaskHistoryEntry("postponed", {
    status: {
      from: previousTask.status,
      to: "postponed"
    },
    postponedToTaskId: {
      from: previousTask.postponedToTaskId,
      to: nextTaskId
    },
    date: {
      from: task.date,
      to: newDate
    }
  }));

  plannerData.tasks.push(nextTask);

  if (!savePlannerData()) {
    Object.assign(task, previousTask);
    plannerData.tasks = plannerData.tasks.filter((item) => item.id !== nextTaskId);
    errorText.textContent = "Не удалось сохранить перенос. Проверьте доступность localStorage.";
    return;
  }

  renderAppState(plannerData);
  closeModal();
}

function updateOverdueTasks() {
  const today = getTodayIso();
  const changedTasks = [];

  plannerData.tasks.forEach((task) => {
    if (task.status === "pending" && isIsoDate(task.date) && task.date < today) {
      changedTasks.push({
        task,
        previousTask: { ...task }
      });

      task.status = "overdue";
      task.history = Array.isArray(task.history) ? task.history : [];
      task.history.push(createTaskHistoryEntry("overdue", {
        status: {
          from: "pending",
          to: "overdue"
        }
      }));
    }
  });

  if (!changedTasks.length) {
    return true;
  }

  if (!savePlannerData()) {
    changedTasks.forEach(({ task, previousTask }) => {
      Object.assign(task, previousTask);
    });
    return false;
  }

  return true;
}

function getTodayIso() {
  return toIsoDate(new Date());
}

function isDateInSelectedWeek(isoDate) {
  const weekStart = plannerData.appState.selectedWeekStart;
  const weekEnd = addDaysIso(weekStart, 6);

  return isIsoDate(isoDate) && isoDate >= weekStart && isoDate <= weekEnd;
}

function saveDictionaryItem(type, rawName, color, errorText) {
  const config = DICTIONARY_CONFIG[type];

  if (!config) {
    return;
  }

  const name = rawName.trim();

  if (!name) {
    errorText.textContent = "Заполните название.";
    return;
  }

  if (hasDictionaryDuplicate(config.collection, name)) {
    errorText.textContent = config.duplicateMessage;
    return;
  }

  const nextItem = config.createItem(name, color);
  plannerData[config.collection].push(nextItem);

  if (!savePlannerData()) {
    plannerData[config.collection] = plannerData[config.collection].filter((item) => item.id !== nextItem.id);
    errorText.textContent = "Не удалось сохранить данные. Проверьте доступность localStorage.";
    return;
  }

  renderAppState(plannerData);
  closeModal();
}

function hasDictionaryDuplicate(collectionName, name) {
  const normalizedName = normalizeDictionaryName(name);

  return plannerData[collectionName].some((item) => {
    return normalizeDictionaryName(item.name) === normalizedName;
  });
}

function normalizeDictionaryName(name) {
  return String(name).trim().toLowerCase();
}

function archiveClient(clientId) {
  const client = plannerData.clients.find((item) => item.id === clientId);

  if (!client || client.status === "archived") {
    return;
  }

  const previousStatus = client.status;
  client.status = "archived";

  if (!savePlannerData()) {
    client.status = previousStatus;
    return;
  }

  renderAppState(plannerData);
}

function getActiveClients() {
  return plannerData.clients.filter((client) => client.status !== "archived");
}

function getClientsForTaskCreation() {
  return getActiveClients();
}

function closeModal() {
  const modalRoot = document.getElementById("modal-root");

  if (!modalRoot) {
    return;
  }

  modalRoot.classList.remove("is-open");
  modalRoot.textContent = "";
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

function formatDayMonth(isoDate) {
  const date = parseIsoDate(isoDate);

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit"
  }).format(date);
}

function formatHours(value) {
  return Number(value).toLocaleString("ru-RU", {
    maximumFractionDigits: 1,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1
  });
}

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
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
