let employees = [];
let requests = [];
let mandatoryEvents = [];
let sickLeaves = [];
let contractHoursByEmployee = {};

const SHIFT_DEFS = [
  { key: "frueh", label: "Frueh 06-14", startHour: 6, endHour: 14, fixedMinStaff: 1 },
  { key: "spaet", label: "Spaet 14-22", startHour: 14, endHour: 22 },
  { key: "nacht", label: "Nacht 22-06", startHour: 22, endHour: 30, fixedMinStaff: 1 },
];

const employeeSelect = document.getElementById("request-employee");
const requestForm = document.getElementById("request-form");
const requestDate = document.getElementById("request-date");
const requestType = document.getElementById("request-type");
const requestFeedback = document.getElementById("request-feedback");
const requestList = document.getElementById("request-list");

const mandatoryForm = document.getElementById("mandatory-form");
const mandatoryFeedback = document.getElementById("mandatory-feedback");
const mandatoryList = document.getElementById("mandatory-list");

const sickForm = document.getElementById("sick-form");
const sickEmployee = document.getElementById("sick-employee");
const sickFeedback = document.getElementById("sick-feedback");
const sickList = document.getElementById("sick-list");

const contractForm = document.getElementById("contract-form");
const contractEmployee = document.getElementById("contract-employee");
const contractHoursInput = document.getElementById("contract-hours");
const contractFeedback = document.getElementById("contract-feedback");
const contractList = document.getElementById("contract-list");

const employeeForm = document.getElementById("employee-form");
const employeeNameInput = document.getElementById("employee-name");
const employeeFeedback = document.getElementById("employee-feedback");

const planForm = document.getElementById("plan-form");
const planFeedback = document.getElementById("plan-feedback");
const planOutput = document.getElementById("plan-output");
const planMonth = document.getElementById("plan-month");

const authRole = document.getElementById("auth-role");
const authEmployee = document.getElementById("auth-employee");
const authEmployeeLabel = document.getElementById("auth-employee-label");
const roleHint = document.getElementById("role-hint");
const teamleaderSections = document.querySelectorAll(".teamleader-only");

const teamleadLoginForm = document.getElementById("teamlead-login-form");
const teamleadUsername = document.getElementById("teamlead-username");
const teamleadPassword = document.getElementById("teamlead-password");
const teamleadLogout = document.getElementById("teamlead-logout");
const teamleadAuthFeedback = document.getElementById("teamlead-auth-feedback");

const state = {
  role: "MITARBEITER",
  currentEmployeeId: "",
  teamleadToken: localStorage.getItem("teamleadToken") || "",
};

init();

async function init() {
  bindEvents();
  const now = new Date();
  planMonth.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  await loadBootstrap();
  applyRoleAccess();
  renderAll();
}

function bindEvents() {
  requestForm.addEventListener("submit", onSubmitRequest);
  mandatoryForm.addEventListener("submit", onSubmitMandatory);
  sickForm.addEventListener("submit", onSubmitSickLeave);
  contractForm.addEventListener("submit", onSubmitContractHours);
  employeeForm.addEventListener("submit", onSubmitEmployee);
  contractEmployee.addEventListener("change", onChangeContractEmployee);
  planForm.addEventListener("submit", onCreatePlan);
  authRole.addEventListener("change", onChangeRole);
  authEmployee.addEventListener("change", onChangeEmployee);
  teamleadLoginForm.addEventListener("submit", onTeamleadLogin);
  teamleadLogout.addEventListener("click", onTeamleadLogout);
}

async function loadBootstrap() {
  try {
    const data = await apiGet("/api/bootstrap");
    employees = data.employees || [];
    requests = (data.requests || []).map((r) => ({
      ...r,
      employeeId: String(r.employee_id),
      status: r.status,
    }));
    mandatoryEvents = (data.mandatoryEvents || []).map((e) => ({
      ...e,
      start: e.start,
      end: e.end,
    }));
    sickLeaves = (data.sickLeaves || []).map((s) => ({
      ...s,
      employeeId: String(s.employee_id),
      start: s.start,
      end: s.end,
      status: s.status,
    }));
    contractHoursByEmployee = data.contracts || {};

    if (!state.currentEmployeeId && employees.length > 0) {
      state.currentEmployeeId = String(employees[0].id);
    }
  } catch (error) {
    setFeedback(requestFeedback, `Backend-Fehler: ${error.message}`, true);
  }
}

function renderAll() {
  renderEmployeeSelectOptions();
  renderRequests();
  renderMandatory();
  renderSickLeaves();
  renderContractHours();
}

async function onTeamleadLogin(event) {
  event.preventDefault();
  const username = teamleadUsername.value.trim();
  const password = teamleadPassword.value;
  try {
    const result = await apiPost("/api/login", { username, password });
    state.teamleadToken = result.token;
    localStorage.setItem("teamleadToken", result.token);
    teamleadPassword.value = "";
    setFeedback(teamleadAuthFeedback, "Login erfolgreich.", false);
    applyRoleAccess();
  } catch (error) {
    state.teamleadToken = "";
    localStorage.removeItem("teamleadToken");
    setFeedback(teamleadAuthFeedback, "Login fehlgeschlagen.", true);
    applyRoleAccess();
  }
}

async function onTeamleadLogout() {
  if (state.teamleadToken) {
    try {
      await apiPost("/api/logout", {}, true);
    } catch (_error) {
      // Ignore network/logout errors.
    }
  }
  state.teamleadToken = "";
  localStorage.removeItem("teamleadToken");
  teamleadUsername.value = "";
  teamleadPassword.value = "";
  setFeedback(teamleadAuthFeedback, "Abgemeldet.", false);
  applyRoleAccess();
}

async function onSubmitEmployee(event) {
  event.preventDefault();
  setFeedback(employeeFeedback, "", false);
  if (!ensureTeamleiter(employeeFeedback)) {
    return;
  }

  const name = employeeNameInput.value.trim();
  if (!name) {
    setFeedback(employeeFeedback, "Bitte einen Namen eingeben.", true);
    return;
  }

  try {
    await apiPost("/api/employees", { name }, true);
    employeeForm.reset();
    await loadBootstrap();
    renderAll();
    setFeedback(employeeFeedback, `Mitarbeiter ${name} wurde angelegt.`, false);
  } catch (error) {
    setFeedback(employeeFeedback, `Fehler: ${error.message}`, true);
  }
}

async function onSubmitContractHours(event) {
  event.preventDefault();
  setFeedback(contractFeedback, "", false);
  if (!ensureTeamleiter(contractFeedback)) {
    return;
  }

  const employeeId = contractEmployee.value;
  const hours = Number(contractHoursInput.value);
  if (!employeeId || Number.isNaN(hours) || hours <= 0) {
    setFeedback(contractFeedback, "Bitte gueltige Wochenstunden eingeben.", true);
    return;
  }

  try {
    await apiPost("/api/contracts", { employeeId, hours }, true);
    contractHoursByEmployee[employeeId] = hours;
    renderContractHours();
    setFeedback(contractFeedback, "Vertragsstunden gespeichert.", false);
  } catch (error) {
    setFeedback(contractFeedback, `Fehler: ${error.message}`, true);
  }
}

async function onSubmitMandatory(event) {
  event.preventDefault();
  setFeedback(mandatoryFeedback, "", false);
  if (!ensureTeamleiter(mandatoryFeedback)) {
    return;
  }

  const title = document.getElementById("mandatory-title").value.trim();
  const start = document.getElementById("mandatory-start").value;
  const end = document.getElementById("mandatory-end").value;
  if (!title || !start || !end) {
    setFeedback(mandatoryFeedback, "Bitte alle Felder ausfuellen.", true);
    return;
  }
  if (new Date(end) <= new Date(start)) {
    setFeedback(mandatoryFeedback, "Ende muss nach dem Start liegen.", true);
    return;
  }

  try {
    await apiPost("/api/mandatory-events", { title, start, end }, true);
    mandatoryForm.reset();
    await loadBootstrap();
    renderMandatory();
    setFeedback(mandatoryFeedback, "Pflichttermin gespeichert.", false);
  } catch (error) {
    setFeedback(mandatoryFeedback, `Fehler: ${error.message}`, true);
  }
}

async function onSubmitSickLeave(event) {
  event.preventDefault();
  setFeedback(sickFeedback, "", false);
  if (!ensureTeamleiter(sickFeedback)) {
    return;
  }

  const employeeId = sickEmployee.value;
  const type = document.getElementById("sick-type").value;
  const start = document.getElementById("sick-start").value;
  const end = document.getElementById("sick-end").value;
  if (!employeeId || !type || !start || !end) {
    setFeedback(sickFeedback, "Bitte alle Felder ausfuellen.", true);
    return;
  }
  if (new Date(`${end}T23:59:59`) < new Date(`${start}T00:00:00`)) {
    setFeedback(sickFeedback, "Bis-Datum muss am oder nach dem Von-Datum liegen.", true);
    return;
  }

  try {
    await apiPost("/api/sick-leaves", { employeeId, type, start, end }, true);
    sickForm.reset();
    await loadBootstrap();
    renderSickLeaves();
    setFeedback(sickFeedback, "Krankmeldung gespeichert.", false);
  } catch (error) {
    setFeedback(sickFeedback, `Fehler: ${error.message}`, true);
  }
}

async function onSubmitRequest(event) {
  event.preventDefault();
  setFeedback(requestFeedback, "", false);

  const employeeId = state.role === "MITARBEITER" ? state.currentEmployeeId : employeeSelect.value;
  const type = requestType.value;
  const date = requestDate.value;
  if (!date) {
    setFeedback(requestFeedback, "Bitte ein Datum waehlen.", true);
    return;
  }

  const check = validateRequestDeadline(new Date(), new Date(`${date}T12:00:00`));
  if (!check.ok) {
    setFeedback(requestFeedback, check.message, true);
    return;
  }

  try {
    await apiPost("/api/requests", { employeeId, type, date });
    requestForm.reset();
    if (state.role === "MITARBEITER") {
      employeeSelect.value = state.currentEmployeeId;
    }
    await loadBootstrap();
    renderRequests();
    setFeedback(requestFeedback, "Antrag wurde gespeichert.", false);
  } catch (error) {
    setFeedback(requestFeedback, `Fehler: ${error.message}`, true);
  }
}

function validateRequestDeadline(submitDate, targetDate) {
  const y = targetDate.getFullYear();
  const m = targetDate.getMonth();
  const deadline = new Date(y, m - 1, 15, 23, 59, 59);

  if (submitDate > deadline) {
    const deadlineStr = `${String(deadline.getDate()).padStart(2, "0")}.${String(deadline.getMonth() + 1).padStart(2, "0")}.${deadline.getFullYear()}`;
    return {
      ok: false,
      message: `Deadline ueberschritten. Fuer ${String(m + 1).padStart(2, "0")}/${y} war der Stichtag ${deadlineStr}.`,
    };
  }

  return { ok: true };
}

function onCreatePlan(event) {
  event.preventDefault();
  setFeedback(planFeedback, "", false);
  if (!ensureTeamleiter(planFeedback)) {
    return;
  }

  const monthValue = planMonth.value;
  const minStaff = Number(document.getElementById("min-staff").value);
  if (!monthValue || Number.isNaN(minStaff) || minStaff < 1) {
    setFeedback(planFeedback, "Bitte gueltigen Monat und Mindestbesetzung angeben.", true);
    return;
  }

  const [yearStr, monthStr] = monthValue.split("-");
  const plan = createMonthlyPlan(Number(yearStr), Number(monthStr) - 1, minStaff);
  renderPlan(plan);
  if (plan.warnings.length) {
    setFeedback(planFeedback, `Plan erstellt mit ${plan.warnings.length} Warnung(en).`, true);
  } else {
    setFeedback(planFeedback, "Plan erfolgreich erstellt.", false);
  }
}

function createMonthlyPlan(year, month, minStaff) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = [];
  const warnings = [];
  const weekHoursMap = new Map();

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day, 12, 0, 0);
    const isoDate = toIsoDate(date);
    const shiftAssignments = {};

    SHIFT_DEFS.forEach((shiftDef) => {
      const shiftRange = getShiftRange(date, shiftDef);
      const weekKey = getIsoWeekKey(shiftRange.start);
      const shiftWeightedHours = getWeightedShiftHours(shiftRange.start, shiftRange.end);
      const requiredStaff = getRequiredStaffForShift(shiftDef, minStaff);

      const available = employees
        .filter((employee) => isEmployeeAvailable(String(employee.id), shiftRange))
        .map((employee) => {
          const employeeId = String(employee.id);
          const currentWeekHours = getWeekHours(weekHoursMap, employeeId, weekKey);
          const contractHours = Number(contractHoursByEmployee[employeeId] || 40);
          return { ...employee, employeeId, currentWeekHours, contractHours };
        })
        .filter((employee) => employee.currentWeekHours + shiftWeightedHours <= employee.contractHours)
        .sort((a, b) => a.currentWeekHours - b.currentWeekHours);

      const assigned = [];
      for (let i = 0; i < available.length && assigned.length < requiredStaff; i += 1) {
        const selected = available[i];
        assigned.push(selected.name);
        const current = getWeekHours(weekHoursMap, selected.employeeId, weekKey);
        weekHoursMap.set(`${selected.employeeId}|${weekKey}`, roundToHalfHour(current + shiftWeightedHours));
      }

      if (assigned.length < requiredStaff) {
        warnings.push(`${isoDate} ${shiftDef.label}: Unterbesetzung (${assigned.length}/${requiredStaff})`);
      }

      shiftAssignments[shiftDef.label] = assigned;
    });

    rows.push({ date: isoDate, shifts: shiftAssignments });
  }

  return { rows, warnings, weeklySummary: buildWeeklySummary(weekHoursMap) };
}

function isEmployeeAvailable(employeeId, shiftRange) {
  const day = toIsoDate(shiftRange.start);
  const hasRequest = requests.some((r) => String(r.employeeId) === employeeId && r.date === day);
  if (hasRequest) {
    return false;
  }

  const hasSickLeave = sickLeaves.some((leave) => {
    if (String(leave.employeeId) !== employeeId) {
      return false;
    }
    const leaveStart = new Date(`${leave.start}T00:00:00`);
    const leaveEnd = new Date(`${leave.end}T23:59:59`);
    return leaveStart < shiftRange.end && leaveEnd > shiftRange.start;
  });
  if (hasSickLeave) {
    return false;
  }

  const hasMandatoryConflict = mandatoryEvents.some((eventItem) => {
    const eventStart = new Date(eventItem.start);
    const eventEnd = new Date(eventItem.end);
    return eventStart < shiftRange.end && eventEnd > shiftRange.start;
  });
  return !hasMandatoryConflict;
}

function onChangeRole(event) {
  state.role = event.target.value;
  setFeedback(teamleadAuthFeedback, "", false);
  applyRoleAccess();
  renderRequests();
}

function onChangeEmployee(event) {
  state.currentEmployeeId = event.target.value;
  if (state.role === "MITARBEITER") {
    employeeSelect.value = state.currentEmployeeId;
    renderRequests();
  }
}

function onChangeContractEmployee(event) {
  const employeeId = event.target.value;
  contractHoursInput.value = String(contractHoursByEmployee[employeeId] || 40);
}

function applyRoleAccess() {
  const isTeamleiter = state.role === "TEAMLEITER";
  const canUseTeamleiterFeatures = isTeamleiter && Boolean(state.teamleadToken);

  teamleaderSections.forEach((section) => {
    section.classList.toggle("hidden", !canUseTeamleiterFeatures);
  });
  teamleadLoginForm.classList.toggle("hidden", !isTeamleiter);
  teamleadLogout.classList.toggle("hidden", !state.teamleadToken);
  authEmployeeLabel.classList.toggle("hidden", isTeamleiter);

  employeeSelect.disabled = state.role === "MITARBEITER";
  if (state.role === "MITARBEITER" && state.currentEmployeeId) {
    employeeSelect.value = state.currentEmployeeId;
  }

  roleHint.textContent = canUseTeamleiterFeatures
    ? "Teamleiter-Modus aktiv. Alle Leitungsfunktionen sind freigeschaltet."
    : isTeamleiter
      ? "Teamleiter-Modus gewaehlt. Bitte mit Benutzername und Passwort anmelden."
      : "Mitarbeiter-Modus: Nur eigene Wunschfrei- und Arzttermine sind erlaubt.";
}

function ensureTeamleiter(feedbackElement) {
  if (state.role !== "TEAMLEITER" || !state.teamleadToken) {
    setFeedback(feedbackElement, "Diese Funktion ist nur fuer eingeloggte Teamleiter erlaubt.", true);
    return false;
  }
  return true;
}

function renderEmployeeSelectOptions() {
  fillSelectFromEmployees(employeeSelect);
  fillSelectFromEmployees(sickEmployee);
  fillSelectFromEmployees(authEmployee);
  fillSelectFromEmployees(contractEmployee);

  if (!state.currentEmployeeId && employees.length > 0) {
    state.currentEmployeeId = String(employees[0].id);
  }
  if (state.currentEmployeeId) {
    authEmployee.value = state.currentEmployeeId;
    employeeSelect.value = state.currentEmployeeId;
  }
  contractHoursInput.value = String(contractHoursByEmployee[contractEmployee.value] || 40);
}

function renderRequests() {
  requestList.innerHTML = "";
  const visibleRequests =
    state.role === "TEAMLEITER"
      ? requests
      : requests.filter((requestItem) => String(requestItem.employeeId) === state.currentEmployeeId);

  visibleRequests.forEach((requestItem) => {
    const li = document.createElement("li");
    const employeeName = getEmployeeNameById(String(requestItem.employeeId));
    li.textContent = `${requestItem.date}: ${employeeName} (${requestItem.type}, ${requestItem.status})`;
    requestList.appendChild(li);
  });
}

function renderMandatory() {
  mandatoryList.innerHTML = "";
  mandatoryEvents.forEach((eventItem) => {
    const li = document.createElement("li");
    li.textContent = `${formatDateTime(eventItem.start)} - ${formatDateTime(eventItem.end)} | ${eventItem.title} (Pflicht)`;
    mandatoryList.appendChild(li);
  });
}

function renderSickLeaves() {
  sickList.innerHTML = "";
  sickLeaves.forEach((leave) => {
    const li = document.createElement("li");
    li.textContent = `${leave.start} bis ${leave.end}: ${getEmployeeNameById(String(leave.employeeId))} (${leave.type}, ${leave.status})`;
    sickList.appendChild(li);
  });
}

function renderContractHours() {
  contractList.innerHTML = "";
  employees.forEach((employee) => {
    const employeeId = String(employee.id);
    const li = document.createElement("li");
    li.textContent = `${employee.name}: ${Number(contractHoursByEmployee[employeeId] || 40)} Std/Woche`;
    contractList.appendChild(li);
  });
}

function renderPlan(plan) {
  let html = "<table><thead><tr><th>Datum</th>";
  SHIFT_DEFS.forEach((shift) => {
    html += `<th>${shift.label}</th>`;
  });
  html += "</tr></thead><tbody>";

  plan.rows.forEach((row) => {
    html += `<tr><td>${row.date}</td>`;
    SHIFT_DEFS.forEach((shift) => {
      const assigned = row.shifts[shift.label];
      html += `<td>${assigned.length ? assigned.join(", ") : "<span class=\"warn\">Keine Zuweisung</span>"}</td>`;
    });
    html += "</tr>";
  });

  html += "</tbody></table>";

  if (plan.warnings.length) {
    html += "<h3>Warnungen</h3><ul>";
    plan.warnings.forEach((warning) => {
      html += `<li class=\"warn\">${warning}</li>`;
    });
    html += "</ul>";
  }

  html += "<h3>Wochenstunden (gewichtet)</h3><ul>";
  if (!plan.weeklySummary.length) {
    html += "<li>Keine Stunden im gewaehlten Monat.</li>";
  } else {
    plan.weeklySummary.forEach((entry) => {
      html += `<li>${entry.week}: ${entry.employeeName} ${entry.hours}h / Vertrag ${entry.contractHours}h</li>`;
    });
  }
  html += "</ul>";

  planOutput.innerHTML = html;
}

function fillSelectFromEmployees(selectElement) {
  const currentValue = selectElement.value;
  selectElement.innerHTML = "";
  employees.forEach((employee) => {
    const option = document.createElement("option");
    option.value = String(employee.id);
    option.textContent = employee.name;
    selectElement.appendChild(option);
  });

  if (currentValue && employees.some((employee) => String(employee.id) === currentValue)) {
    selectElement.value = currentValue;
  }
}

function getEmployeeNameById(employeeId) {
  return employees.find((employee) => String(employee.id) === String(employeeId))?.name || employeeId;
}

async function apiGet(path) {
  const response = await fetch(path);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }
  return data;
}

async function apiPost(path, body, needsAuth = false) {
  const headers = { "Content-Type": "application/json" };
  if (needsAuth && state.teamleadToken) {
    headers.Authorization = `Bearer ${state.teamleadToken}`;
  }
  const response = await fetch(path, {
    method: "POST",
    headers,
    body: JSON.stringify(body || {}),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }
  return data;
}

function setFeedback(element, message, isError) {
  element.textContent = message;
  element.classList.remove("error", "success");
  if (!message) {
    return;
  }
  element.classList.add(isError ? "error" : "success");
}

function toIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDateTime(dateTime) {
  const d = new Date(dateTime);
  return `${toIsoDate(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function getShiftRange(date, shiftDef) {
  const shiftStart = new Date(date);
  shiftStart.setHours(shiftDef.startHour % 24, 0, 0, 0);

  const shiftEnd = new Date(date);
  if (shiftDef.endHour >= 24) {
    shiftEnd.setDate(shiftEnd.getDate() + 1);
  }
  shiftEnd.setHours(shiftDef.endHour % 24, 0, 0, 0);

  return { start: shiftStart, end: shiftEnd };
}

function getWeightedShiftHours(shiftStart, shiftEnd) {
  const baseHours = (shiftEnd - shiftStart) / (1000 * 60 * 60);
  const nightHours = getNightHours(shiftStart, shiftEnd);
  return roundToHalfHour(baseHours + nightHours);
}

function getNightHours(start, end) {
  let total = 0;
  let cursor = new Date(start);
  while (cursor < end) {
    const next = new Date(cursor.getTime() + 30 * 60 * 1000);
    const hour = cursor.getHours();
    if (hour >= 23 || hour < 6) {
      total += 0.5;
    }
    cursor = next;
  }
  return total;
}

function getIsoWeekKey(date) {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((temp - yearStart) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function getWeekHours(weekHoursMap, employeeId, weekKey) {
  return weekHoursMap.get(`${employeeId}|${weekKey}`) || 0;
}

function buildWeeklySummary(weekHoursMap) {
  const summary = [];
  weekHoursMap.forEach((hours, key) => {
    const [employeeId, week] = key.split("|");
    summary.push({
      week,
      employeeName: getEmployeeNameById(employeeId),
      hours: roundToHalfHour(hours),
      contractHours: Number(contractHoursByEmployee[employeeId] || 40),
    });
  });
  summary.sort((a, b) => a.week.localeCompare(b.week) || a.employeeName.localeCompare(b.employeeName));
  return summary;
}

function roundToHalfHour(value) {
  return Math.round(value * 2) / 2;
}

function getRequiredStaffForShift(shiftDef, minStaffForSpaet) {
  if (typeof shiftDef.fixedMinStaff === "number") {
    return shiftDef.fixedMinStaff;
  }
  return minStaffForSpaet;
}
