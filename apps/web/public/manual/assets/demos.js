/* Pulikkal Motor Driving School ERP — Interactive Screen Replica & Demo Controllers
 * Powers every live clickable mockup across all 18 HTML Smart Manual pages.
 */
(() => {
  'use strict';

  /* ==================== 12 REAL MALAYALAM TEMPLATES (docs/06 §6 + D-143) ==================== */
  const WA_TEMPLATES = [
    {
      kind: 'welcome',
      label: 'Welcome',
      priority: 'P2',
      when: 'When a student is enrolled (or approved by office staff if added by an instructor, D-136).',
      anyHour: false,
      hasPdf: false,
      vars: ['{student_name}', '{student_code}', '{branch_name}', '{branch_phone}', '{total_fee}', '{total_paid}', '{balance}', '{mock_test_link}'],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'Pulikkal Motor Driving School-ലേക്ക് സ്വാഗതം! നിങ്ങളുടെ അഡ്മിഷൻ രജിസ്റ്റർ ചെയ്തിരിക്കുന്നു.\n\n' +
        'സ്റ്റുഡന്റ് ഐഡി: PLK-00042\n' +
        'ആകെ ഫീസ്: ₹9,500\n' +
        'അടച്ച തുക: ₹3,000\n' +
        'ബാക്കി തുക: ₹6,500\n\n' +
        'ലേണേഴ്സ് ടെസ്റ്റിന് തയ്യാറെടുക്കാൻ ഈ ആപ്പ് ഉപയോഗിക്കുക:\n' +
        'https://play.google.com/store/apps/details?id=co.infotura.leads\n\n' +
        'ഈ നമ്പർ സേവ് ചെയ്യുക. സംശയങ്ങൾക്ക് വിളിക്കുക: 98470 11223',
    },
    {
      kind: 'payment_received',
      label: 'Payment received',
      priority: 'P1 (Any hour · +PDF)',
      when: 'When staff record a payment or approve an instructor collection (D-133). Sends at ANY hour (D-137) with the app A5 Receipt PDF attached (D-138).',
      anyHour: true,
      hasPdf: true,
      pdfName: 'Receipt-PLK-R-000042.pdf',
      vars: [
        '{student_name}',
        '{student_code}',
        '{branch_name}',
        '{branch_phone}',
        '{amount}',
        '{receipt_no}',
        '{paid_on}',
        '{method}',
        '{total_fee}',
        '{total_paid}',
        '{balance}',
      ],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'നിങ്ങളുടെ പേയ്‌മെന്റ് ലഭിച്ചു. നന്ദി!\n\n' +
        'ലഭിച്ച തുക: ₹2,500\n' +
        'രസീത് നമ്പർ: PLK-R-000042\n' +
        'തീയതി: 20-12-2026\n' +
        'അടച്ച രീതി: UPI\n\n' +
        'ആകെ ഫീസ്: ₹9,500\n' +
        'ഇതുവരെ അടച്ചത്: ₹5,500\n' +
        'ബാക്കി തുക: ₹4,000\n\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'payment_cancelled',
      label: 'Payment cancelled',
      priority: 'P1 (Any hour)',
      when: 'When a saved payment is cancelled with a reason (unless its original receipt had not gone out yet).',
      anyHour: true,
      hasPdf: false,
      vars: [
        '{student_name}',
        '{student_code}',
        '{branch_name}',
        '{branch_phone}',
        '{amount}',
        '{receipt_no}',
        '{paid_on}',
        '{method}',
        '{total_fee}',
        '{total_paid}',
        '{balance}',
      ],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'രസീത് നമ്പർ PLK-R-000042 (₹2,500) റദ്ദാക്കിയിരിക്കുന്നു.\n\n' +
        'ഇതുവരെ അടച്ചത്: ₹3,000\n' +
        'ബാക്കി തുക: ₹6,500\n\n' +
        'സംശയമുണ്ടെങ്കിൽ വിളിക്കുക: 98470 11223\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'refund_issued',
      label: 'Refund',
      priority: 'P1 (Any hour)',
      when: 'When staff record a refund from Student Profile → More → Refund.',
      anyHour: true,
      hasPdf: false,
      vars: [
        '{student_name}',
        '{student_code}',
        '{branch_name}',
        '{branch_phone}',
        '{amount}',
        '{receipt_no}',
        '{paid_on}',
        '{method}',
        '{total_fee}',
        '{total_paid}',
        '{balance}',
      ],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        '₹1,000 നിങ്ങൾക്ക് തിരികെ നൽകിയിരിക്കുന്നു.\n' +
        'രസീത് നമ്പർ: PLK-R-000148\n\n' +
        'ഇതുവരെ അടച്ചത്: ₹2,000\n' +
        'ബാക്കി തുക: ₹7,500\n\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'fee_reminder',
      label: 'Balance reminder',
      priority: 'P4',
      when: 'Automatically 7, 3, and 1 day before the driving test (10:00 AM default), or manually from Dues / Profile (max once per day).',
      anyHour: false,
      hasPdf: false,
      vars: ['{student_name}', '{student_code}', '{branch_name}', '{branch_phone}', '{total_fee}', '{total_paid}', '{balance}', '{test_date}'],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'ഡ്രൈവിംഗ് ടെസ്റ്റിന് മുമ്പ് ബാക്കി ഫീസ് അടയ്ക്കണമെന്ന് ഓർമ്മിപ്പിക്കുന്നു.\n\n' +
        'ടെസ്റ്റ് തീയതി: 28-12-2026\n' +
        'ബാക്കി തുക: ₹4,000\n\n' +
        'Pulikkal Motor Driving School\n' +
        '98470 11223',
    },
    {
      kind: 'learners_test_reminder',
      label: "Learner's test reminder",
      priority: 'P3',
      when: "Automatically the evening before the learner's test date (18:00 IST default), whether or not fees are paid (D-107).",
      anyHour: false,
      hasPdf: false,
      vars: ['{student_name}', '{student_code}', '{branch_name}', '{branch_phone}', '{learners_test_date}'],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'നിങ്ങളുടെ ലേണേഴ്സ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.\n\n' +
        'ടെസ്റ്റ് തീയതി: 27-12-2026\n\n' +
        'കൃത്യസമയത്ത് എത്തിച്ചേരുക.\n\n' +
        'സംശയങ്ങൾക്ക് വിളിക്കുക: 98470 11223\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'driving_test_reminder',
      label: 'Driving test reminder',
      priority: 'P3',
      when: 'Automatically the evening before the driving test date (18:00 IST default), even if balance is ₹0 (D-107).',
      anyHour: false,
      hasPdf: false,
      vars: ['{student_name}', '{student_code}', '{branch_name}', '{branch_phone}', '{test_date}'],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'നിങ്ങളുടെ ഡ്രൈവിംഗ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.\n\n' +
        'ടെസ്റ്റ് തീയതി: 28-12-2026\n\n' +
        'കൃത്യസമയത്ത് എത്തിച്ചേരുക.\n\n' +
        'സംശയങ്ങൾക്ക് വിളിക്കുക: 98470 11223\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'group_invite',
      label: 'Group invite',
      priority: 'P2',
      when: 'When direct adding is off or refused by WhatsApp privacy, or when staff press "Send link" / "Bring in" (D-113, D-129).',
      anyHour: false,
      hasPdf: false,
      vars: ['{student_name}', '{student_code}', '{branch_name}', '{branch_phone}', '{group_name}', '{group_link}'],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'ലേണേഴ്സ് ടെസ്റ്റ് പാസായതിന് അഭിനന്ദനങ്ങൾ!\n\n' +
        'ഞങ്ങളുടെ വാട്സ്ആപ്പ് ഗ്രൂപ്പിൽ ചേരാൻ താഴെയുള്ള ലിങ്കിൽ ക്ലിക്ക് ചെയ്യുക:\n' +
        'https://chat.whatsapp.com/PulikkalBoysDec2026\n\n' +
        'ക്ലാസ് സംബന്ധിച്ച അറിയിപ്പുകൾ ഈ ഗ്രൂപ്പിൽ ലഭിക്കും.\n\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'safety_class_reminder',
      label: 'Road Safety Class reminder',
      priority: 'P3 (Group chat · D-143)',
      when: 'Posted once inside each ticked WhatsApp group when a Road Safety Class is created or a group is linked, and again at each scheduled reminder time (BR-WA-47, D-143). Never sent to a personal phone.',
      anyHour: false,
      hasPdf: false,
      isGroup: true,
      vars: ['{class_name}', '{class_date}', '{class_time}', '{class_place}', '{branch_name}', '{branch_phone}'],
      body:
        'എല്ലാവർക്കും നമസ്കാരം,\n\n' +
        'Road Safety Class-ൽ പങ്കെടുക്കേണ്ടത് നിർബന്ധമാണ്.\n\n' +
        'തീയതി: 27-12-2026\n' +
        'സമയം: 9:30 AM\n' +
        'സ്ഥലം: Pulikkal Main Hall\n\n' +
        'കൃത്യസമയത്ത് എത്തിച്ചേരുക.\n\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'safety_class_changed',
      label: 'Road Safety Class changed',
      priority: 'P3 (Group chat · D-143)',
      when: 'Posted in the class WhatsApp groups when staff edit date/time/place and leave "Tell the groups about the change on WhatsApp" ticked (BR-WA-48, D-143).',
      anyHour: false,
      hasPdf: false,
      isGroup: true,
      vars: ['{class_name}', '{class_date}', '{class_time}', '{class_place}', '{branch_name}', '{branch_phone}'],
      body:
        'എല്ലാവർക്കും നമസ്കാരം,\n\n' +
        'Road Safety Class-ന്റെ സമയത്തിൽ മാറ്റമുണ്ട്.\n\n' +
        'പുതിയ തീയതി: 30-12-2026\n' +
        'പുതിയ സമയം: 10:00 AM\n' +
        'സ്ഥലം: Pulikkal Main Hall\n\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'safety_class_cancelled',
      label: 'Road Safety Class cancelled',
      priority: 'P3 (Group chat · D-143)',
      when: 'Posted in the class WhatsApp groups when staff cancel a Road Safety Class and leave "Tell the groups on WhatsApp" ticked (BR-WA-48, D-143).',
      anyHour: false,
      hasPdf: false,
      isGroup: true,
      vars: ['{class_name}', '{class_date}', '{class_time}', '{class_place}', '{branch_name}', '{branch_phone}'],
      body:
        'എല്ലാവർക്കും നമസ്കാരം,\n\n' +
        '27-12-2026-ന് നടത്താനിരുന്ന Road Safety Class റദ്ദാക്കിയിരിക്കുന്നു. പുതിയ തീയതി പിന്നീട് അറിയിക്കുന്നതാണ്.\n\n' +
        'Pulikkal Motor Driving School',
    },
    {
      kind: 'extra_classes',
      label: 'Extra classes added',
      priority: 'P2',
      when: 'When staff or a permitted instructor adds extra driving classes to a student (D-073).',
      anyHour: false,
      hasPdf: false,
      vars: [
        '{student_name}',
        '{student_code}',
        '{branch_name}',
        '{branch_phone}',
        '{extra_classes}',
        '{extra_fee}',
        '{total_classes}',
        '{total_fee}',
        '{total_paid}',
        '{balance}',
      ],
      body:
        'നമസ്കാരം Rahul Kumar,\n\n' +
        'നിങ്ങളുടെ കോഴ്സിൽ 2 അധിക ക്ലാസുകൾ ചേർത്തിരിക്കുന്നു.\n\n' +
        'ആകെ ക്ലാസുകൾ: 27\n' +
        'അധിക ക്ലാസുകളുടെ ഫീസ്: ₹1,000\n\n' +
        'ആകെ ഫീസ്: ₹10,500\n' +
        'ഇതുവരെ അടച്ചത്: ₹5,500\n' +
        'ബാക്കി തുക: ₹5,000\n\n' +
        'സംശയങ്ങൾക്ക് വിളിക്കുക: 98470 11223',
    },
  ];

  /* ==================== 01 · HUB ROLE HIGHLIGHTER ==================== */
  function initHubRoleFilter() {
    const root = document.querySelector('[data-demo="hub-roles"]');
    if (!root) return;
    const btns = root.querySelectorAll('[data-role-pick]');
    const cards = root.querySelectorAll('[data-role-card]');
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const pick = btn.getAttribute('data-role-pick');
        btns.forEach((b) => b.classList.toggle('active', b === btn));
        cards.forEach((c) => {
          const match = pick === 'all' || c.getAttribute('data-role-card') === pick;
          c.classList.toggle('highlighted', pick !== 'all' && match);
          c.style.opacity = match ? '1' : '0.45';
        });
      });
    });
  }

  /* ==================== 02 · SIGN-IN & HARDWARE BACK DEMOS ==================== */
  function initLoginDemo() {
    const root = document.querySelector('[data-demo="login-demo"]');
    if (!root) return;
    const M = window.PulikkalManual;
    const modeBtns = root.querySelectorAll('[data-login-mode]');
    const panes = root.querySelectorAll('[data-login-pane]');
    const codeStep1 = root.querySelector('[data-code-step="1"]');
    const codeStep2 = root.querySelector('[data-code-step="2"]');
    const sendCodeBtn = root.querySelector('[data-send-code]');
    const resendBtn = root.querySelector('[data-resend-code]');
    const diffAddrBtn = root.querySelector('[data-code-diff-addr]');
    const codeInput = root.querySelector('[data-code-input]');
    const codeSubmitBtn = root.querySelector('[data-code-submit]');
    const codeError = root.querySelector('[data-code-error]');
    const forcedBox = root.querySelector('[data-forced-box]');
    const startPwBtn = root.querySelector('[data-try-starting-pw]');
    const saveNewPwBtn = root.querySelector('[data-save-new-pw]');
    const forcedSignOutBtn = root.querySelector('[data-forced-signout]');
    let countdown = null;

    function switchMode(m) {
      modeBtns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-login-mode') === m));
      panes.forEach((p) => p.classList.toggle('hidden', p.getAttribute('data-login-pane') !== m));
    }

    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchMode(btn.getAttribute('data-login-mode') || 'google'));
    });

    M.registerTourAction('login-show-google', () => switchMode('google'));
    M.registerTourAction('login-show-password', () => switchMode('password'));
    M.registerTourAction('login-show-code', () => switchMode('code'));

    function startCountdown() {
      if (!resendBtn) return;
      if (countdown) window.clearInterval(countdown);
      let secs = 30;
      resendBtn.disabled = true;
      resendBtn.textContent = `Resend code in ${secs} s`;
      countdown = window.setInterval(() => {
        secs -= 1;
        if (secs <= 0) {
          window.clearInterval(countdown);
          countdown = null;
          resendBtn.disabled = false;
          resendBtn.textContent = 'Resend code';
        } else {
          resendBtn.textContent = `Resend code in ${secs} s`;
        }
      }, 1000);
    }

    function verifyOtp() {
      const digits = (codeInput?.value || '').replace(/\D/g, '').slice(0, 6);
      if (digits.length < 6) {
        M.toast('Enter the 6 digits from the email.', { tone: 'warn' });
        return;
      }
      if (digits === '000000') {
        codeError?.classList.remove('hidden');
        if (codeInput) codeInput.value = '';
        M.toast('CODE_INVALID: That code is wrong or has expired. Ask for a new one.', { tone: 'error' });
        return;
      }
      codeError?.classList.add('hidden');
      M.toast('6 digits entered — signed in automatically without pressing another button!');
    }

    sendCodeBtn?.addEventListener('click', () => {
      codeStep1?.classList.add('hidden');
      codeStep2?.classList.remove('hidden');
      codeError?.classList.add('hidden');
      startCountdown();
      M.toast('6-digit code sent via Gmail API (valid 10 minutes).');
    });

    resendBtn?.addEventListener('click', () => {
      codeError?.classList.add('hidden');
      startCountdown();
      M.toast('New 6-digit code sent. Previous code cancelled.');
    });

    diffAddrBtn?.addEventListener('click', () => {
      codeStep2?.classList.add('hidden');
      codeStep1?.classList.remove('hidden');
      codeError?.classList.add('hidden');
    });

    codeInput?.addEventListener('input', () => {
      const digits = codeInput.value.replace(/\D/g, '').slice(0, 6);
      codeInput.value = digits;
      if (digits.length === 6) verifyOtp();
    });

    codeSubmitBtn?.addEventListener('click', verifyOtp);

    startPwBtn?.addEventListener('click', () => {
      forcedBox?.classList.remove('hidden');
      M.toast('Starting password detected! Choose your own private password first (D-121).', {
        tone: 'warn',
      });
    });

    saveNewPwBtn?.addEventListener('click', () => {
      forcedBox?.classList.add('hidden');
      M.toast('Password saved. Even the Owner can never view it.');
    });

    forcedSignOutBtn?.addEventListener('click', () => {
      forcedBox?.classList.add('hidden');
      M.toast('Signed out cleanly — the only way out without choosing a new password.', { tone: 'warn' });
    });
  }

  function initAndroidBackDemo() {
    const root = document.querySelector('[data-demo="android-back"]');
    if (!root) return;
    const M = window.PulikkalManual;
    const states = [
      { label: 'Dialog open: "Record payment" on Student Profile', badge: 'Overlay open', next: 'Closes the dialog first — page behind stays safe.' },
      { label: 'Student Profile: Rahul Kumar (PLK-00042)', badge: 'Inner screen', next: 'Returns to Students list (keeping your filters!).' },
      { label: 'Students tab (filtered: Due)', badge: 'Non-home tab', next: 'Goes to Branch Home tab (/b/pulikkal).' },
      { label: 'Pulikkal Branch Home (/b/pulikkal)', badge: 'Super Admin in branch', next: 'Returns to Owner Overview (/admin) and clears branch cache.' },
      { label: 'Owner Overview (/admin)', badge: 'Root screen', next: 'Shows toast: "Press Back again to exit" (2-second window).' },
      { label: 'App exits cleanly on 2nd Back press within 2 seconds', badge: 'Safe exit', next: 'Press Reset Demo to try the stack again.' },
    ];
    let idx = 0;
    const screenEl = root.querySelector('[data-back-screen]');
    const badgeEl = root.querySelector('[data-back-badge]');
    const explainEl = root.querySelector('[data-back-explain]');
    const pressBtn = root.querySelector('[data-back-press]');
    const resetBtn = root.querySelector('[data-back-reset]');

    function render() {
      const s = states[idx];
      if (screenEl) screenEl.textContent = s.label;
      if (badgeEl) badgeEl.textContent = s.badge;
      if (explainEl) explainEl.textContent = s.next;
      if (pressBtn) pressBtn.disabled = idx >= states.length - 1;
    }

    pressBtn?.addEventListener('click', () => {
      if (idx < states.length - 1) {
        idx += 1;
        render();
        if (idx === 4) M.toast('Press Back again to exit', { tone: 'warn' });
      }
    });
    resetBtn?.addEventListener('click', () => {
      idx = 0;
      render();
    });
    render();
  }

  /* ==================== 03 · STAFF DASHBOARD DEMO ==================== */
  function initDashboardDemo() {
    const root = document.querySelector('[data-demo="staff-dashboard"]');
    if (!root) return;
    const M = window.PulikkalManual;
    const countBadge = root.querySelector('[data-approve-count]');
    const card = root.querySelector('[data-approve-card]');
    const feeTotalEl = root.querySelector('[data-dash-fee]');
    const alertsDrawer = root.querySelector('[data-alerts-drawer]');
    const bellBtn = root.querySelector('[data-alerts-bell]');
    const bellCountEl = root.querySelector('[data-alerts-bell-count]');
    const closeDrawerBtn = root.querySelector('[data-alerts-close]');
    const rejectBox = root.querySelector('[data-reject-box]');
    const rejectTitle = root.querySelector('[data-reject-title]');
    const rejectReasonIn = root.querySelector('[data-reject-reason]');
    const rejectConfirmBtn = root.querySelector('[data-reject-confirm]');
    const rejectCancelBtn = root.querySelector('[data-reject-cancel]');
    const resetBtn = root.querySelector('[data-dash-reset]');
    const cmdInput = root.querySelector('[data-cmd-search]');
    const cmdOut = root.querySelector('[data-cmd-out]');
    let feeIncome = 148500;
    let pendingRejectRow = null;

    function updateCounts() {
      const rows = root.querySelectorAll('[data-approve-row]:not(.hidden)');
      if (countBadge) countBadge.textContent = String(rows.length);
      if (card) card.classList.toggle('hidden', rows.length === 0);
      if (bellCountEl) bellCountEl.textContent = String(2 + rows.length);
    }

    root.querySelectorAll('[data-approve-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('[data-approve-row]');
        const action = btn.getAttribute('data-approve-action');
        const kind = row?.getAttribute('data-kind');
        if (action === 'reject') {
          pendingRejectRow = row;
          if (rejectBox) {
            if (rejectTitle) {
              rejectTitle.textContent =
                kind === 'student' ? 'Reject Meera Nair?' : 'Reject ₹2,000 from Rahul Kumar?';
            }
            if (rejectReasonIn) rejectReasonIn.value = '';
            rejectBox.classList.remove('hidden');
            return;
          }
          row?.classList.add('hidden');
          updateCounts();
          M.toast('Rejected with reason. Nothing recorded; student is NOT messaged; instructor gets push.', {
            tone: 'warn',
          });
          return;
        }
        row?.classList.add('hidden');
        updateCounts();
        if (kind === 'student') {
          M.toast('Student PLK-00089 saved! Welcome queued, placed in Boys/Girls group, ₹2,000 cash now waits in To approve.');
        } else if (kind === 'collection') {
          feeIncome += 2000;
          if (feeTotalEl) feeTotalEl.textContent = M.formatINR(feeIncome);
          M.toast('Approved! Receipt PLK-R-000145 made, WhatsApp PDF queued, cash recorded as received from Arun.');
        }
      });
    });

    rejectConfirmBtn?.addEventListener('click', () => {
      const reason = (rejectReasonIn?.value || '').trim();
      if (reason.length < 5) {
        M.toast('Give a reason of at least 5 characters.', { tone: 'error' });
        return;
      }
      pendingRejectRow?.classList.add('hidden');
      pendingRejectRow = null;
      rejectBox?.classList.add('hidden');
      updateCounts();
      M.toast('Rejected. Nothing is saved and the student is NOT told; instructor receives push.', {
        tone: 'warn',
      });
    });

    rejectCancelBtn?.addEventListener('click', () => {
      pendingRejectRow = null;
      rejectBox?.classList.add('hidden');
    });

    cmdInput?.addEventListener('input', () => {
      const q = cmdInput.value.trim().toLowerCase();
      if (!cmdOut) return;
      if (q.length < 2) {
        cmdOut.textContent = 'Shortcuts: Add student · Record payment · Add expense (type 2+ letters to search students)';
      } else if ('rahul kumar plk-00042 9847012345'.includes(q)) {
        cmdOut.textContent = 'Found: Rahul Kumar · PLK-00042 · Balance ₹4,000 (Current) → opens Student Profile';
      } else if ('suresh past kl10 2025'.includes(q)) {
        cmdOut.textContent = 'Found: Suresh Nair · PLK-00011 · Licence KL10/2025/00412 (Past) → opens Student Profile';
      } else {
        cmdOut.textContent = `No student matched "${cmdInput.value.trim()}". Try "rahul" or "suresh".`;
      }
    });

    bellBtn?.addEventListener('click', () => {
      alertsDrawer?.classList.toggle('hidden');
    });
    closeDrawerBtn?.addEventListener('click', () => {
      alertsDrawer?.classList.add('hidden');
    });

    resetBtn?.addEventListener('click', () => {
      feeIncome = 148500;
      if (feeTotalEl) feeTotalEl.textContent = M.formatINR(feeIncome);
      root.querySelectorAll('[data-approve-row]').forEach((r) => r.classList.remove('hidden'));
      rejectBox?.classList.add('hidden');
      pendingRejectRow = null;
      updateCounts();
      M.toast('Dashboard demo reset.');
    });
  }

  /* ==================== 04 · STAFF STUDENTS & BULK IMPORT DEMO ==================== */
  function initStudentsDemo() {
    const M = window.PulikkalManual;
    const formRoot = document.querySelector('[data-demo="student-form"]');
    if (formRoot) {
      // Exact docs/03 §3.1 LMV defaults: Learning+Licence ₹9,500, Learning ₹7,000, Licence Only ₹3,500
      const fees = {
        learning_licence: { fee: 9500, label: 'Learning + Licence' },
        learning: { fee: 7000, label: 'Learning' },
        licence_only: { fee: 3500, label: 'Licence Only' },
      };
      let currentType = 'learning_licence';
      const typeBtns = formRoot.querySelectorAll('[data-stu-type]');
      const genderSel = formRoot.querySelector('[data-stu-gender]');
      const stdEl = formRoot.querySelector('[data-std-fee]');
      const discInput = formRoot.querySelector('[data-disc-input]');
      const reasonWrap = formRoot.querySelector('[data-disc-reason-wrap]');
      const payEl = formRoot.querySelector('[data-fee-to-pay]');
      const firstPayInput = formRoot.querySelector('[data-first-pay]');
      const balEl = formRoot.querySelector('[data-balance-after]');
      const saveBtn = formRoot.querySelector('[data-save-student]');
      const resultBox = formRoot.querySelector('[data-enrol-result]');
      const resultText = formRoot.querySelector('[data-enrol-result-text]');

      function getValues() {
        const std = fees[currentType].fee;
        const disc = Math.min(std, Math.max(0, Number(discInput?.value || 0)));
        const toPay = std - disc;
        const paid = Math.min(toPay, Math.max(0, Number(firstPayInput?.value || 0)));
        const bal = toPay - paid;
        const gender = genderSel?.value === 'female' ? 'Girls' : 'Boys';
        return { std, disc, toPay, paid, bal, gender, typeLabel: fees[currentType].label };
      }

      function recalc() {
        const v = getValues();
        if (stdEl) stdEl.textContent = M.formatINR(v.std);
        if (payEl) payEl.textContent = M.formatINR(v.toPay);
        if (balEl) balEl.textContent = M.formatINR(v.bal);
        reasonWrap?.classList.toggle('hidden', v.disc <= 0);
      }

      typeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          currentType = btn.getAttribute('data-stu-type') || 'learning_licence';
          typeBtns.forEach((b) => b.classList.toggle('active', b === btn));
          recalc();
        });
      });
      discInput?.addEventListener('input', recalc);
      firstPayInput?.addEventListener('input', recalc);
      genderSel?.addEventListener('change', recalc);
      saveBtn?.addEventListener('click', () => {
        const v = getValues();
        const payPart =
          v.paid > 0
            ? `2. Saved ${M.formatINR(v.paid)} first payment (Balance ${M.formatINR(v.bal)})`
            : `2. No initial payment (Full balance ${M.formatINR(v.toPay)})`;
        if (resultText) {
          resultText.textContent =
            `1. Assigned code PLK-00090 (${v.typeLabel}, Fee ${M.formatINR(v.toPay)}` +
            `${v.disc > 0 ? `, Discount ${M.formatINR(v.disc)}` : ''}) · ${payPart} · ` +
            `3. Auto-placed into Pulikkal ${v.gender} Dec 2026 · 4. Queued 1 Malayalam Welcome message!`;
        }
        resultBox?.classList.remove('hidden');
        M.toast(`Student PLK-00090 saved! Placed in Pulikkal ${v.gender} Dec 2026 + Welcome queued.`);
      });
      recalc();
    }

    // SCR-STUDENTS interactive checkboxes -> Bulk Selection Bar
    const listRoot = document.querySelector('[data-demo="students-list-demo"]');
    if (listRoot) {
      const checks = listRoot.querySelectorAll('[data-stu-chk]');
      const bulkBar = listRoot.querySelector('[data-bulk-bar]');
      const bulkCount = listRoot.querySelector('[data-bulk-count]');
      const clearBtn = listRoot.querySelector('[data-bulk-clear]');

      function syncBulk() {
        const n = [...checks].filter((c) => c.checked).length;
        if (bulkCount) bulkCount.textContent = `${n} selected`;
        bulkBar?.classList.toggle('hidden', n === 0);
      }
      checks.forEach((c) => c.addEventListener('change', syncBulk));
      clearBtn?.addEventListener('click', () => {
        checks.forEach((c) => {
          c.checked = false;
        });
        syncBulk();
      });
      syncBulk();
    }

    // Bulk import 4-step interactive stepper
    const impRoot = document.querySelector('[data-demo="bulk-import"]');
    if (impRoot) {
      let step = 1;
      const nodes = impRoot.querySelectorAll('[data-imp-node]');
      const panels = impRoot.querySelectorAll('[data-imp-panel]');
      const prev = impRoot.querySelector('[data-imp-prev]');
      const next = impRoot.querySelector('[data-imp-next]');
      const openingSw = impRoot.querySelector('[data-imp-opening]');
      const welcomeRow = impRoot.querySelector('[data-imp-welcome-row]');

      function renderStep() {
        nodes.forEach((n) => {
          const s = Number(n.getAttribute('data-imp-node'));
          n.classList.toggle('done', s < step);
          n.classList.toggle('current', s === step);
        });
        panels.forEach((p) => p.classList.toggle('hidden', Number(p.getAttribute('data-imp-panel')) !== step));
        if (prev) prev.disabled = step <= 1;
        if (next) next.textContent = step === 4 ? 'Restart wizard' : 'Next step →';
      }

      openingSw?.addEventListener('change', () => {
        welcomeRow?.classList.toggle('hidden', Boolean(openingSw.checked));
      });

      prev?.addEventListener('click', () => {
        if (step > 1) {
          step -= 1;
          renderStep();
        }
      });
      next?.addEventListener('click', () => {
        step = step < 4 ? step + 1 : 1;
        renderStep();
        if (step === 4) {
          M.toast(
            openingSw?.checked
              ? 'Imported 120 existing students in 50-row batches! Opening mode sent 0 WhatsApp messages.'
              : 'Imported 120 students in 50-row batches! Welcome messages queued cleanly.',
          );
        }
      });
      renderStep();
    }
  }

  /* ==================== 05 · STUDENT PROFILE DEMO ==================== */
  function initProfileDemo() {
    const root = document.querySelector('[data-demo="student-profile"]');
    if (!root) return;
    const M = window.PulikkalManual;

    // 1) Classes + animated SVG ring
    let done = 23;
    let total = 25;
    let fee = 9500;
    const paid = 5500;
    const ringCircle = root.querySelector('[data-prof-ring]');
    const ringText = root.querySelector('[data-prof-ring-text]');
    const classMeta = root.querySelector('[data-prof-class-meta]');
    const plusBtn = root.querySelector('[data-prof-plus]');
    const minusBtn = root.querySelector('[data-prof-minus]');
    const extraBtn = root.querySelector('[data-prof-extra]');
    const balEl = root.querySelector('[data-prof-balance]');

    const CIRC = 2 * Math.PI * 38;
    if (ringCircle) ringCircle.setAttribute('stroke-dasharray', String(CIRC));

    function renderClasses() {
      const pct = Math.min(1, done / total);
      if (ringCircle) {
        ringCircle.setAttribute('stroke-dashoffset', String(CIRC * (1 - pct)));
        ringCircle.classList.toggle('complete', done >= total);
      }
      if (ringText) ringText.textContent = `${done}/${total}`;
      if (classMeta) {
        classMeta.textContent =
          done >= total
            ? `${done * 4} h done · Course complete!`
            : `${done * 4} h done · ${total - done} classes left`;
      }
      const full = done >= total;
      if (plusBtn) {
        plusBtn.classList.toggle('hidden', full);
        plusBtn.disabled = full;
      }
      if (extraBtn) {
        extraBtn.classList.toggle('btn-primary', full);
        extraBtn.classList.toggle('btn-secondary', !full);
      }
      if (minusBtn) minusBtn.disabled = done <= 0;
      if (balEl) balEl.textContent = `Balance ${M.formatINR(fee - paid)}`;
    }

    plusBtn?.addEventListener('click', () => {
      if (done >= total) return;
      done += 1;
      renderClasses();
      M.toast(
        done >= total
          ? `Rahul has completed all ${total} classes!`
          : `Class ${done} of ${total} saved for Rahul.`,
      );
    });
    minusBtn?.addEventListener('click', () => {
      if (done <= 0) return;
      done -= 1;
      renderClasses();
      M.toast(`Reduced to ${done} of ${total} (reason recorded in class timeline).`, { tone: 'warn' });
    });
    extraBtn?.addEventListener('click', () => {
      total += 2;
      fee += 1000;
      renderClasses();
      M.toast(`2 extra classes added. The fee is now ${M.formatINR(fee)}. Malayalam WhatsApp notice queued!`);
    });
    renderClasses();

    // 2) Exact 5-step Licence StepBar (D-116, BR-STU-20)
    // Nodes: 0 Enrolled | 1 Learner's applied | 2 Learner's passed | 3 Driving test | 4 Licence
    const STAGES = [
      { key: 'enrolled', nodeIdx: 0, next: "Learner's test applied", needsAppNo: true, nextKey: 'learners_applied' },
      { key: 'learners_applied', nodeIdx: 1, next: "Learner's test passed", needsAppNo: true, nextKey: 'learners_passed' },
      { key: 'learners_passed', nodeIdx: 2, next: 'Set driving test date', needsAppNo: true, nextKey: 'test_scheduled' },
      { key: 'test_scheduled', nodeIdx: 3, next: 'Test passed', alt: 'Test failed', needsAppNo: true, nextKey: 'test_passed' },
      { key: 'test_failed', nodeIdx: 3, failed: true, next: 'Set new test date', needsAppNo: true, nextKey: 'test_scheduled' },
      { key: 'test_passed', nodeIdx: 3, passedTest: true, next: 'Licence issued', needsAppNo: true, nextKey: 'licence_issued' },
      { key: 'licence_issued', nodeIdx: 4, next: null, needsAppNo: true, nextKey: null },
    ];
    let stageKey = 'enrolled';
    let hasAppNo = true;
    const stepNodes = root.querySelectorAll('[data-lic-node]');
    const nextStepBtn = root.querySelector('[data-lic-next]');
    const failStepBtn = root.querySelector('[data-lic-fail]');
    const blockMsg = root.querySelector('[data-lic-blocked]');
    const stageCaption = root.querySelector('[data-lic-caption]');
    const appNoToggle = root.querySelector('[data-toggle-appno]');
    const resetStageBtn = root.querySelector('[data-lic-reset]');

    function getStage() {
      return STAGES.find((s) => s.key === stageKey) || STAGES[0];
    }

    function renderStage() {
      const st = getStage();
      stepNodes.forEach((node, i) => {
        node.classList.remove('done', 'current', 'failed');
        if (st.key === 'licence_issued') {
          node.classList.add('done');
        } else if (i < st.nodeIdx) {
          node.classList.add('done');
        } else if (i === st.nodeIdx) {
          if (st.failed) node.classList.add('failed');
          else if (st.passedTest) node.classList.add('done');
          else node.classList.add('current');
        }
      });
      const blocked = !hasAppNo && st.needsAppNo && st.next !== null;
      if (blockMsg) blockMsg.classList.toggle('hidden', !blocked);
      if (nextStepBtn) {
        nextStepBtn.classList.toggle('hidden', !st.next || blocked);
        if (st.next) nextStepBtn.textContent = st.next;
      }
      if (failStepBtn) {
        failStepBtn.classList.toggle('hidden', !st.alt || blocked);
      }
      if (stageCaption) {
        if (st.key === 'test_failed') stageCaption.textContent = 'Stage: Test failed — set a new driving test date (TEST_FAILED alert active until rescheduled).';
        else if (st.key === 'test_passed') stageCaption.textContent = 'Stage: Driving test passed! Ready to record Licence issued.';
        else if (st.key === 'licence_issued') stageCaption.textContent = 'Licence issued on 20 Dec 2026 · Student is now under Past students.';
        else stageCaption.textContent = '';
      }
    }

    nextStepBtn?.addEventListener('click', () => {
      const st = getStage();
      if (!st.nextKey) return;
      const prevKey = stageKey;
      const label = st.next;
      stageKey = st.nextKey;
      renderStage();
      M.toast(`${label} saved for Rahul.`, {
        onUndo: () => {
          stageKey = prevKey;
          renderStage();
          M.toast('Undone.');
        },
      });
    });

    failStepBtn?.addEventListener('click', () => {
      const prevKey = stageKey;
      stageKey = 'test_failed';
      renderStage();
      M.toast('Test failed saved for Rahul. TEST_FAILED alert stays on Dashboard until a new test date is set.', {
        tone: 'warn',
        onUndo: () => {
          stageKey = prevKey;
          renderStage();
          M.toast('Undone.');
        },
      });
    });

    appNoToggle?.addEventListener('change', () => {
      hasAppNo = Boolean(appNoToggle.checked);
      renderStage();
    });

    resetStageBtn?.addEventListener('click', () => {
      stageKey = 'enrolled';
      hasAppNo = true;
      if (appNoToggle) appNoToggle.checked = true;
      renderStage();
    });
    renderStage();

    // 3) Delete student lock (D-120) — case-insensitive like BR-STU-22!
    const delRoot = document.querySelector('[data-demo="delete-lock"]') || root;
    const delCode = delRoot.querySelector('[data-del-code]');
    const delReason = delRoot.querySelector('[data-del-reason]');
    const delBtn = delRoot.querySelector('[data-del-confirm]');
    function checkDeleteUnlock() {
      if (!delBtn) return;
      const okCode = (delCode?.value || '').trim().toUpperCase() === 'PLK-00042';
      const okReason = (delReason?.value || '').trim().length >= 5;
      delBtn.disabled = !(okCode && okReason);
    }
    delCode?.addEventListener('input', checkDeleteUnlock);
    delReason?.addEventListener('input', checkDeleteUnlock);
    delBtn?.addEventListener('click', () => {
      M.toast('Deleted Rahul Kumar. Audit log keeps who & why; Owner gets push alert.', {
        tone: 'error',
      });
    });
    checkDeleteUnlock();
  }

  /* ==================== 06 · PAYMENTS, RECEIPT & DUES DEMO ==================== */
  function initPaymentsDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="payments-demo"]');
    if (!root) return;

    const totalFee = 9500;
    const paidBefore = 5500;
    const balance = 4000;
    let methodLabel = 'Cash';

    const amtInput = root.querySelector('[data-pay-amount]');
    const halfBtn = root.querySelector('[data-pay-half]');
    const fullBtn = root.querySelector('[data-pay-full]');
    const methodBtns = root.querySelectorAll('[data-pay-method]');
    const qrBox = root.querySelector('[data-pay-qr]');
    const afterEl = root.querySelector('[data-pay-after]');
    const saveBtn = root.querySelector('[data-pay-save]');
    const savedPanel = root.querySelector('[data-pay-saved]');
    const formPanel = root.querySelector('[data-pay-form]');
    const anotherBtn = root.querySelector('[data-pay-another]');
    const receiptSheet = root.querySelector('[data-receipt-sheet]');
    const cancelToggle = root.querySelector('[data-receipt-cancel-toggle]');
    const refundToggle = root.querySelector('[data-receipt-refund-toggle]');
    const cancelNoteBox = root.querySelector('[data-receipt-cancel-box]');
    const recBadge = root.querySelector('[data-rec-badge]');
    const recDesc = root.querySelector('[data-rec-desc]');
    const recAmt = root.querySelector('[data-rec-amt]');
    const recTotals = root.querySelector('[data-rec-totals]');
    const duesRoot = document.querySelector('[data-demo="dues-demo"]') || root;
    const remindCheckBtn = duesRoot.querySelector('[data-dues-check]');
    const remindStep2 = duesRoot.querySelector('[data-dues-step2]');
    const remindSendBtn = duesRoot.querySelector('[data-dues-send]');

    const METHOD_NAMES = { cash: 'Cash', upi: 'UPI', bank: 'Bank', other: 'Other' };

    function updatePreview() {
      const isRefund = Boolean(refundToggle?.checked);
      const maxAllowed = isRefund ? paidBefore : balance;
      const rawVal = Math.max(0, Math.min(maxAllowed, Number(amtInput?.value || 0)));
      const rem = Math.max(0, balance - Math.min(balance, rawVal));
      const previewAmt = rawVal > 0 ? rawVal : isRefund ? 1000 : 2000;
      if (afterEl) afterEl.textContent = M.formatINR(rem);
      if (recBadge) {
        recBadge.textContent = isRefund ? 'REFUND RECEIPT' : 'RECEIPT';
        recBadge.className = isRefund ? 'badge badge-solid-red' : 'badge badge-black';
      }
      if (recDesc) recDesc.textContent = isRefund ? `Refund · ${methodLabel}` : `Fee payment · ${methodLabel}`;
      if (recAmt) recAmt.textContent = M.formatINR(previewAmt);
      if (recTotals) {
        const afterPaid = isRefund ? Math.max(0, paidBefore - previewAmt) : paidBefore + rawVal;
        const afterBal = totalFee - afterPaid;
        recTotals.textContent = `Total ${M.formatINR(totalFee)} · Paid ${M.formatINR(afterPaid)} · Balance ${M.formatINR(afterBal)}`;
      }
    }

    halfBtn?.addEventListener('click', () => {
      if (amtInput) amtInput.value = String(balance / 2);
      updatePreview();
    });
    fullBtn?.addEventListener('click', () => {
      if (amtInput) amtInput.value = String(balance);
      updatePreview();
    });
    amtInput?.addEventListener('input', updatePreview);

    methodBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.getAttribute('data-pay-method') || 'cash';
        methodLabel = METHOD_NAMES[m] || 'Cash';
        methodBtns.forEach((b) => b.classList.toggle('active', b === btn));
        qrBox?.classList.toggle('hidden', m !== 'upi');
        updatePreview();
      });
    });

    saveBtn?.addEventListener('click', () => {
      const val = Number(amtInput?.value || 0);
      if (val <= 0 || val > balance) {
        M.toast(`The amount is more than the balance of ${M.formatINR(balance)}. Enter ${M.formatINR(balance)} or less.`, { tone: 'error' });
        return;
      }
      formPanel?.classList.add('hidden');
      savedPanel?.classList.remove('hidden');
      updatePreview();
      M.toast(`Receipt PLK-R-000146 saved (${M.formatINR(val)})! Malayalam WhatsApp + A5 PDF queued.`);
    });

    anotherBtn?.addEventListener('click', () => {
      savedPanel?.classList.add('hidden');
      formPanel?.classList.remove('hidden');
    });

    cancelToggle?.addEventListener('change', () => {
      const on = Boolean(cancelToggle.checked);
      receiptSheet?.classList.toggle('cancelled', on);
      cancelNoteBox?.classList.toggle('hidden', !on);
    });
    refundToggle?.addEventListener('change', updatePreview);

    remindCheckBtn?.addEventListener('click', () => {
      remindStep2?.classList.remove('hidden');
    });
    remindSendBtn?.addEventListener('click', () => {
      remindStep2?.classList.add('hidden');
      M.toast('14 reminders queued (3 skipped: already reminded today / Do not message).');
    });
    updatePreview();
  }

  /* ==================== 07 · WHATSAPP GROUPS DEMO ==================== */
  function initGroupsDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="groups-demo"]');
    if (!root) return;

    const placeBtn = root.querySelector('[data-grp-place]');
    const bringBtn = root.querySelector('[data-grp-bring]');
    const bringDryBox = root.querySelector('[data-grp-bring-dry]');
    const bringConfirmBtn = root.querySelector('[data-grp-bring-confirm]');
    const checkBtn = root.querySelector('[data-grp-check]');
    const fixGenderBtn = root.querySelector('[data-grp-fix-gender]');
    const resetBtn = root.querySelector('[data-grp-reset]');
    const toAddCount = root.querySelector('[data-grp-toadd-count]');
    const inGrpCount = root.querySelector('[data-grp-ingrp-count]');
    const waitingRow = root.querySelector('[data-grp-waiting-row]');
    const rahulChip = root.querySelector('[data-grp-rahul-chip]');
    const anuRow = root.querySelector('[data-grp-anu-row]');

    placeBtn?.addEventListener('click', () => {
      waitingRow?.classList.remove('hidden');
      if (toAddCount) toAddCount.textContent = '3';
      M.toast('1 placed in Pulikkal Boys Dec 2026: 1 Link sent (or Needs adding by staff if blocked).');
    });

    function runBring() {
      bringDryBox?.classList.add('hidden');
      if (rahulChip) {
        rahulChip.className = 'badge badge-blue';
        rahulChip.textContent = 'Link sent';
      }
      M.toast('2 links queued. (Direct adding is off for this number while adds/day = 0.)');
    }

    bringBtn?.addEventListener('click', () => {
      if (bringDryBox && bringDryBox.classList.contains('hidden')) {
        bringDryBox.classList.remove('hidden');
        M.toast('Dry run ready: 2 will be sent the link (Direct adding off). Nothing changed yet — press "Bring in 2" to send!');
      } else {
        runBring();
      }
    });
    bringConfirmBtn?.addEventListener('click', runBring);

    checkBtn?.addEventListener('click', () => {
      if (rahulChip) {
        rahulChip.className = 'badge badge-green';
        rahulChip.textContent = 'In group';
      }
      if (toAddCount) toAddCount.textContent = '1';
      if (inGrpCount) inGrpCount.textContent = '19';
      M.toast('Checked: 19 in the group, 1 still to add.');
    });

    fixGenderBtn?.addEventListener('click', () => {
      anuRow?.classList.add('hidden');
      M.toast('Moved Anu Nair to Pulikkal Girls Dec 2026! Red "Wrong group" mark cleared.');
    });

    resetBtn?.addEventListener('click', () => {
      waitingRow?.classList.add('hidden');
      bringDryBox?.classList.add('hidden');
      anuRow?.classList.remove('hidden');
      if (rahulChip) {
        rahulChip.className = 'badge badge-amber';
        rahulChip.textContent = 'To add';
      }
      if (toAddCount) toAddCount.textContent = '2';
      if (inGrpCount) inGrpCount.textContent = '18';
    });
  }

  /* ==================== 08 · ROAD SAFETY CLASS DEMO (D-143) ==================== */
  function initSafetyDemo() {
    const M = window.PulikkalManual;

    // Create dialog group toggle (D-143)
    const createRoot = document.querySelector('[data-demo="safety-create-demo"]');
    if (createRoot) {
      const grpChks = createRoot.querySelectorAll('[data-sc-grp-chk]');
      const warnBox = createRoot.querySelector('[data-sc-no-grp-warn]');
      const createBtn = createRoot.querySelector('[data-sc-create-btn]');

      function syncGrpWarn() {
        const ticked = [...grpChks].filter((c) => c.checked).length;
        warnBox?.classList.toggle('hidden', ticked > 0);
        return ticked;
      }
      grpChks.forEach((c) => c.addEventListener('change', syncGrpWarn));
      createBtn?.addEventListener('click', () => {
        const ticked = syncGrpWarn();
        M.toast(
          ticked > 0
            ? `Class created. 34 students invited. The groups are told: ${ticked} WhatsApp group(s) queued now + again at reminder!`
            : 'Class created. No WhatsApp message was queued (no group ticked).',
        );
      });
      syncGrpWarn();
    }

    const root = document.querySelector('[data-demo="safety-demo"]');
    if (!root) return;

    const markAllBtn = root.querySelector('[data-saf-all]');
    const saveBtn = root.querySelector('[data-saf-save]');
    const nextClassBtn = root.querySelector('[data-saf-next]');
    const statusBadge = root.querySelector('[data-saf-status]');
    const countsEl = root.querySelector('[data-saf-counts]');
    const beforeDayChk = root.querySelector('[data-saf-before-day]');
    const earlyBanner = root.querySelector('[data-saf-early-banner]');
    const copyBtn = root.querySelector('[data-saf-copy]');
    const markSentBtn = root.querySelector('[data-saf-mark-sent]');
    const failedCard = root.querySelector('[data-saf-failed-card]');

    function updateCounts() {
      let present = 0;
      let absent = 0;
      let invited = 0;
      root.querySelectorAll('[data-saf-row]:not(.hidden)').forEach((row) => {
        const st = row.getAttribute('data-state') || 'invited';
        if (st === 'present') present += 1;
        else if (st === 'absent') absent += 1;
        else invited += 1;
      });
      if (countsEl) countsEl.textContent = `Invited ${invited} · Present ${present} · Absent ${absent}`;
      return { invited, present, absent };
    }

    function syncBeforeDay() {
      const locked = Boolean(beforeDayChk?.checked);
      earlyBanner?.classList.toggle('hidden', !locked);
      root.querySelectorAll('[data-saf-pick]').forEach((b) => {
        b.disabled = locked;
      });
      if (markAllBtn) markAllBtn.disabled = locked;
      if (saveBtn) saveBtn.disabled = locked;
    }

    beforeDayChk?.addEventListener('change', syncBeforeDay);

    root.querySelectorAll('[data-saf-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('[data-saf-row]');
        const val = btn.getAttribute('data-saf-pick');
        row?.setAttribute('data-state', val || 'invited');
        row?.querySelectorAll('[data-saf-pick]').forEach((b) => b.classList.toggle('active', b === btn));
        updateCounts();
      });
    });

    root.querySelectorAll('[data-saf-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('[data-saf-row]');
        const st = row?.getAttribute('data-state') || 'invited';
        if (st !== 'invited') {
          M.toast('INVITEE_MARKED: This student is already marked. Change the mark instead.', { tone: 'error' });
          return;
        }
        row?.classList.add('hidden');
        updateCounts();
        M.toast('Removed invitee from this class.');
      });
    });

    markAllBtn?.addEventListener('click', () => {
      root.querySelectorAll('[data-saf-row]:not(.hidden)').forEach((row) => {
        row.setAttribute('data-state', 'present');
        row.querySelectorAll('[data-saf-pick]').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-saf-pick') === 'present');
        });
      });
      updateCounts();
    });

    saveBtn?.addEventListener('click', () => {
      const { invited } = updateCounts();
      if (invited === 0 && statusBadge) {
        statusBadge.className = 'badge badge-green';
        statusBadge.textContent = 'Done';
        M.toast('Attendance saved. Nobody left as invited — class status is now Done!');
      } else {
        M.toast(`Attendance saved. (${invited} student(s) still unmarked, so status stays Scheduled.)`);
      }
    });

    nextClassBtn?.addEventListener('click', () => {
      const absents = [...root.querySelectorAll('[data-saf-row]:not(.hidden)')].filter(
        (r) => r.getAttribute('data-state') !== 'present',
      ).length;
      M.toast(
        absents > 0
          ? `Next class created with ${absents} absent/unmarked student(s) & same WhatsApp groups linked!`
          : 'Everyone attended! No absent students left to invite.',
      );
    });

    copyBtn?.addEventListener('click', () => {
      M.toast('Message text copied. Paste it inside the WhatsApp group, then press Mark as sent.');
    });
    markSentBtn?.addEventListener('click', () => {
      failedCard?.classList.add('hidden');
      M.toast('Marked as sent by hand — removed from "Message did not reach".');
    });

    syncBeforeDay();
    updateCounts();
  }

  /* ==================== 09 · MONEY & PETROL DEMO ==================== */
  function initMoneyDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="money-demo"]');
    if (!root) return;

    const catSelect = root.querySelector('[data-txn-cat]');
    const petrolFields = root.querySelector('[data-petrol-fields]');
    const odoInput = root.querySelector('[data-txn-odo]');
    const odoWarn = root.querySelector('[data-odo-warn]');
    const saveBtn = root.querySelector('[data-txn-save]');
    const linkedBtn = root.querySelector('[data-linked-warn]');
    const catMgrBtn = root.querySelector('[data-cat-mgr-toggle]');
    const catMgrDrawer = root.querySelector('[data-cat-mgr-drawer]');

    M.registerTourAction('money-show-expenses', () => {
      root.querySelector('[data-tab="expenses"]')?.click();
    });

    catSelect?.addEventListener('change', () => {
      petrolFields?.classList.toggle('hidden', catSelect.value !== 'petrol');
    });

    odoInput?.addEventListener('input', () => {
      const v = Number(odoInput.value || 0);
      odoWarn?.classList.toggle('hidden', v >= 45280 || v === 0);
    });

    saveBtn?.addEventListener('click', () => {
      const isPetrol = catSelect?.value === 'petrol';
      M.toast(
        isPetrol
          ? 'Entry saved! Petrol ₹2,000 · 19.2 L (₹104.17/L) updated on Dashboard & Petrol report.'
          : 'Entry saved with compressed bill photo!',
      );
    });

    linkedBtn?.addEventListener('click', () => {
      M.toast('LINKED_ENTRY: This entry belongs to the vehicle log or to a paperwork job. Change it there.', {
        tone: 'warn',
      });
    });

    catMgrBtn?.addEventListener('click', () => {
      catMgrDrawer?.classList.toggle('hidden');
    });
  }

  /* ==================== 10 · PAPERWORK JOBS DEMO ==================== */
  function initPaperworkDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="paperwork-demo"]');
    if (!root) return;

    const STEPS = ['Received', 'Submitted at RTO', 'Finished', 'Delivered'];
    const STEP_BTN = ['Mark as submitted at RTO', 'Mark as finished', 'Mark as delivered'];
    let idx = 0;
    let paid = 1000;
    let cancelled = false;
    const agreed = 2500;
    const nodes = root.querySelectorAll('[data-job-node]');
    const advBtn = root.querySelector('[data-job-advance]');
    const payBtn = root.querySelector('[data-job-pay]');
    const cancelJobBtn = root.querySelector('[data-job-cancel]');
    const resetBtn = root.querySelector('[data-job-reset]');
    const paidEl = root.querySelector('[data-job-paid]');
    const balEl = root.querySelector('[data-job-bal]');
    const statusBadge = root.querySelector('[data-job-badge]');

    function render() {
      nodes.forEach((n, i) => {
        n.classList.remove('done', 'current');
        if (i < idx) n.classList.add('done');
        else if (i === idx) n.classList.add('current');
      });
      if (statusBadge) {
        statusBadge.textContent = cancelled ? 'Cancelled' : STEPS[idx];
        statusBadge.className = cancelled ? 'badge badge-red' : idx === 3 ? 'badge badge-green' : 'badge badge-blue';
      }
      if (advBtn) {
        advBtn.disabled = cancelled || idx >= STEPS.length - 1;
        advBtn.textContent = idx < STEPS.length - 1 ? STEP_BTN[idx] : 'Delivered ✓';
      }
      if (paidEl) paidEl.textContent = M.formatINR(paid);
      if (balEl) balEl.textContent = M.formatINR(cancelled ? 0 : agreed - paid);
      if (payBtn) payBtn.disabled = cancelled || paid >= agreed;
      if (cancelJobBtn) cancelJobBtn.classList.toggle('hidden', cancelled || idx === 3);
    }

    advBtn?.addEventListener('click', () => {
      if (!cancelled && idx < STEPS.length - 1) {
        idx += 1;
        render();
        M.toast(`Marked as ${STEPS[idx]}.`);
      }
    });

    payBtn?.addEventListener('click', () => {
      const rem = agreed - paid;
      if (cancelled || rem <= 0) return;
      paid += rem;
      render();
      M.toast(`${M.formatINR(rem)} received. Balance ₹0. Recorded in Money → Other income (Paperwork).`);
    });

    cancelJobBtn?.addEventListener('click', () => {
      cancelled = true;
      render();
      M.toast('Job cancelled. Payments stay as they are — cancel a payment only if money is given back.', {
        tone: 'warn',
      });
    });

    resetBtn?.addEventListener('click', () => {
      idx = 0;
      paid = 1000;
      cancelled = false;
      render();
    });
    render();
  }

  /* ==================== 11 · STAFF & SALARY DEMO ==================== */
  function initStaffDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="staff-demo"]');
    if (!root) return;

    const kindBtns = root.querySelectorAll('[data-sal-kind]');
    const amtInput = root.querySelector('[data-sal-amount]');
    const warnBox = root.querySelector('[data-sal-warn]');
    const saveBtn = root.querySelector('[data-sal-save]');
    const roleToggle = root.querySelector('[data-perm-role-toggle]');
    const permSwitches = root.querySelectorAll('[data-perm-sw]');
    const permNote = root.querySelector('[data-perm-note]');
    let kind = 'salary';
    const pending = 12000;

    function checkWarn() {
      const v = Number(amtInput?.value || 0);
      // BR-SAL-04: BOTH salary and advance trigger SALARY_EXCEEDS_PAYABLE; bonus never does!
      warnBox?.classList.toggle('hidden', !((kind === 'salary' || kind === 'advance') && v > pending));
    }

    kindBtns.forEach((b) => {
      b.addEventListener('click', () => {
        kind = b.getAttribute('data-sal-kind') || 'salary';
        kindBtns.forEach((x) => x.classList.toggle('active', x === b));
        if (amtInput) amtInput.value = kind === 'salary' ? String(pending) : '';
        checkWarn();
      });
    });
    amtInput?.addEventListener('input', checkWarn);
    saveBtn?.addEventListener('click', () => {
      const v = Number(amtInput?.value || 0);
      M.toast(`${kind.charAt(0).toUpperCase() + kind.slice(1)} of ${M.formatINR(v)} saved for Arun.`);
    });

    roleToggle?.addEventListener('change', () => {
      const isOwner = roleToggle.checked;
      permSwitches.forEach((sw) => {
        sw.disabled = !isOwner;
      });
      if (permNote) {
        permNote.textContent = isOwner
          ? 'Super Admin view: all 5 switches are live and audited.'
          : 'Branch Staff view: read-only ("Only the owner changes these.").';
      }
    });
  }

  /* ==================== 12 · WHATSAPP LOG & 12 TEMPLATES DEMO ==================== */
  function initWaLogAndTemplates() {
    const M = window.PulikkalManual;
    const tplRoot = document.querySelector('[data-demo="wa-templates"]');
    if (tplRoot) {
      const listEl = tplRoot.querySelector('[data-tpl-list]');
      const titleEl = tplRoot.querySelector('[data-tpl-title]');
      const whenEl = tplRoot.querySelector('[data-tpl-when]');
      const prioEl = tplRoot.querySelector('[data-tpl-prio]');
      const varsEl = tplRoot.querySelector('[data-tpl-vars]');
      const bodyEl = tplRoot.querySelector('[data-tpl-body]');
      const headSubEl = tplRoot.querySelector('[data-tpl-head-sub]');
      const pdfCard = tplRoot.querySelector('[data-tpl-pdf]');
      const pdfName = tplRoot.querySelector('[data-tpl-pdf-name]');

      function selectTpl(t) {
        listEl?.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-kind') === t.kind);
        });
        if (titleEl) titleEl.textContent = t.label;
        if (whenEl) whenEl.textContent = t.when;
        if (prioEl) prioEl.textContent = t.priority;
        if (bodyEl) bodyEl.textContent = t.body;
        if (headSubEl) {
          headSubEl.textContent = t.isGroup
            ? 'Group Chat Preview · Pulikkal Boys Dec 2026 (D-143)'
            : 'WhatsApp Preview (Sample: Rahul Kumar)';
        }
        if (varsEl) {
          varsEl.textContent = '';
          (t.vars || []).forEach((v) => {
            varsEl.appendChild(M.el('span', { className: 'badge badge-gray', text: v }));
          });
        }
        if (pdfCard) pdfCard.classList.toggle('hidden', !t.hasPdf);
        if (pdfName && t.pdfName) pdfName.textContent = t.pdfName;
      }

      if (listEl) {
        listEl.textContent = '';
        WA_TEMPLATES.forEach((t) => {
          const btn = M.el('button', {
            type: 'button',
            className: 'seg-btn',
            'data-kind': t.kind,
            text: t.label,
            onClick: () => selectTpl(t),
          });
          listEl.appendChild(btn);
        });
        selectTpl(WA_TEMPLATES[1]); // Start on Payment received (shows PDF bubble!)
      }
    }

    const logRoot = document.querySelector('[data-demo="wa-log"]');
    if (logRoot) {
      const filterBtns = logRoot.querySelectorAll('[data-wa-filter]');
      const rows = logRoot.querySelectorAll('[data-wa-row]');
      const annBtn = logRoot.querySelector('[data-ann-toggle]');
      const annPanel = logRoot.querySelector('[data-ann-panel]');
      const annText = logRoot.querySelector('[data-ann-text]');
      const annCount = logRoot.querySelector('[data-ann-count]');
      const annCheck = logRoot.querySelector('[data-ann-check]');
      const annDry = logRoot.querySelector('[data-ann-dry]');

      M.registerTourAction('walog-show-all', () => {
        logRoot.querySelector('[data-wa-filter="all"]')?.click();
      });

      filterBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const st = btn.getAttribute('data-wa-filter');
          filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
          rows.forEach((r) => {
            r.classList.toggle('hidden', st !== 'all' && r.getAttribute('data-wa-row') !== st);
          });
        });
      });

      logRoot.querySelectorAll('[data-wa-mark-sent]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const badge = btn.closest('tr')?.querySelector('[data-wa-badge]');
          if (badge) {
            badge.className = 'badge badge-green';
            badge.textContent = 'Sent by hand';
          }
          M.toast('Marked as Sent by hand — removed from pending queue.');
        });
      });

      annBtn?.addEventListener('click', () => annPanel?.classList.toggle('hidden'));
      annText?.addEventListener('input', () => {
        if (annCount) annCount.textContent = `${annText.value.length} of 1,000`;
      });
      annCheck?.addEventListener('click', () => annDry?.classList.remove('hidden'));
    }
  }

  /* ==================== 13 · 15 REPORTS & SETTINGS DEMO ==================== */
  function initReportsDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="reports-demo"]');
    if (root) {
      const REPORTS = [
        { kind: 'collections', title: 'Collections', filter: 'Method', cols: 'Date, Receipt no., Student, Type, Method, Amount' },
        { kind: 'dues', title: 'Dues (No date range)', filter: 'Group, Category (no dates)', cols: 'Student, Code, Test date, Fee, Paid, Balance', noDates: true },
        { kind: 'income-statement', title: 'Income and expenses', filter: '—', cols: 'Month, Fee income, Other income, Expenses, Net' },
        { kind: 'expenses', title: 'Expenses', filter: 'Category', cols: 'Date, Category, Note, Method, Amount' },
        { kind: 'salary', title: 'Salary', filter: 'Staff member', cols: 'Staff, Month, Payable, Paid, Pending, Bonus' },
        { kind: 'petrol', title: 'Petrol', filter: 'Vehicle', cols: 'Vehicle, Entries, Litres, Amount, Km, Cost/km' },
        { kind: 'students', title: 'Enrolments', filter: 'Category', cols: 'Joined, Code, Student, Type, Class, Fee, Paid' },
        { kind: 'classes', title: 'Classes', filter: 'Instructor', cols: 'Instructor, Completed, Reduced, Corrections, Net' },
        { kind: 'voids', title: 'Cancelled entries', filter: '—', cols: 'Date, Kind, Reference, Amount, Cancelled by, Reason' },
        { kind: 'messages', title: 'WhatsApp messages', filter: '—', cols: 'Template type, Sent, Sent by hand, Failed, Expired' },
        { kind: 'safety-attendance', title: 'Road Safety attendance', filter: '—', cols: 'Date, Class name, Invited, Present, Absent' },
        { kind: 'other-income', title: 'Other income', filter: 'Category', cols: 'Date, Category, Source (Paperwork etc.), Method, Amount' },
        { kind: 'vehicle-log', title: 'Vehicle log', filter: 'Vehicle, Driver', cols: 'Date, Vehicle, Driver, Start–End km, Km, Fuel, Other, Total' },
        { kind: 'driver-expense', title: 'Driver expense', filter: 'Vehicle, Driver', cols: 'Driver, Vehicle, Entries, Km, Fuel, Other, Total' },
        { kind: 'paperwork', title: 'Paperwork', filter: '—', cols: 'Received, Customer, Vehicle, Kind, Agreed, Paid, Balance, Status' },
      ];
      const grid = root.querySelector('[data-rep-grid]');
      const detailTitle = root.querySelector('[data-rep-title]');
      const detailFilter = root.querySelector('[data-rep-filter]');
      const detailCols = root.querySelector('[data-rep-cols]');
      const detailFile = root.querySelector('[data-rep-file]');
      const detailHeading = root.querySelector('[data-rep-heading]');
      const rangeSel = root.querySelector('[data-rep-range]');
      const periodBadge = root.querySelector('[data-rep-period-badge]');
      const xlsxBtn = root.querySelector('[data-rep-xlsx-btn]');
      let current = REPORTS[0];

      function pick(r) {
        current = r;
        grid?.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-kind') === r.kind);
        });
        if (detailTitle) detailTitle.textContent = r.title;
        if (detailFilter) detailFilter.textContent = r.filter;
        if (detailCols) detailCols.textContent = r.cols;
        if (rangeSel) rangeSel.disabled = Boolean(r.noDates);
        if (periodBadge) {
          periodBadge.textContent = r.noDates
            ? 'No period dialog — downloads live "As on today"'
            : 'Excel period: Month / Whole year';
        }
        if (detailFile) {
          detailFile.textContent = r.noDates
            ? 'pulikkal-dues-2026-12-20-to-2026-12-20.xlsx'
            : `pulikkal-${r.kind}-2026-12-01-to-2026-12-31.xlsx`;
        }
        if (detailHeading) {
          const cleanTitle = r.title.replace(' (No date range)', '');
          const period = r.noDates ? 'As on 20 Dec 2026' : 'December 2026';
          detailHeading.textContent = `Pulikkal Motor Driving School — Pulikkal — ${cleanTitle} — ${period}`;
        }
      }

      xlsxBtn?.addEventListener('click', () => {
        M.toast(
          current.noDates
            ? 'Saved pulikkal-dues-2026-12-20-to-2026-12-20.xlsx (As on 20 Dec 2026, no period dialog!).'
            : `Saved pulikkal-${current.kind}-2026-12-01-to-2026-12-31.xlsx with frozen headers & bold Total row!`,
        );
      });

      if (grid) {
        grid.textContent = '';
        REPORTS.forEach((r) => {
          grid.appendChild(
            M.el('button', {
              type: 'button',
              className: 'seg-btn',
              'data-kind': r.kind,
              text: r.title,
              onClick: () => pick(r),
            }),
          );
        });
        pick(REPORTS[0]);
      }
    }

    // Settings UPI QR interactive toggle
    const setRoot = document.querySelector('[data-demo="settings-demo"]');
    if (setRoot) {
      const qrStatus = setRoot.querySelector('[data-set-qr-status]');
      const qrText = setRoot.querySelector('[data-set-qr-text]');
      const qrUpload = setRoot.querySelector('[data-set-qr-upload]');
      const qrRemove = setRoot.querySelector('[data-set-qr-remove]');

      qrRemove?.addEventListener('click', () => {
        if (qrStatus) {
          qrStatus.textContent = 'No QR set';
          qrStatus.className = 'badge badge-gray';
        }
        if (qrText) qrText.textContent = 'No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI.';
        if (qrUpload) qrUpload.textContent = 'Upload';
        qrRemove.classList.add('hidden');
        M.toast('UPI QR removed. It will no longer appear when UPI is chosen.', { tone: 'warn' });
      });

      qrUpload?.addEventListener('click', () => {
        if (qrStatus) {
          qrStatus.textContent = 'QR Uploaded';
          qrStatus.className = 'badge badge-green';
        }
        if (qrText) qrText.textContent = 'Shown automatically on Payment Form & Instructor Take Payment when UPI is chosen. JPG/PNG/WebP up to 5 MB.';
        if (qrUpload) qrUpload.textContent = 'Replace';
        qrRemove?.classList.remove('hidden');
        M.toast('UPI QR saved! Compressed to ≤ 1600 px JPEG.');
      });
    }
  }

  /* ==================== 14 · ANIMATED WHATSAPP PIPELINE & ESTIMATE ==================== */
  function initWaPipelineDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="wa-pipeline"]');
    if (!root) return;

    const SCENARIOS = {
      payment_night: {
        steps: [
          '1. Payment + Audit + Outbox row saved together in ONE db.batch().',
          '2. enqueue() writes dedupe_key = pay:{uid} with attachment_kind = receipt.',
          '3. Priority P1 jumps ahead of reminders and announcements.',
          '4. 11:15 PM is outside 8 AM–9 PM, BUT money receipts send at ANY HOUR (D-137)!',
          '5. Gateway (VPS or Render) pulls job via outbound HTTPS (EP-GW-01).',
          '6. Gateway fetches app A5 Receipt PDF (EP-GW-05, D-138; English PDF fallback if missing).',
          '7. Student phone receives Receipt-PLK-R-000042.pdf + Malayalam caption! ✓✓',
        ],
        blockedAt: -1,
      },
      enrol_evening: {
        steps: [
          '1. Student + Group placement + Welcome saved in ONE db.batch().',
          '2. enqueue() writes dedupe_key = welcome:{uid} (zero duplicate ever).',
          '3. Priority P2 queued in branch wa_outbox.',
          '4. 10:00 PM is outside 8 AM–9 PM — Welcome WAITS safely with "Sends at 8:00 AM"!',
          '5. At 8:00 AM IST, Gateway pulls job respecting 30/hr & 150/day caps.',
          '6. Random 10–30 second human-like gap applied before sending.',
          '7. Student receives Malayalam Welcome + MVD LEADS practice app link! ✓✓',
        ],
        blockedAt: 3,
      },
      safety_group: {
        steps: [
          '1. Staff create Road Safety Class & tick Boys + Girls WhatsApp groups (D-143).',
          '2. enqueue() queues 1 group-chat row per ticked group (picked students get NO WA).',
          '3. Priority P3 expires at class start time so stale notices never go late.',
          '4. Respects 8 AM–9 PM sending hours, caps, and gap.',
          '5. Gateway resolves each pasted group invite code via Baileys.',
          '6. Posts "എല്ലാവർക്കും നമസ്കാരം…" once inside each group chat!',
          '7. Scheduler posts again at each reminder time (default: 1 day before at 6 PM)! ✓✓',
        ],
        blockedAt: -1,
      },
      group_refused: {
        steps: [
          '1. Student placed in Pulikkal Boys Dec 2026 (enrol_date match).',
          '2. add_member job queued (P2, 24 h lifetime, max 1 attempt/day per student).',
          '3. Gateway checks onWhatsApp & verifies sender is group admin.',
          '4. Student privacy blocks direct add → Gateway returns ADD_REFUSED.',
          '5. Failure does NOT count toward 5-failure auto-pause!',
          '6. System automatically queues Malayalam group_invite with invite link!',
          '7. Student receives join link on WhatsApp and taps to join! ✓✓',
        ],
        blockedAt: 3,
      },
      auto_pause: {
        steps: [
          '1. Outbox holds waiting messages for Pulikkal Main SIM.',
          '2. Gateway pulls batch and attempts delivery via Baileys.',
          '3. WhatsApp rejects 5 sends in a row (consecutive_failures reaches 5, BR-WA-36).',
          '4. Sender AUTOMATICALLY pauses (reason: failures) to protect SIM from ban!',
          '5. WA_PAUSED alert shows for Branch Staff & Owner (Android push fires to Branch Staff only).',
          '6. Office work continues unaffected — staff use Open in WhatsApp for urgent items.',
          '7. Owner fixes issue & taps Resume (resets consecutive failure counter to 0)! ✓',
        ],
        blockedAt: 3,
      },
      wa_offline: {
        steps: [
          '1. Staff records ₹5,000 payment — SAVES IMMEDIATELY even with WhatsApp down!',
          '2. Receipt number PLK-R-000148 created; student balance updates at once.',
          '3. Outbox row stays safely in "Waiting" status (never lost).',
          '4. Dashboard shows WA_DISCONNECTED + Branch Staff get Android push.',
          '5. Need it sent right now? Press "Open in WhatsApp" → send → "Mark as sent".',
          '6. Otherwise, once Staff/Owner reconnects QR, all waiting messages drain cleanly.',
          '7. Zero lost payments, zero duplicate sends (journal.sqlite protects!). ✓✓',
        ],
        blockedAt: 3,
      },
    };

    const nodes = [...root.querySelectorAll('[data-pipe-node]')];
    const logEl = root.querySelector('[data-pipe-log]');
    const runBtn = root.querySelector('[data-pipe-run]');
    const scBtns = root.querySelectorAll('[data-pipe-sc]');
    let currentKey = 'payment_night';
    let timer = null;

    function clearTimer() {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function runScenario(key) {
      clearTimer();
      currentKey = key;
      const sc = SCENARIOS[key];
      if (!sc) return;
      scBtns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-pipe-sc') === key));
      nodes.forEach((n) => n.classList.remove('active', 'done', 'blocked'));
      let i = 0;

      function tick() {
        nodes.forEach((n, idx) => {
          n.classList.remove('active', 'done', 'blocked');
          if (idx < i) n.classList.add('done');
          else if (idx === i) n.classList.add(idx === sc.blockedAt ? 'blocked' : 'active');
        });
        if (logEl) logEl.textContent = sc.steps[i] || '';
        i += 1;
        if (i >= nodes.length) {
          clearTimer();
          window.setTimeout(() => {
            nodes.forEach((n) => {
              n.classList.remove('active', 'blocked');
              n.classList.add('done');
            });
          }, 900);
        }
      }

      tick();
      timer = window.setInterval(tick, 1250);
    }

    scBtns.forEach((btn) => {
      btn.addEventListener('click', () => runScenario(btn.getAttribute('data-pipe-sc') || 'payment_night'));
    });
    runBtn?.addEventListener('click', () => runScenario(currentKey));

    // Exact docs/06 §7.1 Estimate Calculator (with min/max gap + 13h sending window cap!)
    const countIn = root.querySelector('[data-est-count]');
    const hrIn = root.querySelector('[data-est-hr]');
    const dayIn = root.querySelector('[data-est-day]');
    const gapMinIn = root.querySelector('[data-est-gap-min]');
    const gapMaxIn = root.querySelector('[data-est-gap-max]');
    const outEl = root.querySelector('[data-est-output]');

    function calcEstimate() {
      const count = Math.max(1, Number(countIn?.value || 60));
      const perHr = Math.max(1, Number(hrIn?.value || 30));
      const perDay = Math.max(1, Number(dayIn?.value || 150));
      const gMin = Math.max(3, Number(gapMinIn?.value || 10));
      const gMax = Math.max(gMin, Number(gapMaxIn?.value || 30));
      const avgGap = (gMin + gMax) / 2;
      const effHr = Math.max(1, Math.min(perHr, Math.floor(3600 / avgGap)));
      // Default sending window: 08:00–21:00 = 13 hours/day (11 hours remaining if starting 10:00 AM)
      const windowHours = 11; // From 10:00 AM to 9:00 PM IST
      const todayCap = Math.min(perDay, effHr * windowHours);
      const spills = count > todayCap;
      if (outEl) {
        if (spills) {
          const rem = count - todayCap;
          const nextMins = Math.ceil((rem / effHr) * 60);
          outEl.textContent =
            `Effective rate: ${effHr}/hr (avg gap ${avgGap}s). Starting 10:00 AM, up to ${todayCap} send today (capped by ${perDay}/day & 9 PM window); ` +
            `remaining ${rem} continue tomorrow at 8:00 AM (~${Math.floor(nextMins / 60)} h ${nextMins % 60} min next day).`;
        } else {
          const mins = Math.ceil((count / effHr) * 60);
          const finishMin = 10 * 60 + mins;
          const fh = Math.floor(finishMin / 60);
          const fm = finishMin % 60;
          const ampm = fh >= 12 ? 'PM' : 'AM';
          const h12 = fh > 12 ? fh - 12 : fh;
          outEl.textContent =
            `Effective rate: ${effHr}/hr (avg gap ${avgGap}s). ${count} messages starting 10:00 AM → ` +
            `takes about ${Math.floor(mins / 60)} h ${mins % 60} min · finishes around ${h12}:${String(fm).padStart(2, '0')} ${ampm} today!`;
        }
      }
    }
    countIn?.addEventListener('input', calcEstimate);
    hrIn?.addEventListener('input', calcEstimate);
    dayIn?.addEventListener('input', calcEstimate);
    gapMinIn?.addEventListener('input', calcEstimate);
    gapMaxIn?.addEventListener('input', calcEstimate);
    calcEstimate();
    M.registerTourAction('wa-run-night', () => runScenario('payment_night'));
  }

  /* ==================== 15 · INSTRUCTOR DEMO ==================== */
  function initInstructorDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="instructor-demo"]');
    if (!root) return;

    let clsDone = 24;
    let clsTotal = 25;
    const balance = 4000;
    let pendingAmt = 0;
    let stage = 'Test scheduled';

    const circle = root.querySelector('[data-inst-ring]');
    const txt = root.querySelector('[data-inst-ring-txt]');
    const plusBtn = root.querySelector('[data-inst-plus]');
    const minusBtn = root.querySelector('[data-inst-minus]');
    const extraBtn = root.querySelector('[data-inst-extra]');
    const compBadge = root.querySelector('[data-inst-comp-badge]');
    const collectBtn = root.querySelector('[data-inst-collect]');
    const pendBadge = root.querySelector('[data-inst-pending-badge]');
    const enrolBtn = root.querySelector('[data-inst-enrol]');
    const waitList = root.querySelector('[data-inst-waiting-list]');
    const drawerToggle = root.querySelector('[data-inst-drawer-toggle]');
    const drawerPanel = root.querySelector('[data-inst-drawer]');
    const stageBtn = root.querySelector('[data-inst-stage-btn]');
    const stageLbl = root.querySelector('[data-inst-stage-lbl]');
    const minusReasonBox = root.querySelector('[data-inst-minus-box]');
    const minusReasonIn = root.querySelector('[data-inst-minus-reason]');
    const minusConfirmBtn = root.querySelector('[data-inst-minus-confirm]');

    const CIRC = 2 * Math.PI * 30;
    if (circle) circle.setAttribute('stroke-dasharray', String(CIRC));

    function render() {
      const full = clsDone >= clsTotal;
      if (circle) {
        circle.setAttribute('stroke-dashoffset', String(CIRC * (1 - clsDone / clsTotal)));
        circle.classList.toggle('complete', full);
      }
      if (txt) txt.textContent = `${clsDone}/${clsTotal}`;
      if (plusBtn) {
        plusBtn.classList.toggle('hidden', full);
        plusBtn.disabled = full;
      }
      if (extraBtn) extraBtn.classList.toggle('hidden', !full);
      if (compBadge) compBadge.classList.toggle('hidden', !full);
      if (minusBtn) minusBtn.disabled = clsDone <= 0;
      if (pendBadge) {
        pendBadge.classList.toggle('hidden', pendingAmt <= 0);
        pendBadge.textContent = `Pending approval · ${M.formatINR(pendingAmt)} sent`;
      }
      if (collectBtn) {
        const remainingCap = balance - pendingAmt;
        collectBtn.classList.toggle('hidden', remainingCap <= 0);
        if (remainingCap > 0) {
          collectBtn.textContent = `Take payment (${M.formatINR(Math.min(2000, remainingCap))} → Approval)`;
        }
      }
      if (stageLbl) stageLbl.textContent = stage;
    }

    plusBtn?.addEventListener('click', () => {
      if (clsDone >= clsTotal) return;
      clsDone += 1;
      render();
      M.toast(
        clsDone >= clsTotal
          ? `Rahul has completed all ${clsTotal} classes! Ring turns green and "+1 class" becomes "Add extra classes"!`
          : `Class ${clsDone} of ${clsTotal} saved for Rahul.`,
      );
    });

    extraBtn?.addEventListener('click', () => {
      clsTotal += 1;
      render();
      M.toast(`1 extra class added for Rahul. Fee +₹500. New total ${clsTotal} classes!`);
    });

    minusBtn?.addEventListener('click', () => {
      if (clsDone <= 0) return;
      if (minusReasonBox) {
        minusReasonBox.classList.remove('hidden');
        return;
      }
      clsDone -= 1;
      render();
      M.toast(`Reduced to ${clsDone} of ${clsTotal} (reason required).`, { tone: 'warn' });
    });

    minusConfirmBtn?.addEventListener('click', () => {
      const r = (minusReasonIn?.value || '').trim();
      if (r.length < 5) {
        M.toast('Give a reason of at least 5 characters.', { tone: 'error' });
        return;
      }
      clsDone = Math.max(0, clsDone - 1);
      minusReasonBox?.classList.add('hidden');
      render();
      M.toast(`Reduced to ${clsDone} of ${clsTotal}. Reason recorded in timeline.`, { tone: 'warn' });
    });

    collectBtn?.addEventListener('click', () => {
      const rem = balance - pendingAmt;
      if (rem <= 0) return;
      const take = Math.min(2000, rem);
      pendingAmt += take;
      render();
      M.toast(
        `Sent for approval. ${M.formatINR(take)} from Rahul will count when the office approves it. (Remaining cap: ${M.formatINR(balance - pendingAmt)})`,
      );
    });

    enrolBtn?.addEventListener('click', () => {
      waitList?.classList.remove('hidden');
      M.toast('Meera Nair sent for approval. The office will check and add them. ₹2,000 waits for approval too.');
    });

    drawerToggle?.addEventListener('click', () => drawerPanel?.classList.toggle('hidden'));

    stageBtn?.addEventListener('click', () => {
      const prev = stage;
      stage = 'Test passed';
      render();
      M.toast('Test passed saved for Rahul.', {
        onUndo: () => {
          stage = prev;
          render();
          M.toast('Undone.');
        },
      });
    });

    render();
  }

  /* ==================== 16 · ADMIN / OWNER DEMO ==================== */
  function initAdminDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="admin-demo"]');
    if (!root) return;

    const pauseSwitch = root.querySelector('[data-admin-pause-all]');
    const senderBadges = root.querySelectorAll('[data-sender-badge]');
    const branchSel = root.querySelector('[data-branch-switcher]');
    const branchView = root.querySelector('[data-branch-view-label]');
    const resetPwBtn = root.querySelector('[data-admin-reset-pw]');
    const pwStateEl = root.querySelector('[data-admin-pw-state]');
    const lockedBadge = root.querySelector('[data-admin-locked-badge]');
    const auditBtn = root.querySelector('[data-audit-toggle]');
    const auditDiff = root.querySelector('[data-audit-diff]');

    pauseSwitch?.addEventListener('change', () => {
      const paused = Boolean(pauseSwitch.checked);
      senderBadges.forEach((b) => {
        b.className = paused ? 'badge badge-amber' : 'badge badge-wa';
        b.textContent = paused ? 'Paused by you' : 'Connected';
      });
      M.toast(paused ? 'All sending paused. Messages wait safely.' : 'Sending resumed!', {
        tone: paused ? 'warn' : 'success',
      });
    });

    branchSel?.addEventListener('change', () => {
      if (branchView) branchView.textContent = branchSel.options[branchSel.selectedIndex].text;
      M.toast('Query cache cleared before switching view — zero data mixing between branches!');
    });

    resetPwBtn?.addEventListener('click', () => {
      if (pwStateEl) pwStateEl.textContent = 'Starting password';
      lockedBadge?.classList.add('hidden');
      M.toast('Password reset for Arun K. Account unlocked, signed out everywhere, must choose own password at login (D-121).');
    });

    auditBtn?.addEventListener('click', () => {
      auditDiff?.classList.toggle('hidden');
    });

    // Live Group Name Pattern preview in SCR-WA-SETTINGS section
    const patInput = document.querySelector('[data-adm-pattern]');
    const patOut = document.querySelector('[data-adm-pattern-out]');
    function syncPattern() {
      if (!patInput || !patOut) return;
      const v = patInput.value || '{branch} {gender} {month} {year}';
      patOut.textContent = v
        .replace(/\{branch\}/g, 'Pulikkal')
        .replace(/\{gender\}/g, 'Boys')
        .replace(/\{month\}/g, 'Dec')
        .replace(/\{year\}/g, '2026');
    }
    patInput?.addEventListener('input', syncPattern);
    syncPattern();
  }

  /* ==================== 17 · VEHICLE IN-CHARGE DEMO ==================== */
  function initVehicleDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="vehicle-demo"]');
    if (!root) return;

    const VEHICLES = {
      KL10AB1234: { name: 'Swift LMV', fuel: 'Petrol', lastKm: 45280 },
      KL10CD5678: { name: 'Alto LMV', fuel: 'Petrol', lastKm: 61420 },
      KL10EF9012: { name: 'Bolero HMV', fuel: 'Diesel', lastKm: 88910 },
    };

    let selectedDate = 'Today';
    const loggedKeys = new Set();

    const dateBtns = root.querySelectorAll('[data-veh-date-btn]');
    const vehSel = root.querySelector('[data-veh-select]');
    const startIn = root.querySelector('[data-veh-start]');
    const endIn = root.querySelector('[data-veh-end]');
    const lastHint = root.querySelector('[data-veh-last-hint]');
    const kmOut = root.querySelector('[data-veh-km]');
    const fuelSw = root.querySelector('[data-veh-fuel-sw]');
    const fuelBox = root.querySelector('[data-veh-fuel-box]');
    const fuelBadge = root.querySelector('[data-veh-fuel-badge]');
    const fuelAmt = root.querySelector('[data-veh-fuel-amt]');
    const otherAmt = root.querySelector('[data-veh-other-amt]');
    const addExpBtn = root.querySelector('[data-veh-add-exp]');
    const extraExpList = root.querySelector('[data-veh-extra-list]');
    const totalOut = root.querySelector('[data-veh-total]');
    const mismatchWarn = root.querySelector('[data-veh-mismatch]');
    const saveBtn = root.querySelector('[data-veh-save]');
    const historyBody = root.querySelector('[data-veh-history]');

    dateBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDate = btn.getAttribute('data-veh-date-btn') || 'Today';
        dateBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    function sumOtherExpenses() {
      let sum = Math.max(0, Number(otherAmt?.value || 0));
      extraExpList?.querySelectorAll('[data-extra-exp-amt]').forEach((inp) => {
        sum += Math.max(0, Number(inp.value || 0));
      });
      return sum;
    }

    function loadVehicle() {
      const v = VEHICLES[vehSel?.value || 'KL10AB1234'];
      if (!v) return;
      if (startIn) startIn.value = String(v.lastKm);
      if (endIn) endIn.value = String(v.lastKm + 74);
      if (fuelBadge) fuelBadge.textContent = v.fuel;
      if (lastHint) lastHint.textContent = `Last entry: ${v.lastKm.toLocaleString('en-IN')} km on 19 Dec`;
      recalc();
    }

    function recalc() {
      const v = VEHICLES[vehSel?.value || 'KL10AB1234'];
      const s = Number(startIn?.value || 0);
      const e = Number(endIn?.value || 0);
      const km = Math.max(0, e - s);
      const f = fuelSw?.checked ? Math.max(0, Number(fuelAmt?.value || 0)) : 0;
      const o = sumOtherExpenses();
      if (kmOut) kmOut.textContent = `${km} km`;
      if (totalOut) totalOut.textContent = M.formatINR(f + o);
      mismatchWarn?.classList.toggle('hidden', !v || s === v.lastKm);
    }

    addExpBtn?.addEventListener('click', () => {
      if (!extraExpList) return;
      if (extraExpList.children.length >= 9) {
        M.toast('At most 10 other expenses per entry.', { tone: 'warn' });
        return;
      }
      const row = M.el('div', { className: 'row-wrap mt-2' }, [
        M.el('input', {
          type: 'number',
          className: 'field-input tabular',
          'data-extra-exp-amt': '1',
          value: '100',
          style: 'width: 96px',
          'aria-label': 'Extra expense amount',
          onInput: recalc,
        }),
        M.el('input', {
          className: 'field-input',
          value: 'Air & wash',
          style: 'flex: 1; min-width: 120px',
          'aria-label': 'What for',
        }),
        M.el('select', { className: 'field-select', style: 'width: 96px', 'aria-label': 'Expense method' }, [
          M.el('option', { text: 'Cash' }),
          M.el('option', { text: 'UPI' }),
          M.el('option', { text: 'Bank' }),
          M.el('option', { text: 'Other' }),
        ]),
        M.el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          text: 'Remove',
          onClick: () => {
            row.remove();
            recalc();
          },
        }),
      ]);
      extraExpList.appendChild(row);
      recalc();
    });

    vehSel?.addEventListener('change', loadVehicle);
    startIn?.addEventListener('input', recalc);
    endIn?.addEventListener('input', recalc);
    fuelSw?.addEventListener('change', () => {
      fuelBox?.classList.toggle('hidden', !fuelSw.checked);
      recalc();
    });
    fuelAmt?.addEventListener('input', recalc);
    otherAmt?.addEventListener('input', recalc);

    saveBtn?.addEventListener('click', () => {
      const code = vehSel?.value || 'KL10AB1234';
      const v = VEHICLES[code];
      const dupKey = `${code}:${selectedDate}`;
      if (loggedKeys.has(dupKey)) {
        M.toast('VEHICLE_LOG_EXISTS: This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong.', {
          tone: 'error',
        });
        return;
      }
      const s = Number(startIn?.value || 0);
      const e = Number(endIn?.value || 0);
      if (e < s) {
        M.toast('The end km cannot be less than the start km.', { tone: 'error' });
        return;
      }
      const f = fuelSw?.checked ? Math.max(0, Number(fuelAmt?.value || 0)) : 0;
      const o = sumOtherExpenses();
      const km = e - s;
      loggedKeys.add(dupKey);
      v.lastKm = e;
      if (historyBody) {
        const tr = M.el('tr', {}, [
          M.el('td', { text: selectedDate }),
          M.el('td', { text: `${v.name} (${code})` }),
          M.el('td', { className: 'num-col', text: `${km} km` }),
          M.el('td', { className: 'num-col', text: M.formatINR(f + o) }),
        ]);
        historyBody.prepend(tr);
      }
      M.toast(`Entry saved. ${km} km, ${M.formatINR(f + o)} (${selectedDate}). Counted in Staff Money → Vehicle log immediately!`);
    });
    loadVehicle();
  }

  /* ==================== 18 · QUICK REF CHECKLIST & QUIZ ==================== */
  function initQuickRefDemo() {
    const M = window.PulikkalManual;
    const root = document.querySelector('[data-demo="quick-ref"]');
    if (!root) return;

    const roleBtns = root.querySelectorAll('[data-qr-role]');
    const blocks = root.querySelectorAll('[data-qr-block]');
    roleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = btn.getAttribute('data-qr-role');
        roleBtns.forEach((b) => b.classList.toggle('active', b === btn));
        blocks.forEach((bl) => {
          bl.classList.toggle('hidden', r !== 'all' && bl.getAttribute('data-qr-block') !== r);
        });
      });
    });

    root.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.closest('[data-quiz-q]');
        const ok = btn.getAttribute('data-quiz-opt') === 'right';
        const fb = q?.querySelector('[data-quiz-fb]');
        q?.querySelectorAll('[data-quiz-opt]').forEach((b) => {
          b.classList.remove('btn-wa', 'btn-danger');
        });
        btn.classList.add(ok ? 'btn-wa' : 'btn-danger');
        if (fb) {
          fb.classList.remove('hidden');
          fb.textContent = ok
            ? `✓ Correct! ${btn.getAttribute('data-why') || ''}`
            : `✕ Not quite — ${btn.getAttribute('data-why') || 'try the other option.'}`;
          fb.className = `callout mt-2 ${ok ? 'callout-green' : 'callout-red'}`;
        }
        if (ok) M.toast('Right answer!');
      });
    });
  }

  window.initPulikkalDemos = function initPulikkalDemos() {
    initHubRoleFilter();
    initLoginDemo();
    initAndroidBackDemo();
    initDashboardDemo();
    initStudentsDemo();
    initProfileDemo();
    initPaymentsDemo();
    initGroupsDemo();
    initSafetyDemo();
    initMoneyDemo();
    initPaperworkDemo();
    initStaffDemo();
    initWaLogAndTemplates();
    initReportsDemo();
    initWaPipelineDemo();
    initInstructorDemo();
    initAdminDemo();
    initVehicleDemo();
    initQuickRefDemo();
  };
})();
