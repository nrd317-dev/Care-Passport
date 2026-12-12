var params = new URLSearchParams(location.search);
var cameBackFromAuth = params.has("code") || params.has("error") || params.has("state");
 FHIR.oauth2.ready()
  .then(function (client) {
    document.getElementById("signed-out").hidden = true;
    document.getElementById("record").hidden = false;
    return loadRecord(client);
  })
  .catch(function () {
    if (cameBackFromAuth) {
      showRecordError("Sign-in did not finish. Please return to the sign-in page and try again.");
    }
  });
 document.getElementById("sign-out").addEventListener("click", function (event) {
  event.preventDefault();
  sessionStorage.clear();
  location.href = "./";
});

// Let patients collapse or reopen all record sections together.
var sectionToggle = document.getElementById("toggle-record-sections");
var sectionToggleLabel = document.getElementById("section-toggle-label");
var sectionToggleIconPath = document.getElementById("section-toggle-icon-path");
var recordSections = Array.prototype.slice.call(document.querySelectorAll("#record > details"));

function updateSectionToggleLabel() {
  var allOpen = recordSections.every(function (section) { return section.open; });
  sectionToggleLabel.textContent = allOpen ? "Collapse all" : "Expand all";
  sectionToggleIconPath.setAttribute("d", allOpen ? "M7 12h10" : "M7 12h10M12 7v10");
}

sectionToggle.addEventListener("click", function () {
  var shouldExpand = recordSections.some(function (section) { return !section.open; });
  recordSections.forEach(function (section) {
    section.open = shouldExpand;
  });
  updateSectionToggleLabel();
});

recordSections.forEach(function (section) {
  section.addEventListener("toggle", updateSectionToggleLabel);
});
updateSectionToggleLabel();

// Post-login display preferences.
var recordPanel = document.getElementById("record");
var highContrastToggle = document.getElementById("high-contrast-toggle");
var largeTextToggle = document.getElementById("large-text-toggle");
var zoomOutButton = document.getElementById("zoom-out");
var zoomInButton = document.getElementById("zoom-in");
var zoomResetButton = document.getElementById("zoom-reset");
var zoomValue = document.getElementById("zoom-level");
var settingsToggle = document.getElementById("settings-toggle");
var accessibilitySettings = document.getElementById("accessibility-settings");

settingsToggle.addEventListener("click", function () {
  var expanded = settingsToggle.getAttribute("aria-expanded") === "true";
  settingsToggle.setAttribute("aria-expanded", expanded ? "false" : "true");
  accessibilitySettings.hidden = expanded;
});

function readDisplayPreference(key, fallback) {
  try {
    var value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch (error) {
    return fallback;
  }
}

function saveDisplayPreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    // Keep the controls working for this page load if storage is unavailable.
  }
}

var highContrastEnabled = readDisplayPreference("wellpocket-high-contrast", "false") === "true";
var largeTextEnabled = readDisplayPreference("wellpocket-large-text", "false") === "true";
var zoomLevel = parseFloat(readDisplayPreference("wellpocket-zoom", "1"));
if (!isFinite(zoomLevel)) zoomLevel = 1;
zoomLevel = Math.max(0.8, Math.min(1.6, Math.round(zoomLevel * 10) / 10));

function updateDisplayPreferences() {
  recordPanel.classList.toggle("high-contrast", highContrastEnabled);
  recordPanel.classList.toggle("large-text", largeTextEnabled);
  highContrastToggle.setAttribute("aria-pressed", highContrastEnabled ? "true" : "false");
  largeTextToggle.setAttribute("aria-pressed", largeTextEnabled ? "true" : "false");
  highContrastToggle.textContent = highContrastEnabled ? "High contrast: On" : "High contrast: Off";
  largeTextToggle.textContent = largeTextEnabled ? "Large text: On" : "Large text: Off";
}

function updateZoom(value) {
  zoomLevel = Math.max(0.8, Math.min(1.6, Math.round(value * 10) / 10));
  recordPanel.style.zoom = zoomLevel.toFixed(1);
  zoomValue.textContent = Math.round(zoomLevel * 100) + "%";
  zoomOutButton.disabled = zoomLevel <= 0.8;
  zoomInButton.disabled = zoomLevel >= 1.6;
  zoomResetButton.disabled = zoomLevel === 1;
  saveDisplayPreference("wellpocket-zoom", String(zoomLevel));
}

highContrastToggle.addEventListener("click", function () {
  highContrastEnabled = !highContrastEnabled;
  updateDisplayPreferences();
  saveDisplayPreference("wellpocket-high-contrast", String(highContrastEnabled));
});

largeTextToggle.addEventListener("click", function () {
  largeTextEnabled = !largeTextEnabled;
  updateDisplayPreferences();
  saveDisplayPreference("wellpocket-large-text", String(largeTextEnabled));
});

zoomOutButton.addEventListener("click", function () { updateZoom(zoomLevel - 0.1); });
zoomInButton.addEventListener("click", function () { updateZoom(zoomLevel + 0.1); });
zoomResetButton.addEventListener("click", function () { updateZoom(1); });

updateDisplayPreferences();
updateZoom(zoomLevel);

// Patient and record loading.
function loadRecord(client) {
  var patientId = client.patient.id;

  return client.patient.read()
    .then(function (patient) {
      renderPatient(patient);

      return Promise.all([
        searchResources(client, "DeviceUseStatement", patientId),
        searchResources(client, "Device", patientId),
        searchResources(client, "Flag", patientId),
        searchResources(client, "Condition", patientId),
        searchResources(client, "AllergyIntolerance", patientId),
        searchResources(client, "MedicationRequest", patientId)
      ]);
    })
    .then(function (groups) {
      renderDevices(groups[0], groups[1]);
      renderFlags(groups[2]);
      renderPrecautions(groups[3], groups[4]);
      renderMedications(groups[5]);
    })
    .catch(function () {
      ["patient-name", "patient-gender", "patient-birth-date", "patient-age", "emergency-contact", "preferred-contact", "preferred-language"].forEach(function (id) {
        document.getElementById(id).textContent = "Not recorded";
      });
      showRecordError("We couldn't load your patient details. Please sign in again.");
    });
}

function searchResources(client, type, patientId) {
  var query = type + "?patient=" + encodeURIComponent(patientId) + "&_count=100";
  return client.request(query).then(function (bundle) {
    var items = ((bundle && bundle.entry) || []).map(function (entry) { return entry.resource; }).filter(Boolean);
    return { items: items, failed: false };
  }).catch(function () {
    return { items: [], failed: true };
  });
}
// Patient identity and contact details.
function renderPatient(patient) {
  document.getElementById("patient-avatar").textContent = patientInitials(patient);
  document.getElementById("patient-name").textContent = formatName(patient);
  document.getElementById("patient-gender").textContent = patient.gender || "Not recorded";
  document.getElementById("patient-birth-date").textContent = formatDate(patient.birthDate) || "Not recorded";
  document.getElementById("patient-age").textContent = formatAge(patient.birthDate);
  document.getElementById("emergency-contact").textContent = emergencyContact(patient);
  document.getElementById("preferred-contact").textContent = preferredContact(patient);
  document.getElementById("preferred-language").textContent = preferredLanguage(patient);
}
function preferredName(patient) {
  var names = patient && Array.isArray(patient.name) ? patient.name : [];
  return names.filter(function (item) { return item && item.use === "official"; })[0] || names.filter(Boolean)[0];
}
function formatName(patient) {
  var name = preferredName(patient);
  if (!name) return "Name not recorded";
  if (name.text) return name.text;
  var given = Array.isArray(name.given) ? name.given.filter(Boolean).join(" ") : "";
  return (given + " " + (name.family || "")).trim() || "Name not recorded";
}
function patientInitials(patient) {
  var name = preferredName(patient);
  if (!name) return "";
  var parts;
  if (name.text) {
    parts = name.text.trim().split(/\s+/).filter(Boolean);
  } else {
    var given = Array.isArray(name.given) ? name.given.filter(Boolean) : [];
    var family = typeof name.family === "string" ? name.family.trim() : "";
    parts = given.length ? [given[0]] : [];
    if (family) parts.push(family);
    else if (given.length > 1) parts.push(given[given.length - 1]);
  }
  if (!parts.length) return "";
  var initials = parts[0].charAt(0);
  if (parts.length > 1) initials += parts[parts.length - 1].charAt(0);
  return initials.toUpperCase();
}
function emergencyContact(patient) {
  var contacts = Array.isArray(patient.contact) ? patient.contact : [];
  var contact = contacts.filter(function (item) {
    var relationship = codeText(item && item.relationship).toLowerCase();
    return relationship.indexOf("emerg") !== -1 || relationship === "c" || relationship === "ec";
  })[0];
  if (!contact) return "Not recorded";
  var parts = [];
  var name = contact.name ? formatName({ name: [contact.name] }) : "";
  if (name) parts.push(name);
  var relationshipText = codeText(contact.relationship);
  if (relationshipText) parts.push(relationshipText);
  (contact.telecom || []).forEach(function (point) {
    if (point && point.value) parts.push((point.system ? point.system + ": " : "") + point.value);
  });
  return parts.join(" · ") || "Not recorded";
}
function preferredContact(patient) {
  var points = (Array.isArray(patient.telecom) ? patient.telecom : []).filter(function (point) { return point && point.value; });
  points.sort(function (a, b) { return (a.rank || 999) - (b.rank || 999); });
  var point = points[0];
  if (!point) return "Not recorded";
  var method = point.system || "Contact";
  if (point.use) method += " (" + point.use + ")";
  return method + ": " + point.value;
}
function preferredLanguage(patient) {
  var entries = Array.isArray(patient.communication) ? patient.communication : [];
  var preferred = entries.filter(function (item) { return item && item.preferred; })[0] || entries[0];
  return preferred ? codeText(preferred.language) || "Not recorded" : "Not recorded";
}
function formatDate(value) {
  if (!value) return "";
  var date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    var parts = value.split("-").map(Number);
    date = new Date(parts[0], parts[1] - 1, parts[2]);
  } else {
    date = new Date(value);
  }
  if (isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" }).format(date);
}
function formatAge(birthDate) {
  if (!birthDate) return "Not recorded";
  var parts = birthDate.split("-").map(Number);
  var year = parts[0];
  var month = parts[1] || 1;
  var day = parts[2] || 1;
  var today = new Date();
  var age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
  return age >= 0 ? age + (age === 1 ? " year" : " years") : "Not recorded";
}
function codeText(codeable) {
  if (!codeable) return "";
  if (Array.isArray(codeable)) return codeable.map(codeText).filter(Boolean).join(", ");
  if (codeable.text) return codeable.text;
  var coding = (codeable.coding || []).filter(Boolean)[0];
  return (coding && (coding.display || coding.code)) || "";
}
function quantityText(quantity, fallbackUnit) {
  if (!quantity || quantity.value == null) return "Not recorded";
  var unit = quantity.unit || quantity.code || fallbackUnit || "unit not recorded";
  if (unit === "mm[Hg]") unit = "mmHg";
  return String(quantity.value) + " " + unit;
}
// Device records.
function renderDevices(useStatements, devices) {
  var list = document.getElementById("devices");
  var status = document.getElementById("devices-status");
  var activeDevices = devices.items.filter(function (item) { return !item.status || item.status === "active"; });
  var activeUses = useStatements.items.filter(function (item) { return item.status === "active"; });
  var byId = {};
  activeDevices.forEach(function (device) { if (device.id) byId[device.id] = device; });
  var entries = [];
  activeUses.forEach(function (use) {
    var reference = use.device || use.deviceReference || {};
    var referenceId = (reference.reference || "").split("/").pop();
    var device = byId[referenceId];
    var label = reference.display || deviceName(device) || codeText(device && device.type) || "Mobility aid or device";
    var detail = codeText((use.reasonCode || [])[0]) || "In use";
    entries.push({ name: label, detail: detail });
  });
  activeDevices.forEach(function (device) {
    var name = deviceName(device) || codeText(device.type) || "Device";
    if (!entries.some(function (entry) { return entry.name.toLowerCase() === name.toLowerCase(); })) {
      entries.push({ name: name, detail: "Active device" });
    }
  });
  if (entries.length && (useStatements.failed || devices.failed)) {
    status.textContent = "Some device records could not be loaded. Other devices on record are shown below.";
  } else if (entries.length) {
    status.textContent = "Current devices on record";
  } else if (useStatements.failed || devices.failed) {
    status.textContent = "We couldn't load devices. Your patient details are still available.";
  } else {
    status.textContent = "No active mobility aids or devices are recorded.";
  }
  renderCards(list, entries);
}
function deviceName(device) {
  if (!device) return "";
  var names = Array.isArray(device.deviceName) ? device.deviceName : [];
  var preferred = names.filter(function (item) { return item && (item.type === "user-friendly-name" || item.type === "manufacturer-name"); })[0] || names[0];
  return (preferred && preferred.name) || "";
}
// Conditions and allergies.
// Show current patient flags, with their category and active period when available.
function renderFlags(search) {
  var status = document.getElementById("flags-status");
  var activeFlags = search.items
    .filter(function (flag) { return flag.status === "active"; })
    .map(function (flag) {
      var period = flag.period || {};
      var start = formatDate(period.start);
      var end = formatDate(period.end);
      var periodText = start && end ? start + " – " + end
        : start ? "Since " + start
        : end ? "Until " + end
        : "";
      var detail = [codeText(flag.category), periodText].filter(Boolean).join(" · ");
      return {
        name: codeText(flag.code) || "Patient flag",
        detail: detail
      };
    });

  if (search.failed) {
    status.textContent = "We couldn't load patient flags. Your other patient details are still available.";
    renderCards(document.getElementById("flags"), []);
    return;
  }

  status.textContent = activeFlags.length
    ? "Active patient flags"
    : "No active patient flags are recorded.";
  renderCards(document.getElementById("flags"), activeFlags);
}

function isActiveClinicalStatus(status, activeCodes) {
  activeCodes = activeCodes || ["active"];
  if (typeof status === "string") return activeCodes.indexOf(status.trim().toLowerCase()) !== -1;
  if (!status) return false;
  var codings = Array.isArray(status.coding) ? status.coding : [];
  if (codings.length) {
    return codings.some(function (coding) {
      var value = coding && (coding.code || coding.display);
      return typeof value === "string" && activeCodes.indexOf(value.trim().toLowerCase()) !== -1;
    });
  }
  return typeof status.text === "string" && activeCodes.indexOf(status.text.trim().toLowerCase()) !== -1;
}
function renderPrecautions(conditions, allergies) {
  var status = document.getElementById("precautions-status");
  if (conditions.failed || allergies.failed) {
    status.textContent = "We couldn't load all conditions and allergies. Your patient details are still available.";
  } else {
    status.textContent = "Active conditions and allergies on record";
  }
  var conditionItems = conditions.items
    .filter(function (item) { return isActiveClinicalStatus(item.clinicalStatus, ["active", "recurrence", "relapse"]); })
    .map(function (item) {
      var detail = [codeText(item.clinicalStatus), noteText(item.note)].filter(Boolean).join(" · ");
      return { name: codeText(item.code) || "Condition", detail: detail };
    });
  var allergyItems = allergies.items
    .filter(function (item) { return isActiveClinicalStatus(item.clinicalStatus); })
    .map(function (item) {
      var reaction = (item.reaction || []).map(function (entry) { return codeText((entry.manifestation || [])[0]); }).filter(Boolean).join(", ");
      var detail = [item.criticality ? "Criticality: " + item.criticality : "", codeText(item.clinicalStatus), reaction, noteText(item.note)].filter(Boolean).join(" · ");
      return { name: codeText(item.code) || "Allergy or intolerance", detail: detail };
    });
  if (conditions.failed) conditionItems = [{ name: "Conditions could not be loaded", detail: "Please try again later." }];
  if (allergies.failed) allergyItems = [{ name: "Allergies could not be loaded", detail: "Please try again later." }];
  if (!conditions.failed && !conditionItems.length) conditionItems = [{ name: "No active conditions recorded", detail: "" }];
  if (!allergies.failed && !allergyItems.length) allergyItems = [{ name: "No active allergies recorded", detail: "" }];
  renderCards(document.getElementById("conditions"), conditionItems);
  renderCards(document.getElementById("allergies"), allergyItems);
}
function noteText(notes) {
  return (Array.isArray(notes) ? notes : []).map(function (note) { return note && note.text; }).filter(Boolean).join("; ");
}
// Active prescriptions.
function renderMedications(search) {
  var status = document.getElementById("medications-status");
  if (search.failed) {
    status.textContent = "We couldn't load prescriptions. Your patient details are still available.";
    return;
  }
  var active = search.items.filter(function (item) { return item.status === "active"; });
  var entries = active.map(function (item) {
    var medication = codeText(item.medicationCodeableConcept) || (item.medicationReference && item.medicationReference.display) || "Medication";
    var dosage = (item.dosageInstruction || []).map(function (instruction) {
      if (instruction.text) return instruction.text;
      var dose = instruction.doseAndRate && instruction.doseAndRate[0] && instruction.doseAndRate[0].doseQuantity;
      var parts = [];
      if (dose && dose.value != null) parts.push(quantityText(dose));
      if (instruction.route) parts.push("Route: " + codeText(instruction.route));
      if (instruction.timing && instruction.timing.code) parts.push(codeText(instruction.timing.code));
      return parts.join(" · ");
    }).filter(Boolean).join(" · ");
    var date = formatDate(item.authoredOn);
    return { name: medication, detail: [dosage, date ? "Prescribed " + date : ""].filter(Boolean).join(" · ") };
  });
  status.textContent = entries.length ? "Active prescriptions on record" : "No active prescriptions are recorded.";
  renderCards(document.getElementById("medications"), entries);
}
// Shared display helpers.
function renderCards(list, entries) {
  list.textContent = "";
  entries.forEach(function (entry) {
    var item = document.createElement("li");
    var title = document.createElement("span");
    title.className = "item-title";
    title.textContent = entry.name;
    item.appendChild(title);
    if (entry.detail) {
      var detail = document.createElement("span");
      detail.className = "item-detail";
      detail.textContent = entry.detail;
      item.appendChild(detail);
    }
    list.appendChild(item);
  });
}
function showRecordError(message) {
  var node = document.getElementById("record-error");
  node.hidden = false;
  node.textContent = message;
}
