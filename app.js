// Register Service Worker for PWA (Offline & Add to Home Screen support)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => {
        console.log('Service Worker registered with scope:', reg.scope);

        // Check if there is an update waiting
        if (reg.waiting) {
          showUpdateBanner(reg.waiting);
        }

        // Listen for updates
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateBanner(newWorker);
            }
          });
        });
      })
      .catch(err => console.error('Service Worker registration failed:', err));

    // Reload page when service worker activates
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        window.location.reload();
        refreshing = true;
      }
    });
  });
}

// Function to render a high-legibility app update banner for older adults
function showUpdateBanner(worker) {
  let banner = document.getElementById("app-update-banner");
  if (banner) return; // Banner already exists

  banner = document.createElement("div");
  banner.id = "app-update-banner";
  banner.className = "update-banner";
  banner.innerHTML = `
    <span>📢 มีการปรับปรุงแอปเวอร์ชันใหม่!</span>
    <button id="btn-banner-update">กดอัปเดตแอป</button>
  `;
  document.body.appendChild(banner);

  document.getElementById("btn-banner-update").addEventListener("click", () => {
    worker.postMessage({ type: 'SKIP_WAITING' });
  });
}

/* ----------------------------------------------------
   GLOBAL CONSTANTS & STATE
---------------------------------------------------- */
const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

// App State
let state = {
  employeeName: "ป้าน้อย",
  salaryType: "daily",
  dailyRate: 350,
  monthlyRate: 15000,
  includeSundays: true,
  includeFuel: true,
  fuelAmount: 500,
  months: {} // Structure: { "YYYY-MM": { "YYYY-MM-DD": "worked" | "absent" } }
};

// Current Active Calendar View
let currentYear = new Date().getFullYear();
let currentMonth = new Date().getMonth(); // 0-11

// Modal Dialog Helpers
let modalCallback = null;
let activeDateStr = null;

// Helper to determine the default holiday status of a date (without user overrides)
function getDefaultDayStatus(dateStr) {
  const parts = dateStr.split("-");
  const year = parseInt(parts[0]);
  const month = parseInt(parts[1]); // 1-12
  const day = parseInt(parts[2]);

  if (year === 2026) {
    // 1. Paid Holidays (holiday_paid): 1 Jan, 13-15 Apr, 1 May, 31 Dec
    if ((month === 1 && day === 1) ||
      (month === 4 && (day === 13 || day === 14 || day === 15)) ||
      (month === 5 && day === 1) ||
      (month === 12 && day === 31)) {
      return "holiday_paid";
    }

    // 2. Unpaid Holidays (holiday_unpaid): 30 Jul, 12 Aug, 26 Oct, 5 Dec
    if ((month === 7 && day === 30) ||
      (month === 8 && day === 12) ||
      (month === 10 && day === 26) ||
      (month === 12 && day === 5)) {
      return "holiday_unpaid";
    }
  }
  return null;
}

// Helper to determine the holiday/leave status of a date
function getDayStatus(dateStr) {
  const parts = dateStr.split("-");
  const year = parseInt(parts[0]);
  const month = parseInt(parts[1]); // 1-12
  const day = parseInt(parts[2]);

  const monthKey = `${parts[0]}-${String(month).padStart(2, '0')}`;
  const monthData = state.months[monthKey] || {};

  // If there's a user override, use it
  if (monthData[dateStr] !== undefined) {
    return monthData[dateStr];
  }

  // Fallback to default 2026/2569 holidays
  if (year === 2026) {
    // 1. Paid Holidays (holiday_paid): 1 Jan, 13-15 Apr, 1 May, 31 Dec
    if ((month === 1 && day === 1) ||
      (month === 4 && (day === 13 || day === 14 || day === 15)) ||
      (month === 5 && day === 1) ||
      (month === 12 && day === 31)) {
      return "holiday_paid";
    }

    // 2. Unpaid Holidays (holiday_unpaid): 30 Jul, 12 Aug, 26 Oct, 5 Dec
    if ((month === 7 && day === 30) ||
      (month === 8 && day === 12) ||
      (month === 10 && day === 26) ||
      (month === 12 && day === 5)) {
      return "holiday_unpaid";
    }
  }

  return null;
}

/* ----------------------------------------------------
   INITIALIZATION
---------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  loadState();
  initDOM();
  renderCalendar();
  updateSummary();
});

// Load state from LocalStorage (Autosave retrieval)
function loadState() {
  const saved = localStorage.getItem("salary_calc_state");
  if (saved) {
    try {
      state = JSON.parse(saved);
      // Ensure fallbacks for older formats if any
      if (!state.months) state.months = {};
      if (state.includeSundays === undefined) state.includeSundays = true;
      if (state.includeFuel === undefined) state.includeFuel = true;
      if (state.fuelAmount === undefined) state.fuelAmount = 500;
      if (!state.dailyRate) state.dailyRate = 350;
      if (!state.monthlyRate) state.monthlyRate = 15000;
      if (!state.salaryType) state.salaryType = "daily";
      if (state.employeeName === undefined || state.employeeName === "") state.employeeName = "ป้าน้อย";
    } catch (e) {
      console.error("Error parsing saved state", e);
    }
  } else {
    state.employeeName = "ป้าน้อย";
  }
}

// Save state to LocalStorage
function saveState() {
  localStorage.setItem("salary_calc_state", JSON.stringify(state));
  showAutosaveIndicator();
}

// Show a soft autosave visual indicator for elderly reassurance
function showAutosaveIndicator() {
  let indicator = document.getElementById("autosave-indicator");
  if (!indicator) {
    indicator = document.createElement("div");
    indicator.id = "autosave-indicator";
    indicator.style.position = "fixed";
    indicator.style.bottom = "80px";
    indicator.style.left = "50%";
    indicator.style.transform = "translateX(-50%)";
    indicator.style.background = "rgba(46, 125, 50, 0.9)";
    indicator.style.color = "white";
    indicator.style.padding = "8px 16px";
    indicator.style.borderRadius = "20px";
    indicator.style.fontSize = "14px";
    indicator.style.fontWeight = "600";
    indicator.style.zIndex = "2000";
    indicator.style.pointerEvents = "none";
    indicator.style.boxShadow = "0 4px 10px rgba(0,0,0,0.15)";
    indicator.style.transition = "opacity 0.3s";
    indicator.innerHTML = "✓ บันทึกข้อมูลอัตโนมัติแล้ว";
    document.body.appendChild(indicator);
  }

  indicator.style.opacity = "1";
  setTimeout(() => {
    indicator.style.opacity = "0";
  }, 1500);
}

/* ----------------------------------------------------
   DOM SETUP & LISTENERS
---------------------------------------------------- */
function initDOM() {
  // Employee Name Selection & Custom Input
  const nameSelect = document.getElementById("employee-name-select");
  const nameInput = document.getElementById("employee-name");
  const customNameContainer = document.getElementById("custom-name-container");

  const predefinedNames = ["ป้าน้อย", "ป้าแป๋ว", "ป้าจิ้ว", "ป้าแป"];

  if (state.employeeName === undefined || state.employeeName === "") {
    state.employeeName = "ป้าน้อย";
  }

  if (predefinedNames.includes(state.employeeName)) {
    nameSelect.value = state.employeeName;
    customNameContainer.classList.add("hidden");
    nameInput.value = "";
  } else {
    nameSelect.value = "custom";
    customNameContainer.classList.remove("hidden");
    nameInput.value = state.employeeName;
  }

  nameSelect.addEventListener("change", (e) => {
    const val = e.target.value;
    if (val === "custom") {
      customNameContainer.classList.remove("hidden");
      state.employeeName = nameInput.value;
    } else {
      customNameContainer.classList.add("hidden");
      state.employeeName = val;
    }
    saveState();
  });

  nameInput.addEventListener("input", (e) => {
    if (nameSelect.value === "custom") {
      state.employeeName = e.target.value;
      saveState();
    }
  });

  // Salary Type Toggle Buttons
  document.getElementById("type-daily-btn").addEventListener("click", () => {
    setSalaryType("daily");
  });
  document.getElementById("type-monthly-btn").addEventListener("click", () => {
    setSalaryType("monthly");
  });

  // Salary Rate Input Listener
  const rateInput = document.getElementById("daily-rate");
  rateInput.addEventListener("input", (e) => {
    let val = parseInt(e.target.value);
    if (state.salaryType === "monthly") {
      state.monthlyRate = isNaN(val) ? 0 : val;
    } else {
      state.dailyRate = isNaN(val) ? 0 : val;
    }
    saveState();
    updateSummary();
  });

  // Sunday Calculation Toggle
  const sundayToggle = document.getElementById("include-sundays-toggle");
  sundayToggle.checked = state.includeSundays;
  sundayToggle.addEventListener("change", (e) => {
    state.includeSundays = e.target.checked;
    saveState();
    updateSummary();
  });

  // Fuel Allowance Toggle & Dropdown
  const fuelToggle = document.getElementById("include-fuel-toggle");
  const fuelAmountContainer = document.getElementById("fuel-amount-container");
  const fuelSelect = document.getElementById("fuel-amount-select");

  fuelToggle.checked = state.includeFuel;
  fuelSelect.value = state.fuelAmount;

  if (state.includeFuel) {
    fuelAmountContainer.classList.remove("hidden");
  } else {
    fuelAmountContainer.classList.add("hidden");
  }

  fuelToggle.addEventListener("change", (e) => {
    state.includeFuel = e.target.checked;
    if (state.includeFuel) {
      fuelAmountContainer.classList.remove("hidden");
    } else {
      fuelAmountContainer.classList.add("hidden");
    }
    saveState();
    updateSummary();
  });

  fuelSelect.addEventListener("change", (e) => {
    state.fuelAmount = parseInt(e.target.value) || 500;
    saveState();
    updateSummary();
  });

  // Navigation Buttons
  document.getElementById("prev-month-btn").addEventListener("click", () => {
    changeMonth(-1);
  });
  document.getElementById("next-month-btn").addEventListener("click", () => {
    changeMonth(1);
  });

  // Calendar Utilities
  document.getElementById("set-all-worked").addEventListener("click", () => {
    setAllDaysWorked();
  });
  document.getElementById("clear-month-data").addEventListener("click", () => {
    showConfirmModal(
      "⚠️ ล้างข้อมูลทั้งหมด?",
      "คุณต้องการล้างข้อมูลวันทำงานและวันหยุดทั้งหมดของเดือนนี้ใช่หรือไม่? (ย้อนกลับไม่ได้)",
      () => {
        clearCurrentMonthData();
      }
    );
  });

  // Export Buttons
  document.getElementById("download-calendar-btn").addEventListener("click", () => {
    downloadCalendarOnly();
  });
  document.getElementById("download-slip-btn").addEventListener("click", () => {
    downloadSlip();
  });
  document.getElementById("share-line-btn").addEventListener("click", () => {
    shareToLine();
  });

  // Modal Buttons
  document.getElementById("modal-cancel-btn").addEventListener("click", closeConfirmModal);
  document.getElementById("modal-confirm-btn").addEventListener("click", () => {
    if (modalCallback) modalCallback();
    closeConfirmModal();
  });

  // Force update and reload
  document.getElementById("force-update-btn").addEventListener("click", () => {
    showConfirmModal(
      "🔄 อัปเดตแอปและโหลดข้อมูลใหม่?",
      "ระบบจะล้างไฟล์ชั่วคราวทั้งหมดและดาวน์โหลดโปรแกรมเวอร์ชันล่าสุดจากเซิร์ฟเวอร์ (ข้อมูลวันทำงานจะไม่สูญหาย)",
      () => {
        // Unregister service workers
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistrations().then(registrations => {
            for (let registration of registrations) {
              registration.unregister();
            }
          });
        }
        // Clear caches
        if ('caches' in window) {
          caches.keys().then(keys => {
            for (let key of keys) {
              caches.delete(key);
            }
          });
        }
        // Short timeout to ensure actions complete before reload
        setTimeout(() => {
          window.location.reload(true);
        }, 300);
      },
      "อัปเดตและโหลดใหม่",
      "ยกเลิก"
    );
  });

  // Tab Switching Navigation Logic
  const navHome = document.getElementById("nav-home");
  const navSummary = document.getElementById("nav-summary");
  const navSettings = document.getElementById("nav-settings");

  const tabHomeContent = document.getElementById("tab-home-content");
  const tabSummaryContent = document.getElementById("tab-summary-content");
  const tabSettingsContent = document.getElementById("tab-settings-content");

  function switchTab(activeNav, activeContent) {
    [navHome, navSummary, navSettings].forEach(nav => nav.classList.remove("active"));
    [tabHomeContent, tabSummaryContent, tabSettingsContent].forEach(tab => tab.classList.add("hidden"));

    activeNav.classList.add("active");
    activeContent.classList.remove("hidden");

    // Reset scroll position to top of page on tab switch
    const scrollContainer = document.querySelector(".scroll-container");
    if (scrollContainer) {
      scrollContainer.scrollTop = 0;
    }
  }

  navHome.addEventListener("click", () => switchTab(navHome, tabHomeContent));
  navSummary.addEventListener("click", () => switchTab(navSummary, tabSummaryContent));
  navSettings.addEventListener("click", () => switchTab(navSettings, tabSettingsContent));

  // Quick Status Selector Drawer Bindings
  const drawerCloseBtn = document.getElementById("drawer-close-btn");
  if (drawerCloseBtn) {
    drawerCloseBtn.addEventListener("click", closeStatusDrawer);
  }

  const statusWorkedBtn = document.getElementById("status-worked-btn");
  if (statusWorkedBtn) {
    statusWorkedBtn.addEventListener("click", () => setStatus("worked"));
  }

  const statusAbsentBtn = document.getElementById("status-absent-btn");
  if (statusAbsentBtn) {
    statusAbsentBtn.addEventListener("click", () => setStatus("absent"));
  }

  const statusHolidayPaidBtn = document.getElementById("status-holiday-paid-btn");
  if (statusHolidayPaidBtn) {
    statusHolidayPaidBtn.addEventListener("click", () => setStatus("holiday_paid"));
  }

  const statusHolidayUnpaidBtn = document.getElementById("status-holiday-unpaid-btn");
  if (statusHolidayUnpaidBtn) {
    statusHolidayUnpaidBtn.addEventListener("click", () => setStatus("holiday_unpaid"));
  }

  const statusSickBtn = document.getElementById("status-sick-btn");
  if (statusSickBtn) {
    statusSickBtn.addEventListener("click", () => setStatus("sick"));
  }

  const statusPersonalBtn = document.getElementById("status-personal-btn");
  if (statusPersonalBtn) {
    statusPersonalBtn.addEventListener("click", () => setStatus("personal"));
  }

  const statusClearBtn = document.getElementById("status-clear-btn");
  if (statusClearBtn) {
    statusClearBtn.addEventListener("click", () => setStatus(null));
  }

  const statusDrawer = document.getElementById("status-drawer");
  if (statusDrawer) {
    statusDrawer.addEventListener("click", (e) => {
      if (e.target === statusDrawer) {
        closeStatusDrawer();
      }
    });
  }

  // Set initial UI state for Salary Type
  setSalaryType(state.salaryType, false);
}

// Function to switch between daily and monthly salary calculation modes
function setSalaryType(type, save = true) {
  state.salaryType = type;

  const dailyBtn = document.getElementById("type-daily-btn");
  const monthlyBtn = document.getElementById("type-monthly-btn");
  const rateLabel = document.getElementById("rate-input-label");
  const rateInput = document.getElementById("daily-rate");
  const quickButtonsContainer = document.getElementById("quick-buttons-container");

  if (!dailyBtn || !monthlyBtn || !rateLabel || !rateInput || !quickButtonsContainer) return;

  if (type === "monthly") {
    dailyBtn.classList.remove("active");
    monthlyBtn.classList.add("active");
    rateLabel.innerText = "🏢 อัตราเงินเดือนหลัก (บาท / เดือน)";
    rateInput.value = state.monthlyRate;

    // Update quick buttons for monthly mode
    quickButtonsContainer.innerHTML = `
      <button type="button" class="btn-quick flex-1 h-9 font-prompt font-semibold text-[13px] bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 rounded-lg active:scale-95 transition-all duration-150 cursor-pointer" onclick="adjustRate(500)">+500</button>
      <button type="button" class="btn-quick flex-1 h-9 font-prompt font-semibold text-[13px] bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 rounded-lg active:scale-95 transition-all duration-150 cursor-pointer" onclick="adjustRate(1000)">+1,000</button>
      <button type="button" class="btn-quick btn-quick-reset flex-[2] h-9 font-prompt font-semibold text-[13px] bg-brand/10 hover:bg-brand/20 text-brand border border-brand/10 rounded-lg active:scale-95 transition-all duration-150 cursor-pointer" onclick="setRate(15000)">ค่าเริ่มต้น (15,000)</button>
    `;
  } else {
    dailyBtn.classList.add("active");
    monthlyBtn.classList.remove("active");
    rateLabel.innerText = "💰 ค่าจ้างรายวัน (บาท / วัน)";
    rateInput.value = state.dailyRate;

    // Update quick buttons for daily mode
    quickButtonsContainer.innerHTML = `
      <button type="button" class="btn-quick flex-1 h-9 font-prompt font-semibold text-[13px] bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 rounded-lg active:scale-95 transition-all duration-150 cursor-pointer" onclick="adjustRate(10)">+10</button>
      <button type="button" class="btn-quick flex-1 h-9 font-prompt font-semibold text-[13px] bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 rounded-lg active:scale-95 transition-all duration-150 cursor-pointer" onclick="adjustRate(100)">+100</button>
      <button type="button" class="btn-quick btn-quick-reset flex-[2] h-9 font-prompt font-semibold text-[13px] bg-brand/10 hover:bg-brand/20 text-brand border border-brand/10 rounded-lg active:scale-95 transition-all duration-150 cursor-pointer" onclick="setRate(350)">ค่าเริ่มต้น (350)</button>
    `;
  }

  if (save) {
    saveState();
    updateSummary();
  }
}

// Global functions for inline HTML elements
window.adjustRate = function (amount) {
  const rateInput = document.getElementById("daily-rate");
  let currentVal = parseInt(rateInput.value) || 0;
  let newVal = Math.max(0, currentVal + amount);
  rateInput.value = newVal;
  if (state.salaryType === "monthly") {
    state.monthlyRate = newVal;
  } else {
    state.dailyRate = newVal;
  }
  saveState();
  updateSummary();
};

window.setRate = function (value) {
  const rateInput = document.getElementById("daily-rate");
  rateInput.value = value;
  if (state.salaryType === "monthly") {
    state.monthlyRate = value;
  } else {
    state.dailyRate = value;
  }
  saveState();
  updateSummary();
};

/* ----------------------------------------------------
   CALENDAR GENERATION
---------------------------------------------------- */
function changeMonth(direction) {
  currentMonth += direction;
  if (currentMonth < 0) {
    currentMonth = 11;
    currentYear -= 1;
  } else if (currentMonth > 11) {
    currentMonth = 0;
    currentYear += 1;
  }
  renderCalendar();
  updateSummary();
}

function renderCalendar() {
  const grid = document.getElementById("calendar-days-grid");
  grid.innerHTML = "";

  // Month Display in Buddhist Era (BE = CE + 543)
  const monthName = THAI_MONTHS[currentMonth];
  const yearBE = currentYear + 543;
  document.getElementById("current-month-display").innerText = `${monthName} ${yearBE}`;

  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

  // Calculate offset for Monday-start calendar
  const firstDay = new Date(currentYear, currentMonth, 1).getDay(); // 0: Sun, 1: Mon, ...
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;

  // Calculate total days in current month
  const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();

  // 1. Add padding cells for days from previous month
  for (let i = 0; i < startOffset; i++) {
    const emptyCell = document.createElement("div");
    emptyCell.className = "day-cell day-empty";
    grid.appendChild(emptyCell);
  }

  // 2. Add day cells
  for (let day = 1; day <= totalDays; day++) {
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dateObj = new Date(currentYear, currentMonth, day);
    const dayOfWeek = dateObj.getDay(); // 0: Sun, 6: Sat
    const isSunday = dayOfWeek === 0;

    const cell = document.createElement("button");
    cell.className = "day-cell";

    // Day Label (number)
    const labelSpan = document.createElement("span");
    labelSpan.innerText = day;
    cell.appendChild(labelSpan);

    // Get current status from state
    const status = getDayStatus(dateStr);

    const indicatorSpan = document.createElement("span");
    indicatorSpan.className = "day-status-indicator";

    if (status === "worked") {
      cell.classList.add("day-worked");
      indicatorSpan.innerText = "ทำงาน";
    } else if (status === "absent") {
      cell.classList.add("day-absent");
      indicatorSpan.innerText = "หยุด";
    } else if (status === "holiday" || status === "holiday_paid") {
      cell.classList.add("day-holiday-paid");
      indicatorSpan.innerText = "ได้เงิน";
    } else if (status === "holiday_unpaid") {
      cell.classList.add("day-holiday-unpaid");
      indicatorSpan.innerText = "ไม่ได้เงิน";
    } else if (status === "sick") {
      cell.classList.add("day-sick");
      indicatorSpan.innerText = "ลาป่วย";
    } else if (status === "personal") {
      cell.classList.add("day-personal");
      indicatorSpan.innerText = "ลากิจ";
    } else {
      cell.classList.add("day-unmarked");
      if (isSunday) {
        cell.classList.add("is-sunday");
        indicatorSpan.innerText = "อาทิตย์";
      } else {
        indicatorSpan.innerText = "-";
      }
    }

    cell.appendChild(indicatorSpan);

    // Click handler to open status selection drawer
    cell.addEventListener("click", () => {
      openStatusDrawer(dateStr);
    });

    grid.appendChild(cell);
  }
}

// Open Quick Status Selection Drawer
function openStatusDrawer(dateStr) {
  activeDateStr = dateStr;

  const drawer = document.getElementById("status-drawer");
  const dateDisplay = document.getElementById("drawer-date-display");
  if (!drawer || !dateDisplay) return;

  // Format Thai date for drawer header
  const parts = dateStr.split("-");
  const year = parseInt(parts[0]) + 543;
  const month = THAI_MONTHS[parseInt(parts[1]) - 1];
  const day = parseInt(parts[2]);

  dateDisplay.innerText = `${day} ${month} พ.ศ. ${year}`;

  // Update dynamic YTD leave count displays in drawer labels
  const data = getCalculatedData();
  const sickCountSpan = document.getElementById("drawer-sick-count");
  if (sickCountSpan) {
    sickCountSpan.innerText = `สะสมปีนี้ ${data.sickYTD}/3 วัน`;
  }
  const personalCountSpan = document.getElementById("drawer-personal-count");
  if (personalCountSpan) {
    personalCountSpan.innerText = `สะสมปีนี้ ${data.personalYTD}/3 วัน`;
  }

  drawer.classList.remove("hidden");
}

// Close Quick Status Selection Drawer
function closeStatusDrawer() {
  const drawer = document.getElementById("status-drawer");
  if (drawer) {
    drawer.classList.add("hidden");
  }
  activeDateStr = null;
}

// Set status of active date
function setStatus(status) {
  if (!activeDateStr) return;

  const monthKey = activeDateStr.substring(0, 7);
  if (!state.months[monthKey]) {
    state.months[monthKey] = {};
  }

  if (status === null) {
    delete state.months[monthKey][activeDateStr];
  } else {
    state.months[monthKey][activeDateStr] = status;
  }

  saveState();
  closeStatusDrawer();
  renderCalendar();
  updateSummary();
}

/* ----------------------------------------------------
   CALCULATION LOGIC
---------------------------------------------------- */
// Check if there are any unmarked days in the calendar for validation
function checkCompleteness() {
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const monthData = state.months[monthKey] || {};
  const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
  let unmarkedCount = 0;

  for (let day = 1; day <= totalDays; day++) {
    const dateStr = `${monthKey}-${String(day).padStart(2, '0')}`;
    if (!monthData[dateStr]) {
      unmarkedCount++;
    }
  }
  return unmarkedCount;
}

function getCalculatedData() {
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();

  // Gather YTD sick and personal leave dates for currentYear
  const sickDates = [];
  const personalDates = [];
  const targetYearPrefix = `${currentYear}-`;

  for (const mKey in state.months) {
    if (mKey.startsWith(targetYearPrefix)) {
      const monthData = state.months[mKey];
      for (const dStr in monthData) {
        const status = monthData[dStr];
        if (status === "sick") {
          sickDates.push(dStr);
        } else if (status === "personal") {
          personalDates.push(dStr);
        }
      }
    }
  }

  // Sort ascending to get chronological order
  sickDates.sort();
  personalDates.sort();

  const sickWithinQuota = new Set(sickDates.slice(0, 3));
  const personalWithinQuota = new Set(personalDates.slice(0, 3));

  let weekdayWorked = 0;
  let weekdayAbsent = 0;
  let weekdayHolidayPaid = 0;
  let weekdayHolidayUnpaid = 0;
  let weekdayUnmarked = 0;
  let weekdaySickWithin = 0;
  let weekdaySickOver = 0;
  let weekdayPersonalWithin = 0;
  let weekdayPersonalOver = 0;

  let sundayWorked = 0;
  let sundayAbsent = 0;
  let sundayHolidayPaid = 0;
  let sundayHolidayUnpaid = 0;
  let sundayUnmarked = 0;
  let sundaySickWithin = 0;
  let sundaySickOver = 0;
  let sundayPersonalWithin = 0;
  let sundayPersonalOver = 0;

  let monthSickCount = 0;
  let monthPersonalCount = 0;
  let holidayWorked = 0;

  for (let day = 1; day <= totalDays; day++) {
    const dateStr = `${monthKey}-${String(day).padStart(2, '0')}`;
    const dateObj = new Date(currentYear, currentMonth, day);
    const isSunday = dateObj.getDay() === 0;
    const status = getDayStatus(dateStr);

    if (isSunday) {
      if (status === "worked") {
        sundayWorked++;
      } else if (status === "absent") {
        sundayAbsent++;
      } else if (status === "holiday" || status === "holiday_paid") {
        sundayHolidayPaid++;
      } else if (status === "holiday_unpaid") {
        sundayHolidayUnpaid++;
      } else if (status === "sick") {
        monthSickCount++;
        if (sickWithinQuota.has(dateStr)) {
          sundaySickWithin++;
        } else {
          sundaySickOver++;
        }
      } else if (status === "personal") {
        monthPersonalCount++;
        if (personalWithinQuota.has(dateStr)) {
          sundayPersonalWithin++;
        } else {
          sundayPersonalOver++;
        }
      } else {
        sundayUnmarked++;
      }
    } else {
      if (status === "worked") {
        weekdayWorked++;
        const defaultStatus = getDefaultDayStatus(dateStr);
        if (defaultStatus === "holiday_paid" || defaultStatus === "holiday_unpaid") {
          holidayWorked++;
        }
      } else if (status === "absent") {
        weekdayAbsent++;
      } else if (status === "holiday" || status === "holiday_paid") {
        weekdayHolidayPaid++;
      } else if (status === "holiday_unpaid") {
        weekdayHolidayUnpaid++;
      } else if (status === "sick") {
        monthSickCount++;
        if (sickWithinQuota.has(dateStr)) {
          weekdaySickWithin++;
        } else {
          weekdaySickOver++;
        }
      } else if (status === "personal") {
        monthPersonalCount++;
        if (personalWithinQuota.has(dateStr)) {
          weekdayPersonalWithin++;
        } else {
          weekdayPersonalOver++;
        }
      } else {
        weekdayUnmarked++;
      }
    }
  }

  const totalSundays = sundayWorked + sundayAbsent + sundayHolidayPaid + sundayHolidayUnpaid + sundayUnmarked +
    sundaySickWithin + sundaySickOver + sundayPersonalWithin + sundayPersonalOver;

  // Absences that trigger Sunday penalty:
  // Weekday normal absences + unmarked weekdays + weekday sick leaves over quota + weekday personal leaves over quota
  const weekdayAbsences = weekdayAbsent + weekdayUnmarked + weekdaySickOver + weekdayPersonalOver;

  // Substitution Days Calculation
  const restDaysWorked = sundayWorked + holidayWorked;
  const substitutionDays = Math.min(weekdayAbsences, restDaysWorked);

  // Sunday Swap & Deduction Logic
  let sundayPaidCount = 0;
  let sundayForfeitedCount = 0;
  let uncompensatedAbsences = 0;
  let compensationStatus = "ok";
  let compensationText = "";

  if (state.includeSundays) {
    uncompensatedAbsences = Math.max(0, weekdayAbsences - sundayWorked);
    if (uncompensatedAbsences > 0) {
      // Failed to compensate: resting Sundays are forfeited. Paid Sundays = worked Sundays + holiday paid Sundays.
      sundayPaidCount = sundayWorked + sundayHolidayPaid;
      sundayForfeitedCount = sundayAbsent + sundayUnmarked + sundaySickOver + sundayPersonalOver;
      compensationStatus = "warn";
      compensationText = `⚠️ เสียสิทธิ์วันอาทิตย์! หยุดวันธรรมดา ${weekdayAbsences} วัน ชดเชยเพียง ${sundayWorked} วัน (ค้างชดเชย ${uncompensatedAbsences} วัน) ทำให้สิทธิ์วันอาทิตย์ที่หยุดพักโดนหักเงินทั้งหมด (${sundayForfeitedCount} วัน)`;
    } else {
      // Fully compensated or no weekday absences: All resting Sundays (worked, holiday paid, absent, unmarked, sick/personal over quota) are paid
      sundayPaidCount = sundayWorked + sundayHolidayPaid + sundayAbsent + sundayUnmarked + sundaySickOver + sundayPersonalOver;
      sundayForfeitedCount = 0;
      compensationStatus = "ok";
      if (weekdayAbsences > 0) {
        compensationText = `✓ ชดเชยวันหยุดครบถ้วน! หยุดวันธรรมดา ${weekdayAbsences} วัน ชดเชยโดยมาทำวันอาทิตย์ ${sundayWorked} วัน ได้รับสิทธิ์เงินวันอาทิตย์ครบทุกวัน`;
      } else {
        compensationText = `✓ ได้รับเงินสิทธิ์วันอาทิตย์ครบทุกวันตามปกติ`;
      }
    }
  } else {
    sundayPaidCount = sundayWorked + sundayHolidayPaid;
    sundayForfeitedCount = 0;
    compensationStatus = "disabled";
    compensationText = `⚙️ ปิดระบบคิดเงินพิเศษวันอาทิตย์ (คิดเงินตามวันที่บันทึกทำงานจริงเท่านั้น)`;
  }

  // Final Calculations
  const isMonthly = state.salaryType === "monthly";
  const rateForMath = isMonthly ? (state.monthlyRate / totalDays) : state.dailyRate;

  const totalPaidDays = weekdayWorked + weekdayHolidayPaid + sundayPaidCount + (state.includeSundays ? substitutionDays : 0);
  const totalDeductedDays = (weekdayAbsences - (state.includeSundays ? substitutionDays : 0)) + sundayForfeitedCount + weekdayHolidayUnpaid + sundayHolidayUnpaid +
    weekdaySickWithin + sundaySickWithin + weekdayPersonalWithin + sundayPersonalWithin;

  const weekdayWorkedSalary = weekdayWorked * rateForMath;
  const weekdayHolidayPaidSalary = weekdayHolidayPaid * rateForMath;
  const sundayWorkedSalary = sundayWorked * rateForMath;
  const sundayRestPaidCount = Math.max(0, sundayPaidCount - sundayWorked - sundayHolidayPaid);
  const sundayRestSalary = sundayRestPaidCount * rateForMath;
  const sundayHolidayPaidSalary = sundayHolidayPaid * rateForMath;

  let totalSalary = totalPaidDays * rateForMath;
  if (state.includeFuel) {
    totalSalary += state.fuelAmount;
  }

  return {
    totalDays,
    effectiveDailyRate: rateForMath,
    weekdayWorked,
    weekdayAbsent,
    weekdayHolidayPaid,
    weekdayHolidayUnpaid,
    weekdayUnmarked,
    weekdaySickWithin,
    weekdaySickOver,
    weekdayPersonalWithin,
    weekdayPersonalOver,
    weekdayAbsences,
    sundayWorked,
    sundayAbsent,
    sundayHolidayPaid,
    sundayHolidayUnpaid,
    sundaySickWithin,
    sundaySickOver,
    sundayPersonalWithin,
    sundayPersonalOver,
    sundayUnmarked,
    totalSundays,
    sundayPaidCount,
    sundayForfeitedCount,
    uncompensatedAbsences,
    compensationStatus,
    compensationText,
    totalPaidDays,
    totalDeductedDays,
    weekdayWorkedSalary,
    weekdayHolidayPaidSalary,
    sundayWorkedSalary,
    sundayRestPaidCount,
    sundayRestSalary,
    sundayHolidayPaidSalary,
    totalSalary,
    fuelAmount: state.includeFuel ? state.fuelAmount : 0,
    sickYTD: sickDates.length,
    personalYTD: personalDates.length,
    monthSickCount,
    monthPersonalCount,
    monthSickOverQuota: weekdaySickOver + sundaySickOver,
    monthPersonalOverQuota: weekdayPersonalOver + sundayPersonalOver,
    holidayWorked,
    substitutionDays
  };
}

function updateSummary() {
  const data = getCalculatedData();

  // Helper to format values elegantly (as integer or with 2 decimals)
  const formatCurrency = (val) => {
    return val % 1 === 0
      ? val.toLocaleString(undefined, { maximumFractionDigits: 0 })
      : val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const formattedRate = formatCurrency(data.effectiveDailyRate);

  // Update counts
  document.getElementById("summary-paid-days").innerText = `${data.totalPaidDays} วัน`;
  document.getElementById("summary-deducted-days").innerText = `${data.totalDeductedDays} วัน`;
  document.getElementById("summary-sundays-count").innerText = `${data.totalSundays} วัน`;

  // Update Status Banner
  const statusContainer = document.getElementById("compensation-status-container");
  statusContainer.className = "status-banner"; // reset class
  statusContainer.innerText = data.compensationText;

  if (data.compensationStatus === "ok") {
    statusContainer.classList.add("status-ok");
  } else if (data.compensationStatus === "warn") {
    statusContainer.classList.add("status-warn");
  } else {
    statusContainer.style.backgroundColor = "#edf2f7";
    statusContainer.style.color = "#4a5568";
    statusContainer.style.borderColor = "#cbd5e0";
  }

  // Update breakdown
  const isFullyCompensated = data.weekdayAbsences > 0 && data.sundayWorked >= data.weekdayAbsences;
  const noForfeitedSundays = state.includeSundays && data.sundayForfeitedCount === 0;
  const displayWorkedDays = data.weekdayWorked + (noForfeitedSundays ? data.substitutionDays : 0);
  const displayWorkedSalary = displayWorkedDays * data.effectiveDailyRate;
  document.getElementById("breakdown-worked-calc").innerText = `${displayWorkedDays} วัน x ${formattedRate} บาท = ${formatCurrency(displayWorkedSalary)} บาท`;

  // Holiday Paid
  const holidayPaidRow = document.getElementById("breakdown-holiday-paid-row");
  if (holidayPaidRow) {
    if (data.weekdayHolidayPaid > 0) {
      holidayPaidRow.classList.remove("hidden");
      document.getElementById("breakdown-holiday-paid-calc").innerText = `${data.weekdayHolidayPaid} วัน x ${formattedRate} บาท = ${formatCurrency(data.weekdayHolidayPaidSalary)} บาท`;
    } else {
      holidayPaidRow.classList.add("hidden");
    }
  }

  // Holiday Unpaid
  const holidayUnpaidRow = document.getElementById("breakdown-holiday-unpaid-row");
  if (holidayUnpaidRow) {
    if (data.weekdayHolidayUnpaid > 0) {
      holidayUnpaidRow.classList.remove("hidden");
      const weekdayHolidayUnpaidDeduction = data.weekdayHolidayUnpaid * data.effectiveDailyRate;
      document.getElementById("breakdown-holiday-unpaid-calc").innerText = `${data.weekdayHolidayUnpaid} วัน (หักประมาณ ${formatCurrency(weekdayHolidayUnpaidDeduction)} บาท)`;
    } else {
      holidayUnpaidRow.classList.add("hidden");
    }
  }

  // Sunday worked
  const sundayWorkedRow = document.getElementById("breakdown-sunday-worked-row");

  // Sunday rest paid
  const restRow = document.getElementById("breakdown-sunday-rest-row");
  // Weekday absent
  const weekdayAbsentRow = document.getElementById("breakdown-weekday-absent-row");
  // Work Substitution (Swapping)
  const swapRow = document.getElementById("breakdown-swap-row");

  if (noForfeitedSundays) {
    // Grouped rest days: วันหยุดประจำเดือน
    if (sundayWorkedRow) sundayWorkedRow.classList.add("hidden");
    if (weekdayAbsentRow) weekdayAbsentRow.classList.add("hidden");

    if (restRow) {
      restRow.classList.remove("hidden");
      restRow.querySelector("span span").innerText = "วันหยุดประจำเดือน:";
      document.getElementById("breakdown-sunday-rest-calc").innerText = `${data.totalSundays} วัน x ${formattedRate} บาท = ${formatCurrency(data.totalSundays * data.effectiveDailyRate)} บาท`;
    }

    if (swapRow) {
      if (isFullyCompensated) {
        swapRow.classList.remove("hidden");
        document.getElementById("breakdown-swap-calc").innerText = "มาทำงานชดเชยครบ";
      } else {
        swapRow.classList.add("hidden");
      }
    }
  } else {
    // Restore detail view
    if (restRow) {
      restRow.querySelector("span span").innerText = "วันหยุดประจำเดือน:"; // Keep the name consistent
      if (state.includeSundays && data.sundayRestPaidCount > 0) {
        restRow.classList.remove("hidden");
        document.getElementById("breakdown-sunday-rest-calc").innerText = `${data.sundayRestPaidCount} วัน x ${formattedRate} บาท = ${formatCurrency(data.sundayRestSalary)} บาท`;
      } else {
        restRow.classList.add("hidden");
      }
    }

    if (sundayWorkedRow) {
      if (data.sundayWorked > 0) {
        sundayWorkedRow.classList.remove("hidden");
        document.getElementById("breakdown-sunday-worked-calc").innerText = `${data.sundayWorked} วัน x ${formattedRate} บาท = ${formatCurrency(data.sundayWorkedSalary)} บาท`;
      } else {
        sundayWorkedRow.classList.add("hidden");
      }
    }

    if (swapRow) {
      if (data.substitutionDays > 0) {
        swapRow.classList.remove("hidden");
        document.getElementById("breakdown-swap-calc").innerText = `ทำแทนไปแล้ว ${data.substitutionDays} วัน`;
      } else {
        swapRow.classList.add("hidden");
      }
    }

    if (weekdayAbsentRow) {
      if (data.weekdayAbsences > 0) {
        weekdayAbsentRow.classList.remove("hidden");
        const weekdayAbsentDeduction = data.weekdayAbsences * data.effectiveDailyRate;
        document.getElementById("breakdown-weekday-absent-calc").innerText = `${data.weekdayAbsences} วัน (หักประมาณ ${formatCurrency(weekdayAbsentDeduction)} บาท)`;
      } else {
        weekdayAbsentRow.classList.add("hidden");
      }
    }
  }

  // Sunday forfeited
  const forfeitedRow = document.getElementById("breakdown-sunday-forfeited-row");
  if (state.includeSundays && data.sundayForfeitedCount > 0) {
    forfeitedRow.classList.remove("hidden");
    const sundayForfeitedDeduction = data.sundayForfeitedCount * data.effectiveDailyRate;
    document.getElementById("breakdown-sunday-forfeited-calc").innerText = `${data.sundayForfeitedCount} วัน (หักประมาณ ${formatCurrency(sundayForfeitedDeduction)} บาท)`;
  } else {
    forfeitedRow.classList.add("hidden");
  }

  // Sick leave row
  const sickRow = document.getElementById("breakdown-sick-row");
  if (sickRow) {
    if (data.monthSickCount > 0) {
      sickRow.classList.remove("hidden");
      let overText = data.monthSickOverQuota > 0 ? ` (เกินโควตา ${data.monthSickOverQuota} วัน)` : "";
      document.getElementById("breakdown-sick-calc").innerText = `${data.monthSickCount} วัน / สะสม ${data.sickYTD} วัน${overText}`;
    } else {
      sickRow.classList.add("hidden");
    }
  }

  // Personal leave row
  const personalRow = document.getElementById("breakdown-personal-row");
  if (personalRow) {
    if (data.monthPersonalCount > 0) {
      personalRow.classList.remove("hidden");
      let overText = data.monthPersonalOverQuota > 0 ? ` (เกินโควตา ${data.monthPersonalOverQuota} วัน)` : "";
      document.getElementById("breakdown-personal-calc").innerText = `${data.monthPersonalCount} วัน / สะสม ${data.personalYTD} วัน${overText}`;
    } else {
      personalRow.classList.add("hidden");
    }
  }

  // Fuel allowance row
  const fuelRow = document.getElementById("breakdown-fuel-row");
  if (state.includeFuel) {
    fuelRow.classList.remove("hidden");
    document.getElementById("breakdown-fuel-calc").innerText = `${data.fuelAmount.toLocaleString()} บาท (จ่ายค่าน้ำมันพิเศษ)`;
  } else {
    fuelRow.classList.add("hidden");
  }

  // Total Salary
  document.getElementById("total-salary-display").innerText = `${formatCurrency(data.totalSalary)} บาท`;
}

/* ----------------------------------------------------
   CALENDAR UTILITIES METHODS
---------------------------------------------------- */
function setAllDaysWorked() {
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();

  if (!state.months[monthKey]) {
    state.months[monthKey] = {};
  }

  for (let day = 1; day <= totalDays; day++) {
    const dateStr = `${monthKey}-${String(day).padStart(2, '0')}`;
    const dateObj = new Date(currentYear, currentMonth, day);
    const isSunday = dateObj.getDay() === 0;

    const status = getDayStatus(dateStr);

    if (status === "holiday_paid" || status === "sick" || status === "personal") {
      state.months[monthKey][dateStr] = status;
    } else if (isSunday) {
      state.months[monthKey][dateStr] = "absent";
    } else {
      state.months[monthKey][dateStr] = "worked";
    }
  }

  saveState();
  renderCalendar();
  updateSummary();
}

function clearCurrentMonthData() {
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  if (state.months[monthKey]) {
    delete state.months[monthKey];
  }
  saveState();
  renderCalendar();
  updateSummary();
}

/* ----------------------------------------------------
   ELDERLY UX CONFIRMATION DIALOG
---------------------------------------------------- */
function showConfirmModal(title, message, onConfirm, confirmText = "ใช่, ฉันต้องการลบ", cancelText = "ยกเลิก") {
  document.getElementById("modal-title").innerText = title;
  document.getElementById("modal-message").innerText = message;
  document.getElementById("modal-confirm-btn").innerText = confirmText;
  document.getElementById("modal-cancel-btn").innerText = cancelText;
  document.getElementById("confirm-modal").classList.remove("hidden");
  modalCallback = onConfirm;
}

function closeConfirmModal() {
  document.getElementById("confirm-modal").classList.add("hidden");
  modalCallback = null;
}

/* ----------------------------------------------------
   IMAGE PREVIEW DIALOG FOR IOS COMPATIBILITY
---------------------------------------------------- */
function showPreviewModal(dataURL, filename, title) {
  const modal = document.getElementById("preview-modal");
  const modalTitle = document.getElementById("preview-modal-title");
  const img = document.getElementById("preview-img");
  const downloadBtn = document.getElementById("preview-download-btn");
  const cancelBtn = document.getElementById("preview-cancel-btn");

  if (!modal || !modalTitle || !img || !downloadBtn || !cancelBtn) return;

  modalTitle.innerText = title;
  img.src = dataURL;

  // Clone download button to reset event listeners
  const newDownloadBtn = downloadBtn.cloneNode(true);
  downloadBtn.parentNode.replaceChild(newDownloadBtn, downloadBtn);
  newDownloadBtn.addEventListener("click", () => {
    const link = document.createElement("a");
    link.download = filename;
    link.href = dataURL;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // Clone cancel button to reset event listeners
  const newCancelBtn = cancelBtn.cloneNode(true);
  cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);
  newCancelBtn.addEventListener("click", () => {
    modal.classList.add("hidden");
  });

  modal.classList.remove("hidden");
}

/* ----------------------------------------------------
   CALENDAR ONLY IMAGE EXPORT
---------------------------------------------------- */
function downloadCalendarOnly(force = false, detailsConfirmed = false) {
  // Check completeness first to prevent human error
  const unmarked = checkCompleteness();
  if (unmarked > 0 && force !== true) {
    showConfirmModal(
      "⚠️ ข้อมูลยังกรอกไม่ครบ!",
      `พบว่ายังมีวันที่ไม่ได้ระบุสถานะ (ปุ่มสีขาว) อยู่จำนวน ${unmarked} วัน เพื่อการสลับชดเชยที่ถูกต้อง แนะนำให้ระบุสีเขียว/แดงให้ครบก่อนบันทึก คุณต้องการดำเนินการบันทึกต่อเลยหรือไม่?`,
      () => {
        downloadCalendarOnly(true, detailsConfirmed);
      },
      "บันทึกรูปภาพเลย",
      "กลับไปเลือกวัน"
    );
    return;
  }

  // Check details confirmation next
  if (detailsConfirmed !== true) {
    const data = getCalculatedData();
    const nameLabel = state.employeeName ? state.employeeName : "(ไม่ได้ระบุชื่อ)";
    const rateVal = state.salaryType === "monthly" ? data.effectiveDailyRate : state.dailyRate;
    const baseCalc = rateVal * data.totalPaidDays;

    // Helper to format values elegantly as rounded integers
    const formatInt = (val) => Math.round(val).toLocaleString();

    const rateStr = formatInt(rateVal);
    const paidDaysStr = data.totalPaidDays.toString();
    const baseCalcStr = formatInt(baseCalc);
    const totalSalaryStr = formatInt(data.totalSalary);

    let calcDetailsText = `${rateStr} x ${paidDaysStr} = ${baseCalcStr}`;
    if (state.includeFuel && state.fuelAmount > 0) {
      calcDetailsText += ` + ค่าน้ำมัน ${formatInt(state.fuelAmount)}`;
    }

    const wageTypeLabel = state.salaryType === "monthly" ? "อัตราเงินเดือนเฉลี่ย" : "ค่าจ้างรายวัน";
    const wageDetailsLabel = state.salaryType === "monthly"
      ? `เงินเดือนหลัก ${formatInt(state.monthlyRate)} บาท`
      : `${rateStr} บาท/วัน`;

    let messageText = `👤 ชื่อผู้ทำงาน: ${nameLabel}\n⚙️ ${wageTypeLabel}: ${wageDetailsLabel}\n📅 วันที่คิดเงินได้: ${paidDaysStr} วัน\n💰 ยอดเงินเดือนนี้: ${totalSalaryStr} บาท\n👉 (${calcDetailsText})`;
    if (data.monthSickCount > 0 || data.monthPersonalCount > 0) {
      messageText += `\n🩹 ลาป่วยเดือนนี้: ${data.monthSickCount} วัน (สะสมปีนี้ ${data.sickYTD}/3 วัน)`;
      messageText += `\n📝 ลากิจเดือนนี้: ${data.monthPersonalCount} วัน (สะสมปีนี้ ${data.personalYTD}/3 วัน)`;
    }

    showConfirmModal(
      "📝 ยืนยันความถูกต้องของข้อมูล",
      messageText,
      () => {
        downloadCalendarOnly(force, true);
      },
      "ใช่, ข้อมูลถูกต้อง",
      "ไม่ใช่, ขอกลับไปแก้ไข"
    );
    return;
  }

  const canvas = document.getElementById("slip-canvas");
  const ctx = canvas.getContext("2d");
  const data = getCalculatedData();

  // Set Canvas resolution for calendar only (800 x 1190 px - expanded for larger calendar + legends)
  canvas.width = 800;
  canvas.height = 1190;

  // Clear canvas
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Helper function to draw rounded rectangles
  function drawRoundRect(x, y, w, h, r, fillColor, strokeColor, strokeWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth || 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw Header background (Gradient)
  const headerGrad = ctx.createLinearGradient(0, 0, 800, 0);
  headerGrad.addColorStop(0, "#6366f1");
  headerGrad.addColorStop(1, "#4f46e5");
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, 800, 160);

  // Header Title
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px 'Outfit', 'Prompt', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("📅 ปฏิทินบันทึกวันทำงาน", 400, 70);

  const monthName = THAI_MONTHS[currentMonth];
  const yearBE = currentYear + 543;
  ctx.font = "24px 'Outfit', 'Prompt', sans-serif";
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(`ประจำเดือน ${monthName} พ.ศ. ${yearBE}`, 400, 115);

  // Body Information Card Background
  drawRoundRect(40, 190, 720, 90, 16, "#ffffff", "#e2e8f0", 1.5);

  // Worker Info
  ctx.textAlign = "left";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 24px 'Outfit', 'Prompt', sans-serif";
  const nameLabel = state.employeeName ? state.employeeName : "(ไม่ได้ระบุชื่อผู้ทำงาน)";
  ctx.fillText(`👤 ชื่อผู้ปฏิบัติงาน: ${nameLabel}`, 70, 245);

  // Calendar Container Card (Enlarged)
  const calX = 30;
  const calY = 300;
  const calW = 740;
  const calH = 680; // Expanded height

  // Render calendar frame
  drawRoundRect(calX, calY, calW, calH, 20, "#ffffff", "#e2e8f0", 1.5);

  // Headers for Calendar (Mon - Sun)
  const daysHeader = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
  ctx.font = "bold 20px 'Outfit', 'Prompt', sans-serif";
  ctx.textAlign = "center";
  const colW = calW / 7;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = (i === 6) ? "#d97706" : "#64748b";
    ctx.fillText(daysHeader[i], calX + colW * i + (colW / 2), calY + 35);
  }

  // Draw calendar cells
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;
  const totalDays = data.totalDays;

  let cellIndex = 0;

  // Rows and columns logic for rendering (Enlarged and showing text)
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 7; col++) {
      const cellNum = cellIndex - startOffset + 1;

      if (cellNum > 0 && cellNum <= totalDays) {
        const dateStr = `${monthKey}-${String(cellNum).padStart(2, '0')}`;
        const status = getDayStatus(dateStr);
        const isSunday = col === 6;

        const cellX = calX + colW * col + 6;
        const cellY = calY + 60 + 95 * row; // Large row step of 95px
        const cellBoxW = colW - 12;
        const cellBoxH = 88; // Large 88px height cell

        let cellColor = "#ffffff";
        let textColor = "#0f172a";
        let statusText = "ยังไม่ระบุ";
        let statusColor = "#64748b";
        let drawStroke = true;

        if (status === "worked") {
          cellColor = "#10b981";
          textColor = "#ffffff";
          statusText = "มาทำงาน";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "absent") {
          cellColor = "#f43f5e";
          textColor = "#ffffff";
          statusText = isSunday ? "หยุดพักผ่อน" : "หยุดงาน";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "holiday" || status === "holiday_paid") {
          cellColor = "#f59e0b";
          textColor = "#ffffff";
          statusText = "หยุดพิเศษ/ได้เงิน";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "holiday_unpaid") {
          cellColor = "#8b5cf6";
          textColor = "#ffffff";
          statusText = "หยุดพิเศษ/ไม่ได้";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "sick") {
          cellColor = "#0ea5e9";
          textColor = "#ffffff";
          statusText = "ลาป่วย";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "personal") {
          cellColor = "#ec4899";
          textColor = "#ffffff";
          statusText = "ลากิจ";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (isSunday && state.includeSundays) {
          if (data.uncompensatedAbsences > 0) {
            cellColor = "#f8fafc";
            textColor = "#94a3b8";
            statusText = "โดนหักเงิน";
            statusColor = "#f43f5e";
          } else {
            cellColor = "#fffbeb";
            textColor = "#d97706";
            statusText = "หยุดพักผ่อน";
            statusColor = "#d97706";
          }
        } else {
          statusText = isSunday ? "หยุดพักผ่อน" : "ยังไม่ระบุ";
          if (isSunday) {
            cellColor = "#fffbeb";
            textColor = "#d97706";
            statusColor = "#d97706";
          }
        }

        // Draw spacious cell
        drawRoundRect(cellX, cellY, cellBoxW, cellBoxH, 16, cellColor, drawStroke ? "#e2e8f0" : null, 1.5);

        // Draw day text centered in cell (Large and bold)
        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = textColor;
        ctx.font = "bold 28px 'Outfit', 'Prompt', sans-serif";
        ctx.fillText(cellNum, cellX + cellBoxW / 2, cellY + 38);

        // Draw status description text below day number
        ctx.fillStyle = statusColor;
        ctx.font = "bold 13px 'Outfit', 'Prompt', sans-serif";
        ctx.fillText(statusText, cellX + cellBoxW / 2, cellY + 74);
        ctx.restore();
      }
      cellIndex++;
    }
  }

  // Draw Legend at the bottom
  ctx.textAlign = "left";
  ctx.font = "600 16px 'Outfit', 'Prompt', sans-serif";

  // Row 1 (Y=1020)
  // Legend 1: Green
  drawRoundRect(40, 1020, 20, 20, 6, "#10b981");
  ctx.fillStyle = "#475569";
  ctx.fillText("🌲 มาทำงาน", 70, 1036);

  // Legend 2: Red
  drawRoundRect(200, 1020, 20, 20, 6, "#f43f5e");
  ctx.fillStyle = "#475569";
  ctx.fillText("❤️ หยุดงาน/ไม่มา", 230, 1036);

  // Legend 3: Orange (Sunday)
  drawRoundRect(390, 1020, 20, 20, 6, "#fffbeb", "#d97706", 1);
  ctx.fillStyle = "#475569";
  ctx.fillText("🗓️ วันอาทิตย์ (พักผ่อน)", 420, 1036);

  // Row 2 (Y=1060)
  // Legend 4: Yellow (Holiday Paid)
  drawRoundRect(40, 1060, 20, 20, 6, "#f59e0b");
  ctx.fillStyle = "#475569";
  ctx.fillText("🟡 วันหยุดพิเศษ (ได้เงิน)", 70, 1076);

  // Legend 5: Violet (Holiday Unpaid)
  drawRoundRect(390, 1060, 20, 20, 6, "#8b5cf6");
  ctx.fillStyle = "#475569";
  ctx.fillText("🟣 วันหยุดพิเศษ (ไม่ได้เงิน)", 420, 1076);

  // Row 3 (Y=1100)
  // Legend 6: Sick (Sky Blue)
  drawRoundRect(40, 1100, 20, 20, 6, "#0ea5e9");
  ctx.fillStyle = "#475569";
  ctx.fillText("🩹 ลาป่วย (สิทธิ์ 3 วัน/ปี)", 70, 1116);

  // Legend 7: Personal (Pink)
  drawRoundRect(390, 1100, 20, 20, 6, "#ec4899");
  ctx.fillStyle = "#475569";
  ctx.fillText("📝 ลากิจ (สิทธิ์ 3 วัน/ปี)", 420, 1116);

  // Footer text in Slip
  ctx.textAlign = "center";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "italic 15px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText("สร้างโดย: แอปพลิเคชันคำนวณเงินเดือนมือถือ (ออฟไลน์)", 400, 1160);

  // Trigger download of PNG image
  try {
    const filename = `Calendar-${monthName}-${yearBE}-${state.employeeName || 'NoName'}.png`;
    const dataURL = canvas.toDataURL("image/png");
    showPreviewModal(dataURL, filename, "📅 พรีวิวรูปภาพปฏิทิน");
  } catch (err) {
    console.error("Failed to generate image preview:", err);
    alert("เกิดข้อผิดพลาดในการบันทึกรูปภาพ กรุณาลองใหม่อีกครั้ง");
  }
}

/* ----------------------------------------------------
   SLIP IMAGE EXPORT (CANVAS BASED FOR PERFECT RENDERING)
---------------------------------------------------- */
function downloadSlip(force = false, detailsConfirmed = false) {
  // Check completeness first to prevent human error
  const unmarked = checkCompleteness();
  if (unmarked > 0 && force !== true) {
    showConfirmModal(
      "⚠️ ข้อมูลยังกรอกไม่ครบ!",
      `พบว่ายังมีวันที่ไม่ได้ระบุสถานะ (ปุ่มสีขาว) อยู่จำนวน ${unmarked} วัน เพื่อการคำนวณชดเชยวันหยุดที่ถูกต้อง แนะนำให้เลือกสถานะให้ครบทุกวัน คุณต้องการดำเนินการบันทึกต่อเลยหรือไม่?`,
      () => {
        downloadSlip(true, detailsConfirmed);
      },
      "บันทึกรูปภาพเลย",
      "กลับไปเลือกวัน"
    );
    return;
  }

  // Check details confirmation next
  if (detailsConfirmed !== true) {
    const data = getCalculatedData();
    const nameLabel = state.employeeName ? state.employeeName : "(ไม่ได้ระบุชื่อ)";
    const rateVal = state.salaryType === "monthly" ? data.effectiveDailyRate : state.dailyRate;
    const baseCalc = rateVal * data.totalPaidDays;

    // Helper to format values elegantly as rounded integers
    const formatInt = (val) => Math.round(val).toLocaleString();

    const rateStr = formatInt(rateVal);
    const paidDaysStr = data.totalPaidDays.toString();
    const baseCalcStr = formatInt(baseCalc);
    const totalSalaryStr = formatInt(data.totalSalary);

    let calcDetailsText = `${rateStr} x ${paidDaysStr} = ${baseCalcStr}`;
    if (state.includeFuel && state.fuelAmount > 0) {
      calcDetailsText += ` + ค่าน้ำมัน ${formatInt(state.fuelAmount)}`;
    }

    const wageTypeLabel = state.salaryType === "monthly" ? "อัตราเงินเดือนเฉลี่ย" : "ค่าจ้างรายวัน";
    const wageDetailsLabel = state.salaryType === "monthly"
      ? `เงินเดือนหลัก ${formatInt(state.monthlyRate)} บาท`
      : `${rateStr} บาท/วัน`;

    let messageText = `👤 ชื่อผู้ทำงาน: ${nameLabel}\n⚙️ ${wageTypeLabel}: ${wageDetailsLabel}\n📅 วันที่คิดเงินได้: ${paidDaysStr} วัน\n💰 ยอดเงินเดือนนี้: ${totalSalaryStr} บาท\n👉 (${calcDetailsText})`;
    const isFullyCompensated = data.weekdayAbsences > 0 && data.sundayWorked >= data.weekdayAbsences;
    const noForfeitedSundays = state.includeSundays && data.sundayForfeitedCount === 0;
    if (noForfeitedSundays) {
      messageText += `\n🗓️ วันหยุดประจำเดือน: ${data.totalSundays} วัน`;
      if (isFullyCompensated) {
        messageText += `\n🔄 สลับวันทำงาน (ทำแทน): มาทำงานชดเชยครบ`;
      }
    } else {
      if (isFullyCompensated) {
        messageText += `\n🔄 สลับวันทำงาน (ทำแทน): มาทำงานชดเชยครบ`;
      } else if (data.substitutionDays > 0) {
        messageText += `\n🔄 สลับวันทำงาน (ทำแทน): ทำแทนวันหยุดแล้ว ${data.substitutionDays} วัน`;
      }
    }
    if (data.monthSickCount > 0 || data.monthPersonalCount > 0) {
      messageText += `\n🩹 ลาป่วยเดือนนี้: ${data.monthSickCount} วัน (สะสมปีนี้ ${data.sickYTD}/3 วัน)`;
      messageText += `\n📝 ลากิจเดือนนี้: ${data.monthPersonalCount} วัน (สะสมปีนี้ ${data.personalYTD}/3 วัน)`;
    }

    showConfirmModal(
      "📝 ยืนยันความถูกต้องของข้อมูล",
      messageText,
      () => {
        downloadSlip(force, true);
      },
      "ใช่, ข้อมูลถูกต้อง",
      "ไม่ใช่, ขอกลับไปแก้ไข"
    );
    return;
  }

  const canvas = document.getElementById("slip-canvas");
  const ctx = canvas.getContext("2d");
  const data = getCalculatedData();
  const formatCurrencyVal = (val) => {
    return val % 1 === 0
      ? val.toLocaleString(undefined, { maximumFractionDigits: 0 })
      : val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Calculate the height dynamically based on active rows to prevent layout overflow or gaps
  const isFullyCompensated = data.weekdayAbsences > 0 && data.sundayWorked >= data.weekdayAbsences;
  const noForfeitedSundays = state.includeSundays && data.sundayForfeitedCount === 0;

  let tableRowCount = 1; // Weekday Worked is always there
  if (data.weekdayHolidayPaid > 0) tableRowCount++;
  if (data.weekdayHolidayUnpaid > 0) tableRowCount++;
  if (data.monthSickCount > 0) tableRowCount++;
  if (data.monthPersonalCount > 0) tableRowCount++;

  if (noForfeitedSundays) {
    tableRowCount++; // For "วันหยุดประจำเดือน"
    if (isFullyCompensated) tableRowCount++; // For "มาทำงานชดเชยครบ"
  } else {
    // Detail view
    if (data.sundayWorked > 0) tableRowCount++;
    if (state.includeSundays && data.sundayRestPaidCount > 0) tableRowCount++;
    if (data.weekdayAbsences > 0) tableRowCount++;
    if (state.includeSundays && data.sundayForfeitedCount > 0) tableRowCount++;
  }

  if (state.includeFuel) tableRowCount++;

  const estimatedCalY = 775 + 45 * (tableRowCount - 1);
  const estimatedCalH = 470;
  const finalCanvasHeight = estimatedCalY + estimatedCalH + 70; // 70px padding for footer

  // 1. Set Canvas HD resolution for crisp printing/saving
  canvas.width = 800;
  canvas.height = finalCanvasHeight;

  // Clear canvas
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Helper function to draw rounded rectangles
  function drawRoundRect(x, y, w, h, r, fillColor, strokeColor, strokeWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth || 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw Header background (Gradient)
  const headerGrad = ctx.createLinearGradient(0, 0, 800, 0);
  headerGrad.addColorStop(0, "#6366f1");
  headerGrad.addColorStop(1, "#4f46e5");
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, 800, 160);

  // Header Title
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px 'Outfit', 'Prompt', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("🗓️ ใบสรุปงาน & คำนวณเงินเดือน", 400, 70);

  const monthName = THAI_MONTHS[currentMonth];
  const yearBE = currentYear + 543;
  ctx.font = "24px 'Outfit', 'Prompt', sans-serif";
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(`ประจำเดือน ${monthName} พ.ศ. ${yearBE}`, 400, 115);

  // Body Information Card Background (Increased height to 280px to accommodate substitution line)
  drawRoundRect(40, 190, 720, 280, 16, "#ffffff", "#e2e8f0", 1.5);

  // Worker Info
  ctx.textAlign = "left";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 24px 'Outfit', 'Prompt', sans-serif";
  const nameLabel = state.employeeName ? state.employeeName : "(ไม่ได้ระบุชื่อผู้ทำงาน)";
  ctx.fillText("👤 ชื่อผู้ปฏิบัติงาน: " + nameLabel, 70, 235);

  ctx.font = "20px 'Outfit', 'Prompt', sans-serif";
  ctx.fillStyle = "#475569";
  if (state.salaryType === "monthly") {
    ctx.fillText(`🏢 อัตราเงินเดือนหลัก: ${state.monthlyRate.toLocaleString()} บาท / เดือน (เฉลี่ย ${formatCurrencyVal(data.effectiveDailyRate)} บาท/วัน)`, 70, 275);
  } else {
    ctx.fillText(`💰 อัตราค่าจ้างรายวัน: ${state.dailyRate.toLocaleString()} บาท / วัน`, 70, 275);
  }
  ctx.fillText(`⚙️ การคิดเงินวันอาทิตย์: ${state.includeSundays ? "คิดเงินรายเดือน (หักหากค้างชดเชย)" : "จ่ายเงินตามวันทำงานจริง"}`, 70, 315);
  ctx.fillText(`🚗 ค่าน้ำมันพิเศษประจำเดือน: ${state.includeFuel ? `${state.fuelAmount.toLocaleString()} บาท` : "ปิดใช้งาน"}`, 70, 355);

  // Status label
  ctx.fillText(`📌 Status วันอาทิตย์: `, 70, 395);
  const statusX = 70 + ctx.measureText(`📌 Status วันอาทิตย์: `).width;
  ctx.save();
  ctx.font = "bold 20px 'Outfit', 'Prompt', sans-serif";
  if (!state.includeSundays) {
    ctx.fillStyle = "#64748b";
    ctx.fillText("คิดตามวันทำงานจริง", statusX, 395);
  } else if (data.uncompensatedAbsences > 0) {
    ctx.fillStyle = "#f43f5e";
    ctx.fillText(`โดนหักเงินวันอาทิตย์ (ค้างชดเชย ${data.uncompensatedAbsences} วัน)`, statusX, 395);
  } else {
    ctx.fillStyle = "#10b981";
    const swapTxt = data.weekdayAbsences > 0 ? "ชดเชยครบ (ได้รับเงินครบ)" : "ได้รับเงินครบตามปกติ";
    ctx.fillText(swapTxt, statusX, 395);
  }
  ctx.restore();

  // Substitution label
  ctx.fillStyle = "#475569";
  ctx.font = "20px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText(`🔄 การทำงานชดเชย (ทำแทน): `, 70, 435);
  const subX = 70 + ctx.measureText(`🔄 การทำงานชดเชย (ทำแทน): `).width;
  ctx.save();
  ctx.font = "bold 20px 'Outfit', 'Prompt', sans-serif";
  if (data.substitutionDays > 0) {
    ctx.fillStyle = "#4f46e5"; // Indigo
    ctx.fillText(`ทำแทนวันหยุดแล้ว ${data.substitutionDays} วัน`, subX, 435);
  } else {
    ctx.fillStyle = "#64748b";
    ctx.fillText("ไม่มี", subX, 435);
  }
  ctx.restore();

  // Summary Table Header (Adjusted down by 40px)
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 22px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText("รายละเอียด", 70, 510);
  ctx.textAlign = "right";
  ctx.fillText("จำนวน", 520, 510);
  ctx.fillText("รวมเงิน (บาท)", 730, 510);

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, 530);
  ctx.lineTo(760, 530);
  ctx.stroke();

  // Table Row 1: Weekday Worked
  const displayWorkedDays = data.weekdayWorked + (noForfeitedSundays ? data.substitutionDays : 0);
  const displayWorkedSalary = displayWorkedDays * data.effectiveDailyRate;

  ctx.textAlign = "left";
  ctx.fillStyle = "#475569";
  ctx.font = "500 20px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText("🌲 วันทำงานปกติ ", 70, 570);
  ctx.textAlign = "right";
  ctx.fillStyle = "#0f172a";
  ctx.fillText(`${displayWorkedDays} วัน`, 520, 570);
  ctx.fillText(`${formatCurrencyVal(displayWorkedSalary)}.-`, 730, 570);

  let nextRowY = 615;

  // Table Row: Weekday Holiday Paid (Yellow) (if any)
  if (data.weekdayHolidayPaid > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#d97706";
    ctx.fillText("🟡 วันหยุดพิเศษ (ได้เงิน)", 70, nextRowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(`${data.weekdayHolidayPaid} วัน`, 520, nextRowY);
    ctx.fillText(`${formatCurrencyVal(data.weekdayHolidayPaidSalary)}.-`, 730, nextRowY);
    nextRowY += 45;
  }

  // Table Row: Weekday Holiday Unpaid (Violet) (if any)
  if (data.weekdayHolidayUnpaid > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#7c3aed";
    ctx.fillText("🟣 วันหยุดพิเศษ (ไม่ได้เงิน)", 70, nextRowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#64748b";
    ctx.fillText(`${data.weekdayHolidayUnpaid} วัน`, 520, nextRowY);
    ctx.fillText(`-${formatCurrencyVal(data.weekdayHolidayUnpaid * data.effectiveDailyRate)}.-`, 730, nextRowY);
    nextRowY += 45;
  }

  // Table Row: Sick Leave (if any)
  if (data.monthSickCount > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#0284c7";
    ctx.fillText("🩹 ลาป่วย", 70, nextRowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(`${data.monthSickCount} วัน / สะสม ${data.sickYTD} วัน`, 520, nextRowY);
    ctx.fillStyle = "#f43f5e";
    ctx.fillText(`-${formatCurrencyVal(data.monthSickCount * data.effectiveDailyRate)}.-`, 730, nextRowY);
    nextRowY += 45;
  }

  // Table Row: Personal Leave (if any)
  if (data.monthPersonalCount > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#db2777";
    ctx.fillText("📝 ลากิจ", 70, nextRowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(`${data.monthPersonalCount} วัน / สะสม ${data.personalYTD} วัน`, 520, nextRowY);
    ctx.fillStyle = "#f43f5e";
    ctx.fillText(`-${formatCurrencyVal(data.monthPersonalCount * data.effectiveDailyRate)}.-`, 730, nextRowY);
    nextRowY += 45;
  }

  // Table Row 2: Sunday Worked / Work Substitution / Paid Sundays
  if (noForfeitedSundays) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#4f46e5";
    ctx.fillText("🗓️ วันหยุดประจำเดือน", 70, nextRowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(`${data.totalSundays} วัน`, 520, nextRowY);
    ctx.fillText(`${formatCurrencyVal(data.totalSundays * data.effectiveDailyRate)}.-`, 730, nextRowY);
    nextRowY += 45;

    if (isFullyCompensated) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#4f46e5"; // Indigo for swap info
      ctx.fillText("🔄 มาทำงานชดเชยครบ", 70, nextRowY);
      ctx.textAlign = "right";
      ctx.fillStyle = "#0f172a";
      ctx.fillText("ชดเชยครบ", 520, nextRowY);
      ctx.fillText("0.-", 730, nextRowY);
      nextRowY += 45;
    }
  } else {
    if (data.sundayWorked > 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#10b981";
      ctx.fillText("🌲 วันอาทิตย์ที่มาทำชดเชย", 70, nextRowY);
      ctx.textAlign = "right";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(`${data.sundayWorked} วัน`, 520, nextRowY);
      ctx.fillText(`${formatCurrencyVal(data.sundayWorkedSalary)}.-`, 730, nextRowY);
      nextRowY += 45;
    }

    if (state.includeSundays && data.sundayRestPaidCount > 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#4f46e5";
      ctx.fillText("🗓️ วันหยุดประจำเดือน (พักผ่อน)", 70, nextRowY);
      ctx.textAlign = "right";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(`${data.sundayRestPaidCount} วัน`, 520, nextRowY);
      ctx.fillText(`${formatCurrencyVal(data.sundayRestSalary)}.-`, 730, nextRowY);
      nextRowY += 45;
    }

    if (!isFullyCompensated && data.weekdayAbsences > 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#f43f5e";
      ctx.fillText("🔴 วันธรรมดาที่หยุดงาน (โดนหักเงิน)", 70, nextRowY);
      ctx.textAlign = "right";
      ctx.fillStyle = "#64748b";
      ctx.fillText(`${data.weekdayAbsences} วัน`, 520, nextRowY);
      ctx.fillText(`-${formatCurrencyVal(data.weekdayAbsences * data.effectiveDailyRate)}.-`, 730, nextRowY);
      nextRowY += 45;
    }
  }

  // Table Row 5: Sunday Forfeited (Deductions)
  if (state.includeSundays && data.sundayForfeitedCount > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#f43f5e";
    ctx.fillText("🔴 วันอาทิตย์ที่โดนหักสิทธิ์ (ไม่ชดเชย)", 70, nextRowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#64748b";
    ctx.fillText(`${data.sundayForfeitedCount} วัน`, 520, nextRowY);
    ctx.fillText(`-${formatCurrencyVal(data.sundayForfeitedCount * data.effectiveDailyRate)}.-`, 730, nextRowY);
    nextRowY += 45;
  }

  // Table Row: Fuel Allowance
  if (state.includeFuel) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#10b981";
    ctx.fillText("🚗 ค่าน้ำมันพิเศษประจำเดือน", 70, nextRowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0f172a";
    ctx.fillText("คงที่", 520, nextRowY);
    ctx.fillText(`${data.fuelAmount.toLocaleString()}.-`, 730, nextRowY);
    nextRowY += 45;
  }

  // Draw double line before total
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, nextRowY);
  ctx.lineTo(760, nextRowY);
  ctx.stroke();
  nextRowY += 45;

  // Draw Total Card Background
  drawRoundRect(40, nextRowY - 30, 720, 80, 16, "#e0e7ff", "#c7d2fe", 1.5);

  // Total Salary
  ctx.textAlign = "left";
  ctx.fillStyle = "#312e81";
  ctx.font = "bold 26px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText("💰 ยอดเงินรวมทั้งสิ้น", 70, nextRowY + 20);
  ctx.textAlign = "right";
  ctx.font = "bold 32px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText(`${formatCurrencyVal(data.totalSalary)} บาท`, 730, nextRowY + 22);

  nextRowY += 95;

  // --- DRAW MINI CALENDAR IN SLIP (EXCELLENT VISUAL UX) ---
  ctx.textAlign = "left";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 20px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText("📅 ตารางทำงานแสดงบนปฏิทินในเดือนนี้", 70, nextRowY);
  nextRowY += 20;

  // Mini-Calendar dimensions (Large non-squeezed design)
  const calX = 70;
  const calY = nextRowY;
  const calW = 660;
  const calH = 470; // Expanded height for status texts

  // Render calendar frame
  drawRoundRect(calX, calY, calW, calH, 20, "#ffffff", "#e2e8f0", 1.5);

  // Headers for Calendar (Mon - Sun)
  const daysHeader = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
  ctx.font = "bold 16px 'Outfit', 'Prompt', sans-serif";
  ctx.textAlign = "center";
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = (i === 6) ? "#d97706" : "#64748b";
    ctx.fillText(daysHeader[i], calX + (calW / 7) * i + (calW / 14), calY + 30);
  }

  // Draw calendar cells
  const monthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;
  const totalDays = data.totalDays;

  let cellIndex = 0;
  ctx.font = "bold 18px 'Outfit', 'Prompt', sans-serif"; // Bold day numbers for better contrast

  // Rows and columns logic for rendering (Enlarged and showing text)
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 7; col++) {
      const cellNum = cellIndex - startOffset + 1;

      if (cellNum > 0 && cellNum <= totalDays) {
        const dateStr = `${monthKey}-${String(cellNum).padStart(2, '0')}`;
        const status = getDayStatus(dateStr);
        const isSunday = col === 6;

        const cellX = calX + (calW / 7) * col + 6;
        const cellY = calY + 50 + 70 * row; // Spacious 70px step
        const cellBoxW = (calW / 7) - 12;
        const cellBoxH = 62; // Larger cells to fit text

        let cellColor = "#ffffff";
        let textColor = "#0f172a";
        let statusText = "ยังไม่ระบุ";
        let statusColor = "#64748b";
        let drawStroke = true;

        if (status === "worked") {
          cellColor = "#10b981";
          textColor = "#ffffff";
          statusText = "มาทำงาน";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "absent") {
          cellColor = "#f43f5e";
          textColor = "#ffffff";
          statusText = isSunday ? "หยุดพัก" : "หยุดงาน";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "holiday" || status === "holiday_paid") {
          cellColor = "#f59e0b";
          textColor = "#ffffff";
          statusText = "หยุดพิเศษ/ได้เงิน";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "holiday_unpaid") {
          cellColor = "#8b5cf6";
          textColor = "#ffffff";
          statusText = "หยุดพิเศษ/ไม่ได้";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "sick") {
          cellColor = "#0ea5e9";
          textColor = "#ffffff";
          statusText = "ลาป่วย";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (status === "personal") {
          cellColor = "#ec4899";
          textColor = "#ffffff";
          statusText = "ลากิจ";
          statusColor = "#ffffff";
          drawStroke = false;
        } else if (isSunday && state.includeSundays) {
          // Highlight Sunday. If forfeited, draw in grey. If paid, draw in tint.
          if (data.uncompensatedAbsences > 0) {
            cellColor = "#f8fafc";
            textColor = "#94a3b8";
            statusText = "โดนหักเงิน";
            statusColor = "#f43f5e";
          } else {
            cellColor = "#fffbeb";
            textColor = "#d97706";
            statusText = "หยุดพัก";
            statusColor = "#d97706";
          }
        } else {
          statusText = isSunday ? "หยุดพัก" : "ยังไม่ระบุ";
          if (isSunday) {
            cellColor = "#fffbeb";
            textColor = "#d97706";
            statusColor = "#d97706";
          }
        }

        // Draw spacious cell
        drawRoundRect(cellX, cellY, cellBoxW, cellBoxH, 12, cellColor, drawStroke ? "#e2e8f0" : null, 1.5);

        // Draw day number (centered vertically at Y + 28)
        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = textColor;
        ctx.font = "bold 20px 'Outfit', 'Prompt', sans-serif";
        ctx.fillText(cellNum, cellX + cellBoxW / 2, cellY + 28);

        // Draw status description text below day number
        ctx.fillStyle = statusColor;
        ctx.font = "bold 11px 'Outfit', 'Prompt', sans-serif";
        ctx.fillText(statusText, cellX + cellBoxW / 2, cellY + 52);
        ctx.restore();
      }
      cellIndex++;
    }
  }

  // Footer text in Slip
  ctx.textAlign = "center";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "italic 15px 'Outfit', 'Prompt', sans-serif";
  ctx.fillText("สร้างโดย: แอปพลิเคชันคำนวณเงินเดือนมือถือ (ออฟไลน์)", 400, calY + calH + 40);

  // Trigger download of PNG image
  try {
    const filename = `Salary-Slip-${monthName}-${yearBE}-${state.employeeName || 'NoName'}.png`;
    const dataURL = canvas.toDataURL("image/png");
    showPreviewModal(dataURL, filename, "📝 พรีวิวสลิปเงินเดือน");
  } catch (err) {
    console.error("Failed to generate image preview:", err);
    alert("เกิดข้อผิดพลาดในการบันทึกรูปภาพ กรุณาลองใหม่อีกครั้ง");
  }
}

/* ----------------------------------------------------
   LINE SHARING LINK GENERATION
---------------------------------------------------- */
function shareToLine(force = false) {
  // Check completeness first to prevent human error
  const unmarked = checkCompleteness();
  if (unmarked > 0 && force !== true) {
    showConfirmModal(
      "⚠️ ข้อมูลยังกรอกไม่ครบ!",
      `พบว่ายังมีวันที่ไม่ได้ระบุสถานะ (ปุ่มสีขาว) อยู่จำนวน ${unmarked} วัน เพื่อความถูกต้องของข้อมูลใบสรุปงาน คุณต้องการแชร์สรุปผลไป LINE เลยหรือไม่?`,
      () => {
        shareToLine(true);
      },
      "แชร์ข้อความเลย",
      "กลับไปเลือกวัน"
    );
    return;
  }

  const data = getCalculatedData();
  const monthName = THAI_MONTHS[currentMonth];
  const yearBE = currentYear + 543;
  const nameLabel = state.employeeName ? state.employeeName : "(ไม่ได้ระบุชื่อ)";

  const formatCurrencyVal = (val) => {
    return val % 1 === 0
      ? val.toLocaleString(undefined, { maximumFractionDigits: 0 })
      : val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const isFullyCompensated = data.weekdayAbsences > 0 && data.sundayWorked >= data.weekdayAbsences;
  const noForfeitedSundays = state.includeSundays && data.sundayForfeitedCount === 0;
  const displayWorkedDays = data.weekdayWorked + (noForfeitedSundays ? data.substitutionDays : 0);
  const displayWorkedSalary = displayWorkedDays * data.effectiveDailyRate;

  // Format message
  let message = `📋 *ใบสรุปงานและเงินเดือน*\n`;
  message += `👤 *ผู้ปฏิบัติงาน:* ${nameLabel}\n`;
  message += `📅 *ประจำเดือน:* ${monthName} ${yearBE}\n`;
  if (state.salaryType === "monthly") {
    message += `🏢 *อัตราเงินเดือน:* ${state.monthlyRate.toLocaleString()} บาท/เดือน (เฉลี่ย ${formatCurrencyVal(data.effectiveDailyRate)} บาท/วัน)\n`;
  } else {
    message += `💰 *อัตราค่าจ้าง:* ${state.dailyRate.toLocaleString()} บาท/วัน\n`;
  }
  message += `--------------------------\n`;
  message += `🌲 วันทำงานปกติ : ${displayWorkedDays} วัน (${formatCurrencyVal(displayWorkedSalary)} บาท)\n`;
  if (data.weekdayHolidayPaid > 0) {
    message += `🟡 วันหยุดพิเศษ (ได้เงิน): ${data.weekdayHolidayPaid} วัน (${formatCurrencyVal(data.weekdayHolidayPaidSalary)} บาท)\n`;
  }
  if (data.weekdayHolidayUnpaid > 0) {
    message += `🟣 วันหยุดพิเศษ (ไม่ได้เงิน): ${data.weekdayHolidayUnpaid} วัน (หักเงินประมาณ ${formatCurrencyVal(data.weekdayHolidayUnpaid * data.effectiveDailyRate)} บาท)\n`;
  }
  if (data.monthSickCount > 0) {
    let overText = data.monthSickOverQuota > 0 ? ` (เกินสิทธิ์ ${data.monthSickOverQuota} วัน)` : "";
    message += `🩹 ลาป่วย: ${data.monthSickCount} วัน / สะสมปีนี้ ${data.sickYTD} วัน${overText}\n`;
  }
  if (data.monthPersonalCount > 0) {
    let overText = data.monthPersonalOverQuota > 0 ? ` (เกินสิทธิ์ ${data.monthPersonalOverQuota} วัน)` : "";
    message += `📝 ลากิจ: ${data.monthPersonalCount} วัน / สะสมปีนี้ ${data.personalYTD} วัน${overText}\n`;
  }

  if (noForfeitedSundays) {
    message += `🗓️ วันหยุดประจำเดือน: ${data.totalSundays} วัน (${formatCurrencyVal(data.totalSundays * data.effectiveDailyRate)} บาท)\n`;
    if (isFullyCompensated) {
      message += `🔄 *มาทำงานชดเชยครบ*\n`;
    }
  } else {
    if (data.sundayWorked > 0) {
      message += `🌲 วันอาทิตย์ชดเชย: ${data.sundayWorked} วัน (${formatCurrencyVal(data.sundayWorkedSalary)} บาท)\n`;
    }
    if (state.includeSundays && data.sundayRestPaidCount > 0) {
      message += `🗓️ วันหยุดประจำเดือน (พักผ่อน): ${data.sundayRestPaidCount} วัน (${formatCurrencyVal(data.sundayRestSalary)} บาท)\n`;
    }
    if (!isFullyCompensated && data.weekdayAbsences > 0) {
      message += `❤️ วันธรรมดาหยุดงาน: ${data.weekdayAbsences} วัน (โดนหักเงิน)\n`;
    }
    if (state.includeSundays && data.sundayForfeitedCount > 0) {
      message += `❤️ วันอาทิตย์โดนหักสิทธิ์: ${data.sundayForfeitedCount} วัน (ไม่ชดเชย)\n`;
    }
  }
  if (state.includeFuel) {
    message += `🚗 ค่าน้ำมันพิเศษ: ${data.fuelAmount.toLocaleString()} บาท\n`;
  }
  if (isFullyCompensated) {
    message += `🔄 *สลับวันทำงาน (ทำแทน):* มาทำงานชดเชยครบ\n`;
  } else if (data.substitutionDays > 0) {
    message += `🔄 *สลับวันทำงาน (ทำแทน):* ทำแทนวันหยุดแล้ว ${data.substitutionDays} วัน\n`;
  }
  message += `--------------------------\n`;
  message += `📌 *สถานะอาทิตย์พิเศษ:* ${state.includeSundays ? (data.uncompensatedAbsences > 0 ? `โดนหักสิทธิ์อาทิตย์พักผ่อน (ค้างชดเชย ${data.uncompensatedAbsences} วัน)` : "ได้รับสิทธิ์ครบถ้วน") : "ปิดระบบอาทิตย์พิเศษ"}\n`;
  message += `💵 *วันจ่ายเงินรวม:* ${data.totalPaidDays} วัน / *วันหักเงิน:* ${data.totalDeductedDays} วัน\n`;
  message += `💰 *ยอดเงินเดือนรับจริง: ${formatCurrencyVal(data.totalSalary)} บาท*\n\n`;
  message += `📱 คำนวณจากแอปคำนวณเงินเดือนมือถือ`;

  // Encode message for URL scheme
  const encodedText = encodeURIComponent(message);
  const lineUrl = `https://line.me/R/msg/text/?${encodedText}`;

  // Redirect user to Line app or share screen
  window.open(lineUrl, "_blank");
}
