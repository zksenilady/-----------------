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

  if (newTaskButton) {
    newTaskButton.addEventListener("click", openTaskModal);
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
    }
  });

  document.addEventListener("keydown", (event) => {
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
  card.className = "task-card";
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

  card.append(title, meta);

  if (task.description) {
    const description = document.createElement("p");
    description.className = "directory-item-meta";
    description.textContent = task.description;
    card.append(description);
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

function openTaskModal() {
  const modalRoot = document.getElementById("modal-root");

  if (!modalRoot || !plannerData) {
    return;
  }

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
  title.textContent = "Новая задача";

  const form = document.createElement("form");
  form.className = "modal-form";
  form.noValidate = true;

  const taskTitleInput = createInputField("Название задачи", "text", {
    name: "title",
    maxLength: 120,
    required: true
  });

  const dateInput = createInputField("Дата", "date", {
    name: "date",
    min: plannerData.appState.selectedWeekStart,
    max: addDaysIso(plannerData.appState.selectedWeekStart, 6),
    value: plannerData.appState.selectedWeekStart,
    required: true
  });

  const timeInput = createInputField("Время", "time", {
    name: "time"
  });

  const hoursInput = createInputField("План, часов", "number", {
    name: "plannedHours",
    min: "0.1",
    max: "24",
    step: "0.1",
    required: true
  });

  const clientSelect = createSelectField("Клиент", "clientId", activeClients, "Нет активных клиентов");
  const taskTypeSelect = createSelectField("Тип задачи", "taskTypeId", plannerData.taskTypes, "Нет типов задач");
  const descriptionField = createTextareaField("Описание", "description");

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
  saveButton.textContent = "Создать";

  actions.append(cancelButton, saveButton);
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
    saveTask(
      {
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
  taskTitleInput.control.focus();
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
  const title = formData.title.trim();
  const description = formData.description.trim();
  const plannedHours = Number(formData.plannedHours);

  if (!title || !formData.clientId || !formData.taskTypeId || !formData.date || !formData.plannedHours) {
    errorText.textContent = "Заполните все обязательные поля.";
    return;
  }

  if (!getClientsForTaskCreation().some((client) => client.id === formData.clientId)) {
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
    createdAt: new Date().toISOString()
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
