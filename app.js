/* ==========================================================================
   PURAL KERALA MOTOR DRIVING SCHOOL — APPLICATION CONTROLLER
   Full interactive frontend SaaS demo (No backend required, LocalStorage persisted)
   ========================================================================== */

(function () {
  'use strict';

  const state = {
    view: 'dashboard',
    selectedStudentId: null,
    profileTab: 'overview',
    selectedInstructorId: null,
    charts: {},
    filters: {
      all: { q: '', category: 'all', payment: 'all', showArchived: false },
      licence: { q: '', payment: 'all', dateFrom: '', dateTo: '', showArchived: false },
      learning: { q: '', instructor: 'all', status: 'all', payment: 'all', showArchived: false },
      payments: { q: '', method: 'all', category: 'all' },
      whatsapp: { q: '', status: 'all' },
      reports: { range: 'all', from: '', to: '' },
    },
    bulk: {
      licence_only: null,
      learning: null,
    },
  };

  /* ---------- Utilities ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanIndianPhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
  }

  function isValidIndianPhone(raw) {
    return /^[6-9]\d{9}$/.test(cleanIndianPhone(raw));
  }

  function formatPhoneDisplay(num) {
    const clean = cleanIndianPhone(num);
    if (clean.length === 10) return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
    return num || '—';
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function nowISO() {
    return new Date().toISOString().slice(0, 19);
  }

  function initials(name) {
    return String(name || 'U')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
  }

  function getInstructor(id) {
    return Store.data.instructors.find((i) => i.id === id) || null;
  }

  function getInstructorName(id) {
    return getInstructor(id)?.name || 'Unassigned';
  }

  function getStudent(id) {
    return Store.data.students.find((s) => s.id === id) || null;
  }

  function activeRole() {
    return Store.data.session.role || 'admin';
  }

  function activeInstructor() {
    return (
      getInstructor(Store.data.session.activeInstructorId) ||
      Store.data.instructors[0]
    );
  }

  function actorLabel() {
    const r = activeRole();
    if (r === 'admin') return `${Store.data.settings.userName} (Admin)`;
    if (r === 'reception') return 'Priya Menon (Reception)';
    return `${activeInstructor()?.name || 'Instructor'} (Instructor)`;
  }

  function canAccessView(view) {
    const r = activeRole();
    if (r === 'admin') return true;
    if (r === 'reception') {
      return [
        'dashboard',
        'all-students',
        'licence-only',
        'learning-students',
        'bulk-enrollment',
        'payments',
        'whatsapp',
        'student-profile',
      ].includes(view);
    }
    if (r === 'instructor') {
      return ['dashboard', 'learning-students', 'student-profile'].includes(view);
    }
    return false;
  }

  function addActivity(type, title, detail, studentId = null) {
    Store.data.activities.unshift({
      id: 'ACT-' + Date.now() + Math.floor(Math.random() * 100),
      type,
      title,
      detail,
      studentId,
      timestamp: nowISO(),
    });
    if (Store.data.activities.length > 80) Store.data.activities.length = 80;
  }

  function addNotification(type, title, message, studentId = null) {
    Store.data.notifications.unshift({
      id: 'NTF-' + Date.now() + Math.floor(Math.random() * 100),
      type,
      title,
      message,
      studentId,
      timestamp: nowISO(),
      read: false,
    });
    if (Store.data.notifications.length > 50) Store.data.notifications.length = 50;
    updateNotifBadge();
  }

  function showToast(message, type = 'success') {
    const container = $('#toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const iconName =
      type === 'success' ? 'check-circle-2' : type === 'error' ? 'alert-circle' : 'info';
    el.innerHTML = `<i data-lucide="${iconName}"></i><span>${esc(message)}</span>`;
    container.appendChild(el);
    refreshIcons(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'opacity 0.2s, transform 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  function refreshIcons(root = document) {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({ attrs: { 'stroke-width': 2 } });
    }
  }

  function destroyCharts() {
    Object.values(state.charts).forEach((ch) => {
      try { ch.destroy(); } catch (_) {}
    });
    state.charts = {};
  }

  function paymentBadgeHTML(status) {
    if (status === 'Paid') return `<span class="badge badge-paid">Paid</span>`;
    if (status === 'Partially Paid') return `<span class="badge badge-partial">Partially Paid</span>`;
    return `<span class="badge badge-pending">Pending</span>`;
  }

  function categoryBadgeHTML(cat) {
    if (cat === 'licence_only') {
      return `<span class="badge badge-licence"><i data-lucide="id-card" style="width:12px;height:12px"></i> Licence Only</span>`;
    }
    return `<span class="badge badge-learning"><i data-lucide="car" style="width:12px;height:12px"></i> Learning</span>`;
  }

  function learningStatusBadgeHTML(completed, total = 25) {
    const st = getLearningStatus(completed, total);
    if (st === 'Completed') return `<span class="badge badge-paid">Completed (25/25)</span>`;
    if (st === 'Almost Completed') return `<span class="badge badge-partial">Almost Completed</span>`;
    if (st === 'In Progress') return `<span class="badge badge-learning">In Progress</span>`;
    return `<span class="badge badge-neutral">Not Started</span>`;
  }

  /* ---------- Navigation & Shell Rendering ---------- */
  function navigate(view, opts = {}) {
    if (opts.studentId) {
      state.selectedStudentId = opts.studentId;
      state.profileTab = opts.tab || 'overview';
    }
    if (!canAccessView(view)) {
      view = 'dashboard';
    }
    state.view = view;
    closeSidebar();
    renderShell();
    renderView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderShell() {
    const { settings, students, instructors } = Store.data;
    const role = activeRole();

    // Update branding
    $('#sidebarLogo').src = settings.schoolLogo || 'assets/logo.jpg';
    $('#mobileHeaderLogo').src = settings.schoolLogo || 'assets/logo.jpg';
    const shortName = settings.schoolName.replace(/Driving School$/i, '').trim() || settings.schoolName;
    $('#sidebarSchoolName').textContent = shortName;
    $('#mobileHeaderTitle').textContent = shortName;
    document.title = `${settings.schoolName} — Management System`;

    // Role labels
    const roleNames = {
      admin: 'Admin / Owner',
      reception: 'Reception / Staff',
      instructor: `Instructor · ${activeInstructor()?.name || ''}`,
    };
    $('#sidebarRoleName').textContent = roleNames[role];
    $('#headerRoleLabel').textContent = role === 'instructor' ? activeInstructor()?.name || 'Instructor' : roleNames[role];

    // Profile chip
    if (role === 'admin') {
      $('#profileAvatar').textContent = initials(settings.userName);
      $('#profileName').textContent = settings.userName;
      $('#profileSub').textContent = 'Owner';
    } else if (role === 'reception') {
      $('#profileAvatar').textContent = 'PM';
      $('#profileName').textContent = 'Priya Menon';
      $('#profileSub').textContent = 'Reception Desk';
    } else {
      const ins = activeInstructor();
      $('#profileAvatar').textContent = initials(ins?.name || 'IN');
      $('#profileName').textContent = ins?.name || 'Instructor';
      $('#profileSub').textContent = ins?.employeeId || 'Instructor';
    }

    // Highlight active role in dropdown
    $$('#roleDropdownMenu [data-role]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.role === role);
    });

    // Instructor switcher subblock
    const insBlock = $('#instructorSelectorBlock');
    if (role === 'instructor') {
      insBlock.classList.remove('hidden');
      $('#instructorSwitchList').innerHTML = instructors
        .map(
          (ins) => `
          <button class="dropdown-item ${ins.id === Store.data.session.activeInstructorId ? 'active' : ''}" data-select-instructor="${ins.id}">
            <i data-lucide="user-check"></i>
            <div><strong>${esc(ins.name)}</strong><span>${esc(ins.employeeId)}</span></div>
          </button>`
        )
        .join('');
    } else {
      insBlock.classList.add('hidden');
    }

    // Quick CTA visibility
    $('#sidebarQuickCta').classList.toggle('hidden', role === 'instructor');

    // Counts for sidebar badges
    const activeStudents = students.filter((s) => !s.archived);
    const loCount = activeStudents.filter((s) => s.category === 'licence_only').length;
    const lrCount =
      role === 'instructor'
        ? activeStudents.filter(
            (s) => s.category === 'learning' && s.instructorId === Store.data.session.activeInstructorId
          ).length
        : activeStudents.filter((s) => s.category === 'learning').length;

    let navItems = [];
    if (role === 'admin') {
      navItems = [
        { section: 'Overview' },
        { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
        { section: 'Students' },
        { id: 'all-students', label: 'All Students', icon: 'users', count: activeStudents.length },
        { id: 'licence-only', label: 'Licence Only', icon: 'id-card', count: loCount },
        { id: 'learning-students', label: 'Learning Students', icon: 'car', count: lrCount },
        { id: 'bulk-enrollment', label: 'Bulk Enrollment', icon: 'upload-cloud' },
        { section: 'Operations' },
        { id: 'instructors', label: 'Instructors', icon: 'award', count: instructors.length },
        { id: 'payments', label: 'Payments', icon: 'indian-rupee' },
        { id: 'whatsapp', label: 'WhatsApp Messages', icon: 'message-circle', count: Store.data.whatsappLogs.length },
        { section: 'Insights & Admin' },
        { id: 'reports', label: 'Reports & Analytics', icon: 'bar-chart-3' },
        { id: 'settings', label: 'Settings', icon: 'settings' },
      ];
    } else if (role === 'reception') {
      navItems = [
        { section: 'Reception Desk' },
        { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
        { id: 'all-students', label: 'All Students', icon: 'users', count: activeStudents.length },
        { id: 'licence-only', label: 'Licence Only', icon: 'id-card', count: loCount },
        { id: 'learning-students', label: 'Learning Students', icon: 'car', count: lrCount },
        { id: 'bulk-enrollment', label: 'Bulk Enrollment', icon: 'upload-cloud' },
        { section: 'Billing & Messaging' },
        { id: 'payments', label: 'Payments', icon: 'indian-rupee' },
        { id: 'whatsapp', label: 'WhatsApp Messages', icon: 'message-circle', count: Store.data.whatsappLogs.length },
      ];
    } else {
      navItems = [
        { section: 'Instructor Workspace' },
        { id: 'dashboard', label: 'My Dashboard', icon: 'layout-dashboard' },
        { id: 'learning-students', label: 'Assigned Learners', icon: 'car', count: lrCount },
      ];
    }

    $('#sidebarNav').innerHTML = navItems
      .map((item) => {
        if (item.section) return `<div class="nav-section-label">${esc(item.section)}</div>`;
        const isActive =
          state.view === item.id ||
          (state.view === 'student-profile' && item.id === 'all-students');
        return `
          <button class="nav-item ${isActive ? 'active' : ''}" data-nav="${item.id}">
            <i data-lucide="${item.icon}"></i>
            <span>${esc(item.label)}</span>
            ${item.count !== undefined ? `<span class="nav-count">${item.count}</span>` : ''}
          </button>`;
      })
      .join('');

    // Mobile bottom nav (role-aware)
    let mobileTabs = [];
    if (role === 'instructor') {
      mobileTabs = [
        { id: 'dashboard', label: 'Home', icon: 'layout-dashboard' },
        { id: 'learning-students', label: 'Learners', icon: 'car' },
        { action: 'open-notif', label: 'Alerts', icon: 'bell' },
        { action: 'open-menu', label: 'Menu', icon: 'menu' },
      ];
    } else {
      mobileTabs = [
        { id: 'dashboard', label: 'Home', icon: 'layout-dashboard' },
        { id: 'licence-only', label: 'Licence', icon: 'id-card' },
        { id: 'learning-students', label: 'Learning', icon: 'car' },
        { id: 'payments', label: 'Payments', icon: 'indian-rupee' },
        { action: 'open-menu', label: 'More', icon: 'menu' },
      ];
    }

    $('#mobileBottomNav').innerHTML = mobileTabs
      .map((t) => {
        const active = t.id && state.view === t.id;
        const attr = t.id ? `data-nav="${t.id}"` : `data-action="${t.action}"`;
        return `
          <button class="bottom-nav-item ${active ? 'active' : ''}" ${attr}>
            <i data-lucide="${t.icon}"></i>
            <span>${esc(t.label)}</span>
          </button>`;
      })
      .join('');

    updateNotifBadge();
    refreshIcons();
  }

  function updateNotifBadge() {
    const unread = Store.data.notifications.filter((n) => !n.read).length;
    const badge = $('#notifBadge');
    if (unread > 0) {
      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  function openSidebar() {
    $('#sidebar').classList.add('open');
    $('#sidebarBackdrop').classList.add('visible');
  }

  function closeSidebar() {
    $('#sidebar').classList.remove('open');
    $('#sidebarBackdrop').classList.remove('visible');
  }

  /* ---------- Main View Router ---------- */
  function renderView() {
    destroyCharts();
    const root = $('#mainContent');
    if (activeRole() === 'instructor' && state.view === 'dashboard') {
      renderInstructorDashboard(root);
      refreshIcons(root);
      return;
    }

    switch (state.view) {
      case 'dashboard':
        renderDashboard(root);
        break;
      case 'all-students':
        renderStudentsList(root, 'all');
        break;
      case 'licence-only':
        renderStudentsList(root, 'licence_only');
        break;
      case 'learning-students':
        renderStudentsList(root, 'learning');
        break;
      case 'student-profile':
        renderStudentProfile(root);
        break;
      case 'bulk-enrollment':
        renderBulkEnrollment(root);
        break;
      case 'instructors':
        renderInstructorsPage(root);
        break;
      case 'payments':
        renderPaymentsPage(root);
        break;
      case 'whatsapp':
        renderWhatsAppPage(root);
        break;
      case 'reports':
        renderReportsPage(root);
        break;
      case 'settings':
        renderSettingsPage(root);
        break;
      default:
        renderDashboard(root);
    }
    refreshIcons(root);
  }

  /* ==========================================================================
     1. MAIN DASHBOARD (ADMIN & RECEPTION)
     ========================================================================== */
  function renderDashboard(root) {
    const students = Store.data.students;
    const active = students.filter((s) => !s.archived);
    const lo = active.filter((s) => s.category === 'licence_only');
    const lr = active.filter((s) => s.category === 'learning');

    const totalCollected = Store.data.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalPending = active.reduce((s, st) => s + Number(st.pendingAmount || 0), 0);
    const classesCompleted = lr.reduce((s, st) => s + Number(st.completedClasses || 0), 0);
    const classesRemaining = lr.reduce(
      (s, st) => s + Math.max(0, (st.totalClasses || 25) - (st.completedClasses || 0)),
      0
    );

    const recentPayments = Store.data.payments.slice(0, 6);
    const recentActivities = Store.data.activities.slice(0, 7);

    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>${activeRole() === 'reception' ? 'Reception Desk Dashboard' : 'School Operations Dashboard'}</h1>
          <p>${esc(Store.data.settings.schoolName)} · Live overview of enrollments, 25-class training &amp; collections</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" data-action="open-record-payment">
            <i data-lucide="indian-rupee"></i><span>Record Payment</span>
          </button>
          <button class="btn btn-primary" data-action="open-add-student">
            <i data-lucide="user-plus"></i><span>Add Student</span>
          </button>
        </div>
      </div>

      <!-- Quick Actions -->
      <div class="quick-actions-grid">
        <button class="quick-action-btn" data-action="open-add-student">
          <span class="qa-icon"><i data-lucide="user-plus"></i></span>
          <div><strong>Add Student</strong><span>Licence Only or Learning</span></div>
        </button>
        <button class="quick-action-btn" data-nav="bulk-enrollment">
          <span class="qa-icon"><i data-lucide="upload-cloud"></i></span>
          <div><strong>Bulk Import</strong><span>CSV batch enrollment</span></div>
        </button>
        <button class="quick-action-btn" data-action="open-record-payment">
          <span class="qa-icon"><i data-lucide="wallet"></i></span>
          <div><strong>Record Payment</strong><span>Auto WhatsApp receipt</span></div>
        </button>
        <button class="quick-action-btn" data-nav="learning-students">
          <span class="qa-icon"><i data-lucide="car"></i></span>
          <div><strong>View Learning Students</strong><span>Track 25-class progress</span></div>
        </button>
      </div>

      <!-- 8 Dashboard KPI Cards -->
      <div class="stats-grid">
        <div class="stat-card" data-nav="all-students">
          <div class="stat-top"><span class="stat-label">Total Students</span><span class="stat-icon dark"><i data-lucide="users"></i></span></div>
          <div class="stat-value">${students.length}</div>
          <div class="stat-meta"><span>${active.length} active · ${students.length - active.length} archived</span></div>
        </div>
        <div class="stat-card" data-nav="licence-only">
          <div class="stat-top"><span class="stat-label">Licence Only Students</span><span class="stat-icon blue"><i data-lucide="id-card"></i></span></div>
          <div class="stat-value">${lo.length}</div>
          <div class="stat-meta"><span>No class tracking</span></div>
        </div>
        <div class="stat-card" data-nav="learning-students">
          <div class="stat-top"><span class="stat-label">Learning Students</span><span class="stat-icon red"><i data-lucide="car"></i></span></div>
          <div class="stat-value">${lr.length}</div>
          <div class="stat-meta"><span>25 classes · 100 hrs each</span></div>
        </div>
        <div class="stat-card" data-nav="all-students">
          <div class="stat-top"><span class="stat-label">Active Students</span><span class="stat-icon green"><i data-lucide="user-check"></i></span></div>
          <div class="stat-value">${active.length}</div>
          <div class="stat-meta"><span>Across all batches</span></div>
        </div>
        <div class="stat-card" data-nav="payments">
          <div class="stat-top"><span class="stat-label">Total Payments Collected</span><span class="stat-icon green"><i data-lucide="indian-rupee"></i></span></div>
          <div class="stat-value">${formatINR(totalCollected)}</div>
          <div class="stat-meta"><span>${Store.data.payments.length} recorded transactions</span></div>
        </div>
        <div class="stat-card" data-nav="payments">
          <div class="stat-top"><span class="stat-label">Pending Payments</span><span class="stat-icon amber"><i data-lucide="clock"></i></span></div>
          <div class="stat-value">${formatINR(totalPending)}</div>
          <div class="stat-meta"><span>${active.filter((s) => s.pendingAmount > 0).length} students with balance</span></div>
        </div>
        <div class="stat-card" data-nav="learning-students">
          <div class="stat-top"><span class="stat-label">Classes Completed</span><span class="stat-icon red"><i data-lucide="check-circle-2"></i></span></div>
          <div class="stat-value">${classesCompleted}</div>
          <div class="stat-meta"><span>${classesCompleted * Store.data.settings.defaultClassDuration} training hours logged</span></div>
        </div>
        <div class="stat-card" data-nav="learning-students">
          <div class="stat-top"><span class="stat-label">Classes Remaining</span><span class="stat-icon dark"><i data-lucide="calendar-clock"></i></span></div>
          <div class="stat-value">${classesRemaining}</div>
          <div class="stat-meta"><span>${classesRemaining * Store.data.settings.defaultClassDuration} hours pending</span></div>
        </div>
      </div>

      <!-- 4 Dashboard Charts -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3>Monthly Student Enrollment</h3>
            <span class="badge badge-neutral">Last 6 Months</span>
          </div>
          <div class="card-body"><div class="chart-box"><canvas id="chartEnrollments"></canvas></div></div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3>Monthly Payment Collection (INR)</h3>
            <span class="badge badge-paid">${formatINR(totalCollected)} Total</span>
          </div>
          <div class="card-body"><div class="chart-box"><canvas id="chartRevenue"></canvas></div></div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3>Licence Only vs Learning Students</h3>
            <span class="badge badge-neutral">Category Split</span>
          </div>
          <div class="card-body"><div class="chart-box"><canvas id="chartCategory"></canvas></div></div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3>Learning Class Completion Status</h3>
            <span class="badge badge-learning">${lr.length} Learners</span>
          </div>
          <div class="card-body"><div class="chart-box"><canvas id="chartCompletion"></canvas></div></div>
        </div>
      </div>

      <!-- Recent Payments & Activities -->
      <div class="grid-dashboard-lower">
        <div class="card">
          <div class="card-header">
            <h3>Recent Payments</h3>
            <button class="btn btn-ghost btn-sm" data-nav="payments">View all <i data-lucide="arrow-right"></i></button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Date</th>
                  <th>WhatsApp</th>
                </tr>
              </thead>
              <tbody>
                ${
                  recentPayments.length
                    ? recentPayments
                        .map(
                          (p) => `
                      <tr>
                        <td>
                          <div class="student-cell-name" data-open-student="${p.studentId}">${esc(p.studentName)}</div>
                          <div class="text-xs text-muted">${esc(p.id)}</div>
                        </td>
                        <td class="font-bold tabular text-success">${formatINR(p.amount)}</td>
                        <td><span class="badge badge-neutral">${esc(p.method)}</span></td>
                        <td class="text-muted text-xs">${formatDate(p.date)}</td>
                        <td>
                          <button class="btn btn-ghost btn-sm" data-open-wa-payment="${p.id}" title="Preview WhatsApp Receipt">
                            <i data-lucide="message-circle" style="color:#16A34A"></i> Preview
                          </button>
                        </td>
                      </tr>`
                        )
                        .join('')
                    : `<tr><td colspan="5" class="empty-state">No payments recorded yet.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>Recent Activities</h3>
            <button class="btn btn-ghost btn-sm" data-action="open-notif">Alerts</button>
          </div>
          <div class="card-body card-body-compact">
            <div class="activity-list">
              ${recentActivities
                .map((act) => {
                  const iconMap = {
                    student: { icon: 'user-plus', cls: 'blue' },
                    payment: { icon: 'indian-rupee', cls: 'green' },
                    class: { icon: 'car', cls: 'red' },
                    class_complete: { icon: 'trophy', cls: 'green' },
                    whatsapp: { icon: 'message-circle', cls: 'green' },
                    correction: { icon: 'alert-triangle', cls: 'amber' },
                  };
                  const meta = iconMap[act.type] || { icon: 'activity', cls: 'dark' };
                  return `
                    <div class="activity-item">
                      <span class="activity-icon stat-icon ${meta.cls}"><i data-lucide="${meta.icon}"></i></span>
                      <div style="flex:1;min-width:0">
                        <div class="font-semibold text-sm ${act.studentId ? 'student-cell-name' : ''}" ${act.studentId ? `data-open-student="${act.studentId}"` : ''}>${esc(act.title)}</div>
                        <div class="text-xs text-muted">${esc(act.detail)}</div>
                        <div class="text-xs text-muted" style="margin-top:2px">${formatDateTime(act.timestamp)}</div>
                      </div>
                    </div>`;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    initDashboardCharts(active, lo, lr);
  }

  function initDashboardCharts(active, lo, lr) {
    if (!window.Chart) return;
    const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    const labels = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const loMonthly = months.map((m) =>
      active.filter((s) => s.category === 'licence_only' && (s.enrollmentDate || '').startsWith(m)).length
    );
    const lrMonthly = months.map((m) =>
      active.filter((s) => s.category === 'learning' && (s.enrollmentDate || '').startsWith(m)).length
    );
    const revMonthly = months.map((m) =>
      Store.data.payments
        .filter((p) => (p.date || '').startsWith(m))
        .reduce((sum, p) => sum + Number(p.amount || 0), 0)
    );

    const c1 = $('#chartEnrollments');
    if (c1) {
      state.charts.enroll = new Chart(c1, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'Learning', data: lrMonthly, backgroundColor: '#D91E2A', borderRadius: 6 },
            { label: 'Licence Only', data: loMonthly, backgroundColor: '#111318', borderRadius: 6 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
          scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
        },
      });
    }

    const c2 = $('#chartRevenue');
    if (c2) {
      state.charts.rev = new Chart(c2, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'Payments Collected (₹)',
              data: revMonthly,
              borderColor: '#D91E2A',
              backgroundColor: 'rgba(217, 30, 42, 0.08)',
              fill: true,
              tension: 0.32,
              pointRadius: 4,
              pointBackgroundColor: '#D91E2A',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { callback: (v) => '₹' + Number(v).toLocaleString('en-IN') },
            },
          },
        },
      });
    }

    const c3 = $('#chartCategory');
    if (c3) {
      state.charts.cat = new Chart(c3, {
        type: 'doughnut',
        data: {
          labels: ['Learning Students', 'Licence Only Students'],
          datasets: [
            {
              data: [lr.length, lo.length],
              backgroundColor: ['#D91E2A', '#111318'],
              borderWidth: 2,
              borderColor: '#ffffff',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: { legend: { position: 'bottom' } },
        },
      });
    }

    const stages = { 'Not Started': 0, 'In Progress': 0, 'Almost Completed': 0, Completed: 0 };
    lr.forEach((s) => {
      stages[getLearningStatus(s.completedClasses, s.totalClasses || 25)]++;
    });

    const c4 = $('#chartCompletion');
    if (c4) {
      state.charts.comp = new Chart(c4, {
        type: 'bar',
        data: {
          labels: Object.keys(stages),
          datasets: [
            {
              label: 'Students',
              data: Object.values(stages),
              backgroundColor: ['#9CA3AF', '#D91E2A', '#D97706', '#059669'],
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
        },
      });
    }
  }

  /* ==========================================================================
     2. INSTRUCTOR DASHBOARD (MOBILE-OPTIMIZED 1-TAP CLASS TRACKING)
     ========================================================================== */
  function renderInstructorDashboard(root) {
    const ins = activeInstructor();
    const assigned = Store.data.students.filter(
      (s) => !s.archived && s.category === 'learning' && s.instructorId === ins.id
    );
    const totalCompleted = assigned.reduce((sum, s) => sum + (s.completedClasses || 0), 0);
    const totalRemaining = assigned.reduce(
      (sum, s) => sum + Math.max(0, (s.totalClasses || 25) - (s.completedClasses || 0)),
      0
    );
    const approaching = assigned.filter((s) => s.completedClasses >= 20 && s.completedClasses < 25).length;

    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>Instructor Workspace — ${esc(ins.name)}</h1>
          <p>${esc(ins.employeeId)} · Tap a learner below to complete or adjust their 25-class training progress</p>
        </div>
        <div class="page-actions">
          <span class="badge badge-learning">${assigned.length} Assigned Learning Students</span>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Assigned Learners</span><span class="stat-icon red"><i data-lucide="car"></i></span></div>
          <div class="stat-value">${assigned.length}</div>
          <div class="stat-meta">Active Learning batch</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Classes Completed</span><span class="stat-icon green"><i data-lucide="check-circle-2"></i></span></div>
          <div class="stat-value">${totalCompleted}</div>
          <div class="stat-meta">${totalCompleted * 4} training hours</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Classes Remaining</span><span class="stat-icon dark"><i data-lucide="clock"></i></span></div>
          <div class="stat-value">${totalRemaining}</div>
          <div class="stat-meta">${totalRemaining * 4} hours left</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Almost Completed</span><span class="stat-icon amber"><i data-lucide="award"></i></span></div>
          <div class="stat-value">${approaching}</div>
          <div class="stat-meta">20–24 classes finished</div>
        </div>
      </div>

      <div class="grid-2">
        ${
          assigned.length
            ? assigned
                .map((s) => {
                  const total = s.totalClasses || 25;
                  const hpc = s.hoursPerClass || 4;
                  const done = s.completedClasses || 0;
                  const rem = total - done;
                  const pct = Math.round((done / total) * 100);
                  return `
                  <div class="instructor-mobile-card ${done >= total ? 'programme-complete' : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
                      <div>
                        <div class="student-cell-name" style="font-size:16px" data-open-student="${s.id}">${esc(s.name)}</div>
                        <div class="text-xs text-muted">${esc(s.id)} · ${formatPhoneDisplay(s.whatsapp)} · ${esc(s.licenceType)}</div>
                      </div>
                      ${learningStatusBadgeHTML(done, total)}
                    </div>
                    <div>
                      <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:6px">
                        <span class="tabular">${done} / ${total} Classes Completed</span>
                        <span class="tabular">${pct}%</span>
                      </div>
                      <div class="progress-track progress-track-lg">
                        <div class="progress-fill ${done >= total ? 'completed' : ''}" style="width:${pct}%"></div>
                      </div>
                      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-top:6px">
                        <span>${done * hpc} hrs completed</span>
                        <span>${rem} classes (${rem * hpc} hrs) remaining</span>
                      </div>
                    </div>
                    <div class="instructor-controls">
                      <button class="btn btn-secondary" data-reduce-class="${s.id}" ${done <= 0 ? 'disabled' : ''}>
                        <i data-lucide="minus"></i> Reduce Class
                      </button>
                      <button class="btn btn-primary" data-complete-class="${s.id}" ${done >= total ? 'disabled' : ''}>
                        <i data-lucide="plus"></i> Complete Class
                      </button>
                      <button class="btn btn-ghost btn-sm" data-open-student="${s.id}" data-profile-tab="progress">
                        History <i data-lucide="chevron-right"></i>
                      </button>
                    </div>
                  </div>`;
                })
                .join('')
            : `<div class="card card-body empty-state"><i data-lucide="car"></i><p>No Learning students currently assigned to ${esc(ins.name)}.</p></div>`
        }
      </div>
    `;
  }

  /* ==========================================================================
     3. STUDENTS LISTS (ALL / LICENCE ONLY / LEARNING)
     ========================================================================== */
  function renderStudentsList(root, mode) {
    const role = activeRole();
    const fKey = mode === 'all' ? 'all' : mode === 'licence_only' ? 'licence' : 'learning';
    const f = state.filters[fKey];

    let list = Store.data.students.slice();
    if (mode === 'licence_only') list = list.filter((s) => s.category === 'licence_only');
    if (mode === 'learning') list = list.filter((s) => s.category === 'learning');
    if (role === 'instructor') {
      list = list.filter((s) => s.category === 'learning' && s.instructorId === Store.data.session.activeInstructorId);
    }

    if (!f.showArchived) list = list.filter((s) => !s.archived);
    if (f.q) {
      const q = f.q.toLowerCase();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          s.whatsapp.includes(q) ||
          (s.licenceAppNo || '').toLowerCase().includes(q)
      );
    }
    if (mode === 'all' && f.category !== 'all') {
      list = list.filter((s) => s.category === f.category);
    }
    if (f.payment && f.payment !== 'all') {
      list = list.filter((s) => s.paymentStatus === f.payment);
    }
    if (mode === 'licence_only') {
      if (f.dateFrom) list = list.filter((s) => s.enrollmentDate >= f.dateFrom);
      if (f.dateTo) list = list.filter((s) => s.enrollmentDate <= f.dateTo);
    }
    if (mode === 'learning') {
      if (f.instructor && f.instructor !== 'all') list = list.filter((s) => s.instructorId === f.instructor);
      if (f.status && f.status !== 'all') {
        list = list.filter((s) => getLearningStatus(s.completedClasses, s.totalClasses || 25) === f.status);
      }
    }

    const titles = {
      all: { h: 'All Students', sub: 'Unified directory separated cleanly into Licence Only and Learning categories' },
      licence_only: { h: 'Licence Only Students', sub: 'Licence service applicants — no 25-class training tracking' },
      learning: { h: 'Learning Students (25-Class Programme)', sub: '25 classes × 4 hours = 100 hours practical training programme' },
    };

    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>${titles[mode].h}</h1>
          <p>${titles[mode].sub}</p>
        </div>
        <div class="page-actions">
          ${
            role !== 'instructor'
              ? `
            <button class="btn btn-secondary" data-nav="bulk-enrollment">
              <i data-lucide="upload-cloud"></i><span>Bulk Add</span>
            </button>
            <button class="btn btn-primary" data-action="open-add-student" data-default-category="${mode === 'all' ? '' : mode}">
              <i data-lucide="user-plus"></i><span>Add ${mode === 'licence_only' ? 'Licence Only' : mode === 'learning' ? 'Learning' : 'Student'}</span>
            </button>`
              : ''
          }
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="filter-search">
            <i data-lucide="search"></i>
            <input type="search" id="listSearchInput" placeholder="Search name, ID, WhatsApp${mode === 'licence_only' ? ', application no' : ''}..." value="${esc(f.q)}" />
          </div>

          ${
            mode === 'all'
              ? `
            <select id="filterCategory" class="filter-select">
              <option value="all" ${f.category === 'all' ? 'selected' : ''}>All Categories</option>
              <option value="licence_only" ${f.category === 'licence_only' ? 'selected' : ''}>Licence Only</option>
              <option value="learning" ${f.category === 'learning' ? 'selected' : ''}>Learning</option>
            </select>`
              : ''
          }

          <select id="filterPayment" class="filter-select">
            <option value="all" ${f.payment === 'all' ? 'selected' : ''}>All Payment Status</option>
            <option value="Paid" ${f.payment === 'Paid' ? 'selected' : ''}>Paid</option>
            <option value="Partially Paid" ${f.payment === 'Partially Paid' ? 'selected' : ''}>Partially Paid</option>
            <option value="Pending" ${f.payment === 'Pending' ? 'selected' : ''}>Pending</option>
          </select>

          ${
            mode === 'licence_only'
              ? `
            <input type="date" id="filterDateFrom" class="filter-input" value="${esc(f.dateFrom)}" title="Enrolled From" />
            <input type="date" id="filterDateTo" class="filter-input" value="${esc(f.dateTo)}" title="Enrolled To" />`
              : ''
          }

          ${
            mode === 'learning' && role !== 'instructor'
              ? `
            <select id="filterInstructor" class="filter-select">
              <option value="all">All Instructors</option>
              ${Store.data.instructors
                .map((i) => `<option value="${i.id}" ${f.instructor === i.id ? 'selected' : ''}>${esc(i.name)}</option>`)
                .join('')}
            </select>
            <select id="filterLearningStatus" class="filter-select">
              <option value="all" ${f.status === 'all' ? 'selected' : ''}>All Progress Stages</option>
              <option value="Not Started" ${f.status === 'Not Started' ? 'selected' : ''}>Not Started (0/25)</option>
              <option value="In Progress" ${f.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
              <option value="Almost Completed" ${f.status === 'Almost Completed' ? 'selected' : ''}>Almost Completed</option>
              <option value="Completed" ${f.status === 'Completed' ? 'selected' : ''}>Completed (25/25)</option>
            </select>`
              : ''
          }

          ${
            role === 'admin'
              ? `<label class="text-xs font-semibold" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
                  <input type="checkbox" id="filterArchived" ${f.showArchived ? 'checked' : ''} /> Show Archived
                </label>`
              : ''
          }
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Student</th>
                ${mode === 'all' ? '<th>Category</th>' : ''}
                <th>WhatsApp</th>
                ${mode === 'licence_only' ? '<th>Licence &amp; App No.</th>' : ''}
                ${mode === 'learning' ? '<th>Instructor</th><th>25-Class Progress</th>' : ''}
                ${mode === 'all' ? '<th>Service / Progress</th>' : ''}
                <th>Fee Summary</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                list.length
                  ? list
                      .map((s) => {
                        const isLearning = s.category === 'learning';
                        const done = isLearning ? s.completedClasses || 0 : 0;
                        const total = isLearning ? s.totalClasses || 25 : 0;
                        const hpc = isLearning ? s.hoursPerClass || 4 : 0;
                        const pct = isLearning ? Math.round((done / total) * 100) : 0;

                        return `
                        <tr style="${s.archived ? 'opacity:0.6' : ''}">
                          <td>
                            <div class="student-cell">
                              <div class="avatar-circle ${isLearning ? 'avatar-red' : ''}">${initials(s.name)}</div>
                              <div>
                                <div class="student-cell-name" data-open-student="${s.id}">${esc(s.name)} ${s.archived ? '<span class="badge badge-neutral">Archived</span>' : ''}</div>
                                <div class="text-xs text-muted tabular">${esc(s.id)} · ${formatDate(s.enrollmentDate)}</div>
                              </div>
                            </div>
                          </td>
                          ${mode === 'all' ? `<td>${categoryBadgeHTML(s.category)}</td>` : ''}
                          <td class="tabular text-sm">${formatPhoneDisplay(s.whatsapp)}</td>
                          ${
                            mode === 'licence_only'
                              ? `<td><div class="font-semibold text-sm">${esc(s.licenceType)}</div><div class="text-xs text-muted tabular">${esc(s.licenceAppNo || 'App No. Pending')}</div></td>`
                              : ''
                          }
                          ${
                            mode === 'learning'
                              ? `
                              <td class="text-sm">${esc(getInstructorName(s.instructorId))}</td>
                              <td style="min-width:205px">
                                <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:4px">
                                  <span class="tabular">${done}/${total} Classes (${done * hpc}h)</span>
                                  <span class="tabular">${pct}%</span>
                                </div>
                                <div class="progress-track"><div class="progress-fill ${done >= total ? 'completed' : ''}" style="width:${pct}%"></div></div>
                                <div style="margin-top:4px">${learningStatusBadgeHTML(done, total)}</div>
                              </td>`
                              : ''
                          }
                          ${
                            mode === 'all'
                              ? `<td>${
                                  isLearning
                                    ? `<div class="text-xs font-semibold tabular">${done}/${total} Classes (${pct}%)</div><div class="progress-track" style="margin-top:4px;max-width:130px"><div class="progress-fill ${done >= total ? 'completed' : ''}" style="width:${pct}%"></div></div>`
                                    : `<div class="text-sm font-semibold">${esc(s.licenceType)}</div><div class="text-xs text-muted">${esc(s.licenceAppNo || 'Licence Service')}</div>`
                                }</td>`
                              : ''
                          }
                          <td class="tabular">
                            <div class="font-semibold text-sm">${formatINR(s.amountPaid)} <span class="text-muted text-xs">/ ${formatINR(s.totalFee)}</span></div>
                            <div class="text-xs ${s.pendingAmount > 0 ? 'text-danger' : 'text-success'}">${s.pendingAmount > 0 ? 'Pending ' + formatINR(s.pendingAmount) : 'Fully Paid'}</div>
                          </td>
                          <td>${paymentBadgeHTML(s.paymentStatus)}</td>
                          <td>
                            <div class="row-actions">
                              <button class="btn btn-secondary btn-sm" data-open-student="${s.id}">View</button>
                              ${
                                isLearning && (role === 'admin' || role === 'instructor')
                                  ? `<button class="btn btn-primary btn-sm" data-complete-class="${s.id}" ${done >= total ? 'disabled' : ''} title="Complete 1 Class (+4 hrs)">+1 Class</button>`
                                  : ''
                              }
                              ${
                                role !== 'instructor'
                                  ? `<button class="btn btn-ghost btn-sm" data-action="open-record-payment" data-student-id="${s.id}" title="Record Payment"><i data-lucide="indian-rupee"></i></button>`
                                  : ''
                              }
                            </div>
                          </td>
                        </tr>`;
                      })
                      .join('')
                  : `<tr><td colspan="9"><div class="empty-state"><i data-lucide="search-x"></i><p>No students match the current filters.</p></div></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Bind filter events
    $('#listSearchInput')?.addEventListener('input', (e) => {
      f.q = e.target.value;
      renderStudentsList(root, mode);
      const inp = $('#listSearchInput');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    $('#filterCategory')?.addEventListener('change', (e) => { f.category = e.target.value; renderStudentsList(root, mode); });
    $('#filterPayment')?.addEventListener('change', (e) => { f.payment = e.target.value; renderStudentsList(root, mode); });
    $('#filterDateFrom')?.addEventListener('change', (e) => { f.dateFrom = e.target.value; renderStudentsList(root, mode); });
    $('#filterDateTo')?.addEventListener('change', (e) => { f.dateTo = e.target.value; renderStudentsList(root, mode); });
    $('#filterInstructor')?.addEventListener('change', (e) => { f.instructor = e.target.value; renderStudentsList(root, mode); });
    $('#filterLearningStatus')?.addEventListener('change', (e) => { f.status = e.target.value; renderStudentsList(root, mode); });
    $('#filterArchived')?.addEventListener('change', (e) => { f.showArchived = e.target.checked; renderStudentsList(root, mode); });
    refreshIcons(root);
  }

  /* ==========================================================================
     4. STUDENT PROFILE PAGE (5 TABS — NO CLASS PROGRESS FOR LICENCE ONLY)
     ========================================================================== */
  function renderStudentProfile(root) {
    const s = getStudent(state.selectedStudentId);
    if (!s) {
      navigate('all-students');
      return;
    }

    const role = activeRole();
    const isLearning = s.category === 'learning';
    // Guard: Licence Only must NEVER display the Class Progress tab
    if (!isLearning && state.profileTab === 'progress') {
      state.profileTab = 'overview';
    }

    const studentPayments = Store.data.payments.filter((p) => p.studentId === s.id);
    const studentWA = Store.data.whatsappLogs.filter((w) => w.studentId === s.id);
    const studentActs = Store.data.activities.filter((a) => a.studentId === s.id);

    const tabs = [
      { id: 'overview', label: 'Overview', icon: 'user' },
      { id: 'payments', label: `Payments (${studentPayments.length})`, icon: 'indian-rupee' },
      ...(isLearning ? [{ id: 'progress', label: 'Class Progress', icon: 'car' }] : []),
      { id: 'whatsapp', label: `WhatsApp History (${studentWA.length})`, icon: 'message-circle' },
      { id: 'activity', label: 'Activity Timeline', icon: 'clock' },
    ];

    root.innerHTML = `
      <div style="margin-bottom:14px">
        <button class="btn btn-ghost btn-sm" data-nav="${isLearning ? 'learning-students' : 'licence-only'}">
          <i data-lucide="arrow-left"></i> Back to ${isLearning ? 'Learning Students' : 'Licence Only Students'}
        </button>
      </div>

      <div class="card" style="margin-bottom:18px;overflow:hidden">
        <div class="card-body" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px">
          <div style="display:flex;align-items:center;gap:14px;min-width:0">
            <div class="avatar-circle ${isLearning ? 'avatar-red' : ''}" style="width:52px;height:52px;font-size:18px">${initials(s.name)}</div>
            <div style="min-width:0">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
                <h1 style="font-size:21px">${esc(s.name)}</h1>
                ${categoryBadgeHTML(s.category)}
                ${s.archived ? '<span class="badge badge-neutral">Archived</span>' : paymentBadgeHTML(s.paymentStatus)}
              </div>
              <div class="text-sm text-muted" style="margin-top:4px;display:flex;flex-wrap:wrap;gap:12px">
                <span class="tabular"><strong>ID:</strong> ${esc(s.id)}</span>
                <span class="tabular"><strong>WhatsApp:</strong> ${formatPhoneDisplay(s.whatsapp)}</span>
                <span><strong>Enrolled:</strong> ${formatDate(s.enrollmentDate)}</span>
              </div>
            </div>
          </div>

          <div class="page-actions">
            ${
              role !== 'instructor'
                ? `
              <button class="btn btn-secondary btn-sm" data-edit-student="${s.id}">
                <i data-lucide="pencil"></i> Edit Student
              </button>
              <button class="btn btn-primary btn-sm" data-action="open-record-payment" data-student-id="${s.id}">
                <i data-lucide="indian-rupee"></i> Record Payment
              </button>`
                : ''
            }
            ${
              role === 'admin'
                ? `<button class="btn btn-danger-outline btn-sm" data-toggle-archive="${s.id}">
                    <i data-lucide="${s.archived ? 'rotate-ccw' : 'archive'}"></i> ${s.archived ? 'Restore' : 'Archive'}
                  </button>`
                : ''
            }
          </div>
        </div>

        <div class="tabs-bar">
          ${tabs
            .map(
              (t) => `
            <button class="tab-btn ${state.profileTab === t.id ? 'active' : ''}" data-profile-tab-btn="${t.id}">
              <i data-lucide="${t.icon}" style="width:15px;height:15px"></i> ${esc(t.label)}
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div id="profileTabContent"></div>
    `;

    const body = $('#profileTabContent');
    if (state.profileTab === 'overview') {
      body.innerHTML = renderProfileOverviewTab(s, isLearning);
    } else if (state.profileTab === 'payments') {
      body.innerHTML = renderProfilePaymentsTab(s, studentPayments);
    } else if (state.profileTab === 'progress' && isLearning) {
      body.innerHTML = renderProfileProgressTab(s);
    } else if (state.profileTab === 'whatsapp') {
      body.innerHTML = renderProfileWhatsAppTab(studentWA);
    } else {
      body.innerHTML = renderProfileActivityTab(studentActs);
    }
  }

  function renderProfileOverviewTab(s, isLearning) {
    const done = isLearning ? s.completedClasses || 0 : 0;
    const total = isLearning ? s.totalClasses || 25 : 0;
    const hpc = isLearning ? s.hoursPerClass || 4 : 0;
    const pct = isLearning ? Math.round((done / total) * 100) : 0;

    return `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>Personal &amp; Enrollment Details</h3></div>
          <div class="card-body">
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
              <div><div class="text-xs text-muted">Full Name</div><div class="font-semibold">${esc(s.name)}</div></div>
              <div><div class="text-xs text-muted">Category</div><div>${categoryBadgeHTML(s.category)}</div></div>
              <div><div class="text-xs text-muted">WhatsApp Number</div><div class="font-semibold tabular">${formatPhoneDisplay(s.whatsapp)}</div></div>
              <div><div class="text-xs text-muted">Alternative Phone</div><div class="font-semibold tabular">${s.altPhone ? formatPhoneDisplay(s.altPhone) : '—'}</div></div>
              <div><div class="text-xs text-muted">Date of Birth</div><div class="font-semibold">${formatDate(s.dob)}</div></div>
              <div><div class="text-xs text-muted">Gender</div><div class="font-semibold">${esc(s.gender || '—')}</div></div>
              <div><div class="text-xs text-muted">Licence Type</div><div class="font-semibold">${esc(s.licenceType)}</div></div>
              ${
                !isLearning
                  ? `<div><div class="text-xs text-muted">Licence Application No.</div><div class="font-semibold tabular">${esc(s.licenceAppNo || '—')}</div></div>`
                  : `<div><div class="text-xs text-muted">Assigned Instructor</div><div class="font-semibold">${esc(getInstructorName(s.instructorId))}</div></div>`
              }
              <div style="grid-column:1/-1"><div class="text-xs text-muted">Address</div><div class="font-semibold">${esc(s.address || '—')}</div></div>
              <div style="grid-column:1/-1"><div class="text-xs text-muted">Notes</div><div class="text-secondary">${esc(s.notes || 'No notes recorded.')}</div></div>
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:18px">
          <div class="card">
            <div class="card-header"><h3>Fee &amp; Payment Summary</h3>${paymentBadgeHTML(s.paymentStatus)}</div>
            <div class="card-body">
              <div class="progress-metrics" style="grid-template-columns:repeat(3,minmax(0,1fr))">
                <div class="progress-metric-box"><span>Total Fee</span><strong>${formatINR(s.totalFee)}</strong></div>
                <div class="progress-metric-box"><span>Amount Paid</span><strong class="text-success">${formatINR(s.amountPaid)}</strong></div>
                <div class="progress-metric-box"><span>Pending</span><strong class="${s.pendingAmount > 0 ? 'text-danger' : 'text-success'}">${formatINR(s.pendingAmount)}</strong></div>
              </div>
            </div>
          </div>

          ${
            isLearning
              ? `
            <div class="progress-card ${done >= total ? 'programme-complete' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                <h3>25-Class Training Summary</h3>
                ${learningStatusBadgeHTML(done, total)}
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:6px">
                  <span class="tabular">${done} / ${total} Classes Completed</span>
                  <span class="tabular">${pct}%</span>
                </div>
                <div class="progress-track progress-track-lg">
                  <div class="progress-fill ${done >= total ? 'completed' : ''}" style="width:${pct}%"></div>
                </div>
                <div class="text-xs text-muted" style="margin-top:6px">
                  ${done * hpc} Hours Completed · ${(total - done) * hpc} Hours Remaining
                </div>
              </div>
              <button class="btn btn-secondary btn-sm" data-profile-tab-btn="progress">
                Open Full 25-Class Tracker <i data-lucide="arrow-right"></i>
              </button>
            </div>`
              : `
            <div class="card card-body">
              <div style="display:flex;align-items:center;gap:12px">
                <span class="stat-icon blue"><i data-lucide="id-card"></i></span>
                <div>
                  <div class="font-bold">Licence Service Only</div>
                  <div class="text-xs text-muted">This student is enrolled in Licence Only category. Driving class tracking is not applicable.</div>
                </div>
              </div>
            </div>`
          }
        </div>
      </div>
    `;
  }

  function renderProfilePaymentsTab(s, list) {
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>Payment History</h3>
            <p class="text-xs text-muted">Total Fee: ${formatINR(s.totalFee)} · Paid: ${formatINR(s.amountPaid)} · Remaining: ${formatINR(s.pendingAmount)}</p>
          </div>
          ${
            activeRole() !== 'instructor'
              ? `<button class="btn btn-primary btn-sm" data-action="open-record-payment" data-student-id="${s.id}"><i data-lucide="plus"></i> Record New Payment</button>`
              : ''
          }
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Payment ID</th><th>Date</th><th>Amount</th><th>Method</th><th>Reference</th><th>Recorded By</th><th>WhatsApp</th></tr>
            </thead>
            <tbody>
              ${
                list.length
                  ? list
                      .map(
                        (p) => `
                    <tr>
                      <td class="font-semibold tabular">${esc(p.id)}</td>
                      <td class="text-muted">${formatDate(p.date)}</td>
                      <td class="font-bold text-success tabular">${formatINR(p.amount)}</td>
                      <td><span class="badge badge-neutral">${esc(p.method)}</span></td>
                      <td class="text-xs tabular">${esc(p.reference || '—')}</td>
                      <td class="text-xs text-muted">${esc(p.recordedBy)}</td>
                      <td>
                        <button class="btn btn-secondary btn-sm" data-open-wa-payment="${p.id}">
                          <i data-lucide="message-circle" style="color:#16A34A"></i> Send / Preview
                        </button>
                      </td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="7"><div class="empty-state"><i data-lucide="wallet"></i><p>No payments recorded for this student yet.</p></div></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderProfileProgressTab(s) {
    const total = s.totalClasses || 25;
    const hpc = s.hoursPerClass || 4;
    const done = s.completedClasses || 0;
    const rem = total - done;
    const pct = Math.round((done / total) * 100);
    const canTrack = activeRole() === 'admin' || activeRole() === 'instructor';
    const history = (s.classHistory || []).slice().reverse();

    return `
      <div class="grid-2">
        <div class="progress-card ${done >= total ? 'programme-complete' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <div>
              <h3>${esc(s.name)} — 25-Class Programme</h3>
              <p class="text-xs text-muted">Assigned Instructor: <strong>${esc(getInstructorName(s.instructorId))}</strong> · ${total} Classes × ${hpc} Hours = ${total * hpc} Hours</p>
            </div>
            ${learningStatusBadgeHTML(done, total)}
          </div>

          ${
            done >= total
              ? `<div style="padding:12px 14px;border-radius:10px;background:var(--success-bg);border:1px solid var(--success-border);color:var(--success);font-weight:600;display:flex;align-items:center;gap:10px">
                  <i data-lucide="trophy"></i>
                  <span>Programme Completed! All ${total} classes (${total * hpc} hours) have been completed.</span>
                </div>`
              : ''
          }

          <div>
            <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:800;margin-bottom:8px">
              <span class="tabular">${done} / ${total} Classes Completed</span>
              <span class="tabular">${pct}%</span>
            </div>
            <div class="progress-track progress-track-lg">
              <div class="progress-fill ${done >= total ? 'completed' : ''}" style="width:${pct}%"></div>
            </div>
          </div>

          <div class="progress-metrics">
            <div class="progress-metric-box"><span>Completed Classes</span><strong>${done}</strong></div>
            <div class="progress-metric-box"><span>Remaining Classes</span><strong>${rem}</strong></div>
            <div class="progress-metric-box"><span>Completed Hours</span><strong>${done * hpc} hrs</strong></div>
            <div class="progress-metric-box"><span>Remaining Hours</span><strong>${rem * hpc} hrs</strong></div>
          </div>

          ${
            canTrack
              ? `
            <div class="instructor-controls">
              <button class="btn btn-secondary btn-lg" data-reduce-class="${s.id}" ${done <= 0 ? 'disabled' : ''}>
                <i data-lucide="minus-circle"></i> - Reduce Class
              </button>
              <button class="btn btn-primary btn-lg" data-complete-class="${s.id}" ${done >= total ? 'disabled' : ''}>
                <i data-lucide="plus-circle"></i> + Complete Class
              </button>
            </div>`
              : `<div class="text-xs text-muted">Switch to Instructor or Admin role to mark classes completed or adjust progress.</div>`
          }

          ${
            activeRole() === 'admin'
              ? `
            <div style="border-top:1px solid var(--border);padding-top:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">
              <span class="text-xs font-semibold text-muted">Admin Manual Override (0–${total})</span>
              <button class="btn btn-secondary btn-sm" data-admin-correct-class="${s.id}">
                <i data-lucide="sliders"></i> Manual Progress Correction
              </button>
            </div>`
              : ''
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h3>Class Activity Timeline</h3>
            <span class="badge badge-neutral">${history.length} Entries</span>
          </div>
          <div class="card-body" style="max-height:470px;overflow-y:auto">
            ${
              history.length
                ? `<div class="timeline">
                    ${history
                      .map((h) => {
                        const isCorr = h.type === 'reduced' || h.type === 'correction';
                        const isFinal = h.type === 'completed' && h.classNumber === total;
                        return `
                        <div class="timeline-item">
                          <span class="timeline-dot ${isCorr ? 'correction' : isFinal ? 'complete' : ''}"></span>
                          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                            <strong class="text-sm">
                              ${
                                h.type === 'completed'
                                  ? `Class ${h.classNumber} – Completed (+${h.hoursDelta} hrs)`
                                  : h.type === 'reduced'
                                  ? `Class Reduced (${h.fromCount} → ${h.toCount})`
                                  : `Admin Correction (${h.fromCount} → ${h.toCount})`
                              }
                            </strong>
                            <span class="text-xs text-muted">${formatDateTime(h.timestamp)}</span>
                          </div>
                          <div class="text-xs text-secondary" style="margin-top:3px">Instructor / Actor: <strong>${esc(h.instructorName)}</strong></div>
                          ${h.note ? `<div class="text-xs text-muted" style="margin-top:3px">${esc(h.note)}</div>` : ''}
                        </div>`;
                      })
                      .join('')}
                  </div>`
                : `<div class="empty-state"><i data-lucide="calendar"></i><p>No classes logged yet. Press <strong>+ Complete Class</strong> to record Class 1.</p></div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderProfileWhatsAppTab(logs) {
    return `
      <div class="card">
        <div class="card-header"><h3>WhatsApp Message History</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Message ID</th><th>Type</th><th>Payment</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${
                logs.length
                  ? logs
                      .map(
                        (w) => `
                    <tr>
                      <td class="font-semibold tabular">${esc(w.id)}</td>
                      <td>${esc(w.messageType)}</td>
                      <td class="tabular">${esc(w.paymentId || '—')} (${formatINR(w.amount)})</td>
                      <td class="text-xs text-muted">${formatDateTime(w.timestamp)}</td>
                      <td><span class="badge badge-whatsapp">${esc(w.status)}</span></td>
                      <td><button class="btn btn-secondary btn-sm" data-view-wa-log="${w.id}">View Message</button></td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="6"><div class="empty-state"><i data-lucide="message-circle"></i><p>No WhatsApp messages logged for this student.</p></div></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderProfileActivityTab(acts) {
    return `
      <div class="card">
        <div class="card-header"><h3>Student Activity Timeline</h3></div>
        <div class="card-body">
          ${
            acts.length
              ? `<div class="timeline">
                  ${acts
                    .map(
                      (a) => `
                    <div class="timeline-item">
                      <span class="timeline-dot"></span>
                      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                        <strong class="text-sm">${esc(a.title)}</strong>
                        <span class="text-xs text-muted">${formatDateTime(a.timestamp)}</span>
                      </div>
                      <div class="text-xs text-muted" style="margin-top:3px">${esc(a.detail)}</div>
                    </div>`
                    )
                    .join('')}
                </div>`
              : `<div class="empty-state"><i data-lucide="activity"></i><p>No recent activity recorded for this student.</p></div>`
          }
        </div>
      </div>
    `;
  }

  /* ==========================================================================
     5. BULK STUDENT ENROLLMENT (SEPARATE LICENCE ONLY & LEARNING CARDS)
     ========================================================================== */
  function renderBulkEnrollment(root) {
    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>Bulk Student Enrollment</h1>
          <p>Import multiple students via CSV independently for Licence Only and Learning programmes</p>
        </div>
      </div>

      <div class="grid-2">
        ${renderBulkCard('licence_only', 'A. Bulk Add – Licence Only', 'Imports students strictly into Licence Only (no 25-class counters created).', 'badge-licence')}
        ${renderBulkCard('learning', 'B. Bulk Add – Learning (25 Classes)', 'Auto-initializes 0/25 classes (100 hours remaining) for every valid student.', 'badge-learning')}
      </div>
    `;

    ['licence_only', 'learning'].forEach((cat) => bindBulkCardEvents(cat));
  }

  function renderBulkCard(category, title, subtitle, badgeCls) {
    const job = state.bulk[category];
    const isLearning = category === 'learning';

    return `
      <div class="card" id="bulkCard_${category}">
        <div class="card-header">
          <div>
            <h3>${esc(title)}</h3>
            <p class="text-xs text-muted">${esc(subtitle)}</p>
          </div>
          <span class="badge ${badgeCls}">${isLearning ? '0/25 Auto-Init' : 'No Class Counter'}</span>
        </div>
        <div class="card-body">
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
            <button class="btn btn-secondary btn-sm" data-download-template="${category}">
              <i data-lucide="download"></i> Download CSV Template
            </button>
            <button class="btn btn-ghost btn-sm" data-load-sample-csv="${category}">
              <i data-lucide="sparkles"></i> Load 10-Row Sample CSV
            </button>
          </div>

          <div class="dropzone" id="dropzone_${category}">
            <i data-lucide="upload-cloud" style="width:32px;height:32px;color:var(--brand-red);margin-bottom:8px"></i>
            <div class="font-bold text-sm">Drag &amp; drop CSV file here, or click to browse</div>
            <div class="text-xs text-muted" style="margin-top:4px">Columns: name, whatsapp_number, alternative_phone, licence_type, enrollment_date, instructor, total_fee, amount_paid</div>
            <input type="file" id="fileInput_${category}" accept=".csv,text/csv" class="hidden" />
          </div>

          ${job ? renderBulkPreviewSection(category, job) : ''}
        </div>
      </div>
    `;
  }

  function renderBulkPreviewSection(category, job) {
    const targetFields = [
      { key: 'name', label: 'Full Name *' },
      { key: 'whatsapp_number', label: 'WhatsApp *' },
      { key: 'alternative_phone', label: 'Alt Phone' },
      { key: 'licence_type', label: 'Licence Type' },
      { key: 'enrollment_date', label: 'Enroll Date' },
      { key: 'instructor', label: 'Instructor' },
      { key: 'total_fee', label: 'Total Fee' },
      { key: 'amount_paid', label: 'Amount Paid' },
    ];

    const validRows = job.evaluated.filter((r) => r.status === 'valid');
    const dupRows = job.evaluated.filter((r) => r.status === 'duplicate');
    const invalidRows = job.evaluated.filter((r) => r.status === 'invalid');

    return `
      <div style="margin-top:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <strong class="text-sm">File: ${esc(job.fileName)}</strong>
          <button class="btn btn-ghost btn-sm" data-clear-bulk="${category}">Clear</button>
        </div>

        <!-- Column Mapping -->
        <details style="margin-bottom:12px;border:1px solid var(--border);border-radius:8px;padding:10px 12px;background:var(--bg-subtle)">
          <summary class="text-xs font-semibold" style="cursor:pointer">CSV Column Mapping (auto-matched — click to adjust)</summary>
          <div class="form-grid" style="margin-top:10px">
            ${targetFields
              .map(
                (tf) => `
              <div class="form-group">
                <label class="form-label">${tf.label}</label>
                <select class="form-control" style="height:32px;font-size:12px" data-map-cat="${category}" data-map-field="${tf.key}">
                  <option value="">— Ignore —</option>
                  ${job.headers
                    .map(
                      (h) => `<option value="${esc(h)}" ${job.mapping[tf.key] === h ? 'selected' : ''}>${esc(h)}</option>`
                    )
                    .join('')}
                </select>
              </div>`
              )
              .join('')}
          </div>
        </details>

        <!-- Summary Strip -->
        <div class="bulk-summary-strip">
          <div class="bulk-stat"><strong>${job.evaluated.length}</strong><span>Total Rows</span></div>
          <div class="bulk-stat"><strong class="text-success">${validRows.length}</strong><span>Valid</span></div>
          <div class="bulk-stat"><strong class="text-warning">${dupRows.length}</strong><span>Duplicates</span></div>
          <div class="bulk-stat"><strong class="text-danger">${invalidRows.length}</strong><span>Invalid</span></div>
        </div>

        ${
          job.importedSummary
            ? `<div style="padding:12px 14px;border-radius:10px;background:var(--success-bg);border:1px solid var(--success-border);color:var(--success);font-size:13px;font-weight:600;margin-bottom:12px">
                Import complete: ${job.importedSummary.imported} added · ${job.importedSummary.duplicates} duplicates skipped · ${job.importedSummary.invalid} invalid rows skipped.
              </div>`
            : ''
        }

        <div class="table-wrap" style="max-height:240px;border:1px solid var(--border);border-radius:8px">
          <table class="data-table">
            <thead><tr><th>Row</th><th>Name</th><th>WhatsApp</th><th>Fee</th><th>Validation</th></tr></thead>
            <tbody>
              ${job.evaluated
                .map(
                  (r) => `
                <tr>
                  <td class="tabular text-xs">#${r.rowNum}</td>
                  <td class="font-semibold text-xs">${esc(r.parsed.name || '—')}</td>
                  <td class="tabular text-xs">${esc(r.parsed.whatsapp || '—')}</td>
                  <td class="tabular text-xs">${formatINR(r.parsed.totalFee)}</td>
                  <td>
                    ${
                      r.status === 'valid'
                        ? `<span class="badge badge-paid">Valid</span>`
                        : r.status === 'duplicate'
                        ? `<span class="badge badge-partial" title="${esc(r.reason)}">Duplicate: ${esc(r.reason)}</span>`
                        : `<span class="badge badge-pending" title="${esc(r.reason)}">Invalid: ${esc(r.reason)}</span>`
                    }
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:10px;align-items:center">
          <button class="btn btn-primary" data-confirm-bulk="${category}" ${validRows.length === 0 || job.importedSummary ? 'disabled' : ''}>
            <i data-lucide="check"></i> Confirm Import (${validRows.length} Valid)
          </button>
        </div>
      </div>
    `;
  }

  function bindBulkCardEvents(category) {
    const dropzone = $(`#dropzone_${category}`);
    const fileInput = $(`#fileInput_${category}`);
    if (!dropzone || !fileInput) return;

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer.files?.[0];
      if (file) readCSVFile(category, file);
    });
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) readCSVFile(category, file);
    });

    $$(`[data-map-cat="${category}"]`).forEach((sel) => {
      sel.addEventListener('change', () => {
        const job = state.bulk[category];
        if (!job) return;
        job.mapping[sel.dataset.mapField] = sel.value;
        job.evaluated = evaluateBulkRows(category, job.rawRows, job.mapping);
        renderBulkEnrollment($('#mainContent'));
        refreshIcons($('#mainContent'));
      });
    });
  }

  function parseCSVText(text) {
    const lines = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) return { headers: [], rows: [] };

    const splitLine = (line) => {
      const out = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === ',' && !inQ) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    const headers = splitLine(lines[0]);
    const rows = lines.slice(1).map((line) => {
      const cols = splitLine(line);
      const obj = {};
      headers.forEach((h, idx) => (obj[h] = cols[idx] || ''));
      return obj;
    });
    return { headers, rows };
  }

  function autoMapHeaders(headers) {
    const find = (patterns) =>
      headers.find((h) => patterns.some((p) => h.toLowerCase().replace(/[^a-z0-9]/g, '').includes(p))) || '';
    return {
      name: find(['name', 'student']),
      whatsapp_number: find(['whatsapp', 'mobile', 'phone']),
      alternative_phone: find(['alt', 'secondary']),
      licence_type: find(['licence', 'license', 'type']),
      enrollment_date: find(['date', 'enroll']),
      instructor: find(['instructor', 'trainer']),
      total_fee: find(['totalfee', 'fee']),
      amount_paid: find(['paid', 'amountpaid']),
    };
  }

  function evaluateBulkRows(category, rawRows, mapping) {
    const existingPhones = new Set(Store.data.students.map((s) => cleanIndianPhone(s.whatsapp)));
    const seenInFile = new Set();

    return rawRows.map((row, idx) => {
      const name = (row[mapping.name] || '').trim();
      const whatsapp = cleanIndianPhone(row[mapping.whatsapp_number] || '');
      const altPhone = cleanIndianPhone(row[mapping.alternative_phone] || '');
      const licenceType = (row[mapping.licence_type] || 'LMV').trim();
      const enrollmentDate = (row[mapping.enrollment_date] || todayISO()).trim();
      const instructorRaw = (row[mapping.instructor] || '').trim();
      const totalFee = Math.max(0, Number(row[mapping.total_fee]) || (category === 'learning' ? 10000 : 3500));
      const amountPaid = Math.max(0, Number(row[mapping.amount_paid]) || 0);

      let matchedIns = Store.data.instructors.find(
        (i) =>
          i.id.toLowerCase() === instructorRaw.toLowerCase() ||
          i.name.toLowerCase().includes(instructorRaw.toLowerCase())
      );
      if (!matchedIns && category === 'learning') matchedIns = Store.data.instructors[0];

      const parsed = {
        name,
        whatsapp,
        altPhone,
        licenceType,
        enrollmentDate: /^\d{4}-\d{2}-\d{2}$/.test(enrollmentDate) ? enrollmentDate : todayISO(),
        instructorId: matchedIns ? matchedIns.id : '',
        totalFee,
        amountPaid: Math.min(amountPaid, totalFee),
      };

      let status = 'valid';
      let reason = '';

      if (!name) {
        status = 'invalid';
        reason = 'Missing student name';
      } else if (!isValidIndianPhone(whatsapp)) {
        status = 'invalid';
        reason = 'Invalid Indian WhatsApp number';
      } else if (existingPhones.has(whatsapp)) {
        status = 'duplicate';
        reason = 'WhatsApp already registered';
      } else if (seenInFile.has(whatsapp)) {
        status = 'duplicate';
        reason = 'Duplicate inside CSV';
      } else {
        seenInFile.add(whatsapp);
      }

      return { rowNum: idx + 2, parsed, status, reason };
    });
  }

  function readCSVFile(category, file) {
    const reader = new FileReader();
    reader.onload = (e) => loadCSVContent(category, file.name, e.target.result);
    reader.readAsText(file);
  }

  function loadCSVContent(category, fileName, csvText) {
    const { headers, rows } = parseCSVText(csvText);
    if (!headers.length || !rows.length) {
      showToast('CSV file is empty or missing data rows.', 'error');
      return;
    }
    const mapping = autoMapHeaders(headers);
    const evaluated = evaluateBulkRows(category, rows, mapping);
    state.bulk[category] = { fileName, headers, rawRows: rows, mapping, evaluated, importedSummary: null };
    renderBulkEnrollment($('#mainContent'));
    refreshIcons($('#mainContent'));
  }

  function downloadCSV(filename, csvText) {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function executeBulkImport(category) {
    const job = state.bulk[category];
    if (!job) return;
    const valid = job.evaluated.filter((r) => r.status === 'valid');
    const duplicates = job.evaluated.filter((r) => r.status === 'duplicate').length;
    const invalid = job.evaluated.filter((r) => r.status === 'invalid').length;

    const isLearning = category === 'learning';
    let imported = 0;

    valid.forEach((row) => {
      const p = row.parsed;
      const newStudent = createStudentRecord({
        category,
        name: p.name,
        whatsapp: p.whatsapp,
        altPhone: p.altPhone,
        dob: '1999-01-01',
        gender: 'Not Specified',
        address: 'Kerala',
        licenceType: p.licenceType,
        licenceAppNo: isLearning ? undefined : `KL10-2026-B${Math.floor(1000 + Math.random() * 8999)}`,
        enrollmentDate: p.enrollmentDate,
        instructorId: p.instructorId,
        totalFee: p.totalFee,
        amountPaid: p.amountPaid,
        notes: 'Imported via Bulk CSV Enrollment',
      }, true);
      if (newStudent) imported++;
    });

    addActivity(
      'student',
      `Bulk import completed (${isLearning ? 'Learning' : 'Licence Only'})`,
      `${imported} students imported · ${duplicates} duplicates & ${invalid} invalid skipped`
    );
    addNotification(
      'student',
      'Bulk Enrollment Completed',
      `${imported} ${isLearning ? 'Learning (0/25)' : 'Licence Only'} students imported from ${job.fileName}.`
    );
    Store.save();

    job.importedSummary = { imported, duplicates, invalid };
    renderShell();
    renderBulkEnrollment($('#mainContent'));
    refreshIcons($('#mainContent'));
    showToast(`Imported ${imported} ${isLearning ? 'Learning' : 'Licence Only'} students!`, 'success');
  }

  /* ==========================================================================
     6. INSTRUCTORS PAGE
     ========================================================================== */
  function renderInstructorsPage(root) {
    const instructors = Store.data.instructors;
    const selected = getInstructor(state.selectedInstructorId) || instructors[0];
    state.selectedInstructorId = selected?.id || null;

    const assignedStudents = Store.data.students.filter(
      (s) => !s.archived && s.category === 'learning' && s.instructorId === selected?.id
    );
    const recentClassUpdates = assignedStudents
      .flatMap((s) => (s.classHistory || []).map((h) => ({ ...h, studentName: s.name, studentId: s.id })))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 8);

    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>Instructor Management</h1>
          <p>Manage driving instructors, assigned Learning students and 25-class training output</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" data-action="open-add-instructor">
            <i data-lucide="user-plus"></i> Add Instructor
          </button>
        </div>
      </div>

      <div class="stats-grid">
        ${instructors
          .map((ins) => {
            const list = Store.data.students.filter(
              (s) => !s.archived && s.category === 'learning' && s.instructorId === ins.id
            );
            const classesDone = list.reduce((sum, s) => sum + (s.completedClasses || 0), 0);
            const nearDone = list.filter((s) => s.completedClasses >= 20 && s.completedClasses < 25).length;
            const isSel = selected && selected.id === ins.id;
            return `
            <div class="stat-card" data-select-ins-card="${ins.id}" style="${isSel ? 'border-color:var(--brand-red);box-shadow:0 0 0 2px rgba(217,30,42,0.12)' : ''}">
              <div style="display:flex;align-items:center;gap:10px">
                <div class="avatar-circle ${isSel ? 'avatar-red' : ''}">${initials(ins.name)}</div>
                <div style="min-width:0">
                  <div class="font-bold truncate">${esc(ins.name)}</div>
                  <div class="text-xs text-muted">${esc(ins.employeeId)} · ${esc(ins.status)}</div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px;font-size:12px">
                <div><span class="text-muted">Assigned:</span> <strong class="tabular">${list.length}</strong></div>
                <div><span class="text-muted">Classes:</span> <strong class="tabular">${classesDone}</strong></div>
                <div style="grid-column:1/-1"><span class="text-muted">Near completion:</span> <strong>${nearDone}</strong></div>
              </div>
            </div>`;
          })
          .join('')}
      </div>

      ${
        selected
          ? `
        <div class="grid-dashboard-lower" style="margin-top:4px">
          <div class="card">
            <div class="card-header">
              <div>
                <h3>${esc(selected.name)} — Assigned Learning Students (${assignedStudents.length})</h3>
                <p class="text-xs text-muted">${formatPhoneDisplay(selected.phone)} · Joined ${formatDate(selected.joiningDate)} · ${esc(selected.specialization || 'LMV')}</p>
              </div>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Student</th><th>Progress</th><th>Reassign Instructor</th><th>Action</th></tr></thead>
                <tbody>
                  ${
                    assignedStudents.length
                      ? assignedStudents
                          .map((s) => {
                            const pct = Math.round(((s.completedClasses || 0) / (s.totalClasses || 25)) * 100);
                            return `
                            <tr>
                              <td>
                                <div class="student-cell-name" data-open-student="${s.id}">${esc(s.name)}</div>
                                <div class="text-xs text-muted">${esc(s.id)} · ${esc(s.licenceType)}</div>
                              </td>
                              <td style="min-width:160px">
                                <div class="text-xs font-bold tabular">${s.completedClasses}/25 (${pct}%)</div>
                                <div class="progress-track" style="margin-top:4px"><div class="progress-fill ${s.completedClasses >= 25 ? 'completed' : ''}" style="width:${pct}%"></div></div>
                              </td>
                              <td>
                                <select class="filter-select" style="height:32px;font-size:12px" data-reassign-student="${s.id}">
                                  ${instructors
                                    .map((i) => `<option value="${i.id}" ${i.id === s.instructorId ? 'selected' : ''}>${esc(i.name)}</option>`)
                                    .join('')}
                                </select>
                              </td>
                              <td>
                                <button class="btn btn-secondary btn-sm" data-open-student="${s.id}" data-profile-tab="progress">Open</button>
                              </td>
                            </tr>`;
                          })
                          .join('')
                      : `<tr><td colspan="4" class="empty-state">No Learning students assigned yet.</td></tr>`
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><h3>Recent Class Updates</h3></div>
            <div class="card-body card-body-compact">
              ${
                recentClassUpdates.length
                  ? `<div class="activity-list">
                      ${recentClassUpdates
                        .map(
                          (u) => `
                        <div class="activity-item">
                          <span class="activity-icon stat-icon red"><i data-lucide="car"></i></span>
                          <div>
                            <div class="text-sm font-semibold student-cell-name" data-open-student="${u.studentId}">${esc(u.studentName)}</div>
                            <div class="text-xs text-secondary">${u.type === 'completed' ? `Class ${u.classNumber} completed (+${u.hoursDelta} hrs)` : esc(u.note || 'Class progress adjusted')}</div>
                            <div class="text-xs text-muted">${formatDateTime(u.timestamp)}</div>
                          </div>
                        </div>`
                        )
                        .join('')}
                    </div>`
                  : `<div class="empty-state"><p>No recent class logs for this instructor.</p></div>`
              }
            </div>
          </div>
        </div>`
          : ''
      }
    `;

    $$('[data-reassign-student]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const st = getStudent(sel.dataset.reassignStudent);
        if (!st) return;
        st.instructorId = sel.value;
        addActivity('student', 'Instructor reassigned', `${st.name} assigned to ${getInstructorName(sel.value)}`, st.id);
        Store.save();
        showToast(`${st.name} reassigned to ${getInstructorName(sel.value)}`, 'success');
        renderInstructorsPage(root);
        refreshIcons(root);
      });
    });
  }

  /* ==========================================================================
     7. PAYMENTS PAGE
     ========================================================================== */
  function renderPaymentsPage(root) {
    const f = state.filters.payments;
    let list = Store.data.payments.slice();
    if (f.q) {
      const q = f.q.toLowerCase();
      list = list.filter(
        (p) =>
          p.studentName.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          p.whatsapp.includes(q) ||
          (p.reference || '').toLowerCase().includes(q)
      );
    }
    if (f.method !== 'all') list = list.filter((p) => p.method === f.method);
    if (f.category !== 'all') list = list.filter((p) => p.studentCategory === f.category);

    const totalCollected = Store.data.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalPending = Store.data.students.filter((s) => !s.archived).reduce((s, st) => s + Number(st.pendingAmount || 0), 0);
    const paidCount = Store.data.students.filter((s) => !s.archived && s.paymentStatus === 'Paid').length;

    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>Payments &amp; Fee Collection</h1>
          <p>Record multiple installments per student with automatic WhatsApp payment confirmation previews</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" data-action="open-record-payment">
            <i data-lucide="plus"></i> Record Payment
          </button>
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Total Collected</span><span class="stat-icon green"><i data-lucide="indian-rupee"></i></span></div>
          <div class="stat-value">${formatINR(totalCollected)}</div>
          <div class="stat-meta">${Store.data.payments.length} receipts</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Outstanding Balance</span><span class="stat-icon amber"><i data-lucide="clock"></i></span></div>
          <div class="stat-value">${formatINR(totalPending)}</div>
          <div class="stat-meta">Across active students</div>
        </div>
        <div class="stat-card">
          <div class="stat-top"><span class="stat-label">Fully Paid Students</span><span class="stat-icon blue"><i data-lucide="check-circle-2"></i></span></div>
          <div class="stat-value">${paidCount}</div>
          <div class="stat-meta">Zero pending balance</div>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="filter-search">
            <i data-lucide="search"></i>
            <input type="search" id="paySearch" placeholder="Search student, payment ID, phone or reference..." value="${esc(f.q)}" />
          </div>
          <select id="payMethodFilter" class="filter-select">
            <option value="all">All Methods</option>
            <option value="UPI" ${f.method === 'UPI' ? 'selected' : ''}>UPI</option>
            <option value="Cash" ${f.method === 'Cash' ? 'selected' : ''}>Cash</option>
            <option value="Bank Transfer" ${f.method === 'Bank Transfer' ? 'selected' : ''}>Bank Transfer</option>
            <option value="Other" ${f.method === 'Other' ? 'selected' : ''}>Other</option>
          </select>
          <select id="payCatFilter" class="filter-select">
            <option value="all">All Categories</option>
            <option value="licence_only" ${f.category === 'licence_only' ? 'selected' : ''}>Licence Only</option>
            <option value="learning" ${f.category === 'learning' ? 'selected' : ''}>Learning</option>
          </select>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Payment ID</th><th>Student</th><th>Amount</th><th>Method &amp; Ref</th><th>Date</th><th>Recorded By</th><th>WhatsApp</th></tr>
            </thead>
            <tbody>
              ${
                list.length
                  ? list
                      .map(
                        (p) => `
                    <tr>
                      <td class="font-semibold tabular">${esc(p.id)}</td>
                      <td>
                        <div class="student-cell-name" data-open-student="${p.studentId}">${esc(p.studentName)}</div>
                        <div class="text-xs text-muted tabular">${formatPhoneDisplay(p.whatsapp)}</div>
                      </td>
                      <td class="font-bold text-success tabular">${formatINR(p.amount)}</td>
                      <td>
                        <span class="badge badge-neutral">${esc(p.method)}</span>
                        <div class="text-xs text-muted tabular" style="margin-top:2px">${esc(p.reference || '—')}</div>
                      </td>
                      <td class="text-xs text-muted">${formatDate(p.date)}</td>
                      <td class="text-xs text-muted">${esc(p.recordedBy)}</td>
                      <td>
                        <button class="btn btn-secondary btn-sm" data-open-wa-payment="${p.id}">
                          <i data-lucide="message-circle" style="color:#16A34A"></i> Preview
                        </button>
                      </td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="7"><div class="empty-state"><p>No matching payment records.</p></div></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('#paySearch')?.addEventListener('input', (e) => {
      f.q = e.target.value;
      renderPaymentsPage(root);
      const inp = $('#paySearch');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    $('#payMethodFilter')?.addEventListener('change', (e) => { f.method = e.target.value; renderPaymentsPage(root); });
    $('#payCatFilter')?.addEventListener('change', (e) => { f.category = e.target.value; renderPaymentsPage(root); });
    refreshIcons(root);
  }

  /* ==========================================================================
     8. WHATSAPP HISTORY PAGE
     ========================================================================== */
  function renderWhatsAppPage(root) {
    const f = state.filters.whatsapp;
    let logs = Store.data.whatsappLogs.slice();
    if (f.q) {
      const q = f.q.toLowerCase();
      logs = logs.filter(
        (w) =>
          w.studentName.toLowerCase().includes(q) ||
          w.whatsapp.includes(q) ||
          (w.paymentId || '').toLowerCase().includes(q)
      );
    }
    if (f.status !== 'all') logs = logs.filter((w) => w.status === f.status);

    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>WhatsApp Automation &amp; Message History</h1>
          <p>Simulated WhatsApp Business Cloud API dispatch log · Ready for future live API integration</p>
        </div>
        <div class="page-actions">
          <span class="badge badge-whatsapp"><i data-lucide="check-circle-2" style="width:13px;height:13px"></i> Demo Mode · ${Store.data.whatsappLogs.length} Sent</span>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="filter-search">
            <i data-lucide="search"></i>
            <input type="search" id="waSearch" placeholder="Search student name, WhatsApp number or payment ID..." value="${esc(f.q)}" />
          </div>
          <select id="waStatusFilter" class="filter-select">
            <option value="all">All Statuses</option>
            <option value="Sent (Demo)" ${f.status === 'Sent (Demo)' ? 'selected' : ''}>Sent (Demo)</option>
          </select>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Student</th><th>WhatsApp Number</th><th>Message Type</th><th>Related Payment</th><th>Date &amp; Time</th><th>Delivery Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${
                logs.length
                  ? logs
                      .map(
                        (w) => `
                    <tr>
                      <td>
                        <div class="student-cell-name" data-open-student="${w.studentId}">${esc(w.studentName)}</div>
                        <div class="text-xs text-muted">${esc(w.id)}</div>
                      </td>
                      <td class="tabular text-sm">${formatPhoneDisplay(w.whatsapp)}</td>
                      <td>${esc(w.messageType)}</td>
                      <td class="tabular text-sm">${esc(w.paymentId || '—')} · <strong>${formatINR(w.amount)}</strong></td>
                      <td class="text-xs text-muted">${formatDateTime(w.timestamp)}</td>
                      <td><span class="badge badge-whatsapp">${esc(w.status)}</span></td>
                      <td>
                        <button class="btn btn-secondary btn-sm" data-view-wa-log="${w.id}">Preview / Open</button>
                      </td>
                    </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="7"><div class="empty-state"><p>No WhatsApp messages found.</p></div></td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('#waSearch')?.addEventListener('input', (e) => {
      f.q = e.target.value;
      renderWhatsAppPage(root);
      const inp = $('#waSearch');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    $('#waStatusFilter')?.addEventListener('change', (e) => { f.status = e.target.value; renderWhatsAppPage(root); });
    refreshIcons(root);
  }

  /* ==========================================================================
     9. REPORTS & ANALYTICS
     ========================================================================== */
  function renderReportsPage(root) {
    const f = state.filters.reports;
    const { from, to } = computeDateRange(f.range, f.from, f.to);

    const active = Store.data.students.filter((s) => !s.archived);
    const filteredStudents = active.filter((s) => (!from || s.enrollmentDate >= from) && (!to || s.enrollmentDate <= to));
    const filteredPayments = Store.data.payments.filter((p) => (!from || p.date >= from) && (!to || p.date <= to));

    const lo = filteredStudents.filter((s) => s.category === 'licence_only');
    const lr = filteredStudents.filter((s) => s.category === 'learning');
    const collected = filteredPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const outstanding = filteredStudents.reduce((sum, s) => sum + Number(s.pendingAmount || 0), 0);

    const zeroClassLearners = active.filter((s) => s.category === 'learning' && (s.completedClasses || 0) === 0);
    const completed25Learners = active.filter((s) => s.category === 'learning' && (s.completedClasses || 0) >= (s.totalClasses || 25));

    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>Reports &amp; Analytics</h1>
          <p>Enrollment, revenue, instructor productivity and 25-class completion insights</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" data-export-report="students"><i data-lucide="download"></i> Export Students CSV</button>
          <button class="btn btn-secondary btn-sm" data-export-report="payments"><i data-lucide="download"></i> Export Payments CSV</button>
          <button class="btn btn-primary btn-sm" data-export-report="instructors"><i data-lucide="download"></i> Export Instructors CSV</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px">
        <div class="filter-bar" style="border-bottom:none">
          <strong class="text-xs text-muted" style="text-transform:uppercase">Date Range:</strong>
          ${['all', 'today', 'week', 'month', 'last_month', 'custom']
            .map((r) => {
              const lbl = { all: 'All Time', today: 'Today', week: 'This Week', month: 'This Month', last_month: 'Last Month', custom: 'Custom Range' }[r];
              return `<button class="btn btn-sm ${f.range === r ? 'btn-dark' : 'btn-secondary'}" data-report-range="${r}">${lbl}</button>`;
            })
            .join('')}
          ${
            f.range === 'custom'
              ? `<input type="date" id="repFrom" class="filter-input" value="${esc(f.from)}" />
                 <input type="date" id="repTo" class="filter-input" value="${esc(f.to)}" />`
              : ''
          }
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-top"><span class="stat-label">Enrolled Students</span><span class="stat-icon dark"><i data-lucide="users"></i></span></div><div class="stat-value">${filteredStudents.length}</div><div class="stat-meta">${lo.length} Licence Only · ${lr.length} Learning</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">Total Collected</span><span class="stat-icon green"><i data-lucide="indian-rupee"></i></span></div><div class="stat-value">${formatINR(collected)}</div><div class="stat-meta">${filteredPayments.length} payments in period</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">Outstanding Fees</span><span class="stat-icon amber"><i data-lucide="clock"></i></span></div><div class="stat-value">${formatINR(outstanding)}</div><div class="stat-meta">Pending recovery</div></div>
        <div class="stat-card"><div class="stat-top"><span class="stat-label">Completed 25/25</span><span class="stat-icon red"><i data-lucide="trophy"></i></span></div><div class="stat-value">${completed25Learners.length}</div><div class="stat-meta">${zeroClassLearners.length} learners at 0/25</div></div>
      </div>

      <div class="grid-2" style="margin-bottom:18px">
        <div class="card">
          <div class="card-header"><h3>Instructor Performance</h3></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Instructor</th><th>Assigned</th><th>Classes Done</th><th>Completed 25/25</th></tr></thead>
              <tbody>
                ${Store.data.instructors
                  .map((ins) => {
                    const list = active.filter((s) => s.category === 'learning' && s.instructorId === ins.id);
                    const done = list.reduce((sum, s) => sum + (s.completedClasses || 0), 0);
                    const finished = list.filter((s) => (s.completedClasses || 0) >= 25).length;
                    return `<tr><td class="font-semibold">${esc(ins.name)}</td><td class="tabular">${list.length}</td><td class="tabular font-bold">${done} (${done * 4}h)</td><td class="tabular"><span class="badge badge-paid">${finished}</span></td></tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Revenue by Payment Method</h3></div>
          <div class="card-body"><div class="chart-box"><canvas id="chartReportMethods"></canvas></div></div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>Students with 0/25 Classes Completed</h3><span class="badge badge-neutral">${zeroClassLearners.length}</span></div>
          <div class="card-body card-body-compact">
            ${
              zeroClassLearners.length
                ? zeroClassLearners
                    .map(
                      (s) => `<div class="activity-item" style="justify-content:space-between;align-items:center">
                        <div><div class="student-cell-name" data-open-student="${s.id}">${esc(s.name)}</div><div class="text-xs text-muted">${esc(getInstructorName(s.instructorId))} · Enrolled ${formatDate(s.enrollmentDate)}</div></div>
                        <span class="badge badge-neutral">0 / 25</span>
                      </div>`
                    )
                    .join('')
                : `<div class="empty-state"><p>All Learning students have started their classes.</p></div>`
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Students Who Completed 25/25 Classes</h3><span class="badge badge-paid">${completed25Learners.length}</span></div>
          <div class="card-body card-body-compact">
            ${
              completed25Learners.length
                ? completed25Learners
                    .map(
                      (s) => `<div class="activity-item" style="justify-content:space-between;align-items:center">
                        <div><div class="student-cell-name" data-open-student="${s.id}">${esc(s.name)}</div><div class="text-xs text-muted">${esc(getInstructorName(s.instructorId))} · 100 Hours Completed</div></div>
                        <span class="badge badge-paid">25 / 25</span>
                      </div>`
                    )
                    .join('')
                : `<div class="empty-state"><p>No learners have completed 25/25 yet.</p></div>`
            }
          </div>
        </div>
      </div>
    `;

    $('#repFrom')?.addEventListener('change', (e) => { f.from = e.target.value; renderReportsPage(root); refreshIcons(root); });
    $('#repTo')?.addEventListener('change', (e) => { f.to = e.target.value; renderReportsPage(root); refreshIcons(root); });

    // Method breakdown chart
    const methodTotals = { UPI: 0, Cash: 0, 'Bank Transfer': 0, Other: 0 };
    filteredPayments.forEach((p) => { methodTotals[p.method] = (methodTotals[p.method] || 0) + Number(p.amount || 0); });
    const ctx = $('#chartReportMethods');
    if (ctx && window.Chart) {
      state.charts.repMethods = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: Object.keys(methodTotals),
          datasets: [{ data: Object.values(methodTotals), backgroundColor: ['#D91E2A', '#111318', '#059669', '#D97706'], borderWidth: 2, borderColor: '#fff' }],
        },
        options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom' } } },
      });
    }
  }

  function computeDateRange(range, customFrom, customTo) {
    const now = new Date();
    const iso = (d) => d.toISOString().slice(0, 10);
    if (range === 'today') return { from: iso(now), to: iso(now) };
    if (range === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 7);
      return { from: iso(start), to: iso(now) };
    }
    if (range === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: iso(start), to: iso(now) };
    }
    if (range === 'last_month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: iso(start), to: iso(end) };
    }
    if (range === 'custom') return { from: customFrom || '', to: customTo || '' };
    return { from: '', to: '' };
  }

  /* ==========================================================================
     10. SETTINGS PAGE
     ========================================================================== */
  function renderSettingsPage(root) {
    const s = Store.data.settings;
    root.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <h1>School Settings</h1>
          <p>Configure branding, 25-class programme defaults, WhatsApp template and demo data</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-danger-outline" data-action="confirm-reset-demo">
            <i data-lucide="rotate-ccw"></i> Reset Demo Data
          </button>
        </div>
      </div>

      <form id="settingsForm" class="grid-2">
        <div class="card">
          <div class="card-header"><h3>School Branding &amp; Contact</h3></div>
          <div class="card-body">
            <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px">
              <img id="settingsLogoPreview" src="${esc(s.schoolLogo)}" alt="Logo" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid var(--brand-red)" />
              <div>
                <div class="font-semibold text-sm">Official School Logo</div>
                <div class="text-xs text-muted">Displayed in sidebar, topbar &amp; WhatsApp receipts</div>
                <div style="margin-top:6px;display:flex;gap:8px">
                  <label class="btn btn-secondary btn-sm" style="cursor:pointer">
                    Upload Logo <input type="file" id="logoUploadInput" accept="image/*" class="hidden" />
                  </label>
                  <button type="button" class="btn btn-ghost btn-sm" id="resetLogoBtn">Use Official Logo</button>
                </div>
              </div>
            </div>

            <div class="form-grid">
              <div class="form-group full"><label class="form-label">School Name</label><input class="form-control" name="schoolName" value="${esc(s.schoolName)}" required /></div>
              <div class="form-group"><label class="form-label">School Phone</label><input class="form-control" name="schoolPhone" value="${esc(s.schoolPhone)}" /></div>
              <div class="form-group"><label class="form-label">WhatsApp Business Number</label><input class="form-control" name="whatsappBusinessNumber" value="${esc(s.whatsappBusinessNumber)}" /></div>
              <div class="form-group full"><label class="form-label">School Address</label><textarea class="form-control" name="schoolAddress">${esc(s.schoolAddress)}</textarea></div>
              <div class="form-group"><label class="form-label">Admin Profile Name</label><input class="form-control" name="userName" value="${esc(s.userName)}" /></div>
              <div class="form-group"><label class="form-label">Currency</label><input class="form-control" name="currency" value="${esc(s.currency)}" readonly /></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Learning Programme &amp; WhatsApp Template</h3></div>
          <div class="card-body">
            <div class="form-grid">
              <div class="form-group"><label class="form-label">Default Class Count</label><input type="number" min="1" max="100" class="form-control" name="defaultClassCount" value="${s.defaultClassCount}" /></div>
              <div class="form-group"><label class="form-label">Duration per Class (Hours)</label><input type="number" min="1" max="12" class="form-control" name="defaultClassDuration" value="${s.defaultClassDuration}" /></div>
              <div class="form-group full">
                <label class="form-label">Payment WhatsApp Confirmation Template</label>
                <textarea class="form-control" name="paymentTemplate" style="min-height:220px;font-family:monospace;font-size:12px">${esc(s.paymentTemplate)}</textarea>
                <span class="text-xs text-muted">Placeholders: {student_name}, {amount}, {method}, {total_fee}, {previously_paid}, {total_paid}, {remaining_balance}, {school_name}</span>
              </div>
            </div>
            <div style="margin-top:16px;display:flex;justify-content:flex-end">
              <button type="submit" class="btn btn-primary"><i data-lucide="save"></i> Save Settings</button>
            </div>
          </div>
        </div>
      </form>
    `;

    $('#logoUploadInput')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        Store.data.settings.schoolLogo = ev.target.result;
        $('#settingsLogoPreview').src = ev.target.result;
        Store.save();
        renderShell();
        showToast('School logo updated.', 'success');
      };
      reader.readAsDataURL(file);
    });

    $('#resetLogoBtn')?.addEventListener('click', () => {
      Store.data.settings.schoolLogo = 'assets/logo.jpg';
      $('#settingsLogoPreview').src = 'assets/logo.jpg';
      Store.save();
      renderShell();
      showToast('Restored official driving school logo.', 'info');
    });

    $('#settingsForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      Store.data.settings.schoolName = fd.get('schoolName').trim() || 'Pural Kerala Motor Driving School';
      Store.data.settings.schoolPhone = fd.get('schoolPhone').trim();
      Store.data.settings.whatsappBusinessNumber = fd.get('whatsappBusinessNumber').trim();
      Store.data.settings.schoolAddress = fd.get('schoolAddress').trim();
      Store.data.settings.userName = fd.get('userName').trim() || 'Rajesh Nair';
      Store.data.settings.defaultClassCount = Math.max(1, Number(fd.get('defaultClassCount')) || 25);
      Store.data.settings.defaultClassDuration = Math.max(1, Number(fd.get('defaultClassDuration')) || 4);
      Store.data.settings.paymentTemplate = fd.get('paymentTemplate') || DEFAULT_WA_TEMPLATE;
      Store.save();
      renderShell();
      showToast('Settings saved successfully.', 'success');
    });
  }

  /* ==========================================================================
     MODALS: ADD / EDIT STUDENT, RECORD PAYMENT, WHATSAPP PREVIEW, CLASS ACTIONS
     ========================================================================== */
  function openModal(html, sizeClass = '') {
    const root = $('#modalRoot');
    root.innerHTML = `<div class="modal-panel ${sizeClass}">${html}</div>`;
    root.classList.remove('hidden');
    refreshIcons(root);
  }

  function closeModal() {
    const root = $('#modalRoot');
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  function openConfirm({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm }) {
    const root = $('#confirmRoot');
    root.innerHTML = `
      <div class="modal-panel modal-sm">
        <div class="modal-header">
          <h2>${esc(title)}</h2>
          <button class="icon-btn" id="confirmCloseBtn"><i data-lucide="x"></i></button>
        </div>
        <div class="modal-body"><p class="text-secondary">${esc(message)}</p></div>
        <div class="modal-footer">
          <button class="btn btn-secondary" id="confirmCancelBtn">Cancel</button>
          <button class="btn ${danger ? 'btn-primary' : 'btn-dark'}" id="confirmOkBtn">${esc(confirmLabel)}</button>
        </div>
      </div>`;
    root.classList.remove('hidden');
    refreshIcons(root);
    const close = () => { root.classList.add('hidden'); root.innerHTML = ''; };
    $('#confirmCloseBtn').onclick = close;
    $('#confirmCancelBtn').onclick = close;
    $('#confirmOkBtn').onclick = () => { close(); onConfirm(); };
  }

  /* --- Add / Edit Student Modal --- */
  function openStudentModal({ editId = null, defaultCategory = '' } = {}) {
    const existing = editId ? getStudent(editId) : null;
    let selectedCat = existing ? existing.category : defaultCategory;

    function renderStep() {
      if (!existing && !selectedCat) {
        openModal(`
          <div class="modal-header">
            <h2>Register New Student — Choose Category</h2>
            <button class="icon-btn" data-close-modal><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <p class="text-sm text-muted" style="margin-bottom:16px">Select the student's enrollment category. Licence Only and Learning programmes are kept strictly separate.</p>
            <div class="category-chooser">
              <button type="button" class="category-choice-card" data-pick-cat="licence_only">
                <span class="category-choice-icon stat-icon blue"><i data-lucide="id-card"></i></span>
                <h3>1. Licence Only</h3>
                <p class="text-xs text-muted">For students requiring licence application, renewal or RTO services only. No 25-class training counter.</p>
              </button>
              <button type="button" class="category-choice-card" data-pick-cat="learning">
                <span class="category-choice-icon stat-icon red"><i data-lucide="car"></i></span>
                <h3>2. Learning</h3>
                <p class="text-xs text-muted">Full driving lessons programme: automatically initialized with <strong>${Store.data.settings.defaultClassCount} Classes (${Store.data.settings.defaultClassCount * Store.data.settings.defaultClassDuration} Hours)</strong> at 0 completed.</p>
              </button>
            </div>
          </div>
        `);
        $$('[data-pick-cat]').forEach((btn) => {
          btn.onclick = () => { selectedCat = btn.dataset.pickCat; renderStep(); };
        });
        return;
      }

      const isLearning = selectedCat === 'learning';
      const s = existing || {
        name: '', whatsapp: '', altPhone: '', dob: '', gender: 'Male', address: '',
        licenceType: 'LMV', licenceAppNo: '', enrollmentDate: todayISO(),
        instructorId: isLearning ? Store.data.instructors[0]?.id || '' : '',
        totalFee: isLearning ? 10000 : 3500, amountPaid: 0, notes: '',
      };

      openModal(`
        <div class="modal-header">
          <div>
            <h2>${existing ? 'Edit Student' : `Register ${isLearning ? 'Learning' : 'Licence Only'} Student`}</h2>
            <p class="text-xs text-muted">${isLearning ? `Auto-initializes 0/${Store.data.settings.defaultClassCount} classes (${Store.data.settings.defaultClassCount * Store.data.settings.defaultClassDuration} hrs)` : 'Licence service only — no class progress counter'}</p>
          </div>
          <button class="icon-btn" data-close-modal><i data-lucide="x"></i></button>
        </div>
        <form id="studentForm">
          <div class="modal-body">
            <div id="studentFormError" class="form-error hidden" style="margin-bottom:12px;padding:10px;background:var(--brand-red-soft);border-radius:8px"></div>
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">Student Full Name <span class="req">*</span></label>
                <input class="form-control" name="name" value="${esc(s.name)}" placeholder="e.g. Rahul Kumar" required />
              </div>
              <div class="form-group">
                <label class="form-label">WhatsApp Number (India) <span class="req">*</span></label>
                <input class="form-control" name="whatsapp" value="${esc(s.whatsapp)}" placeholder="10-digit mobile e.g. 9876543210" required />
              </div>
              <div class="form-group">
                <label class="form-label">Alternative Phone</label>
                <input class="form-control" name="altPhone" value="${esc(s.altPhone || '')}" placeholder="Optional 10-digit mobile" />
              </div>
              <div class="form-group">
                <label class="form-label">Date of Birth</label>
                <input type="date" class="form-control" name="dob" value="${esc(s.dob || '')}" />
              </div>
              <div class="form-group">
                <label class="form-label">Gender</label>
                <select class="form-control" name="gender">
                  ${['Male', 'Female', 'Other'].map((g) => `<option ${s.gender === g ? 'selected' : ''}>${g}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Licence Type <span class="req">*</span></label>
                <select class="form-control" name="licenceType">
                  ${['LMV', 'MCWG', 'LMV + MCWG', 'Heavy / Transport', 'Renewal'].map((lt) => `<option ${s.licenceType === lt ? 'selected' : ''}>${lt}</option>`).join('')}
                </select>
              </div>
              ${
                !isLearning
                  ? `<div class="form-group">
                      <label class="form-label">Licence Application Number</label>
                      <input class="form-control" name="licenceAppNo" value="${esc(s.licenceAppNo || '')}" placeholder="e.g. KL10-2026-99100" />
                    </div>`
                  : ''
              }
              <div class="form-group">
                <label class="form-label">Enrollment Date <span class="req">*</span></label>
                <input type="date" class="form-control" name="enrollmentDate" value="${esc(s.enrollmentDate)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">${isLearning ? 'Assigned Instructor <span class="req">*</span>' : 'Instructor (Optional)'}</label>
                <select class="form-control" name="instructorId" ${isLearning ? 'required' : ''}>
                  ${!isLearning ? '<option value="">— None —</option>' : ''}
                  ${Store.data.instructors.map((i) => `<option value="${i.id}" ${s.instructorId === i.id ? 'selected' : ''}>${esc(i.name)} (${esc(i.employeeId)})</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">${isLearning ? 'Total Programme Fee (₹)' : 'Total Fee (₹)'} <span class="req">*</span></label>
                <input type="number" min="0" class="form-control" name="totalFee" value="${s.totalFee}" required />
              </div>
              ${
                !existing
                  ? `<div class="form-group">
                      <label class="form-label">Initial Amount Paid (₹)</label>
                      <input type="number" min="0" class="form-control" name="amountPaid" value="${s.amountPaid || 0}" />
                    </div>`
                  : ''
              }
              <div class="form-group full">
                <label class="form-label">Address</label>
                <input class="form-control" name="address" value="${esc(s.address || '')}" placeholder="Town, District, Kerala" />
              </div>
              <div class="form-group full">
                <label class="form-label">Notes</label>
                <textarea class="form-control" name="notes" placeholder="Batch timing, document remarks...">${esc(s.notes || '')}</textarea>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            ${!existing ? `<button type="button" class="btn btn-ghost" id="backToCatBtn">← Change Category</button>` : ''}
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary"><i data-lucide="check"></i> ${existing ? 'Save Changes' : 'Register Student'}</button>
          </div>
        </form>
      `, 'modal-lg');

      $('#backToCatBtn')?.addEventListener('click', () => { selectedCat = ''; renderStep(); });

      $('#studentForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const errEl = $('#studentFormError');
        const name = fd.get('name').trim();
        const whatsapp = cleanIndianPhone(fd.get('whatsapp'));
        const altPhone = cleanIndianPhone(fd.get('altPhone'));
        const totalFee = Number(fd.get('totalFee')) || 0;
        const amountPaid = existing ? existing.amountPaid : Number(fd.get('amountPaid')) || 0;

        if (!name) return showErr('Student full name is required.');
        if (!isValidIndianPhone(whatsapp)) return showErr('Enter a valid 10-digit Indian WhatsApp mobile number (starting with 6–9).');
        if (altPhone && !isValidIndianPhone(altPhone)) return showErr('Alternative phone must be a valid 10-digit Indian mobile number.');
        if (amountPaid > totalFee) return showErr('Amount paid cannot exceed Total Fee.');

        function showErr(msg) {
          errEl.textContent = msg;
          errEl.classList.remove('hidden');
        }

        if (existing) {
          existing.name = name;
          existing.whatsapp = whatsapp;
          existing.altPhone = altPhone;
          existing.dob = fd.get('dob');
          existing.gender = fd.get('gender');
          existing.licenceType = fd.get('licenceType');
          if (!isLearning) existing.licenceAppNo = (fd.get('licenceAppNo') || '').trim();
          existing.enrollmentDate = fd.get('enrollmentDate');
          existing.instructorId = fd.get('instructorId');
          existing.totalFee = totalFee;
          existing.pendingAmount = Math.max(0, totalFee - existing.amountPaid);
          existing.paymentStatus = getPaymentStatus(existing.totalFee, existing.amountPaid);
          existing.address = fd.get('address').trim();
          existing.notes = fd.get('notes').trim();
          addActivity('student', 'Student details updated', `${existing.name} (${existing.id}) profile updated`, existing.id);
          Store.save();
          closeModal();
          renderShell();
          renderView();
          showToast(`Updated ${existing.name}.`, 'success');
        } else {
          const created = createStudentRecord({
            category: selectedCat,
            name,
            whatsapp,
            altPhone,
            dob: fd.get('dob'),
            gender: fd.get('gender'),
            address: fd.get('address').trim(),
            licenceType: fd.get('licenceType'),
            licenceAppNo: isLearning ? undefined : (fd.get('licenceAppNo') || '').trim(),
            enrollmentDate: fd.get('enrollmentDate'),
            instructorId: fd.get('instructorId'),
            totalFee,
            amountPaid,
            notes: fd.get('notes').trim(),
          });
          Store.save();
          closeModal();
          renderShell();
          renderView();
          showToast(`${created.name} registered under ${isLearning ? 'Learning (0/25)' : 'Licence Only'}!`, 'success');
        }
      });
    }

    renderStep();
  }

  function createStudentRecord(payload, silent = false) {
    const isLearning = payload.category === 'learning';
    const prefix = isLearning ? 'PK-LR-' : 'PK-LO-';
    const existingCount = Store.data.students.filter((s) => s.category === payload.category).length + 1;
    const id = prefix + String(existingCount).padStart(3, '0') + (Store.data.students.some((s) => s.id === prefix + String(existingCount).padStart(3, '0')) ? '-' + Math.floor(10 + Math.random() * 89) : '');

    const totalFee = Number(payload.totalFee) || 0;
    const initialPaid = Math.min(totalFee, Math.max(0, Number(payload.amountPaid) || 0));
    const pendingAmount = Math.max(0, totalFee - initialPaid);

    const record = {
      id,
      category: payload.category,
      name: payload.name,
      whatsapp: cleanIndianPhone(payload.whatsapp),
      altPhone: cleanIndianPhone(payload.altPhone || ''),
      dob: payload.dob || '',
      gender: payload.gender || 'Male',
      address: payload.address || '',
      licenceType: payload.licenceType || 'LMV',
      enrollmentDate: payload.enrollmentDate || todayISO(),
      instructorId: payload.instructorId || '',
      totalFee,
      amountPaid: initialPaid,
      pendingAmount,
      paymentStatus: getPaymentStatus(totalFee, initialPaid),
      notes: payload.notes || '',
      archived: false,
      createdAt: nowISO(),
    };

    if (isLearning) {
      record.totalClasses = Store.data.settings.defaultClassCount || 25;
      record.hoursPerClass = Store.data.settings.defaultClassDuration || 4;
      record.completedClasses = 0;
      record.classHistory = [];
    } else {
      record.licenceAppNo = payload.licenceAppNo || '';
    }

    Store.data.students.unshift(record);

    if (initialPaid > 0) {
      const payId = 'PAY-' + (1000 + Store.data.payments.length + 1);
      Store.data.payments.unshift({
        id: payId,
        studentId: record.id,
        studentName: record.name,
        studentCategory: record.category,
        whatsapp: record.whatsapp,
        amount: initialPaid,
        date: record.enrollmentDate,
        method: 'Cash',
        reference: `INIT-${payId}`,
        notes: 'Initial enrollment fee',
        recordedBy: actorLabel(),
        previouslyPaid: 0,
        totalPaidAfter: initialPaid,
        remainingAfter: pendingAmount,
        createdAt: nowISO(),
      });
    }

    if (!silent) {
      addActivity(
        'student',
        `New ${isLearning ? 'Learning' : 'Licence Only'} student enrolled`,
        `${record.name} (${record.id}) registered for ${record.licenceType}`,
        record.id
      );
      addNotification(
        'student',
        'New Student Enrolled',
        `${record.name} was added to ${isLearning ? 'Learning (0/25)' : 'Licence Only'}.`,
        record.id
      );
    }

    return record;
  }

  /* --- Record Payment Modal + Automatic WhatsApp Preview --- */
  function openRecordPaymentModal(preselectedStudentId = '') {
    const activeStudents = Store.data.students.filter((s) => !s.archived);
    const chosen = getStudent(preselectedStudentId) || activeStudents[0];

    openModal(`
      <div class="modal-header">
        <div>
          <h2>Record Payment</h2>
          <p class="text-xs text-muted">Appends a new installment &amp; automatically prepares WhatsApp confirmation</p>
        </div>
        <button class="icon-btn" data-close-modal><i data-lucide="x"></i></button>
      </div>
      <form id="paymentForm">
        <div class="modal-body">
          <div id="payFormErr" class="form-error hidden" style="margin-bottom:10px;padding:9px;background:var(--brand-red-soft);border-radius:8px"></div>
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label">Select Student <span class="req">*</span></label>
              <select class="form-control" name="studentId" id="payStudentSelect" required>
                ${activeStudents
                  .map(
                    (s) => `<option value="${s.id}" ${chosen && chosen.id === s.id ? 'selected' : ''}>${esc(s.name)} (${s.id}) — Pending: ${formatINR(s.pendingAmount)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div id="payStudentSummary" class="form-group full" style="background:var(--bg-subtle);padding:12px;border-radius:8px;border:1px solid var(--border);font-size:12.5px"></div>
            <div class="form-group">
              <label class="form-label">Payment Amount (₹) <span class="req">*</span></label>
              <input type="number" min="1" class="form-control" name="amount" id="payAmountInput" required placeholder="e.g. 3000" />
            </div>
            <div class="form-group">
              <label class="form-label">Payment Date <span class="req">*</span></label>
              <input type="date" class="form-control" name="date" value="${todayISO()}" required />
            </div>
            <div class="form-group">
              <label class="form-label">Payment Method <span class="req">*</span></label>
              <select class="form-control" name="method">
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Transaction Reference</label>
              <input class="form-control" name="reference" placeholder="UPI Ref / Receipt No." />
            </div>
            <div class="form-group full">
              <label class="form-label">Payment Notes</label>
              <input class="form-control" name="notes" placeholder="e.g. 2nd installment received" />
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary"><i data-lucide="check"></i> Save Payment &amp; Prepare WhatsApp</button>
        </div>
      </form>
    `);

    function updateSummary() {
      const st = getStudent($('#payStudentSelect').value);
      if (!st) return;
      $('#payStudentSummary').innerHTML = `
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px">
          <span><strong>WhatsApp:</strong> ${formatPhoneDisplay(st.whatsapp)}</span>
          <span><strong>Total Fee:</strong> ${formatINR(st.totalFee)}</span>
          <span><strong>Paid:</strong> <span class="text-success font-semibold">${formatINR(st.amountPaid)}</span></span>
          <span><strong>Remaining:</strong> <span class="text-danger font-semibold">${formatINR(st.pendingAmount)}</span></span>
        </div>`;
      if (st.pendingAmount > 0 && !$('#payAmountInput').value) {
        $('#payAmountInput').placeholder = `Up to ${st.pendingAmount}`;
      }
    }

    $('#payStudentSelect').addEventListener('change', updateSummary);
    updateSummary();

    $('#paymentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const st = getStudent(fd.get('studentId'));
      const amount = Number(fd.get('amount')) || 0;
      if (!st || amount <= 0) {
        $('#payFormErr').textContent = 'Enter a valid payment amount greater than ₹0.';
        $('#payFormErr').classList.remove('hidden');
        return;
      }

      const previouslyPaid = st.amountPaid;
      const newTotalPaid = previouslyPaid + amount;
      const remainingAfter = Math.max(0, st.totalFee - newTotalPaid);

      st.amountPaid = newTotalPaid;
      st.pendingAmount = remainingAfter;
      st.paymentStatus = getPaymentStatus(st.totalFee, st.amountPaid);

      const payId = 'PAY-' + (1000 + Store.data.payments.length + 1);
      const payment = {
        id: payId,
        studentId: st.id,
        studentName: st.name,
        studentCategory: st.category,
        whatsapp: st.whatsapp,
        amount,
        date: fd.get('date') || todayISO(),
        method: fd.get('method'),
        reference: (fd.get('reference') || '').trim() || `REF-${payId}`,
        notes: (fd.get('notes') || '').trim(),
        recordedBy: actorLabel(),
        previouslyPaid,
        totalPaidAfter: newTotalPaid,
        remainingAfter,
        createdAt: nowISO(),
      };

      Store.data.payments.unshift(payment);
      addActivity(
        'payment',
        `Payment received — ${formatINR(amount)}`,
        `${st.name} paid ${formatINR(amount)} via ${payment.method} (Balance ${formatINR(remainingAfter)})`,
        st.id
      );
      addNotification(
        'payment',
        'New Payment Recorded',
        `${st.name} paid ${formatINR(amount)} via ${payment.method}. Remaining: ${formatINR(remainingAfter)}.`,
        st.id
      );
      Store.save();
      renderShell();
      renderView();
      showToast(`Payment ${payId} (${formatINR(amount)}) recorded!`, 'success');

      // Automatically open WhatsApp Confirmation Preview!
      openWhatsAppPreviewModal(payment);
    });
  }

  /* --- WhatsApp Automation Preview Modal --- */
  function openWhatsAppPreviewModal(payment, existingLog = null) {
    const st = getStudent(payment.studentId);
    const totalFee = st ? st.totalFee : payment.totalPaidAfter + payment.remainingAfter;
    const msgText =
      existingLog?.message ||
      buildWhatsAppMessage(
        Store.data.settings.paymentTemplate,
        {
          studentName: payment.studentName,
          amount: payment.amount,
          method: payment.method,
          totalFee,
          previouslyPaid: payment.previouslyPaid ?? 0,
          totalPaid: payment.totalPaidAfter ?? payment.amount,
          remainingBalance: payment.remainingAfter ?? 0,
        },
        Store.data.settings.schoolName
      );

    const waPhone = cleanIndianPhone(payment.whatsapp);
    const waLink = `https://wa.me/91${waPhone}?text=${encodeURIComponent(msgText)}`;

    openModal(`
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="stat-icon green"><i data-lucide="message-circle"></i></span>
          <div>
            <h2>WhatsApp Payment Confirmation</h2>
            <p class="text-xs text-muted">Demo Automation · Ready for WhatsApp Business Cloud API</p>
          </div>
        </div>
        <button class="icon-btn" data-close-modal><i data-lucide="x"></i></button>
      </div>
      <div class="modal-body">
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px">
          <div class="progress-metric-box"><span>Student</span><strong style="font-size:13.5px">${esc(payment.studentName)}</strong></div>
          <div class="progress-metric-box"><span>WhatsApp</span><strong style="font-size:13.5px">${formatPhoneDisplay(waPhone)}</strong></div>
          <div class="progress-metric-box"><span>Payment</span><strong style="font-size:13.5px" class="text-success">${formatINR(payment.amount)} (${esc(payment.method)})</strong></div>
        </div>

        <div class="wa-phone-frame">
          <div class="wa-header">
            <img src="${esc(Store.data.settings.schoolLogo)}" alt="School Logo" />
            <div>
              <div class="font-bold text-sm">${esc(Store.data.settings.schoolName)}</div>
              <div style="font-size:11px;opacity:0.85">Official WhatsApp Business · Demo Preview</div>
            </div>
          </div>
          <div class="wa-chat-area">
            <div class="wa-bubble" id="waBubbleText">${esc(msgText)}<div class="wa-bubble-meta"><span id="waTimeLabel">${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span><span id="waTickStatus">${existingLog ? '✓✓ Sent (Demo)' : 'Draft'}</span></div></div>
          </div>
          <div class="wa-status-banner">
            <span class="text-muted">Payment ID: <strong class="tabular">${esc(payment.id)}</strong></span>
            <span id="waDeliveryBadge" class="badge ${existingLog ? 'badge-whatsapp' : 'badge-neutral'}">${existingLog ? 'Sent (Demo)' : 'Ready to Send'}</span>
          </div>
        </div>
      </div>
      <div class="modal-footer" style="justify-content:space-between">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="waCopyBtn"><i data-lucide="copy"></i> Copy Message</button>
          <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm"><i data-lucide="external-link"></i> Open WhatsApp</a>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" data-close-modal>Close</button>
          <button type="button" class="btn btn-whatsapp" id="waSimulateSendBtn">
            <i data-lucide="send"></i> Simulate Send
          </button>
        </div>
      </div>
    `);

    $('#waCopyBtn').onclick = () => {
      navigator.clipboard?.writeText(msgText).catch(() => {});
      showToast('WhatsApp message copied to clipboard.', 'info');
    };

    $('#waSimulateSendBtn').onclick = () => {
      const btn = $('#waSimulateSendBtn');
      btn.disabled = true;
      btn.innerHTML = `<i data-lucide="loader-2" class="spin"></i> Sending...`;
      refreshIcons(btn);

      setTimeout(() => {
        const logEntry = {
          id: 'WA-' + (5000 + Store.data.whatsappLogs.length + 1),
          studentId: payment.studentId,
          studentName: payment.studentName,
          whatsapp: waPhone,
          messageType: 'Payment Confirmation',
          paymentId: payment.id,
          amount: payment.amount,
          message: msgText,
          status: 'Sent (Demo)',
          timestamp: nowISO(),
        };
        Store.data.whatsappLogs.unshift(logEntry);
        addActivity(
          'whatsapp',
          'WhatsApp message simulated as sent',
          `Payment receipt (${formatINR(payment.amount)}) sent to ${payment.studentName} (+91 ${waPhone})`,
          payment.studentId
        );
        addNotification(
          'whatsapp',
          'WhatsApp Confirmation Sent (Demo)',
          `Receipt for ${formatINR(payment.amount)} dispatched to ${payment.studentName}.`,
          payment.studentId
        );
        Store.save();

        $('#waTickStatus').textContent = '✓✓ Sent (Demo)';
        const badge = $('#waDeliveryBadge');
        badge.className = 'badge badge-whatsapp';
        badge.textContent = 'Sent (Demo)';
        btn.innerHTML = `<i data-lucide="check-circle-2"></i> Sent (Demo)`;
        refreshIcons(btn);
        renderShell();
        if (state.view === 'whatsapp' || state.view === 'student-profile' || state.view === 'dashboard') {
          renderView();
        }
        showToast(`WhatsApp confirmation marked Sent (Demo) for ${payment.studentName}.`, 'success');
      }, 650);
    };
  }

  /* --- 25-Class Completion, Reduction & Admin Override --- */
  function completeOneClass(studentId) {
    const s = getStudent(studentId);
    if (!s || s.category !== 'learning') return;
    const total = s.totalClasses || 25;
    const hpc = s.hoursPerClass || 4;
    if (s.completedClasses >= total) {
      showToast(`${s.name} has already completed all ${total} classes.`, 'info');
      return;
    }

    s.completedClasses += 1;
    const actor = activeRole() === 'instructor' ? activeInstructor().name : getInstructorName(s.instructorId);
    const entry = {
      id: 'CLS-' + Date.now(),
      type: 'completed',
      classNumber: s.completedClasses,
      delta: 1,
      hoursDelta: hpc,
      instructorId: s.instructorId,
      instructorName: actor,
      date: todayISO(),
      timestamp: nowISO(),
      note: s.completedClasses === total ? 'Final class completed — 100-hour programme finished!' : `Class ${s.completedClasses} (${hpc} hours) completed`,
    };
    s.classHistory = s.classHistory || [];
    s.classHistory.push(entry);

    addActivity(
      s.completedClasses === total ? 'class_complete' : 'class',
      `Class ${s.completedClasses}/${total} completed`,
      `${s.name} · ${s.completedClasses * hpc} hrs completed, ${(total - s.completedClasses) * hpc} hrs remaining (${actor})`,
      s.id
    );

    if (s.completedClasses === total) {
      addNotification(
        'class_complete',
        '25-Class Programme Completed!',
        `${s.name} has completed all ${total}/${total} classes (${total * hpc} hours).`,
        s.id
      );
      showToast(`🎉 ${s.name} completed all ${total}/${total} classes (100 hours)!`, 'success');
    } else {
      addNotification(
        'class',
        `Class ${s.completedClasses}/${total} Completed`,
        `${s.name} completed Class ${s.completedClasses} with ${actor}.`,
        s.id
      );
      showToast(`${s.name}: ${s.completedClasses}/${total} classes (${s.completedClasses * hpc} hrs done).`, 'success');
    }

    Store.save();
    renderShell();
    renderView();
  }

  function openReduceClassModal(studentId) {
    const s = getStudent(studentId);
    if (!s || s.category !== 'learning' || s.completedClasses <= 0) return;
    const hpc = s.hoursPerClass || 4;

    openModal(`
      <div class="modal-header">
        <h2>Reduce Completed Class — ${esc(s.name)}</h2>
        <button class="icon-btn" data-close-modal><i data-lucide="x"></i></button>
      </div>
      <form id="reduceClassForm">
        <div class="modal-body">
          <p class="text-sm text-secondary" style="margin-bottom:14px">
            Current progress: <strong>${s.completedClasses}/${s.totalClasses || 25} classes (${s.completedClasses * hpc} hrs)</strong>.<br/>
            Reducing by 1 class will set progress to <strong>${s.completedClasses - 1}/${s.totalClasses || 25} (${(s.completedClasses - 1) * hpc} hrs)</strong> and log an audit entry.
          </p>
          <div class="form-group">
            <label class="form-label">Reason for Reduction <span class="req">*</span></label>
            <textarea class="form-control" name="reason" required placeholder="e.g. Accidental double-tap, session rescheduled due to rain..."></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Confirm Reduction (-1 Class)</button>
        </div>
      </form>
    `, 'modal-sm');

    $('#reduceClassForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const reason = new FormData(e.target).get('reason').trim();
      if (!reason) return;
      const fromCount = s.completedClasses;
      s.completedClasses = Math.max(0, s.completedClasses - 1);
      const actor = actorLabel();

      s.classHistory = s.classHistory || [];
      s.classHistory.push({
        id: 'CLS-' + Date.now(),
        type: 'reduced',
        fromCount,
        toCount: s.completedClasses,
        delta: -1,
        hoursDelta: -hpc,
        instructorId: s.instructorId,
        instructorName: actor,
        date: todayISO(),
        timestamp: nowISO(),
        note: `Reason: ${reason}`,
      });

      addActivity(
        'correction',
        `Class count reduced (${fromCount} → ${s.completedClasses})`,
        `${s.name} · Reason: ${reason} (${actor})`,
        s.id
      );
      Store.save();
      closeModal();
      renderShell();
      renderView();
      showToast(`Class reduced to ${s.completedClasses}/${s.totalClasses || 25}. Audit recorded.`, 'info');
    });
  }

  function openAdminCorrectModal(studentId) {
    const s = getStudent(studentId);
    if (!s || s.category !== 'learning') return;
    const total = s.totalClasses || 25;

    openModal(`
      <div class="modal-header">
        <h2>Admin Progress Correction — ${esc(s.name)}</h2>
        <button class="icon-btn" data-close-modal><i data-lucide="x"></i></button>
      </div>
      <form id="adminCorrectForm">
        <div class="modal-body">
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label">Set Completed Classes (0 – ${total}) <span class="req">*</span></label>
              <input type="number" min="0" max="${total}" class="form-control" name="newCount" value="${s.completedClasses}" required />
            </div>
            <div class="form-group full">
              <label class="form-label">Audit Reason <span class="req">*</span></label>
              <textarea class="form-control" name="reason" required placeholder="Explain manual correction..."></textarea>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Apply Correction</button>
        </div>
      </form>
    `, 'modal-sm');

    $('#adminCorrectForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const newCount = Math.max(0, Math.min(total, Number(fd.get('newCount'))));
      const reason = fd.get('reason').trim();
      const fromCount = s.completedClasses;
      s.completedClasses = newCount;
      s.classHistory = s.classHistory || [];
      s.classHistory.push({
        id: 'CLS-' + Date.now(),
        type: 'correction',
        fromCount,
        toCount: newCount,
        delta: newCount - fromCount,
        hoursDelta: (newCount - fromCount) * (s.hoursPerClass || 4),
        instructorId: s.instructorId,
        instructorName: actorLabel(),
        date: todayISO(),
        timestamp: nowISO(),
        note: `Admin correction: ${reason}`,
      });
      addActivity('correction', `Admin updated classes (${fromCount} → ${newCount})`, `${s.name} · ${reason}`, s.id);
      Store.save();
      closeModal();
      renderView();
      showToast(`Progress set to ${newCount}/${total} classes.`, 'success');
    });
  }

  /* --- Add Instructor Modal --- */
  function openAddInstructorModal() {
    openModal(`
      <div class="modal-header">
        <h2>Add New Instructor</h2>
        <button class="icon-btn" data-close-modal><i data-lucide="x"></i></button>
      </div>
      <form id="instructorForm">
        <div class="modal-body">
          <div class="form-grid">
            <div class="form-group"><label class="form-label">Instructor Name <span class="req">*</span></label><input class="form-control" name="name" required placeholder="e.g. Rajeshwar K" /></div>
            <div class="form-group"><label class="form-label">Employee ID <span class="req">*</span></label><input class="form-control" name="employeeId" required value="EMP-PK-${101 + Store.data.instructors.length}" /></div>
            <div class="form-group"><label class="form-label">Phone Number <span class="req">*</span></label><input class="form-control" name="phone" required placeholder="10-digit mobile" /></div>
            <div class="form-group"><label class="form-label">WhatsApp Number</label><input class="form-control" name="whatsapp" placeholder="Same as phone if blank" /></div>
            <div class="form-group"><label class="form-label">Joining Date</label><input type="date" class="form-control" name="joiningDate" value="${todayISO()}" /></div>
            <div class="form-group"><label class="form-label">Specialization</label><input class="form-control" name="specialization" value="LMV & MCWG" /></div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Add Instructor</button>
        </div>
      </form>
    `);

    $('#instructorForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const phone = cleanIndianPhone(fd.get('phone'));
      if (!isValidIndianPhone(phone)) {
        showToast('Enter a valid 10-digit Indian mobile number.', 'error');
        return;
      }
      const id = 'INS-' + String(Store.data.instructors.length + 1).padStart(3, '0');
      Store.data.instructors.push({
        id,
        employeeId: fd.get('employeeId').trim(),
        name: fd.get('name').trim(),
        phone,
        whatsapp: cleanIndianPhone(fd.get('whatsapp')) || phone,
        joiningDate: fd.get('joiningDate') || todayISO(),
        status: 'Active',
        specialization: fd.get('specialization').trim() || 'LMV',
      });
      Store.save();
      closeModal();
      renderShell();
      renderView();
      showToast('Instructor added successfully.', 'success');
    });
  }

  /* ---------- Notification Drawer ---------- */
  function openNotifDrawer() {
    renderNotifDrawer();
    $('#notifBackdrop').classList.remove('hidden');
    $('#notifDrawer').classList.remove('hidden');
  }

  function closeNotifDrawer() {
    $('#notifBackdrop').classList.add('hidden');
    $('#notifDrawer').classList.add('hidden');
  }

  function renderNotifDrawer() {
    const list = Store.data.notifications;
    const unread = list.filter((n) => !n.read).length;
    $('#notifCountText').textContent = `${unread} unread alert${unread === 1 ? '' : 's'}`;
    $('#notifList').innerHTML = list.length
      ? list
          .map(
            (n) => `
          <div class="notif-item ${n.read ? '' : 'unread'}" data-notif-id="${n.id}" data-notif-student="${n.studentId || ''}">
            <div style="display:flex;justify-content:space-between;gap:8px">
              <strong class="text-sm">${esc(n.title)}</strong>
              <span class="text-xs text-muted">${formatDate(n.timestamp)}</span>
            </div>
            <p class="text-xs text-secondary" style="margin-top:4px">${esc(n.message)}</p>
          </div>`
          )
          .join('')
      : `<div class="empty-state"><i data-lucide="bell-off"></i><p>All caught up!</p></div>`;
    refreshIcons($('#notifList'));
  }

  /* ---------- Global Search ---------- */
  function handleGlobalSearch(q) {
    const dd = $('#globalSearchDropdown');
    const query = q.trim().toLowerCase();
    if (!query) {
      dd.classList.add('hidden');
      return;
    }
    const matches = Store.data.students
      .filter(
        (s) =>
          s.name.toLowerCase().includes(query) ||
          s.id.toLowerCase().includes(query) ||
          s.whatsapp.includes(query) ||
          (s.licenceAppNo || '').toLowerCase().includes(query)
      )
      .slice(0, 7);

    dd.innerHTML = matches.length
      ? matches
          .map(
            (s) => `
          <button class="search-result-item" data-open-student="${s.id}">
            <div>
              <div class="font-semibold text-sm">${esc(s.name)}</div>
              <div class="text-xs text-muted tabular">${esc(s.id)} · ${formatPhoneDisplay(s.whatsapp)}</div>
            </div>
            ${categoryBadgeHTML(s.category)}
          </button>`
          )
          .join('')
      : `<div class="text-xs text-muted" style="padding:12px;text-align:center">No students found for "${esc(q)}"</div>`;
    dd.classList.remove('hidden');
    refreshIcons(dd);
  }

  /* ---------- CSV Templates & Report Exports ---------- */
  function sampleBulkCSV(category) {
    const header = 'name,whatsapp_number,alternative_phone,licence_type,enrollment_date,instructor,total_fee,amount_paid';
    if (category === 'licence_only') {
      return [
        header,
        'Karthik Nair,9847501001,,LMV,2026-12-07,Arun Kumar,3500,1500',
        'Meenakshi S,9847501002,9447501002,MCWG,2026-12-07,,2800,2800',
        'Shameer K,9847501003,,LMV + MCWG,2026-12-07,Suresh Babu,4500,2000',
        'Athira Mohan,9847501004,,LMV,2026-12-07,,3500,0',
        'Binoy Thomas,9847501005,,Renewal,2026-12-07,,2200,2200',
        'Sajitha Begum,9847501006,,LMV,2026-12-07,Deepa Krishnan,3500,1000',
        'Deepak Varma,9847501007,,LMV + MCWG,2026-12-07,,4500,4500',
        'Nitha Jose,9847501008,,MCWG,2026-12-07,,2800,1400',
        'Faisal Rahman,9847501009,,LMV,2026-12-07,Manoj Varghese,3500,3500',
        'Revathi Menon,9847501010,,LMV + MCWG,2026-12-07,,4500,2500',
      ].join('\n');
    }
    return [
      header,
      'Anoop Krishnan,9847602001,,LMV + MCWG,2026-12-07,Arun Kumar,10500,5000',
      'Sreelakshmi P,9847602002,,LMV,2026-12-07,Deepa Krishnan,9500,4000',
      'Jaseem Ali,9847602003,9745602003,LMV + MCWG,2026-12-07,Suresh Babu,10500,3000',
      'Nimisha Raj,9847602004,,LMV,2026-12-07,Deepa Krishnan,9500,9500',
      'Harikrishnan M,9847602005,,LMV + MCWG,2026-12-07,Manoj Varghese,10500,0',
      'Arya Chandran,9847602006,,LMV,2026-12-07,Arun Kumar,9500,5000',
      'Roshan Babu,9847602007,,LMV + MCWG,2026-12-07,Suresh Babu,10500,6000',
      'Shahana Shirin,9847602008,,LMV,2026-12-07,Deepa Krishnan,9500,4500',
      'Vignesh Warrier,9847602009,,Heavy / Transport,2026-12-07,Manoj Varghese,14000,7000',
      'Parvathy Nair,9847602010,,LMV,2026-12-07,Arun Kumar,9500,3000',
    ].join('\n');
  }

  function exportReportCSV(kind) {
    if (kind === 'students') {
      const rows = [
        'ID,Name,Category,WhatsApp,Licence Type,Enrollment Date,Instructor,Total Fee,Paid,Pending,Status,Classes Completed',
        ...Store.data.students.map((s) =>
          [
            s.id, `"${s.name}"`, s.category, s.whatsapp, `"${s.licenceType}"`, s.enrollmentDate,
            `"${getInstructorName(s.instructorId)}"`, s.totalFee, s.amountPaid, s.pendingAmount,
            s.paymentStatus, s.category === 'learning' ? `${s.completedClasses}/${s.totalClasses || 25}` : 'N/A',
          ].join(',')
        ),
      ];
      downloadCSV('pural-kerala-students-report.csv', rows.join('\n'));
    } else if (kind === 'payments') {
      const rows = [
        'Payment ID,Student ID,Student Name,WhatsApp,Amount,Method,Date,Reference,Recorded By',
        ...Store.data.payments.map((p) =>
          [p.id, p.studentId, `"${p.studentName}"`, p.whatsapp, p.amount, p.method, p.date, `"${p.reference}"`, `"${p.recordedBy}"`].join(',')
        ),
      ];
      downloadCSV('pural-kerala-payments-report.csv', rows.join('\n'));
    } else {
      const rows = [
        'Instructor ID,Employee ID,Name,Phone,Assigned Learners,Classes Completed,Hours Completed',
        ...Store.data.instructors.map((ins) => {
          const list = Store.data.students.filter((s) => !s.archived && s.category === 'learning' && s.instructorId === ins.id);
          const done = list.reduce((sum, s) => sum + (s.completedClasses || 0), 0);
          return [ins.id, ins.employeeId, `"${ins.name}"`, ins.phone, list.length, done, done * 4].join(',');
        }),
      ];
      downloadCSV('pural-kerala-instructor-performance.csv', rows.join('\n'));
    }
    showToast(`Exported ${kind} report CSV.`, 'success');
  }

  /* ==========================================================================
     GLOBAL EVENT DELEGATION & INITIALIZATION
     ========================================================================== */
  function bindGlobalEvents() {
    // Sidebar & Backdrop
    $('#menuToggleBtn').addEventListener('click', openSidebar);
    $('#closeSidebarBtn').addEventListener('click', closeSidebar);
    $('#sidebarBackdrop').addEventListener('click', closeSidebar);

    // Dropdown toggles
    const toggleDropdown = (menuId) => {
      const target = $(menuId);
      const isHidden = target.classList.contains('hidden');
      $$('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
      if (isHidden) target.classList.remove('hidden');
    };

    $('#roleSwitcherBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown('#roleDropdownMenu');
    });
    $('#profileBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown('#profileDropdownMenu');
    });

    // Notifications drawer
    $('#notifBtn').addEventListener('click', openNotifDrawer);
    $('#closeNotifBtn').addEventListener('click', closeNotifDrawer);
    $('#notifBackdrop').addEventListener('click', closeNotifDrawer);
    $('#markAllReadBtn').addEventListener('click', () => {
      Store.data.notifications.forEach((n) => (n.read = true));
      Store.save();
      updateNotifBadge();
      renderNotifDrawer();
      showToast('All notifications marked read.', 'info');
    });

    // Global search
    $('#globalSearchInput').addEventListener('input', (e) => handleGlobalSearch(e.target.value));
    $('#globalSearchInput').addEventListener('focus', (e) => {
      if (e.target.value.trim()) handleGlobalSearch(e.target.value);
    });

    // Close popovers on outside click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.dropdown-wrap')) {
        $$('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
      }
      if (!e.target.closest('.global-search-wrap')) {
        $('#globalSearchDropdown').classList.add('hidden');
      }
      if (e.target === $('#modalRoot')) closeModal();
    });

    // Central delegated click handler
    document.addEventListener('click', (e) => {
      const navEl = e.target.closest('[data-nav]');
      if (navEl) {
        $$('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
        navigate(navEl.dataset.nav);
        return;
      }

      const closeM = e.target.closest('[data-close-modal]');
      if (closeM) { closeModal(); return; }

      const openStudentEl = e.target.closest('[data-open-student]');
      if (openStudentEl) {
        $('#globalSearchDropdown').classList.add('hidden');
        $('#globalSearchInput').value = '';
        navigate('student-profile', {
          studentId: openStudentEl.dataset.openStudent,
          tab: openStudentEl.dataset.profileTab || 'overview',
        });
        return;
      }

      const tabBtn = e.target.closest('[data-profile-tab-btn]');
      if (tabBtn) {
        state.profileTab = tabBtn.dataset.profileTabBtn;
        renderView();
        return;
      }

      const roleBtn = e.target.closest('[data-role]');
      if (roleBtn) {
        Store.data.session.role = roleBtn.dataset.role;
        Store.save();
        $$('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
        if (!canAccessView(state.view)) state.view = 'dashboard';
        renderShell();
        renderView();
        showToast(`Switched demo role to ${roleBtn.dataset.role.toUpperCase()}.`, 'info');
        return;
      }

      const insSwitch = e.target.closest('[data-select-instructor]');
      if (insSwitch) {
        Store.data.session.activeInstructorId = insSwitch.dataset.selectInstructor;
        Store.save();
        $$('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
        renderShell();
        renderView();
        showToast(`Viewing as Instructor ${getInstructorName(insSwitch.dataset.selectInstructor)}.`, 'info');
        return;
      }

      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        const act = actionEl.dataset.action;
        if (act === 'open-add-student') openStudentModal({ defaultCategory: actionEl.dataset.defaultCategory || '' });
        else if (act === 'open-record-payment') openRecordPaymentModal(actionEl.dataset.studentId || '');
        else if (act === 'open-add-instructor') openAddInstructorModal();
        else if (act === 'open-notif') openNotifDrawer();
        else if (act === 'open-menu') openSidebar();
        else if (act === 'toggle-role-menu') {
          e.stopPropagation();
          toggleDropdown('#roleDropdownMenu');
        } else if (act === 'confirm-reset-demo') {
          $$('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
          openConfirm({
            title: 'Reset Demo Data?',
            message: 'This will clear your LocalStorage changes and restore the 30 realistic sample students, 4 instructors, payments, and WhatsApp logs.',
            confirmLabel: 'Reset Demo',
            onConfirm: () => {
              Store.reset();
              state.bulk = { licence_only: null, learning: null };
              navigate('dashboard');
              showToast('Demo data restored to initial state.', 'success');
            },
          });
        }
        return;
      }

      const editBtn = e.target.closest('[data-edit-student]');
      if (editBtn) { openStudentModal({ editId: editBtn.dataset.editStudent }); return; }

      const archBtn = e.target.closest('[data-toggle-archive]');
      if (archBtn) {
        const st = getStudent(archBtn.dataset.toggleArchive);
        if (!st) return;
        openConfirm({
          title: st.archived ? 'Restore Student?' : 'Archive Student?',
          message: st.archived
            ? `Restore ${st.name} back to active students?`
            : `Archive ${st.name}? Their payments and history will remain preserved.`,
          confirmLabel: st.archived ? 'Restore' : 'Archive',
          danger: !st.archived,
          onConfirm: () => {
            st.archived = !st.archived;
            addActivity('student', st.archived ? 'Student archived' : 'Student restored', `${st.name} (${st.id})`, st.id);
            Store.save();
            renderShell();
            renderView();
            showToast(`${st.name} ${st.archived ? 'archived' : 'restored'}.`, 'info');
          },
        });
        return;
      }

      const compBtn = e.target.closest('[data-complete-class]');
      if (compBtn && !compBtn.disabled) { completeOneClass(compBtn.dataset.completeClass); return; }

      const redBtn = e.target.closest('[data-reduce-class]');
      if (redBtn && !redBtn.disabled) { openReduceClassModal(redBtn.dataset.reduceClass); return; }

      const corrBtn = e.target.closest('[data-admin-correct-class]');
      if (corrBtn) { openAdminCorrectModal(corrBtn.dataset.adminCorrectClass); return; }

      const waPayBtn = e.target.closest('[data-open-wa-payment]');
      if (waPayBtn) {
        const pay = Store.data.payments.find((p) => p.id === waPayBtn.dataset.openWaPayment);
        if (pay) openWhatsAppPreviewModal(pay);
        return;
      }

      const waLogBtn = e.target.closest('[data-view-wa-log]');
      if (waLogBtn) {
        const log = Store.data.whatsappLogs.find((w) => w.id === waLogBtn.dataset.viewWaLog);
        if (log) {
          const pay = Store.data.payments.find((p) => p.id === log.paymentId) || {
            id: log.paymentId || 'N/A',
            studentId: log.studentId,
            studentName: log.studentName,
            whatsapp: log.whatsapp,
            amount: log.amount,
            method: 'UPI',
          };
          openWhatsAppPreviewModal(pay, log);
        }
        return;
      }

      // Bulk enrollment buttons
      const dlTpl = e.target.closest('[data-download-template]');
      if (dlTpl) {
        const cat = dlTpl.dataset.downloadTemplate;
        downloadCSV(`bulk-${cat}-template.csv`, sampleBulkCSV(cat));
        showToast(`Downloaded ${cat.replace('_', ' ')} CSV template.`, 'info');
        return;
      }

      const loadSample = e.target.closest('[data-load-sample-csv]');
      if (loadSample) {
        const cat = loadSample.dataset.loadSampleCsv;
        loadCSVContent(cat, `sample-10-${cat}.csv`, sampleBulkCSV(cat));
        showToast('Loaded 10-row sample CSV for preview.', 'info');
        return;
      }

      const clearBulk = e.target.closest('[data-clear-bulk]');
      if (clearBulk) {
        state.bulk[clearBulk.dataset.clearBulk] = null;
        renderBulkEnrollment($('#mainContent'));
        refreshIcons($('#mainContent'));
        return;
      }

      const confirmBulk = e.target.closest('[data-confirm-bulk]');
      if (confirmBulk && !confirmBulk.disabled) {
        executeBulkImport(confirmBulk.dataset.confirmBulk);
        return;
      }

      const insCard = e.target.closest('[data-select-ins-card]');
      if (insCard) {
        state.selectedInstructorId = insCard.dataset.selectInsCard;
        renderInstructorsPage($('#mainContent'));
        refreshIcons($('#mainContent'));
        return;
      }

      const repRange = e.target.closest('[data-report-range]');
      if (repRange) {
        state.filters.reports.range = repRange.dataset.reportRange;
        renderReportsPage($('#mainContent'));
        refreshIcons($('#mainContent'));
        return;
      }

      const expBtn = e.target.closest('[data-export-report]');
      if (expBtn) { exportReportCSV(expBtn.dataset.exportReport); return; }

      const notifItem = e.target.closest('[data-notif-id]');
      if (notifItem) {
        const n = Store.data.notifications.find((x) => x.id === notifItem.dataset.notifId);
        if (n) n.read = true;
        Store.save();
        updateNotifBadge();
        closeNotifDrawer();
        if (notifItem.dataset.notifStudent) {
          navigate('student-profile', { studentId: notifItem.dataset.notifStudent });
        }
      }
    });
  }

  /* ---------- Bootstrap ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    Store.load();
    bindGlobalEvents();
    renderShell();
    renderView();
  });
})();
