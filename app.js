(() => {
  const STORAGE_KEY = "group-project-contribution-tracker-v1";
  const $ = (selector) => document.querySelector(selector);
  const elements = {
    authPanel: $("#auth-panel"), authForm: $("#auth-form"), authEmail: $("#auth-email"), authPassword: $("#auth-password"), authMessage: $("#auth-message"), databaseNotice: $("#database-notice"), signIn: $("#sign-in-button"), signUp: $("#sign-up-button"), signOut: $("#sign-out-button"), syncState: $("#sync-state"), workspace: $("#workspace"),
    projectHeading: $("#project-heading"), projectName: $("#project-name"), projectDescription: $("#project-description"),
    total: $("#total-count"), progress: $("#progress-count"), done: $("#done-count"), todo: $("#todo-count"), percent: $("#progress-percent"), bar: $("#progress-bar"),
    memberList: $("#member-list"), memberCount: $("#member-count"), memberFilter: $("#member-filter"), taskAssignee: $("#task-assignee"),
    taskList: $("#task-list"), empty: $("#empty-state"), taskCountLabel: $("#task-count-label"), search: $("#search-input"), statusFilter: $("#status-filter"),
    taskDialog: $("#task-dialog"), taskForm: $("#task-form"), taskDialogTitle: $("#task-dialog-title"), taskTitle: $("#task-title"), taskAssigneeInput: $("#task-assignee"), taskDue: $("#task-due"), taskStatus: $("#task-status"), taskPriority: $("#task-priority"), taskNotes: $("#task-notes"), taskError: $("#task-form-error"),
    projectDialog: $("#project-dialog"), projectForm: $("#project-form"), projectTitleInput: $("#project-title-input"), projectDescriptionInput: $("#project-description-input"), toast: $("#toast"),
  };
  const CONFIG = window.SUPABASE_CONFIG || {};
  const databaseReady = Boolean(window.supabase?.createClient && /^https:\/\//.test(String(CONFIG.url || "")) && typeof CONFIG.publishableKey === "string" && CONFIG.publishableKey.length > 20 && !CONFIG.publishableKey.includes("YOUR_"));
  const supabase = databaseReady ? window.supabase.createClient(CONFIG.url, CONFIG.publishableKey) : null;
  const fresh = () => ({ project: { name: "Group Project", description: "A shared space to plan tasks and recognize everyone’s contribution." }, members: [], tasks: [], activity: [] });
  let data = loadData();
  let activeUser = null;
  let cloudSaveTimer = null;
  let editingTaskId = null;
  let toastTimer = null;
  let installPrompt = null;

  function loadData() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.members) && parsed.project) return { ...parsed, activity: Array.isArray(parsed.activity) ? parsed.activity : [] };
    } catch { /* Start with a clean project if stored data is invalid. */ }
    return fresh();
  }
  function cacheKey() { return activeUser ? `${STORAGE_KEY}:${activeUser.id}` : STORAGE_KEY; }
  function logActivity(text) { data.activity ||= []; data.activity.unshift({ id: crypto.randomUUID(), text, at: new Date().toISOString() }); data.activity = data.activity.slice(0, 80); }
  function setSyncState(message, state = "synced") { elements.syncState.className = `save-state ${state}`; elements.syncState.innerHTML = `<i></i> ${escapeHTML(message)}`; }
  function queueCloudSave() {
    if (!activeUser || !navigator.onLine) return;
    clearTimeout(cloudSaveTimer);
    setSyncState("Syncing…", "syncing");
    cloudSaveTimer = setTimeout(async () => {
      const snapshot = JSON.parse(JSON.stringify(data));
      const { error } = await supabase.from("group_project_workspaces").upsert({ user_id: activeUser.id, project_data: snapshot, updated_at: new Date().toISOString() });
      if (error) setSyncState("Sync failed", "sync-error");
      else setSyncState("Synced online", "synced");
    }, 450);
  }
  function save() { localStorage.setItem(cacheKey(), JSON.stringify(data)); render(); queueCloudSave(); }
  function escapeHTML(value) { return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]); }
  function initials(name) { return name.trim().split(/\s+/).slice(0,2).map(part => part[0]?.toUpperCase() || "").join(""); }
  function memberName(id) { return data.members.find(member => member.id === id)?.name || "Unassigned"; }
  function friendlyDate(value) {
    if (!value) return "No due date";
    const date = new Date(`${value}T00:00:00`);
    return `Due ${new Intl.DateTimeFormat(undefined, { month:"short", day:"numeric", year:"numeric" }).format(date)}`;
  }
  function localDate(value = new Date()) { const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0,10); }
  function statusLabel(status) { return status === "done" ? "Completed" : status === "in-progress" ? "In progress" : "To do"; }
  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elements.toast.classList.remove("show"), 2500);
  }

  function renderMembers() {
    elements.memberCount.textContent = data.members.length;
    if (data.members.length === 0) {
      elements.memberList.innerHTML = '<li class="muted" style="font-size:10px;padding:10px 0">No members added yet.</li>';
    } else {
      elements.memberList.innerHTML = data.members.map(member => {
        const assigned = data.tasks.filter(task => task.assigneeId === member.id && task.status !== "done").length;
        return `<li class="member-row"><span class="avatar">${escapeHTML(initials(member.name))}</span><span class="member-name">${escapeHTML(member.name)}<small class="member-load">${assigned} open ${assigned === 1 ? "task" : "tasks"}</small></span><button class="remove-member" type="button" data-remove-member="${member.id}" aria-label="Remove ${escapeHTML(member.name)}" title="Remove member">×</button></li>`;
      }).join("");
    }
    const memberOptions = data.members.map(member => `<option value="${member.id}">${escapeHTML(member.name)}</option>`).join("");
    const previousFilter = elements.memberFilter.value || "all";
    const previousAssignee = elements.taskAssignee.value || "";
    elements.memberFilter.innerHTML = `<option value="all">All members</option>${memberOptions}`;
    elements.taskAssignee.innerHTML = `<option value="">Unassigned</option>${memberOptions}`;
    if (["all", ...data.members.map(member => member.id)].includes(previousFilter)) elements.memberFilter.value = previousFilter;
    if (["", ...data.members.map(member => member.id)].includes(previousAssignee)) elements.taskAssignee.value = previousAssignee;
  }

  function visibleTasks() {
    const query = elements.search.value.trim().toLowerCase();
    const status = elements.statusFilter.value;
    const assignee = elements.memberFilter.value;
    return data.tasks.filter(task => {
      const matchesText = !query || `${task.title} ${task.notes} ${memberName(task.assigneeId)}`.toLowerCase().includes(query);
      return matchesText && (status === "all" || task.status === status) && (assignee === "all" || task.assigneeId === assignee);
    }).sort((a,b) => (a.status === "done") - (b.status === "done") || (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || b.createdAt - a.createdAt);
  }

  function renderTasks() {
    const tasks = visibleTasks();
    elements.taskList.innerHTML = tasks.map(task => {
      const overdue = task.dueDate && task.dueDate < new Date().toISOString().slice(0,10) && task.status !== "done";
      return `<article class="task-card ${task.status === "done" ? "is-done" : ""}">
        <div><div class="task-title-line"><button class="task-check" type="button" data-toggle-task="${task.id}" aria-label="Mark ${escapeHTML(task.title)} ${task.status === "done" ? "to do" : "completed"}">${task.status === "done" ? "✓" : ""}</button><div class="task-copy"><h3 class="task-name">${escapeHTML(task.title)}</h3>${task.notes ? `<p class="task-notes">${escapeHTML(task.notes)}</p>` : ""}</div></div>
        <div class="task-meta"><span class="meta-chip">◉ ${escapeHTML(memberName(task.assigneeId))}</span><span class="meta-chip task-due ${overdue ? "overdue" : ""}">${overdue ? "Overdue · " : ""}${escapeHTML(friendlyDate(task.dueDate))}</span>${task.priority !== "normal" ? `<span class="priority-pill ${task.priority}">${escapeHTML(task.priority)} priority</span>` : ""}</div></div>
        <div class="task-actions"><label class="visually-hidden" for="status-${task.id}">Update status for ${escapeHTML(task.title)}</label><select id="status-${task.id}" class="task-status" data-status-task="${task.id}"><option value="todo" ${task.status === "todo" ? "selected" : ""}>To do</option><option value="in-progress" ${task.status === "in-progress" ? "selected" : ""}>In progress</option><option value="done" ${task.status === "done" ? "selected" : ""}>Completed</option></select><button class="task-menu" type="button" data-edit-task="${task.id}" aria-label="Edit ${escapeHTML(task.title)}" title="Edit task">✎</button><button class="task-menu" type="button" data-delete-task="${task.id}" aria-label="Delete ${escapeHTML(task.title)}" title="Delete task">×</button></div>
      </article>`;
    }).join("");
    elements.empty.classList.toggle("visible", data.tasks.length === 0);
    elements.empty.querySelector("h3").textContent = data.tasks.length === 0 ? "No tasks yet" : "No matching tasks";
    elements.empty.querySelector("p").textContent = data.tasks.length === 0 ? "Add the first task to give your team a clear next step." : "Try changing your search or filters.";
    elements.empty.querySelector("#empty-add-button").hidden = data.tasks.length > 0;
    elements.taskCountLabel.textContent = `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}${tasks.length !== data.tasks.length ? ` shown of ${data.tasks.length}` : ""}`;
  }

  function render() {
    elements.projectHeading.textContent = data.project.name || "Our project, moving forward.";
    elements.projectName.textContent = data.project.name || "Group Project";
    elements.projectDescription.textContent = data.project.description || "A shared space to plan tasks and recognize everyone’s contribution.";
    const total = data.tasks.length;
    const complete = data.tasks.filter(task => task.status === "done").length;
    const inProgress = data.tasks.filter(task => task.status === "in-progress").length;
    const todo = total - complete - inProgress;
    const percent = total ? Math.round(complete / total * 100) : 0;
    elements.total.textContent = total;
    elements.progress.textContent = inProgress;
    elements.done.textContent = complete;
    elements.todo.textContent = todo;
    elements.percent.textContent = `${percent}%`;
    elements.bar.style.width = `${percent}%`;
    renderMembers();
    renderTasks();
    renderExtraPanels();
  }

  function renderExtraPanels() {
    const contributionList = $("#contribution-list");
    const activityList = $("#activity-list");
    if (contributionList) contributionList.innerHTML = data.members.length ? data.members.map(member => {
      const assigned = data.tasks.filter(task => task.assigneeId === member.id);
      const completed = assigned.filter(task => task.status === "done").length;
      const percent = assigned.length ? Math.round(completed / assigned.length * 100) : 0;
      return `<div class="contribution-row"><div class="contribution-name"><span class="avatar">${escapeHTML(initials(member.name))}</span><b>${escapeHTML(member.name)}</b><small>${completed}/${assigned.length} completed</small></div><div class="contribution-track"><span style="width:${percent}%"></span></div></div>`;
    }).join("") : '<p class="helper">Add team members and assign tasks to see progress here.</p>';
    if (activityList) activityList.innerHTML = data.activity?.length ? data.activity.slice(0, 8).map(entry => `<div class="activity-row"><i></i><span>${escapeHTML(entry.text)}<small>${escapeHTML(new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(entry.at)))}</small></span></div>`).join("") : '<p class="helper">Your project updates will appear here.</p>';
    const openTasks = data.tasks.filter(task => task.status !== "done" && task.dueDate);
    const today = localDate();
    const overdue = openTasks.filter(task => task.dueDate < today).length;
    const lastSoonDate = new Date(); lastSoonDate.setDate(lastSoonDate.getDate() + 3);
    const dueSoon = openTasks.filter(task => task.dueDate >= today && task.dueDate <= localDate(lastSoonDate)).length;
    const alert = $("#due-alert");
    if (alert) { alert.hidden = !(overdue || dueSoon); alert.className = `due-alert ${overdue ? "has-overdue" : ""}`; alert.textContent = [overdue ? `${overdue} overdue ${overdue === 1 ? "task" : "tasks"}` : "", dueSoon ? `${dueSoon} due within 3 days` : ""].filter(Boolean).join(" · "); }
  }

  async function openWorkspace(user) {
    if (activeUser?.id === user.id && !elements.workspace.hidden) return;
    activeUser = user;
    elements.authPanel.hidden = true;
    elements.workspace.hidden = false;
    elements.signOut.hidden = false;
    setSyncState("Loading project…", "syncing");
    const { data: row, error } = await supabase.from("group_project_workspaces").select("project_data").eq("user_id", user.id).maybeSingle();
    if (error) {
      if (!navigator.onLine) {
        try { data = JSON.parse(localStorage.getItem(cacheKey())) || fresh(); }
        catch { data = fresh(); }
        elements.authPanel.hidden = true;
        elements.workspace.hidden = false;
        setSyncState("Offline · local copy", "sync-error");
        render();
        return;
      }
      setSyncState("Could not load", "sync-error");
      elements.authPanel.hidden = false;
      elements.workspace.hidden = true;
      elements.authMessage.textContent = `Could not load project data: ${error.message}. Check that supabase_schema.sql was run.`;
      return;
    }
    if (row?.project_data && Array.isArray(row.project_data.tasks) && Array.isArray(row.project_data.members)) data = { ...row.project_data, activity: Array.isArray(row.project_data.activity) ? row.project_data.activity : [] };
    else {
      try { data = JSON.parse(localStorage.getItem(`${STORAGE_KEY}:${user.id}`)) || fresh(); }
      catch { data = fresh(); }
      const { error: saveError } = await supabase.from("group_project_workspaces").upsert({ user_id: user.id, project_data: data, updated_at: new Date().toISOString() });
      if (saveError) setSyncState("Sync failed", "sync-error");
    }
    localStorage.setItem(cacheKey(), JSON.stringify(data));
    elements.authEmail.value = user.email || "";
    setSyncState(navigator.onLine ? "Synced online" : "Offline", navigator.onLine ? "synced" : "sync-error");
    render();
  }

  function showSignedOut(message = "Sign in to open your project data.") {
    activeUser = null;
    elements.workspace.hidden = true;
    elements.authPanel.hidden = false;
    elements.signOut.hidden = true;
    elements.authMessage.textContent = message;
    setSyncState("Sign in to sync");
  }

  function setupAuth() {
    if (!databaseReady) {
      elements.databaseNotice.hidden = false;
      elements.databaseNotice.textContent = "Add the Supabase Project URL and Publishable key in supabase-config.js, then run supabase_schema.sql in your Supabase SQL Editor.";
      elements.authMessage.textContent = "Database setup is needed to create an account and save project data online.";
      elements.signIn.disabled = true;
      elements.signUp.disabled = true;
      setSyncState("Database setup needed", "sync-error");
      return;
    }
    elements.signIn.addEventListener("click", () => authenticate("signin"));
    elements.signUp.addEventListener("click", () => authenticate("signup"));
    elements.signOut.addEventListener("click", async () => {
      const { error } = await supabase.auth.signOut();
      if (error) elements.authMessage.textContent = error.message;
    });
    supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => session?.user ? openWorkspace(session.user) : showSignedOut(), 0);
    });
    supabase.auth.getSession().then(({ data: sessionData, error }) => {
      if (error) elements.authMessage.textContent = error.message;
      else if (sessionData.session?.user) openWorkspace(sessionData.session.user);
      else showSignedOut();
    });
    window.addEventListener("online", () => { if (activeUser) queueCloudSave(); else setSyncState("Sign in to sync"); });
    window.addEventListener("offline", () => setSyncState("Offline · changes saved here", "sync-error"));
  }

  async function authenticate(mode) {
    if (!databaseReady) return;
    if (!elements.authForm.reportValidity()) return;
    elements.signIn.disabled = true; elements.signUp.disabled = true;
    elements.authMessage.textContent = mode === "signup" ? "Creating your account…" : "Signing in…";
    const email = elements.authEmail.value.trim();
    try {
      const result = mode === "signup"
        ? await supabase.auth.signUp({ email, password: elements.authPassword.value, options: { emailRedirectTo: location.origin === "null" ? undefined : location.href.split("#")[0] } })
        : await supabase.auth.signInWithPassword({ email, password: elements.authPassword.value });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) elements.authMessage.textContent = `Account created. Check ${email} for the confirmation email, then return here to sign in.`;
      else if (result.data.session) await openWorkspace(result.data.session.user);
    } catch (error) { elements.authMessage.textContent = error.message; }
    finally { elements.signIn.disabled = false; elements.signUp.disabled = false; }
  }

  function openTask(task = null) {
    editingTaskId = task?.id || null;
    elements.taskDialogTitle.textContent = task ? "Edit task" : "Add a task";
    elements.taskTitle.value = task?.title || "";
    elements.taskAssignee.value = task?.assigneeId || "";
    elements.taskDue.value = task?.dueDate || "";
    elements.taskStatus.value = task?.status || "todo";
    elements.taskPriority.value = task?.priority || "normal";
    elements.taskNotes.value = task?.notes || "";
    elements.taskError.hidden = true;
    elements.taskDialog.showModal();
    setTimeout(() => elements.taskTitle.focus(), 50);
  }

  $("#member-form").addEventListener("submit", event => {
    event.preventDefault();
    const input = $("#member-name");
    const name = input.value.trim();
    if (!name) return;
    if (data.members.some(member => member.name.toLowerCase() === name.toLowerCase())) { showToast("That team member is already on the list."); return; }
    data.members.push({ id: crypto.randomUUID(), name });
    logActivity(`${name} was added to the team.`);
    input.value = "";
    save();
    showToast(`${name} added to the team.`);
  });
  elements.memberList.addEventListener("click", event => {
    const button = event.target.closest("[data-remove-member]");
    if (!button) return;
    const member = data.members.find(item => item.id === button.dataset.removeMember);
    if (!member) return;
    const openTasks = data.tasks.filter(task => task.assigneeId === member.id && task.status !== "done").length;
    if (openTasks) { showToast(`Reassign this member’s ${openTasks} open task${openTasks === 1 ? "" : "s"} first.`); return; }
    if (!confirm(`Remove ${member.name} from this project? Completed task history will remain.`)) return;
    data.members = data.members.filter(item => item.id !== member.id);
    data.tasks.forEach(task => { if (task.assigneeId === member.id) task.assigneeId = ""; });
    logActivity(`${member.name} was removed from the team.`);
    save();
    showToast("Team member removed.");
  });

  $("#add-task-button").addEventListener("click", () => openTask());
  $("#empty-add-button").addEventListener("click", () => openTask());
  $("#close-task-dialog").addEventListener("click", () => elements.taskDialog.close());
  $("#cancel-task").addEventListener("click", () => elements.taskDialog.close());
  elements.taskForm.addEventListener("submit", event => {
    event.preventDefault();
    const title = elements.taskTitle.value.trim();
    if (!title) { elements.taskError.textContent = "Enter a task name."; elements.taskError.hidden = false; return; }
    const old = data.tasks.find(task => task.id === editingTaskId);
    const task = { id: editingTaskId || crypto.randomUUID(), title, assigneeId: elements.taskAssignee.value, dueDate: elements.taskDue.value, status: elements.taskStatus.value, priority: elements.taskPriority.value, notes: elements.taskNotes.value.trim(), createdAt: old?.createdAt || Date.now(), updatedAt: Date.now() };
    if (editingTaskId) { data.tasks = data.tasks.map(item => item.id === editingTaskId ? task : item); logActivity(`Task “${title}” was updated.`); }
    else { data.tasks.unshift(task); logActivity(`Task “${title}” was added.`); }
    save();
    elements.taskDialog.close();
    showToast(editingTaskId ? "Task updated." : "Task added to the project.");
  });
  elements.taskList.addEventListener("change", event => {
    const select = event.target.closest("[data-status-task]");
    if (!select) return;
    const task = data.tasks.find(item => item.id === select.dataset.statusTask);
    if (task) { task.status = select.value; task.updatedAt = Date.now(); logActivity(`“${task.title}” marked ${statusLabel(task.status).toLowerCase()}.`); save(); showToast(`Task marked ${statusLabel(task.status).toLowerCase()}.`); }
  });
  elements.taskList.addEventListener("click", event => {
    const toggle = event.target.closest("[data-toggle-task]");
    const edit = event.target.closest("[data-edit-task]");
    const remove = event.target.closest("[data-delete-task]");
    if (toggle) {
      const task = data.tasks.find(item => item.id === toggle.dataset.toggleTask);
      if (task) { task.status = task.status === "done" ? "todo" : "done"; task.updatedAt = Date.now(); logActivity(`“${task.title}” marked ${statusLabel(task.status).toLowerCase()}.`); save(); showToast(`Task marked ${statusLabel(task.status).toLowerCase()}.`); }
    }
    if (edit) { const task = data.tasks.find(item => item.id === edit.dataset.editTask); if (task) openTask(task); }
    if (remove) {
      const task = data.tasks.find(item => item.id === remove.dataset.deleteTask);
      if (task && confirm(`Delete “${task.title}”?`)) { data.tasks = data.tasks.filter(item => item.id !== task.id); logActivity(`Task “${task.title}” was deleted.`); save(); showToast("Task deleted."); }
    }
  });
  [elements.search, elements.statusFilter, elements.memberFilter].forEach(control => control.addEventListener(control === elements.search ? "input" : "change", renderTasks));

  $("#edit-project-button").addEventListener("click", () => {
    elements.projectTitleInput.value = data.project.name;
    elements.projectDescriptionInput.value = data.project.description;
    elements.projectDialog.showModal();
  });
  $("#close-project-dialog").addEventListener("click", () => elements.projectDialog.close());
  $("#cancel-project").addEventListener("click", () => elements.projectDialog.close());
  elements.projectForm.addEventListener("submit", event => {
    event.preventDefault();
    data.project = { name: elements.projectTitleInput.value.trim() || "Group Project", description: elements.projectDescriptionInput.value.trim() };
    logActivity("Project details were updated.");
    save();
    elements.projectDialog.close();
    showToast("Project details saved.");
  });

  $("#export-button").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ app: "Group Project Contribution Tracker", version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `group-project-backup-${new Date().toISOString().slice(0,10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    showToast("Project backup downloaded.");
  });
  $("#import-button").addEventListener("click", () => $("#import-file").click());
  $("#import-file").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = parsed.data || parsed;
      if (!incoming.project || !Array.isArray(incoming.members) || !Array.isArray(incoming.tasks)) throw new Error("This file is not a project backup.");
      if (!confirm("Import this project backup? It will replace the project currently saved in this browser.")) return;
      data = incoming;
      save();
      showToast("Project backup restored.");
    } catch (error) { showToast(error.message || "Could not read this backup file."); }
    finally { event.target.value = ""; }
  });

  $("#theme-button").addEventListener("click", () => {
    document.body.classList.toggle("dark");
    localStorage.setItem("gpc-theme", document.body.classList.contains("dark") ? "dark" : "light");
    $("#theme-button").textContent = document.body.classList.contains("dark") ? "☀" : "☾";
  });
  if (localStorage.getItem("gpc-theme") === "dark") { document.body.classList.add("dark"); $("#theme-button").textContent = "☀"; }
  window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); installPrompt = event; });
  $("#install-button").addEventListener("click", async () => {
    if (!installPrompt) { showToast("Use the browser menu and choose Install app or Add to Home Screen."); return; }
    await installPrompt.prompt();
    installPrompt = null;
  });
  window.addEventListener("appinstalled", () => { $("#install-button").textContent = "App installed"; $("#install-button").disabled = true; });
  if ("serviceWorker" in navigator && location.protocol !== "file:") window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => showToast("Offline app setup could not start.")));

  render();
  setupAuth();
})();
