const exportButton = document.getElementById("export-button");
const monthSelect = document.getElementById("month-select");

if (!(exportButton instanceof HTMLAnchorElement)) {
  throw new Error("Expected an export link on the time entry page");
}
if (!(monthSelect instanceof HTMLSelectElement) || monthSelect.form === null) {
  throw new Error("Expected a month selector associated with a form");
}
const monthForm = monthSelect.form;

const syncMonthFromUrl = () => {
  const url = new URL(window.location.href);
  const monthParam = url.searchParams.get("month");
  if (monthParam) {
    const originalValue = monthSelect.value;
    monthSelect.value = monthParam;
    if (!monthSelect.value) {
      monthSelect.value = originalValue;
      url.searchParams.set("month", originalValue);
      window.history.replaceState({}, "", url);
    }
  } else {
    const currentValue = monthSelect.value;
    url.searchParams.set("month", currentValue);
    window.history.replaceState({}, "", url);
  }

  exportButton.href = `/export?month=${monthSelect.value}`;
};

window.addEventListener("pageshow", syncMonthFromUrl);

monthSelect.addEventListener("change", (event) => {
  event.preventDefault();
  monthForm.submit();
});

/** @param {Date} d */
const toLocalDateString = (d) => {
  /** @param {number} n */
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const loadedDate = toLocalDateString(new Date());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    const currentDate = toLocalDateString(new Date());
    if (currentDate !== loadedDate) {
      location.reload();
    }
  }
});
