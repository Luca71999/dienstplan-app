const employees = [
  { id: "e1", name: "Anna" },
  { id: "e2", name: "Ben" },
  { id: "e3", name: "Can" },
  { id: "e4", name: "Dina" },
  { id: "e5", name: "Emil" },
  { id: "e6", name: "Fatma" },
];

const requests = [];
const mandatoryEvents = [];
const sickLeaves = [];

const SHIFT_DEFS = [
  { key: "frueh", label: "Früh 06-14", startHour: 6, endHour: 14 },
  { key: "spaet", label: "Spät 14-22", startHour: 14, endHour: 22 },
  { key: "nacht", label: "Nacht 22-06", startHour: 22, endHour: 30 },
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

const planForm = document.getElementById("plan-form");
const planFeedback = document.getElementById("plan-feedback");
const planOutput = document.getElementById("plan-output");
const planMonth = document.getElementById("plan-month");

init();

function init() {
  employees.forEach((e) => {
    const option = document.createElement("option");
    option.value = e.id;
    option.textContent = e.name;
    employeeSelect.appendChild(option);

    const sickOption = document.createElement("option");
    sickOption.value = e.id;
    sickOption.textContent = e.name;
    sickEmployee.appendChild(sickOption);
  });

  const now = new Date();
  planMonth.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  requestForm.addEventListener("submit", onSubmitRequest);
  mandatoryForm.addEventListener("submit", onSubmitMandatory);
  sickForm.addEventListener("submit", onSubmitSickLeave);
  planForm.addEventListener("submit", onCreatePlan);

  renderRequests();
  renderMandatory();
  renderSickLeaves();
}

function onSubmitRequest(event) {
  event.preventDefault();
  setFeedback(requestFeedback, "", false);

  const employeeId = employeeSelect.value;
  const type = requestType.value;
  const date = requestDate.value;

  if (!date) {
    setFeedback(requestFeedback, "Bitte ein Datum wählen.", true);
    return;
  }

  const check = validateRequestDeadline(new Date(), new Date(`${date}T12:00:00`));
  if (!check.ok) {
    setFeedback(requestFeedback, check.message, true);
    return;
  }

  requests.push({ employeeId, type, date, status: "EINGEREICHT" });
  renderRequests();
  setFeedback(requestFeedback, "Antrag wurde gespeichert.", false);
  requestForm.reset();
}

function validateRequestDeadline(submitDate, targetDate) {
  const y = targetDate.getFullYear();
  const m = targetDate.getMonth();
  const deadline = new Date(y, m - 1, 15, 23, 59, 59);

  if (submitDate > deadline) {
    const deadlineStr = `${String(deadline.getDate()).padStart(2, "0")}.${String(deadline.getMonth() + 1).padStart(2, "0")}.${deadline.getFullYear()}`;
    return {
      ok: false,
      message: `Deadline überschritten. Für ${String(m + 1).padStart(2, "0")}/${y} war der Stichtag ${deadlineStr}.`,
    };
  }

  return { ok: true };
}

function onSubmitMandatory(event) {
  event.preventDefault();
  setFeedback(mandatoryFeedback, "", false);

  const title = document.getElementById("mandatory-title").value.trim();
  const start = document.getElementById("mandatory-start").value;
  const end = document.getElementById("mandatory-end").value;

  if (!title || !start || !end) {
    setFeedback(mandatoryFeedback, "Bitte alle Felder ausfüllen.", true);
    return;
  }

  if (new Date(end) <= new Date(start)) {
    setFeedback(mandatoryFeedback, "Ende muss nach dem Start liegen.", true);
    return;
  }

  mandatoryEvents.push({ title, start, end });
  renderMandatory();
  setFeedback(mandatoryFeedback, "Pflichttermin gespeichert.", false);
  mandatoryForm.reset();
}

function onCreatePlan(event) {
  event.preventDefault();
  setFeedback(planFeedback, "", false);

  const monthValue = planMonth.value;
  const minStaff = Number(document.getElementById("min-staff").value);

  if (!monthValue || Number.isNaN(minStaff) || minStaff < 1) {
    setFeedback(planFeedback, "Bitte gültigen Monat und Mindestbesetzung angeben.", true);
    return;
  }

  const [yearStr, monthStr] = monthValue.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr) - 1;

  const plan = createMonthlyPlan(year, month, minStaff);
  renderPlan(plan);

  if (plan.warnings.length) {
    setFeedback(planFeedback, `Plan erstellt mit ${plan.warnings.length} Warnung(en).`, true);
  } else {
    setFeedback(planFeedback, "Plan erfolgreich erstellt.", false);
  }
}

function onSubmitSickLeave(event) {
  event.preventDefault();
  setFeedback(sickFeedback, "", false);

  const employeeId = sickEmployee.value;
  const type = document.getElementById("sick-type").value;
  const start = document.getElementById("sick-start").value;
  const end = document.getElementById("sick-end").value;

  if (!employeeId || !type || !start || !end) {
    setFeedback(sickFeedback, "Bitte alle Felder ausfüllen.", true);
    return;
  }

  if (new Date(`${end}T23:59:59`) < new Date(`${start}T00:00:00`)) {
    setFeedback(sickFeedback, "Bis-Datum muss am oder nach dem Von-Datum liegen.", true);
    return;
  }

  sickLeaves.push({ employeeId, type, start, end, status: "AKTIV" });
  renderSickLeaves();
  setFeedback(sickFeedback, "Krankmeldung gespeichert.", false);
  sickForm.reset();
}

function createMonthlyPlan(year, month, minStaff) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = [];
  const warnings = [];
  let rotation = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day, 12, 0, 0);
    const isoDate = toIsoDate(date);
    const shiftAssignments = {};

    SHIFT_DEFS.forEach((shiftDef) => {
      const available = employees.filter((e) => isEmployeeAvailable(e.id, date, shiftDef));
      const assigned = [];

      for (let i = 0; i < available.length && assigned.length < minStaff; i += 1) {
        const index = (rotation + i) % available.length;
        assigned.push(available[index].name);
      }

      rotation = (rotation + 1) % employees.length;

      if (assigned.length < minStaff) {
        warnings.push(`${isoDate} ${shiftDef.label}: Unterbesetzung (${assigned.length}/${minStaff})`);
      }

      shiftAssignments[shiftDef.label] = assigned;
    });

    rows.push({ date: isoDate, shifts: shiftAssignments });
  }

  return { rows, warnings };
}

function isEmployeeAvailable(employeeId, date, shiftDef) {
  const day = toIsoDate(date);
  const hasRequest = requests.some((r) => r.employeeId === employeeId && r.date === day);

  if (hasRequest) {
    return false;
  }

  const hasSickLeave = sickLeaves.some((leave) => {
    if (leave.employeeId !== employeeId) {
      return false;
    }
    const leaveStart = new Date(`${leave.start}T00:00:00`);
    const leaveEnd = new Date(`${leave.end}T23:59:59`);
    return date >= leaveStart && date <= leaveEnd;
  });

  if (hasSickLeave) {
    return false;
  }

  const shiftStart = new Date(date);
  shiftStart.setHours(shiftDef.startHour % 24, 0, 0, 0);

  const shiftEnd = new Date(date);
  if (shiftDef.endHour >= 24) {
    shiftEnd.setDate(shiftEnd.getDate() + 1);
  }
  shiftEnd.setHours(shiftDef.endHour % 24, 0, 0, 0);

  const hasMandatoryConflict = mandatoryEvents.some((ev) => {
    const eventStart = new Date(ev.start);
    const eventEnd = new Date(ev.end);
    return eventStart < shiftEnd && eventEnd > shiftStart;
  });

  return !hasMandatoryConflict;
}

function renderRequests() {
  requestList.innerHTML = "";
  requests.forEach((r) => {
    const li = document.createElement("li");
    const employeeName = employees.find((e) => e.id === r.employeeId)?.name || r.employeeId;
    li.textContent = `${r.date}: ${employeeName} (${r.type}, ${r.status})`;
    requestList.appendChild(li);
  });
}

function renderMandatory() {
  mandatoryList.innerHTML = "";
  mandatoryEvents.forEach((ev) => {
    const li = document.createElement("li");
    li.textContent = `${formatDateTime(ev.start)} - ${formatDateTime(ev.end)} | ${ev.title} (Pflicht)`;
    mandatoryList.appendChild(li);
  });
}

function renderSickLeaves() {
  sickList.innerHTML = "";
  sickLeaves.forEach((leave) => {
    const li = document.createElement("li");
    const employeeName = employees.find((e) => e.id === leave.employeeId)?.name || leave.employeeId;
    li.textContent = `${leave.start} bis ${leave.end}: ${employeeName} (${leave.type}, ${leave.status})`;
    sickList.appendChild(li);
  });
}

function renderPlan(plan) {
  let html = "<table><thead><tr><th>Datum</th>";
  SHIFT_DEFS.forEach((s) => {
    html += `<th>${s.label}</th>`;
  });
  html += "</tr></thead><tbody>";

  plan.rows.forEach((row) => {
    html += `<tr><td>${row.date}</td>`;
    SHIFT_DEFS.forEach((s) => {
      const assigned = row.shifts[s.label];
      html += `<td>${assigned.length ? assigned.join(", ") : "<span class=\"warn\">Keine Zuweisung</span>"}</td>`;
    });
    html += "</tr>";
  });

  html += "</tbody></table>";

  if (plan.warnings.length) {
    html += "<h3>Warnungen</h3><ul>";
    plan.warnings.forEach((w) => {
      html += `<li class=\"warn\">${w}</li>`;
    });
    html += "</ul>";
  }

  planOutput.innerHTML = html;
}

function toIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDateTime(dateTime) {
  const d = new Date(dateTime);
  return `${toIsoDate(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function setFeedback(element, message, isError) {
  element.textContent = message;
  element.classList.remove("error", "success");
  if (!message) {
    return;
  }
  element.classList.add(isError ? "error" : "success");
}
