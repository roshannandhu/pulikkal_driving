/* Pulikkal Motor Driving School ERP — Smart Manual Core Engine
 * Works offline (file://) and online (/manual/). Zero external dependencies.
 */
(() => {
  'use strict';

  const CHAPTERS = [
    {
      id: 'index',
      num: '01',
      file: 'index.html',
      title: 'Welcome & Role Map',
      group: 'Start Here',
      role: 'all',
      screens: 'All 4 Roles · Two Branches',
      keywords:
        'start overview roles branches pulikkal branch2 pm2 isolation staff instructor owner super admin vehicle incharge',
    },
    {
      id: 'signin-and-apps',
      num: '02',
      file: 'signin-and-apps.html',
      title: 'Sign-In, Passwords & Apps',
      group: 'Start Here',
      role: 'all',
      screens: 'SCR-LOGIN · SCR-SHELL · Android & .exe',
      keywords:
        'login google sign in password user id 4 20 characters forgot reset password email 6-digit code otp starting password forced change android app hardware back windows exe handoff wrong_branch account_locked code_invalid offline error not found',
    },
    {
      id: 'staff-dashboard',
      num: '03',
      file: 'staff-dashboard.html',
      title: 'Dashboard, Navigation & Alerts',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-DASH · SCR-SHELL · Alerts',
      keywords:
        'dashboard home to approve pending students pending collections ctrl+k command menu search alerts bell gauge collection 6-month chart learner driving tests 7 days recent activity',
    },
    {
      id: 'staff-students',
      num: '04',
      file: 'staff-students.html',
      title: 'Students, Enrol, Past & Import',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-STUDENTS · FORM · PAST · IMPORT',
      keywords:
        'add student enrol learning licence only standard fee discount bulk selection set test date mark learners passed past students folders excel import opening figures csv xlsx',
    },
    {
      id: 'staff-student-profile',
      num: '05',
      file: 'staff-student-profile.html',
      title: 'Student Profile & Licence Steps',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-STUDENT-PROFILE',
      keywords:
        'student profile overview payments classes messages history +1 class +1 road +1 ground road ground h 8 track -1 extra classes progress ring licence step bar next step undo 10 seconds application number app_no_required discount refund archive restore delete student code reason',
    },
    {
      id: 'staff-payments',
      num: '06',
      file: 'staff-payments.html',
      title: 'Payments, Receipts & Dues',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-PAYMENTS · FORM · RECEIPT · DUES',
      keywords:
        'record payment part payment upi qr receipt a5 pdf download share print cancelled watermark void refund to approve instructor collection cash handover mark received dues remind bulk dry run',
    },
    {
      id: 'staff-groups',
      num: '07',
      file: 'staff-groups.html',
      title: 'WhatsApp Groups & Batches',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-GROUPS · SCR-GROUP-DETAIL',
      keywords:
        'batch period boys girls whatsapp group paste invite link place waiting students bring in not joined check who joined wrong group gender mismatch save contacts vcard vcf mark as added send link post in group',
    },
    {
      id: 'staff-safety',
      num: '08',
      file: 'staff-safety.html',
      title: 'Road Safety Class',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-SAFETY · SCR-SAFETY-DETAIL',
      keywords:
        'road safety class mandatory attendance present absent mark all present save attendance d-143 whatsapp groups message did not reach copy text mark as sent create next class cancel notify picked students attendance_too_early invitee_marked',
    },
    {
      id: 'staff-money',
      num: '09',
      file: 'staff-money.html',
      title: 'Money, Petrol & Vehicle Log',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-MONEY · SCR-TXN-FORM',
      keywords:
        'expenses petrol litres odometer other income vehicle log driver expense cost per km bill photo chooser categories linked entry cancel transaction',
    },
    {
      id: 'staff-paperwork',
      num: '10',
      file: 'staff-paperwork.html',
      title: 'Paperwork Jobs',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-JOBS · SCR-JOB-FORM',
      keywords:
        'paperwork jobs rc ownership transfer customer agreed fee received submitted at rto finished delivered take payment cancel job balance',
    },
    {
      id: 'staff-staff',
      num: '11',
      file: 'staff-staff.html',
      title: 'Staff & Salary',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-STAFF · SCR-STAFF-DETAIL',
      keywords:
        'staff salary advance bonus payable pending monthly ledger edit payable instructor switches permissions cash handed in',
    },
    {
      id: 'staff-whatsapp',
      num: '12',
      file: 'staff-whatsapp.html',
      title: 'WhatsApp Log & 12 Templates',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-WA-LOG · SCR-WA-TEMPLATES',
      keywords:
        'whatsapp messages log connect qr 8-digit pairing code status waiting sent failed expired retry open in whatsapp mark as sent announcement dry run malayalam templates receipt pdf preview',
    },
    {
      id: 'staff-reports-settings',
      num: '13',
      file: 'staff-reports-settings.html',
      title: '15 Reports & Branch Settings',
      group: 'Branch Staff',
      role: 'staff',
      screens: 'SCR-REPORTS · SCR-SETTINGS',
      keywords:
        'reports 15 kinds collections dues income statement expenses salary petrol enrolments classes voids messages safety attendance other income vehicle log driver expense paperwork csv excel xlsx print settings branch details class defaults licence classes fees upi qr vehicles paperwork kinds',
    },
    {
      id: 'whatsapp-automation',
      num: '14',
      file: 'whatsapp-automation.html',
      title: 'How WhatsApp Automation Works',
      group: 'Automation Deep Dive',
      role: 'wa',
      screens: 'Outbox · Limits · Gateway · Render/VPS',
      keywords:
        'whatsapp automation pipeline how it works batch outbox dedupe priority hourly daily cap 30 150 random gap 10 30 sending hours 8 am 9 pm night money receipts any hour auto pause 5 failures baileys gateway vps render encrypted keys receipt pdf attachment estimate calculator anti ban warmup troubleshooting',
    },
    {
      id: 'instructor',
      num: '15',
      file: 'instructor.html',
      title: 'Instructor Guide',
      group: 'Other Roles',
      role: 'instructor',
      screens: 'SCR-DASH-INSTRUCTOR · SCR-MY-STUDENTS',
      keywords:
        'instructor home students all current branch students +1 class +1 road +1 ground road ground h 8 track -1 reason progress ring 25 classes extra classes take payment pending approval cash upi qr add student waiting for approval licence next step undo privacy cannot see',
    },
    {
      id: 'admin',
      num: '16',
      file: 'admin.html',
      title: 'Super Admin (Owner) Guide',
      group: 'Other Roles',
      role: 'admin',
      screens: 'SCR-ADMIN-* · WA Settings · Audit',
      keywords:
        'owner super admin overview both branches branch switcher pause all whatsapp kill switch branches hidden add branch users 4 roles starting password reset password locked whatsapp numbers limits warmup automation settings daily auto check templates copy audit log before after diff reconcile',
    },
    {
      id: 'vehicle-incharge',
      num: '17',
      file: 'vehicle-incharge.html',
      title: 'Vehicle In-charge Guide',
      group: 'Other Roles',
      role: 'vehicle',
      screens: 'SCR-VEHICLE-LOG',
      keywords:
        'vehicle incharge daily log today yesterday start km end km km run fuel petrol diesel litres station other expenses start_km_mismatch my entries isolation',
    },
    {
      id: 'quick-reference',
      num: '18',
      file: 'quick-reference.html',
      title: 'Quick Reference, Alerts & Quiz',
      group: 'Quick Reference',
      role: 'all',
      screens: '18 Alerts · Push · Checklists · Quiz',
      keywords:
        'quick reference cheat sheet duties matrix 18 alerts push notifications quiet hours 9 pm 7 am privacy counts only daily weekly month end checklist common mistakes error codes decoder quiz self check',
    },
  ];

  const DONE_KEY = 'pm.manual.done.v1';
  const MOTION_KEY = 'pm.manual.reduceMotion.v1';
  const NAV_STATE_KEY = 'pm.manual.nav.v1';
  const activeTourStoppers = [];

  function stopAllTours() {
    for (const stop of activeTourStoppers) {
      try {
        stop();
      } catch {
        // ignore
      }
    }
  }

  function isMotionReduced() {
    if (document.documentElement.classList.contains('reduce-motion')) return true;
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function getLogoSrc(size) {
    const assets = window.PULIKKAL_MANUAL_ASSETS;
    if (size === 128 && assets?.logo128) return assets.logo128;
    if (assets?.logo64) return assets.logo64;
    return size === 128 ? './assets/logo-128.webp' : './assets/logo-64.webp';
  }

  function parseManualHref(rawHref) {
    if (!rawHref) return null;
    const trimmed = rawHref.trim();
    if (
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('mailto:') ||
      trimmed.startsWith('tel:') ||
      trimmed.startsWith('javascript:')
    ) {
      return null;
    }
    if (trimmed.startsWith('#')) {
      return { chapterId: null, anchor: trimmed.slice(1) };
    }
    const [pathPart, hashPart] = trimmed.split('#');
    const cleanFile = pathPart.replace(/^\.\//, '');
    const match = CHAPTERS.find((c) => c.file === cleanFile);
    if (!match) return null;
    return { chapterId: match.id, anchor: hashPart || '' };
  }

  function parseSingleFileHash() {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw) return { chapterId: 'index', anchor: '' };
    const slash = raw.indexOf('/');
    const first = slash >= 0 ? raw.slice(0, slash) : raw;
    const rest = slash >= 0 ? raw.slice(slash + 1) : '';
    const byId = CHAPTERS.find((c) => c.id === first);
    if (byId) return { chapterId: byId.id, anchor: rest };
    // Fallback: if hash matches a section ID inside one of the chapters, locate its chapter
    const elById = document.getElementById(first);
    const parentChapter = elById?.closest('.manual-chapter-view')?.getAttribute('data-chapter-id');
    if (parentChapter) return { chapterId: parentChapter, anchor: first };
    return { chapterId: 'index', anchor: '' };
  }

  function playEnterAnimation(target, dir) {
    if (!target) return;
    target.classList.remove(
      'page-enter-forward',
      'page-enter-back',
      'page-enter-fade',
      'page-leave-forward',
      'page-leave-back',
    );
    if (isMotionReduced()) return;
    const cls =
      dir === 'forward' ? 'page-enter-forward' : dir === 'back' ? 'page-enter-back' : 'page-enter-fade';
    // Force reflow so switching chapters back-to-back replays the animation reliably
    void target.offsetWidth;
    target.classList.add(cls);
    const cleanup = () => {
      target.classList.remove(cls);
      target.removeEventListener('animationend', cleanup);
    };
    target.addEventListener('animationend', cleanup);
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'className') node.className = String(v);
        else if (k === 'text') node.textContent = String(v);
        else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else {
          node.setAttribute(k, v === true ? '' : String(v));
        }
      }
    }
    if (children) {
      const list = Array.isArray(children) ? children : [children];
      for (const child of list) {
        if (child === null || child === undefined || child === false) continue;
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  function svgIcon(pathD) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'topbar-icon-svg');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', pathD);
    svg.appendChild(p);
    return svg;
  }

  function formatINR(rupees) {
    const n = Math.round(Number(rupees) || 0);
    const neg = n < 0;
    const formatted = Math.abs(n).toLocaleString('en-IN');
    return `${neg ? '−' : ''}₹${formatted}`;
  }

  function readDoneSet() {
    try {
      const raw = window.localStorage.getItem(DONE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed) : new Set();
    } catch {
      return new Set();
    }
  }

  function writeDoneSet(set) {
    try {
      window.localStorage.setItem(DONE_KEY, JSON.stringify([...set]));
    } catch {
      // Ignore storage errors in private browsing
    }
  }

  function getCurrentChapterId() {
    const attr = document.body.getAttribute('data-page');
    if (attr) return attr;
    const parts = window.location.pathname.split('/');
    const last = parts[parts.length - 1] || 'index.html';
    return last.replace(/\.html$/i, '') || 'index';
  }

  /* ======================== TOAST ENGINE ======================== */
  let toastStack = null;
  function ensureToastStack() {
    if (!toastStack) {
      toastStack = el('div', {
        className: 'manual-toast-stack',
        role: 'status',
        'aria-live': 'polite',
      });
      document.body.appendChild(toastStack);
    }
    return toastStack;
  }

  function showToast(message, opts) {
    const options = opts || {};
    const stack = ensureToastStack();
    const tone = options.tone || 'success';
    const toast = el('div', { className: `manual-toast ${tone}` }, [
      el('span', { text: message }),
    ]);
    if (typeof options.onUndo === 'function') {
      const undoBtn = el('button', {
        type: 'button',
        className: 'manual-toast-undo',
        text: 'Undo',
        onClick: () => {
          options.onUndo();
          toast.remove();
        },
      });
      toast.appendChild(undoBtn);
    }
    stack.appendChild(toast);
    const ms = options.duration || (options.onUndo ? 10000 : 4200);
    window.setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, ms);
  }

  /* ======================== SHELL RENDERING ======================== */
  function initShell() {
    const isSingleFile = document.body.getAttribute('data-single-file') === 'true';
    let currentId = isSingleFile ? parseSingleFileHash().chapterId : getCurrentChapterId();
    let currentIdx = Math.max(
      0,
      CHAPTERS.findIndex((c) => c.id === currentId),
    );
    let currentChapter = CHAPTERS[currentIdx] || CHAPTERS[0];
    currentId = currentChapter.id;
    const doneSet = readDoneSet();

    // Apply saved reduced-motion preference
    let reduceMotion = false;
    try {
      reduceMotion = window.localStorage.getItem(MOTION_KEY) === '1';
    } catch {
      reduceMotion = false;
    }
    if (reduceMotion) document.documentElement.classList.add('reduce-motion');

    // Reading progress bar
    const progressFill = el('div', { className: 'reading-progress-fill' });
    const progressBar = el('div', { className: 'reading-progress', 'aria-hidden': 'true' }, [
      progressFill,
    ]);
    document.body.prepend(progressBar);

    // Sidebar + backdrop
    const backdrop = el('div', { className: 'sidebar-backdrop' });
    const sidebar = el('aside', {
      className: 'manual-sidebar',
      id: 'manual-sidebar',
      'aria-label': 'Manual chapters',
    });

    function syncSidebarA11y() {
      const isDesktop = window.innerWidth >= 1024;
      const isOpen = sidebar.classList.contains('open');
      if (isDesktop || isOpen) {
        sidebar.removeAttribute('aria-hidden');
        sidebar.inert = false;
      } else {
        sidebar.setAttribute('aria-hidden', 'true');
        sidebar.inert = true;
      }
    }

    function setDrawer(open) {
      sidebar.classList.toggle('open', open);
      backdrop.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      syncSidebarA11y();
    }

    window.addEventListener('resize', syncSidebarA11y, { passive: true });

    backdrop.addEventListener('click', () => setDrawer(false));

    const closeBtn = el('button', {
      type: 'button',
      className: 'sidebar-close-btn',
      'aria-label': 'Close menu',
      text: '✕',
      onClick: () => setDrawer(false),
    });

    sidebar.appendChild(
      el('div', { className: 'sidebar-head' }, [
        el('div', { className: 'sidebar-head-brand' }, [
          el('img', {
            src: getLogoSrc(64),
            alt: 'Pulikkal Motor Driving School',
            width: 40,
            height: 40,
          }),
          el('div', { className: 'topbar-brand-text' }, [
            el('span', { className: 'topbar-brand-title', text: 'PULIKKAL MOTOR' }),
            el('span', {
              className: 'topbar-brand-sub',
              text: isSingleFile ? '1-File Offline Manual · 18 Guides' : 'Smart User Manual · 18 Guides',
            }),
          ]),
        ]),
        closeBtn,
      ]),
    );

    const progressCountEl = el('strong', {
      className: 'tabular',
      text: `${doneSet.size} / ${CHAPTERS.length}`,
    });
    const sidebarBarFill = el('div', { className: 'sidebar-progress-bar' });
    sidebarBarFill.style.width = `${Math.round((doneSet.size / CHAPTERS.length) * 100)}%`;

    sidebar.appendChild(
      el('div', { className: 'sidebar-progress-box' }, [
        el('div', { className: 'sidebar-progress-row' }, [
          el('span', { text: 'Guide progress' }),
          progressCountEl,
        ]),
        el('div', { className: 'sidebar-progress-track' }, [sidebarBarFill]),
      ]),
    );

    const navEl = el('nav', { className: 'sidebar-nav' });
    const navDots = new Map();
    const navLinks = new Map();
    const groups = [];
    for (const ch of CHAPTERS) {
      let g = groups.find((x) => x.name === ch.group);
      if (!g) {
        g = { name: ch.group, items: [] };
        groups.push(g);
      }
      g.items.push(ch);
    }

    for (const g of groups) {
      const groupWrap = el('div', { className: 'nav-group' }, [
        el('div', { className: 'nav-group-label' }, [
          el('span', { text: g.name }),
          el('span', { text: String(g.items.length) }),
        ]),
      ]);
      for (const ch of g.items) {
        const dot = el('span', {
          className: 'nav-done-dot',
          text: doneSet.has(ch.id) ? '✓' : '',
          'aria-label': doneSet.has(ch.id) ? 'Completed' : '',
        });
        navDots.set(ch.id, dot);
        const link = el(
          'a',
          {
            href: isSingleFile ? `#${ch.id}` : `./${ch.file}`,
            className: `nav-link${ch.id === currentId ? ' active' : ''}`,
            'aria-current': ch.id === currentId ? 'page' : undefined,
          },
          [
            el('span', { className: 'nav-num tabular', text: ch.num }),
            el('span', { text: ch.title }),
            dot,
          ],
        );
        navLinks.set(ch.id, link);
        groupWrap.appendChild(link);
      }
      navEl.appendChild(groupWrap);
    }
    sidebar.appendChild(navEl);

    if (isSingleFile) {
      sidebar.appendChild(
        el('div', { className: 'sidebar-share-box' }, [
          el('div', {
            className: 'sidebar-offline-note',
            text: 'All 18 chapters + fonts bundled in this single HTML file — share freely on WhatsApp or USB.',
          }),
        ]),
      );
    } else {
      sidebar.appendChild(
        el('div', { className: 'sidebar-share-box' }, [
          el(
            'a',
            {
              href: './Pulikkal-ERP-Smart-Manual.html',
              download: 'Pulikkal-ERP-Smart-Manual.html',
              className: 'sidebar-share-btn',
              title: 'Download all 18 chapters as one self-contained HTML file to share via WhatsApp or email',
            },
            [
              svgIcon('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'),
              el('span', { text: 'Download 1-File Manual' }),
            ],
          ),
        ]),
      );
    }

    // Top header
    const menuBtn = el('button', {
      type: 'button',
      className: 'topbar-menu-btn',
      'aria-label': 'Open chapters menu',
      'aria-expanded': 'false',
      'aria-controls': 'manual-sidebar',
      text: '☰',
      onClick: () => setDrawer(!sidebar.classList.contains('open')),
    });

    const motionBtn = el(
      'button',
      {
        type: 'button',
        className: 'topbar-motion-btn',
        'aria-pressed': reduceMotion ? 'true' : 'false',
        title: 'Toggle reduced animations',
        onClick: () => {
          const next = !document.documentElement.classList.contains('reduce-motion');
          document.documentElement.classList.toggle('reduce-motion', next);
          motionBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
          try {
            window.localStorage.setItem(MOTION_KEY, next ? '1' : '0');
          } catch {
            // ignore
          }
          showToast(next ? 'Animations reduced.' : 'Animations turned on.');
        },
      },
      [
        svgIcon('M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M18.4 5.6l-2.1 2.1m-8.6 8.6-2.1 2.1'),
        el('span', { className: 'topbar-motion-label', text: 'Less motion' }),
      ],
    );

    // Search modal
    const searchBackdrop = el('div', {
      className: 'search-modal-backdrop',
      id: 'manual-search-modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Search Smart Manual',
    });
    const searchInput = el('input', {
      type: 'search',
      placeholder: 'Search screen, button, role, alert, or WhatsApp rule…',
      'aria-label': 'Search manual',
    });
    const searchResults = el('div', { className: 'search-results' });

    function renderSearch(query) {
      const q = (query || '').trim().toLowerCase();
      searchResults.textContent = '';
      const matches = CHAPTERS.filter((ch) => {
        if (!q) return true;
        const hay = `${ch.num} ${ch.title} ${ch.group} ${ch.screens} ${ch.keywords}`.toLowerCase();
        return q.split(/\s+/).every((term) => hay.includes(term));
      });
      if (matches.length === 0) {
        searchResults.appendChild(
          el('div', {
            className: 'text-muted',
            text: `No chapter matched "${query}". Try "payment", "whatsapp", "undo", "group", "delete", or "instructor".`,
          }),
        );
        return;
      }
      for (const ch of matches) {
        const item = el(
          'a',
          {
            href: isSingleFile ? `#${ch.id}` : `./${ch.file}`,
            className: 'search-result-item',
          },
          [
            el('div', { className: 'search-result-title' }, [
              el('span', { text: `${ch.num} · ${ch.title}` }),
              el('span', { className: 'badge badge-gray', text: ch.group }),
            ]),
            el('div', { className: 'search-result-desc', text: ch.screens }),
          ],
        );
        searchResults.appendChild(item);
      }
    }

    function openSearch() {
      searchBackdrop.classList.add('open');
      renderSearch(searchInput.value);
      window.setTimeout(() => searchInput.focus(), 40);
    }
    function closeSearch() {
      searchBackdrop.classList.remove('open');
    }

    searchInput.addEventListener('input', () => renderSearch(searchInput.value));
    searchBackdrop.addEventListener('click', (e) => {
      if (e.target === searchBackdrop) closeSearch();
    });

    searchBackdrop.appendChild(
      el('div', { className: 'search-modal' }, [
        el('div', { className: 'search-input-row' }, [
          svgIcon('M21 21l-4.35-4.35M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z'),
          searchInput,
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: 'Close',
            onClick: closeSearch,
          }),
        ]),
        searchResults,
      ]),
    );
    document.body.appendChild(searchBackdrop);

    const searchBtn = el(
      'button',
      {
        type: 'button',
        className: 'topbar-search-btn',
        'aria-label': 'Search manual chapters',
        onClick: openSearch,
      },
      [
        svgIcon('M21 21l-4.35-4.35M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z'),
        el('span', { className: 'topbar-search-label', text: 'Search' }),
        el('span', { className: 'kbd', text: 'Ctrl+K' }),
      ],
    );

    const topbarTitleEl = el('span', {
      className: 'topbar-brand-title',
      text: `${currentChapter.num} · ${currentChapter.title}`,
    });
    const topbarSubEl = el('span', {
      className: 'topbar-brand-sub',
      text: `Pulikkal Motor ERP Smart Manual · ${currentChapter.group}`,
    });

    const topbar = el('header', { className: 'manual-topbar' }, [
      menuBtn,
      el('a', { href: isSingleFile ? '#index' : './index.html', className: 'topbar-brand' }, [
        el('img', {
          src: getLogoSrc(64),
          alt: 'Pulikkal Motor Driving School',
          width: 34,
          height: 34,
        }),
        el('div', { className: 'topbar-brand-text' }, [topbarTitleEl, topbarSubEl]),
      ]),
      el('div', { className: 'topbar-spacer' }),
      searchBtn,
      motionBtn,
    ]);

    document.body.prepend(sidebar);
    document.body.prepend(backdrop);
    document.body.prepend(topbar);
    syncSidebarA11y();

    // Keyboard shortcuts: Ctrl+K or / opens search; Escape closes search or drawer
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      } else if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement?.tagName || '').toUpperCase())
      ) {
        e.preventDefault();
        openSearch();
      } else if (e.key === 'Escape') {
        if (searchBackdrop.classList.contains('open')) closeSearch();
        else if (sidebar.classList.contains('open')) setDrawer(false);
      }
    });

    // Update reading progress bar on scroll
    function updateScrollProgress() {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      const pct = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
      progressFill.style.width = `${pct}%`;
    }
    window.addEventListener('scroll', updateScrollProgress, { passive: true });
    updateScrollProgress();

    // Append chapter completion + Prev/Next footer inside .manual-container
    const container = document.querySelector('.manual-container');
    let completeBtn = null;
    let pagerEl = null;

    function refreshDoneUI(isDone) {
      if (completeBtn) {
        completeBtn.className = isDone ? 'btn btn-wa' : 'btn btn-primary';
        completeBtn.textContent = isDone ? '✓ Chapter understood' : 'Mark chapter as understood';
        completeBtn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
      }
      const dot = navDots.get(currentId);
      if (dot) dot.textContent = isDone ? '✓' : '';
      const set = readDoneSet();
      progressCountEl.textContent = `${set.size} / ${CHAPTERS.length}`;
      sidebarBarFill.style.width = `${Math.round((set.size / CHAPTERS.length) * 100)}%`;
    }

    function renderPager() {
      if (!pagerEl) return;
      const prevCh = currentIdx > 0 ? CHAPTERS[currentIdx - 1] : null;
      const nextCh = currentIdx >= 0 && currentIdx < CHAPTERS.length - 1 ? CHAPTERS[currentIdx + 1] : null;
      pagerEl.textContent = '';
      pagerEl.appendChild(
        prevCh
          ? el(
              'a',
              {
                href: isSingleFile ? `#${prevCh.id}` : `./${prevCh.file}`,
                className: 'pager-card prev',
              },
              [
                el('span', { className: 'pager-dir', text: '← Previous chapter' }),
                el('span', { className: 'pager-name', text: `${prevCh.num} · ${prevCh.title}` }),
              ],
            )
          : el('div'),
      );
      pagerEl.appendChild(
        nextCh
          ? el(
              'a',
              {
                href: isSingleFile ? `#${nextCh.id}` : `./${nextCh.file}`,
                className: 'pager-card next',
              },
              [
                el('span', { className: 'pager-dir', text: 'Next chapter →' }),
                el('span', { className: 'pager-name', text: `${nextCh.num} · ${nextCh.title}` }),
              ],
            )
          : el(
              'a',
              {
                href: isSingleFile ? '#index' : './index.html',
                className: 'pager-card next',
              },
              [
                el('span', { className: 'pager-dir', text: 'Back to start →' }),
                el('span', { className: 'pager-name', text: '01 · Welcome & Role Map' }),
              ],
            ),
      );
    }

    if (container) {
      completeBtn = el('button', {
        type: 'button',
        className: doneSet.has(currentId) ? 'btn btn-wa' : 'btn btn-primary',
        'aria-pressed': doneSet.has(currentId) ? 'true' : 'false',
        text: doneSet.has(currentId) ? '✓ Chapter understood' : 'Mark chapter as understood',
        onClick: () => {
          const set = readDoneSet();
          const nowDone = !set.has(currentId);
          if (nowDone) set.add(currentId);
          else set.delete(currentId);
          writeDoneSet(set);
          refreshDoneUI(nowDone);
          showToast(
            nowDone
              ? `Saved! ${set.size} of ${CHAPTERS.length} chapters marked understood.`
              : 'Removed completion mark for this chapter.',
          );
        },
      });

      pagerEl = el('div', { className: 'chapter-pager' });
      renderPager();

      container.appendChild(
        el('footer', { className: 'chapter-footer' }, [
          el('div', { className: 'chapter-complete-bar' }, [
            el('div', {}, [
              el('strong', { text: 'Finished reading & trying the demos on this page?' }),
              el('div', {
                className: 'text-muted',
                text: 'Track your training progress across all 18 chapters right on this device.',
              }),
            ]),
            completeBtn,
          ]),
          pagerEl,
        ]),
      );
    }

    /* ======================== SMOOTH PAGE TRANSITIONS (BOTH MODES) ======================== */
    const mainEl = document.querySelector('.manual-main');

    if (isSingleFile) {
      const views = [...document.querySelectorAll('.manual-chapter-view[data-chapter-id]')];

      function switchChapter(targetId, opts) {
        const options = opts || {};
        const nextIdx = CHAPTERS.findIndex((c) => c.id === targetId);
        if (nextIdx < 0) return;
        const prevIdx = currentIdx;
        const sameChapter = targetId === currentId && options.force !== true;
        const dir =
          options.dir ||
          (sameChapter ? 'fade' : nextIdx > prevIdx ? 'forward' : nextIdx < prevIdx ? 'back' : 'fade');

        stopAllTours();
        setDrawer(false);
        closeSearch();

        currentIdx = nextIdx;
        currentChapter = CHAPTERS[nextIdx];
        currentId = currentChapter.id;
        document.body.setAttribute('data-page', currentId);
        document.title = `${currentChapter.num} · ${currentChapter.title} — Pulikkal Motor ERP Smart Manual`;
        topbarTitleEl.textContent = `${currentChapter.num} · ${currentChapter.title}`;
        topbarSubEl.textContent = `Pulikkal Motor ERP Smart Manual · ${currentChapter.group}`;

        let activeView = null;
        views.forEach((v) => {
          const on = v.getAttribute('data-chapter-id') === currentId;
          v.classList.toggle('active', on);
          if (on) activeView = v;
        });

        navLinks.forEach((link, id) => {
          const on = id === currentId;
          link.classList.toggle('active', on);
          if (on) {
            link.setAttribute('aria-current', 'page');
            if (window.innerWidth >= 1024 && typeof link.scrollIntoView === 'function') {
              link.scrollIntoView({ block: 'nearest' });
            }
          } else {
            link.removeAttribute('aria-current');
          }
        });

        refreshDoneUI(readDoneSet().has(currentId));
        renderPager();

        if (options.animate !== false && activeView) {
          playEnterAnimation(activeView, dir);
        }

        if (options.pushHistory !== false) {
          const nextHash = options.anchor ? `#${currentId}/${options.anchor}` : `#${currentId}`;
          if (window.location.hash !== nextHash) {
            try {
              window.history.pushState({ chapterId: currentId, anchor: options.anchor || '' }, '', nextHash);
            } catch {
              window.location.hash = nextHash;
            }
          }
        }

        if (options.anchor) {
          const anchorEl = document.getElementById(options.anchor);
          if (anchorEl) {
            anchorEl.scrollIntoView({ behavior: isMotionReduced() ? 'auto' : 'smooth', block: 'start' });
          } else {
            window.scrollTo(0, 0);
          }
        } else {
          window.scrollTo(0, 0);
        }
        updateScrollProgress();
      }

      // Initialize initial chapter from hash without pushing extra history
      const initTarget = parseSingleFileHash();
      switchChapter(initTarget.chapterId, {
        anchor: initTarget.anchor,
        pushHistory: false,
        animate: true,
        dir: 'fade',
        force: true,
      });

      // Intercept all internal manual links across the entire single-file document
      document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
        if (!link || link.hasAttribute('download') || link.getAttribute('target') === '_blank') return;
        const rawHref = link.getAttribute('href') || '';
        if (rawHref.startsWith('#')) {
          const rawTarget = rawHref.slice(1);
          const byChapter = CHAPTERS.find((c) => c.id === rawTarget);
          if (byChapter) {
            e.preventDefault();
            switchChapter(byChapter.id);
            return;
          }
          const slash = rawTarget.indexOf('/');
          if (slash > 0) {
            const cId = rawTarget.slice(0, slash);
            if (CHAPTERS.some((c) => c.id === cId)) {
              e.preventDefault();
              switchChapter(cId, { anchor: rawTarget.slice(slash + 1) });
              return;
            }
          }
          return;
        }
        const parsed = parseManualHref(rawHref);
        if (parsed && parsed.chapterId) {
          e.preventDefault();
          switchChapter(parsed.chapterId, { anchor: parsed.anchor });
        }
      });

      window.addEventListener('popstate', () => {
        const next = parseSingleFileHash();
        switchChapter(next.chapterId, { anchor: next.anchor, pushHistory: false, animate: true });
      });
      window.addEventListener('hashchange', () => {
        const next = parseSingleFileHash();
        if (next.chapterId !== currentId) {
          switchChapter(next.chapterId, { anchor: next.anchor, pushHistory: false, animate: true });
        }
      });
    } else {
      // Multi-page mode: restore sidebar scroll + smooth directional enter & exit transitions
      let incomingDir = 'fade';
      try {
        const rawNav = window.sessionStorage.getItem(NAV_STATE_KEY);
        if (rawNav) {
          const parsedNav = JSON.parse(rawNav);
          if (parsedNav && typeof parsedNav.dir === 'string') incomingDir = parsedNav.dir;
          if (parsedNav && typeof parsedNav.sidebarScroll === 'number') {
            navEl.scrollTop = parsedNav.sidebarScroll;
          }
          window.sessionStorage.removeItem(NAV_STATE_KEY);
        }
      } catch {
        // ignore storage restrictions
      }

      if (mainEl) {
        playEnterAnimation(mainEl, incomingDir);
      }

      let navigating = false;
      // Ensure BFCache back/forward navigation never leaves a faded-out page stuck or locked
      window.addEventListener('pageshow', () => {
        navigating = false;
        if (mainEl) {
          mainEl.classList.remove('page-leave-forward', 'page-leave-back');
        }
      });

      document.addEventListener('click', (e) => {
        if (
          navigating ||
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey
        ) {
          return;
        }
        const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
        if (!link || link.hasAttribute('download') || link.getAttribute('target') === '_blank') return;
        const rawHref = link.getAttribute('href') || '';
        const parsed = parseManualHref(rawHref);
        if (!parsed || !parsed.chapterId || parsed.chapterId === currentId) return;

        const targetIdx = CHAPTERS.findIndex((c) => c.id === parsed.chapterId);
        const dir = targetIdx > currentIdx ? 'forward' : targetIdx < currentIdx ? 'back' : 'fade';
        try {
          window.sessionStorage.setItem(
            NAV_STATE_KEY,
            JSON.stringify({ dir, sidebarScroll: navEl.scrollTop }),
          );
        } catch {
          // ignore
        }

        if (isMotionReduced() || !mainEl) return;

        e.preventDefault();
        navigating = true;
        setDrawer(false);
        closeSearch();
        mainEl.classList.remove('page-enter-forward', 'page-enter-back', 'page-enter-fade');
        mainEl.classList.add(dir === 'back' ? 'page-leave-back' : 'page-leave-forward');
        window.setTimeout(() => {
          window.location.href = link.href;
        }, 135);
      });
    }
  }

  /* ======================== UNIVERSAL TABS ======================== */
  function initTabs() {
    document.querySelectorAll('[data-tabs]').forEach((root) => {
      const buttons = [...root.querySelectorAll(':scope > .tabs-bar > [data-tab]')];
      const panels = [...root.querySelectorAll(':scope > [data-panel]')];
      if (buttons.length === 0) return;

      buttons.forEach((btn) => {
        btn.setAttribute('role', 'tab');
      });
      panels.forEach((panel) => {
        panel.setAttribute('role', 'tabpanel');
      });

      function activate(key) {
        buttons.forEach((btn) => {
          const on = btn.getAttribute('data-tab') === key;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-selected', on ? 'true' : 'false');
          btn.setAttribute('tabindex', on ? '0' : '-1');
        });
        panels.forEach((panel) => {
          const on = panel.getAttribute('data-panel') === key;
          panel.classList.toggle('active', on);
        });
      }

      buttons.forEach((btn, idx) => {
        btn.addEventListener('click', () => activate(btn.getAttribute('data-tab')));
        btn.addEventListener('keydown', (e) => {
          let next = -1;
          if (e.key === 'ArrowRight') next = (idx + 1) % buttons.length;
          else if (e.key === 'ArrowLeft') next = (idx - 1 + buttons.length) % buttons.length;
          else if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = buttons.length - 1;
          if (next >= 0) {
            e.preventDefault();
            activate(buttons[next].getAttribute('data-tab'));
            buttons[next].focus();
          }
        });
      });

      const firstActive = buttons.find((b) => b.classList.contains('active')) || buttons[0];
      if (firstActive) activate(firstActive.getAttribute('data-tab'));
    });
  }

  /* ======================== GUIDED SPOTLIGHT TOUR ENGINE ======================== */
  const tourActions = {};

  function initTours() {
    document.querySelectorAll('[data-tour]').forEach((frame) => {
      const dataScript = frame.querySelector('script.tour-data');
      if (!dataScript) return;
      let steps = [];
      try {
        steps = JSON.parse(dataScript.textContent || '[]');
      } catch {
        return;
      }
      if (!Array.isArray(steps) || steps.length === 0) return;

      let idx = -1;
      let timer = null;

      const stepPill = el('span', {
        className: 'tour-step-pill tabular',
        text: `${steps.length} guided steps`,
      });
      const playBtn = el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: '▶ Play Guided Tour',
      });
      const prevBtn = el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        text: '← Prev',
        disabled: true,
      });
      const nextBtn = el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        text: 'Next →',
      });
      const resetBtn = el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        text: 'Reset',
        disabled: true,
      });

      const tourBar = el('div', { className: 'tour-bar' }, [
        el('div', { className: 'tour-bar-left' }, [playBtn, prevBtn, nextBtn, resetBtn]),
        stepPill,
      ]);

      const capNum = el('span', { className: 'tour-caption-num', text: '1' });
      const capTitle = el('div', { className: 'tour-caption-title' });
      const capText = el('p', { className: 'tour-caption-text' });
      const caption = el('div', { className: 'tour-caption' }, [
        capNum,
        el('div', { className: 'tour-caption-body' }, [capTitle, capText]),
      ]);

      const chrome = frame.querySelector('.erp-chrome');
      if (chrome && chrome.nextSibling) {
        frame.insertBefore(caption, chrome.nextSibling);
        frame.insertBefore(tourBar, caption);
      } else {
        frame.prepend(caption);
        frame.prepend(tourBar);
      }

      // Attach numbered clickable pins to non-interactive targets only (never inside <button>, <tr>, <label>)
      const DISALLOWED_PIN_PARENTS = new Set(['BUTTON', 'A', 'TR', 'LABEL', 'INPUT', 'SELECT', 'TEXTAREA']);
      steps.forEach((step, sIdx) => {
        const target = frame.querySelector(`[data-spot="${step.spot}"]`);
        if (!target || target.querySelector(':scope > .spot-pin')) return;
        if (DISALLOWED_PIN_PARENTS.has(target.tagName)) return;
        const pin = el('button', {
          type: 'button',
          className: 'spot-pin',
          title: `Step ${sIdx + 1}: ${step.title}`,
          'aria-label': `Jump to tour step ${sIdx + 1}: ${step.title}`,
          text: String(sIdx + 1),
          onClick: (e) => {
            e.stopPropagation();
            stopAuto();
            showStep(sIdx);
          },
        });
        target.appendChild(pin);
      });

      function clearHighlights() {
        frame.querySelectorAll('.tour-highlight').forEach((n) => n.classList.remove('tour-highlight'));
      }

      function stopAuto() {
        if (timer) {
          window.clearInterval(timer);
          timer = null;
        }
        playBtn.textContent = idx >= 0 && idx < steps.length - 1 ? '▶ Resume Tour' : '▶ Play Guided Tour';
      }
      activeTourStoppers.push(stopAuto);

      function showStep(nextIdx) {
        clearHighlights();
        if (nextIdx < 0 || nextIdx >= steps.length) {
          idx = -1;
          caption.classList.remove('active');
          stepPill.textContent = `${steps.length} guided steps`;
          prevBtn.disabled = true;
          resetBtn.disabled = true;
          nextBtn.textContent = 'Next →';
          stopAuto();
          return;
        }
        idx = nextIdx;
        const step = steps[idx];
        capNum.textContent = String(idx + 1);
        capTitle.textContent = step.title;
        capText.textContent = step.text;
        caption.classList.add('active');
        stepPill.textContent = `Step ${idx + 1} of ${steps.length}`;
        prevBtn.disabled = idx === 0;
        resetBtn.disabled = false;
        nextBtn.textContent = idx === steps.length - 1 ? 'Finish ✓' : 'Next →';

        if (step.action && typeof tourActions[step.action] === 'function') {
          tourActions[step.action](frame);
        }

        const target = frame.querySelector(`[data-spot="${step.spot}"]`);
        if (target) {
          target.classList.add('tour-highlight');
          const rect = target.getBoundingClientRect();
          if (rect.top < 80 || rect.bottom > window.innerHeight - 40) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }

      playBtn.addEventListener('click', () => {
        if (timer) {
          stopAuto();
          return;
        }
        const startAt = idx >= 0 && idx < steps.length - 1 ? idx + 1 : 0;
        showStep(startAt);
        playBtn.textContent = '⏸ Pause Tour';
        timer = window.setInterval(() => {
          if (idx + 1 < steps.length) {
            showStep(idx + 1);
          } else {
            stopAuto();
          }
        }, 3800);
      });

      prevBtn.addEventListener('click', () => {
        stopAuto();
        if (idx > 0) showStep(idx - 1);
      });

      nextBtn.addEventListener('click', () => {
        stopAuto();
        if (idx + 1 < steps.length) showStep(idx + 1);
        else showStep(-1);
      });

      resetBtn.addEventListener('click', () => {
        stopAuto();
        showStep(-1);
      });
    });
  }

  window.PulikkalManual = {
    CHAPTERS,
    el,
    formatINR,
    toast: showToast,
    registerTourAction(name, fn) {
      tourActions[name] = fn;
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    initShell();
    initTabs();
    if (typeof window.initPulikkalDemos === 'function') {
      window.initPulikkalDemos();
    }
    initTours();
  });
})();
