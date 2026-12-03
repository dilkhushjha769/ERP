"use strict";

const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries([
  "class-name", "session-date", "student-count", "notice", "photo-placeholder",
  "photo", "sample-preview", "sample-context", "sample-rows", "register", "extract",
  "sample", "manual", "source", "review-form", "empty", "review-fields", "review-rows",
  "review-count", "mark-present", "reviewed", "ai-consent-row", "ai-consent", "save", "feedback", "saved-empty", "saved-rows",
].map((id) => [id, $(id)]));

const state = { config: null, file: null, photoUrl: null, draft: null, busy: false };
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png"];

async function api(path, body, type = "application/json") {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": type, "X-Attendance-Token": state.config.csrfToken },
    body: type === "application/json" ? JSON.stringify(body) : body,
  };
  const response = await fetch(path, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof result.error === "string" ? result.error : "The request failed. Try again.";
    throw new Error(message);
  }
  return result;
}

function label(text, className) {
  const node = document.createElement("span");
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function pairList(target, entries, strong = false) {
  target.replaceChildren(...entries.map(({ name, status }) => {
    const row = document.createElement("li");
    const mark = document.createElement(strong ? "strong" : "span");
    mark.textContent = status || "Needs review";
    row.append(label(name), mark);
    return row;
  }));
}

function feedback(message, error = false) {
  ui.feedback.textContent = message;
  ui.feedback.dataset.error = String(error);
}

function draftInputs() {
  return Array.from(ui["review-rows"].querySelectorAll("select"));
}

function syncControls() {
  const selects = draftInputs();
  const count = selects.filter((control) => control.value !== "").length;
  ui["review-count"].textContent = selects.length ? count + " of " + selects.length + " statuses selected" : "";
  ui["mark-present"].disabled = state.busy || count === selects.length;
  ui.save.disabled = state.busy || !state.draft || !selects.length || count !== selects.length || !ui.reviewed.checked;
  ui.extract.disabled = state.busy || !state.config?.ocrAvailable || !state.file
    || (state.config?.ocrMode === "cloud" && !ui["ai-consent"].checked);
  ui.sample.disabled = state.busy || !state.config;
  ui.manual.disabled = state.busy || !state.config;
  ui.register.disabled = state.busy || !state.config;
  ui["review-fields"].disabled = state.busy;
}

async function run(message, work) {
  if (state.busy) return;
  state.busy = true;
  syncControls();
  feedback(message);
  try {
    await work();
  } catch (error) {
    feedback(error.message || "The service is unavailable. Try again.", true);
  } finally {
    state.busy = false;
    syncControls();
  }
}

function clearDraft() {
  state.draft = null;
  ui.reviewed.checked = false;
  ui["review-rows"].replaceChildren();
  ui["review-fields"].hidden = true;
  ui.empty.hidden = false;
}

function clearPhoto() {
  state.file = null;
  ui.register.value = "";
  ui.photo.hidden = true;
  ui.photo.removeAttribute("src");
  if (state.photoUrl) URL.revokeObjectURL(state.photoUrl);
  state.photoUrl = null;
}

function renderDraft(draft) {
  state.draft = draft;
  ui.reviewed.checked = false;
  ui.empty.hidden = true;
  ui["review-fields"].hidden = false;
  ui["review-rows"].replaceChildren(...draft.rows.map((entry, index) => {
    const row = document.createElement("div");
    row.className = "row";
    const name = document.createElement("label");
    name.htmlFor = "student-" + index;
    name.textContent = entry.name;
    const select = document.createElement("select");
    select.id = name.htmlFor;
    select.dataset.studentId = entry.id;
    select.required = true;
    select.append(new Option("Needs review", ""));
    for (const status of state.config.statuses) select.append(new Option(status, status));
    select.value = state.config.statuses.includes(entry.status) ? entry.status : "";
    row.append(name, select);
    return row;
  }));
  syncControls();
}

function displaySaved(session) {
  const rows = Array.isArray(session?.rows) ? session.rows : [];
  const roster = new Map(state.config.students.map(({ id, name }) => [id, name]));
  const namedRows = rows.map(({ id, name, status }) => ({ name: name || roster.get(id) || id, status }));
  ui["saved-empty"].hidden = namedRows.length > 0;
  ui["saved-empty"].textContent = "Attendance has not been saved for this session.";
  ui["saved-rows"].hidden = namedRows.length === 0;
  pairList(ui["saved-rows"], namedRows, true);
  ui.manual.textContent = namedRows.length ? "Edit saved attendance" : "Enter manually";
}

ui.register.addEventListener("change", () => {
  const file = ui.register.files[0];
  if (state.photoUrl) URL.revokeObjectURL(state.photoUrl);
  state.photoUrl = null;
  state.file = null;
  ui.photo.hidden = true;
  ui.photo.removeAttribute("src");
  ui["sample-preview"].hidden = true;
  ui["photo-placeholder"].hidden = false;
  clearDraft();
  if (file && TYPES.includes(file.type) && file.size > 0 && file.size <= MAX_IMAGE_BYTES) {
    state.file = file;
    state.photoUrl = URL.createObjectURL(file);
    ui.photo.src = state.photoUrl;
    ui.photo.hidden = false;
    ui["photo-placeholder"].hidden = true;
    ui.source.textContent = state.config.ocrAvailable
      ? "Photo selected. Choose Analyze photo to create a draft."
      : "Photo stays in this browser. You can enter attendance manually while viewing it.";
    feedback("");
  } else {
    ui.register.value = "";
    ui.source.textContent = "Choose a JPG or PNG up to 4 MB.";
    feedback(file ? "Choose a non-empty JPG or PNG up to 4 MB." : "", Boolean(file));
  }
  syncControls();
});

ui["ai-consent"].addEventListener("change", syncControls);

ui.sample.addEventListener("click", () => run("Preparing the sample draft…", async () => {
  const draft = await api("/api/drafts", { sample: true });
  clearPhoto();
  ui["photo-placeholder"].hidden = true;
  ui["sample-preview"].hidden = false;
  ui["sample-context"].textContent = state.config.className + " · " + state.config.attendanceDate;
  pairList(ui["sample-rows"], draft.rows);
  renderDraft(draft);
  ui.source.textContent = "Sample mode uses preset rows.";
  feedback("Sample draft ready. Verify each row before saving.");
}));

ui.extract.addEventListener("click", () => run("Reading the register photo…", async () => {
  const draft = await api("/api/drafts", state.file, state.file.type);
  renderDraft(draft);
  feedback("Draft ready. Check every status against the photo before saving.");
}));

ui.manual.addEventListener("click", () => run("Opening the class roster…", async () => {
  renderDraft(await api("/api/drafts", { manual: true }));
  feedback("Choose or correct each student’s status before saving.");
}));

function reviewChanged() {
  ui.reviewed.checked = false;
  syncControls();
}

ui["mark-present"].addEventListener("click", () => {
  for (const control of draftInputs().filter((input) => input.value === "")) {
    control.value = "Present";
  }
  reviewChanged();
});
ui["review-rows"].addEventListener("change", reviewChanged);
ui.reviewed.addEventListener("change", syncControls);

ui["review-form"].addEventListener("submit", (event) => {
  event.preventDefault();
  if (ui.save.disabled) return;
  return run("Saving attendance…", async () => {
    const rows = draftInputs().map((control) => ({ id: control.dataset.studentId, status: control.value }));
    const saved = await api("/api/confirm", { draftId: state.draft.draftId, rows });
    displaySaved(saved);
    clearDraft();
    feedback("Attendance saved for " + state.config.attendanceDate + ".");
  });
});

run("Loading the register…", async () => {
  state.config = await api("/api/config");
  ui["class-name"].textContent = state.config.className;
  ui["session-date"].textContent = state.config.attendanceDate;
  ui["student-count"].textContent = state.config.students.length + " students";
  if (state.config.ocrMode === "cloud") {
    ui.notice.textContent = "Use fictional paper registers only. Reading a photo sends it to the configured AI provider.";
    ui["ai-consent-row"].hidden = false;
  } else if (state.config.ocrMode === "local") {
    ui.notice.textContent = "Fictional school data only. Photos are read on this computer.";
    ui.source.textContent = "Printed registers work best. Unclear marks stay blank for you to review.";
  } else {
    ui.source.textContent = "Photo reading is unavailable. You can still preview a photo and enter marks manually.";
  }
  displaySaved(await api("/api/attendance"));
  feedback("");
});
